
import React, { useState, useEffect, useCallback, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { db } from '../services/store';
import { ProductionType } from '../types';
import { Button } from '../components/Button';
import { AiStatusBar } from '../components/AiStatusBar';
import { ResultsPreview } from '../components/ResultsPreview';
import { CreateProjectModal } from '../components/CreateProjectModal';
import { ConfirmationModal } from '../components/ConfirmationModal';
import { useTranslation } from '../services/i18n';
import { useAnalysis } from '../contexts/AnalysisContext';
import { FreeAiPanel } from '../components/FreeAiPanel';
import { getFreeAiStatus, loadFreeAiUrl, NOT_CONFIGURED } from '../services/freeAiClient';
import { getAccessToken } from '../services/cloudState';
import { confirmDialog, showNotice } from '../services/dialogs';
import type { FreeAiStatus } from '../services/freeAiContract';
import { connectOpenRouter, disconnectOpenRouter, getOpenRouterKey } from '../services/openRouter';
import { FileText, Plus, SquarePen, Upload, ChevronRight } from 'lucide-react';

export const ScriptImport: React.FC = () => {
  const navigate = useNavigate();
  
  const {
    importState, setImportState,
    selectedFile, setSelectedFile,
    error, setError,
    logs, setLogs,
    summary, setSummary,
    modelUsed, setModelUsed,
    previewData, setPreviewData,
    projectId, setProjectId,
    analysisStartTime,
    addLog, startAnalysis, resetAnalysisState, saveResultsToDb
  } = useAnalysis();
  
  // New state for UI components
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [showResetModal, setShowResetModal] = useState(false);
  const { t } = useTranslation();
  const [openRouterKey, setOpenRouterKey] = useState(getOpenRouterKey);
  const [openRouterNotice] = useState(() => {
    const result = sessionStorage.getItem('nsp_openrouter_result');
    sessionStorage.removeItem('nsp_openrouter_result');
    return result;
  });
  const [mode, setMode] = useState<'local' | 'ai' | 'openrouter'>(() => openRouterNotice === 'connected' ? 'openrouter' : 'local');
  const [workerUrl, setWorkerUrl] = useState('');
  const [aiStatus, setAiStatus] = useState<FreeAiStatus>(NOT_CONFIGURED);
  const [consent, setConsent] = useState(false);
  const [turnstileToken, setTurnstileToken] = useState('');
  const [tokenVersion, setTokenVersion] = useState(0);
  const refreshRun = useRef(0);
  const busy = importState === 'uploading' || importState === 'analyzing';
  const canAnalyze = !busy && (mode === 'local'
    || (mode === 'ai' && aiStatus.available && consent && !!turnstileToken)
    || (mode === 'openrouter' && !!openRouterKey && consent));
  const refreshAi = useCallback(async () => {
    const run = ++refreshRun.current;
    try {
      const url = await loadFreeAiUrl();
      const status = await getFreeAiStatus(url, getAccessToken());
      if (run !== refreshRun.current) return;
      setWorkerUrl(url); setAiStatus(status);
    } catch {
      if (run === refreshRun.current) setAiStatus({ available: false, code: 'SERVICE_UNAVAILABLE', message: 'Configurazione AI non disponibile. Usa lo spoglio locale.' });
    }
  }, []);
  useEffect(() => { void refreshAi(); return () => { refreshRun.current++; }; }, [refreshAi]);
  useEffect(() => {
    if (mode !== 'ai' || busy || !workerUrl) return;
    const delay = !aiStatus.available && aiStatus.retryAt
      ? Math.max(1000, Math.min(300_000, aiStatus.retryAt - Date.now() + 1000)) : 300_000;
    const timeout = setTimeout(() => { void refreshAi(); }, delay);
    const onVisible = () => { if (document.visibilityState === 'visible') void refreshAi(); };
    document.addEventListener('visibilitychange', onVisible);
    return () => { clearTimeout(timeout); document.removeEventListener('visibilitychange', onVisible); };
  }, [mode, busy, workerUrl, aiStatus, refreshAi]);
  const changeMode = (next: 'local' | 'ai' | 'openrouter') => {
    setMode(next); setError(null); setTurnstileToken(''); setConsent(false);
    // Allow comparing local/AI results for the same File without selecting it again.
    // Previously saved projects are never changed until a complete new analysis is ready.
    if (selectedFile instanceof File && importState === 'done') {
      setImportState('selected'); setSummary(null); setPreviewData(null); setModelUsed(undefined);
    }
  };
  const onBlocked = (status: FreeAiStatus) => {
    // Prevent a status request started before the failure from re-enabling the button.
    refreshRun.current++;
    setAiStatus(previous => ({ ...status, siteKey: previous.siteKey }));
  };

  useEffect(() => {
    const pid = localStorage.getItem('currentProjectId');
    if (!pid) {
      if (projectId) {
        setProjectId(null);
        resetAnalysisState();
      }
      return;
    } 
    
    // Only load if projectId changed
    if (pid !== projectId) {
      setProjectId(pid);
      // Reset state first
      resetAnalysisState();

      // Check for saved analysis
      db.getAnalysisResult(pid).then(saved => {
        if (saved && localStorage.getItem('currentProjectId') === pid) {
          setSummary(saved.summary);
          setPreviewData(saved.data);
          setModelUsed(saved.modelUsed);
          setImportState('done');
          setSelectedFile({ name: saved.fileName || 'Sceneggiatura Salvata' } as File);
          addLog("Risultati analisi ripristinati dalla memoria locale.");
        }
      });
    }
    
    return () => {
      // Cleanup preview url only on unmount or change
    };
  }, [navigate, projectId]); // Added projectId dependency to detect changes

  const fileInputRef = React.useRef<HTMLInputElement>(null);

  const handleReset = () => {
    setShowResetModal(true);
  };

  const confirmReset = async () => {
    setShowResetModal(false);
    if (projectId) {
      // Only clear the analysis cache/preview data, NOT the actual project data (scenes, stripboards, etc.)
      await db.clearAnalysisResult(projectId);
    }
    
    // Clear local state
    resetAnalysisState();
    
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
    
    addLog("Reset visuale completato. I dati del progetto sono stati mantenuti.");
    
    // Force a reload to ensure a clean state
    window.location.reload();
  };

  const handleCreateProject = async (name: string, type: ProductionType) => {
    // 1. Create the project
    const newProject = await db.createProject(name, type);
    
    try {
      if (previewData && summary) {
        await saveResultsToDb(previewData, newProject.id, selectedFile?.name || 'Sceneggiatura Salvata', { summary, modelUsed });
      }
    } catch (err) {
      await db.deleteProject(newProject.id);
      setShowCreateModal(false);
      setError(err instanceof Error ? err.message : 'Salvataggio non riuscito. Riprova.');
      return;
    }
    localStorage.setItem('currentProjectId', newProject.id);
    setProjectId(newProject.id);

    setShowCreateModal(false);
    addLog(`Progetto "${name}" creato con successo.`);
    
    showNotice(`Progetto "${name}" creato.`);
  };

  // Banner Long Press Logic - REMOVED as per request.
  // The manual creation banner must be fixed and never deletable.

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    // Prevent default behavior just in case
    e.preventDefault();
    const file = e.target.files?.[0];
    if (file) selectFile(file);
  };

  const [dragOver, setDragOver] = useState(false);
  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setDragOver(false);
    const file = e.dataTransfer.files?.[0];
    if (file && !busy) selectFile(file);
  };

  const selectFile = (file: File) => {
    // Update the selected file synchronously: after an error, a fast click must
    // never start a second analysis of the previous PDF.
      try {
        const name = file.name.toLowerCase();
        if (file.type !== 'application/pdf' && !name.endsWith('.pdf') && !name.endsWith('.docx')) {
          setSelectedFile(null);
          setError("Il file deve essere un PDF o un documento Word (.docx).");
          setImportState('error');
          return;
        }

        setSelectedFile(file);
        setImportState('selected');
        setError(null);
        setSummary(null);
        setPreviewData(null);
        setModelUsed(undefined);
        setLogs([]);
        addLog(`File selezionato: ${file.name} (${(file.size / 1024).toFixed(1)} KB)`);
      } catch (err) {
        console.error("Error handling file selection:", err);
        setError("Errore durante la selezione del file. Riprova.");
        setImportState('error');
      }
  };

  const handleStartAnalysis = async () => {
    if (!canAnalyze) return;
    if (projectId && (await db.getProjectScenes(projectId)).length > 0) {
      if (!await confirmDialog({ title: 'Sostituire lo spoglio?', message: 'Importando questa sceneggiatura sostituirai scene, elementi e piani di lavorazione del progetto corrente.', confirmText: 'Importa', danger: true })) return;
    }
    const ai = mode === 'ai' ? { kind: 'cloudflare' as const, workerUrl, turnstileToken, onBlocked }
      : mode === 'openrouter' ? { kind: 'openrouter' as const, key: openRouterKey } : undefined;
    await startAnalysis(projectId || '', ai);
    // A revoked key is removed during the analysis: reflect it in the panel.
    if (mode === 'openrouter') setOpenRouterKey(getOpenRouterKey());
    if (ai?.kind === 'cloudflare') {
      setTurnstileToken(''); setTokenVersion(value => value + 1);
      // Preserve a quota/cooldown error until its scheduled recheck.
    }
  };

  const analyzeLabel = importState === 'error' ? 'Riprova analisi' : 'Analizza sceneggiatura';
  const showAnalyze = selectedFile instanceof File && importState !== 'done';

  return (
    <div className="max-w-3xl flex flex-col gap-6">
      <header className="flex flex-col gap-1">
        <span className="text-xs font-semibold text-gray-500 dark:text-gray-400 uppercase tracking-widest">Sceneggiatura</span>
        <h1 className="text-3xl font-extrabold tracking-tight text-gray-900 dark:text-white">Importa sceneggiatura</h1>
        <p className="text-sm text-gray-600 dark:text-gray-400">PDF o Word: scene, personaggi, ottavi ed elementi riconosciuti in automatico.</p>
      </header>

      {/* 1. File */}
      <label
        onDragOver={e => { e.preventDefault(); if (!busy) setDragOver(true); }}
        onDragLeave={() => setDragOver(false)}
        onDrop={handleDrop}
        className={`relative flex flex-col sm:flex-row items-center gap-4 rounded-xl border-2 border-dashed p-6 text-center sm:text-left transition-colors ${
          busy ? 'opacity-60 cursor-wait' : 'cursor-pointer'
        } ${dragOver ? 'border-blue-600 bg-blue-50 dark:bg-blue-950/40' : selectedFile ? 'border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-900' : 'border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-900 hover:border-blue-600'}`}
      >
        <span className="flex items-center justify-center w-14 h-14 rounded-xl bg-gray-100 dark:bg-gray-800 shrink-0" aria-hidden="true">
          {selectedFile ? <FileText size={26} className="text-blue-600 dark:text-blue-400" /> : <Upload size={26} className="text-gray-600 dark:text-gray-300" />}
        </span>
        <span className="flex-1 min-w-0 flex flex-col gap-0.5">
          <span className="font-bold text-base text-gray-900 dark:text-white truncate">
            {selectedFile ? selectedFile.name : 'Scegli il file della sceneggiatura'}
          </span>
          <span className="text-sm text-gray-600 dark:text-gray-400">
            {selectedFile ? 'Tocca per cambiare file' : 'Trascinalo qui o tocca per sfogliare · PDF con testo selezionabile o Word (.docx), fino a 50 MB'}
          </span>
        </span>
        <span className="h-11 px-5 inline-flex items-center rounded-lg border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-800 text-sm font-semibold text-gray-900 dark:text-white shrink-0">
          {selectedFile ? 'Cambia' : 'Sfoglia'}
        </span>
        <input
          ref={fileInputRef}
          type="file"
          className="sr-only"
          accept=".pdf,application/pdf,.docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
          aria-label="Seleziona sceneggiatura PDF o DOCX"
          onClick={event => { event.currentTarget.value = ''; }}
          onChange={handleFileChange}
          disabled={busy}
        />
      </label>

      {/* 2. Modalità */}
      <FreeAiPanel mode={mode} setMode={changeMode} status={aiStatus} busy={busy}
        consent={consent} setConsent={setConsent} onToken={setTurnstileToken} tokenVersion={tokenVersion}
        refresh={() => { setTokenVersion(value => value + 1); void refreshAi(); }}
        openRouter={{ connected: !!openRouterKey, notice: openRouterNotice,
          connect: () => { void connectOpenRouter(); },
          disconnect: () => { disconnectOpenRouter(); setOpenRouterKey(''); setConsent(false); } }} />

      {/* 3. Avvio */}
      {showAnalyze && (
        <Button onClick={handleStartAnalysis} type="button" disabled={!canAnalyze} className="w-full h-12 text-base">
          {busy ? 'Analisi in corso…' : analyzeLabel}
        </Button>
      )}

      {(busy || importState === 'done' || importState === 'error') && (
        <AiStatusBar
          status={importState}
          fileName={selectedFile?.name || null}
          model={modelUsed}
          startTime={analysisStartTime}
          aiMode={mode !== 'local'}
        />
      )}

      {error && <div role="alert" className="rounded-lg border border-red-300 bg-red-50 dark:bg-red-950/40 dark:border-red-800 p-4 text-sm text-red-800 dark:text-red-200">{error}</div>}
      {busy && (
        <p role="status" aria-live="polite" className="text-sm text-gray-600 dark:text-gray-300">{logs[0]}</p>
      )}

      {summary && importState === 'done' && (
        <>
          <ResultsPreview summary={summary} previewData={previewData} aiEnriched={!!modelUsed && /Cloudflare|OpenRouter/.test(modelUsed)} />
          <div className="flex flex-col sm:flex-row gap-2">
            {projectId ? (
              <Button onClick={() => navigate('/stripboard')} className="flex-1 h-12 text-base">{t('go_to_pdl')}</Button>
            ) : (
              <Button onClick={() => setShowCreateModal(true)} className="flex-1 h-12 text-base flex items-center justify-center gap-2">
                <Plus size={18} aria-hidden="true" /> {t('create_project')}
              </Button>
            )}
            <Button variant="secondary" onClick={handleReset} className="h-12">Importa un altro file</Button>
          </div>
        </>
      )}

      {/* Alternativa manuale */}
      <button
        type="button"
        onClick={() => navigate('/stripboard/manual/create')}
        className="flex items-center gap-4 rounded-xl border border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900 p-4 text-left hover:border-gray-400 dark:hover:border-gray-600 transition-colors"
      >
        <span className="flex items-center justify-center w-11 h-11 rounded-lg bg-gray-100 dark:bg-gray-800 shrink-0" aria-hidden="true">
          <SquarePen size={20} className="text-gray-700 dark:text-gray-300" />
        </span>
        <span className="flex-1 min-w-0">
          <span className="block font-bold text-gray-900 dark:text-white">Non hai il copione?</span>
          <span className="block text-sm text-gray-600 dark:text-gray-400">Crea il piano di lavorazione inserendo le scene a mano.</span>
        </span>
        <ChevronRight size={20} className="text-gray-400 shrink-0" aria-hidden="true" />
      </button>

      {showCreateModal && (
        <CreateProjectModal 
            onClose={() => setShowCreateModal(false)}
            onCreate={handleCreateProject}
        />
      )}

      <ConfirmationModal
        isOpen={showResetModal}
        title="Resettare la pagina?"
        message="Verranno rimossi solo i dati visualizzati in questa pagina. Il Piano di Lavorazione salvato NON verrà cancellato."
        onConfirm={confirmReset}
        onCancel={() => setShowResetModal(false)}
        confirmText="Reset"
        cancelText="Annulla"
      />
    </div>
  );
};
