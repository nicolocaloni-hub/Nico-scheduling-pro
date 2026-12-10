import React, { createContext, useContext, useState, useRef, ReactNode } from 'react';
import { ImportState } from '../components/AiStatusBar';
import { db } from '../services/store';
import { enrichWithAnalyzer, enrichWithFreeAi, FreeAiError } from '../services/freeAiClient';
import { analyzeWithOpenRouter } from '../services/openRouter';
import { getAccessToken } from '../services/cloudState';
import { sceneEighths } from '../lib/strips';
import { ElementCategory, type ProductionElement, type Scene } from '../types';
import type { AnalysisData, AnalysisSummary } from '../services/screenplayParser';
import type { FreeAiStatus } from '../services/freeAiContract';

type FreeAiOptions =
  | { kind: 'cloudflare'; workerUrl: string; turnstileToken: string; onBlocked: (status: FreeAiStatus) => void }
  | { kind: 'openrouter'; key: string };

interface AnalysisContextType {
  importState: ImportState;
  selectedFile: File | null;
  pdfPreviewUrl: string | null;
  error: string | null;
  logs: string[];
  summary: AnalysisSummary | null;
  modelUsed: string | undefined;
  previewData: AnalysisData | null;
  projectId: string | null;
  analysisStartTime: number | null;
  
  setImportState: (state: ImportState) => void;
  setSelectedFile: (file: File | null) => void;
  setPdfPreviewUrl: (url: string | null) => void;
  setError: (error: string | null) => void;
  setLogs: (logs: string[] | ((prev: string[]) => string[])) => void;
  setSummary: (summary: AnalysisSummary | null) => void;
  setModelUsed: (model: string | undefined) => void;
  setPreviewData: (data: AnalysisData | null) => void;
  setProjectId: (id: string | null) => void;
  setAnalysisStartTime: (time: number | null) => void;
  
  addLog: (msg: string) => void;
  startAnalysis: (projectId: string, ai?: FreeAiOptions) => Promise<void>;
  resetAnalysisState: () => void;
  saveResultsToDb: (data: AnalysisData, targetProjectId: string, fileName: string, analysisInfo?: { summary: AnalysisSummary; modelUsed?: string }) => Promise<void>;
}

const AnalysisContext = createContext<AnalysisContextType | undefined>(undefined);

export const AnalysisProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  const [importState, setImportState] = useState<ImportState>('idle');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [pdfPreviewUrl, setPdfPreviewUrl] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [logs, setLogs] = useState<string[]>([]);
  const [summary, setSummary] = useState<AnalysisSummary | null>(null);
  const [modelUsed, setModelUsed] = useState<string | undefined>(undefined);
  const [previewData, setPreviewData] = useState<AnalysisData | null>(null);
  const [projectId, setProjectId] = useState<string | null>(null);
  const [analysisStartTime, setAnalysisStartTime] = useState<number | null>(null);
  const analysisRun = useRef(0);
  const analysisBusy = useRef(false);
  const analysisAbort = useRef<AbortController | null>(null);

  const addLog = (msg: string) => {
    console.log(msg);
    setLogs(prev => [`[${new Date().toLocaleTimeString()}] ${msg}`, ...prev].slice(0, 50));
  };

  const resetAnalysisState = () => {
    analysisAbort.current?.abort();
    analysisRun.current++;
    analysisBusy.current = false;
    setSummary(null);
    setPreviewData(null);
    setModelUsed(undefined);
    setImportState('idle');
    setSelectedFile(null);
    setPdfPreviewUrl(null);
    setError(null);
    setLogs([]);
    setAnalysisStartTime(null);
  };

  const saveResultsToDb = async (data: AnalysisData, targetProjectId: string, fileName: string, analysisInfo?: { summary: AnalysisSummary; modelUsed?: string }) => {
    if (!targetProjectId) return;
    
    addLog("Sincronizzazione database locale...");
    
    const elementsMap: Record<string, ProductionElement> = {};
    const elements: ProductionElement[] = (data.elements || []).map(el => {
      const newEl: ProductionElement = {
        id: crypto.randomUUID(),
        projectId: targetProjectId,
        name: el.name,
        category: el.category
      };
      elementsMap[el.name.toLowerCase()] = newEl;
      return newEl;
    });

    // Check for elements in sceneElements that are not in elementsMap
    const additionalElements: ProductionElement[] = [];
    (data.scenes || []).forEach(s => {
      const elementNames = data.sceneElements?.[s.sceneNumber] || [];
      elementNames.forEach((name: string) => {
        if (name && !elementsMap[name.toLowerCase()]) {
          const newEl: ProductionElement = {
            id: crypto.randomUUID(),
            projectId: targetProjectId,
            name: name,
            category: ElementCategory.Cast // Default to Cast if unknown
          };
          elementsMap[name.toLowerCase()] = newEl;
          additionalElements.push(newEl);
        }
      });
    });

    const allElementsToSave = [...elements, ...additionalElements];

    // Get project to check for shootDays
    const projects = await db.getProjects();
    const project = projects.find(p => p.id === targetProjectId);
    const shootDays = project?.shootDays || [];
    const scenesPerDay = shootDays.length > 0 ? Math.ceil((data.scenes || []).length / shootDays.length) : 0;

    const scenes: Scene[] = (data.scenes || []).map((s, index) => {
      const elementNames = data.sceneElements?.[s.sceneNumber] || [];
      const elementIds = elementNames.map((name: string) => elementsMap[name.toLowerCase()]?.id).filter((id): id is string => !!id);

      // Distribute scenes to days if shootDays exist
      let assignedDay = undefined;
      if (shootDays.length > 0) {
          const dayIndex = Math.floor(index / scenesPerDay);
          if (dayIndex < shootDays.length) {
              assignedDay = shootDays[dayIndex];
          }
      }

      return {
        id: crypto.randomUUID(),
        projectId: targetProjectId,
        sceneNumber: s.sceneNumber,
        slugline: s.slugline,
        intExt: s.intExt,
        dayNight: s.dayNight,
        setName: s.setName || 'SET',
        locationName: s.locationName || 'LOCATION',
        pageCountInEighths: s.pageCountInEighths || '0 1/8',
        pages: sceneEighths({ pageCountInEighths: s.pageCountInEighths || '0 1/8' }) / 8,
        synopsis: s.synopsis || '',
        scriptText: s.scriptText || '',
        elementIds,
        shootDay: assignedDay
      };
    });

    await db.saveImportedScript(targetProjectId, scenes, allElementsToSave, fileName,
      analysisInfo ? { ...analysisInfo, data, fileName } : undefined);
  };

  const startAnalysis = async (projectId: string, ai?: FreeAiOptions) => {
    if (!selectedFile || analysisBusy.current) return;
    analysisBusy.current = true;
    const run = ++analysisRun.current;
    const controller = new AbortController();
    analysisAbort.current = controller;
    const isCurrent = () => run === analysisRun.current && (localStorage.getItem('currentProjectId') || '') === projectId;
    
    addLog(!ai ? 'Lettura del PDF sul dispositivo: nessun invio a servizi AI.'
      : ai.kind === 'openrouter' ? 'Lettura locale del copione; il testo verrà analizzato con il tuo account OpenRouter.'
      : 'Lettura locale del copione; il testo verrà analizzato da Cloudflare AI gratuita.');
    setImportState('uploading');
    setError(null);

    try {
      setImportState('analyzing');
      setAnalysisStartTime(Date.now());
      const { analyzeScriptLocally } = await import('../services/localScriptAnalysis');
      let result = await analyzeScriptLocally(selectedFile, message => {
        if (isCurrent()) addLog(message);
      });
      if (!isCurrent()) return;
      const onProgress = (message: string) => {
        if (!isCurrent()) { controller.abort(); return; }
        addLog(message);
      };
      if (ai?.kind === 'cloudflare') {
        result = await enrichWithFreeAi(result, { ...ai, signal: controller.signal, onProgress, accessToken: getAccessToken() });
      } else if (ai?.kind === 'openrouter') {
        result = await enrichWithAnalyzer(result, { signal: controller.signal, onProgress,
          label: 'OpenRouter (modelli gratuiti)', modelUsed: 'OpenRouter · modelli gratuiti + parser locale',
          analyze: (texts, known, signal) => analyzeWithOpenRouter(ai.key, texts, known, signal) });
      }
      if (!isCurrent()) return;

      if (projectId) {
        await saveResultsToDb(result.data, projectId, selectedFile.name, result);
      }

      // Only update UI if the user hasn't switched to a different project
      const currentPid = localStorage.getItem('currentProjectId') || '';
      if (currentPid === projectId) {
        addLog('Analisi completata. Controlla l’anteprima dello spoglio.');
        setModelUsed(result.modelUsed);
        setSummary(result.summary);
        setPreviewData(result.data);
        setImportState('done');
        addLog("Analisi completata.");
      }

    } catch (err) {
      console.error("Analysis failed:", err);
      const currentPid = localStorage.getItem('currentProjectId') || '';
      if (currentPid === projectId && run === analysisRun.current) {
        if (err instanceof FreeAiError && ai?.kind === 'cloudflare') ai.onBlocked(err.status);
        const message = err instanceof Error && err.message ? err.message : "Errore sconosciuto durante l'analisi.";
        setError(message);
        setImportState('error');
        addLog(`[CRITICAL] ${message}`);
      }
    } finally {
      if (run === analysisRun.current) analysisBusy.current = false;
    }
  };

  return (
    <AnalysisContext.Provider value={{
      importState, setImportState,
      selectedFile, setSelectedFile,
      pdfPreviewUrl, setPdfPreviewUrl,
      error, setError,
      logs, setLogs,
      summary, setSummary,
      modelUsed, setModelUsed,
      previewData, setPreviewData,
      projectId, setProjectId,
      analysisStartTime, setAnalysisStartTime,
      addLog, startAnalysis, resetAnalysisState, saveResultsToDb
    }}>
      {children}
    </AnalysisContext.Provider>
  );
};

export const useAnalysis = () => {
  const context = useContext(AnalysisContext);
  if (context === undefined) {
    throw new Error('useAnalysis must be used within an AnalysisProvider');
  }
  return context;
};
