
import React, { useState, useEffect, useCallback, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { db } from '../services/store';
import { Scene, ProductionElement, ElementCategory, IntExt, DayNight, ProductionType } from '../types';
import { Button } from '../components/Button';
import { AiStatusBar, ImportState } from '../components/AiStatusBar';
import { ResultsPreview } from '../components/ResultsPreview';
import { CreateProjectModal } from '../components/CreateProjectModal';
import { ConfirmationModal } from '../components/ConfirmationModal';
import { useTranslation } from '../services/i18n';
import { useAnalysis } from '../contexts/AnalysisContext';
import { FreeAiPanel } from '../components/FreeAiPanel';
import { getFreeAiStatus, loadFreeAiUrl, NOT_CONFIGURED } from '../services/freeAiClient';
import type { FreeAiStatus } from '../services/freeAiContract';
import { FileText, Plus, SquarePen } from 'lucide-react';

export const ScriptImport: React.FC = () => {
  const navigate = useNavigate();
  
  const {
    importState, setImportState,
    selectedFile, setSelectedFile,
    pdfPreviewUrl, setPdfPreviewUrl,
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
  const [mode, setMode] = useState<'local' | 'ai'>('local');
  const [workerUrl, setWorkerUrl] = useState('');
  const [aiStatus, setAiStatus] = useState<FreeAiStatus>(NOT_CONFIGURED);
  const [consent, setConsent] = useState(false);
  const [turnstileToken, setTurnstileToken] = useState('');
  const [tokenVersion, setTokenVersion] = useState(0);
  const refreshRun = useRef(0);
  const busy = importState === 'uploading' || importState === 'analyzing';
  const canAnalyze = !busy && (mode === 'local' || (aiStatus.available && consent && !!turnstileToken));
  const refreshAi = useCallback(async () => {
    const run = ++refreshRun.current;
    try {
      const url = await loadFreeAiUrl();
      const status = await getFreeAiStatus(url);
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
  const changeMode = (next: 'local' | 'ai') => {
    setMode(next); setError(null); setTurnstileToken('');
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
      if (previewData) {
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
    
    // Feedback to user
    alert(`Progetto "${name}" creato con successo!`);
  };

  // Banner Long Press Logic - REMOVED as per request.
  // The manual creation banner must be fixed and never deletable.

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    // Prevent default behavior just in case
    e.preventDefault();
    
    // Use a local variable to capture the file immediately
    const file = e.target.files?.[0];
    if (!file) return;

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
      } catch (err: any) {
        console.error("Error handling file selection:", err);
        setError("Errore durante la selezione del file. Riprova.");
        setImportState('error');
      }
  };

  const handleStartAnalysis = async () => {
    if (!canAnalyze) return;
    if (projectId && (await db.getProjectScenes(projectId)).length > 0) {
      if (!window.confirm('Importando questa sceneggiatura sostituirai scene, elementi e piani di lavorazione del progetto corrente. Continuare?')) return;
    }
    const ai = mode === 'ai' ? { workerUrl, turnstileToken, onBlocked } : undefined;
    await startAnalysis(projectId || '', ai);
    if (ai) {
      setTurnstileToken(''); setTokenVersion(value => value + 1);
      // Preserve a quota/cooldown error until its scheduled recheck.
    }
  };

  return (
    <div className="max-w-4xl mx-auto space-y-8 py-8 px-4">
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
        <div className="flex items-center gap-4">
          <div>
            <h1 className="text-3xl md:text-4xl font-black text-gray-900 dark:text-white leading-tight">{t('import_title')}</h1>
            <p className="text-gray-500 dark:text-gray-400 font-medium">{t('import_subtitle')}</p>
          </div>
        </div>
        
        <div className="flex gap-3 w-full md:w-auto justify-end">
          {(importState === 'selected' || (importState === 'error' && selectedFile instanceof File) || importState === 'uploading' || importState === 'analyzing') && (
            <Button 
              onClick={handleStartAnalysis}
              type="button"
              disabled={!canAnalyze}
              className="w-full md:w-auto"
            >
              {importState === 'selected' || importState === 'error' ? t('start_analysis') : 'Attendere...'}
            </Button>
          )}
          {importState === 'done' && (
            <div className="flex flex-col items-end gap-1 w-full md:w-auto">
              <button 
                onClick={handleReset}
                className="text-[10px] text-gray-500 hover:text-red-500 uppercase font-bold tracking-wider"
              >
                {t('reset')}
              </button>
              {projectId && (
                <Button onClick={() => navigate('/stripboard')} className="w-full md:w-auto">
                  <span className="text-xs">{t('go_to_pdl')}</span>
                </Button>
              )}
            </div>
          )}
        </div>
      </div>

      <div className="max-w-2xl mx-auto space-y-6">
          <FreeAiPanel mode={mode} setMode={changeMode} status={aiStatus} busy={busy}
            consent={consent} setConsent={setConsent} onToken={setTurnstileToken} tokenVersion={tokenVersion}
            refresh={() => { setTokenVersion(value => value + 1); void refreshAi(); }} />
          {/* Picker Compatto */}
          <div className="bg-white dark:bg-gray-800/50 rounded-2xl border border-gray-200 dark:border-gray-700 p-5 flex items-center justify-between shadow-xl">
            <div className="flex items-center gap-3 overflow-hidden mr-4">
              <FileText size="1em" className="inline-block align-[-0.125em] text-red-500 text-2xl flex-shrink-0" aria-hidden="true" />
              <span className="text-base font-bold text-gray-900 dark:text-white truncate">
                {selectedFile ? selectedFile.name : t('no_file_selected')}
              </span>
            </div>
            
            <label className="bg-blue-600 px-8 py-3 rounded-xl text-sm font-black cursor-pointer hover:bg-blue-500 transition-all flex-shrink-0 shadow-lg shadow-blue-900/20 text-white uppercase">
              {t('browse')}
              <input 
                ref={fileInputRef}
                type="file" 
                className="sr-only"
                accept=".pdf,application/pdf,.docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
                aria-label="Seleziona sceneggiatura PDF o DOCX"
                onClick={event => { event.currentTarget.value = ''; }}
                onChange={handleFileChange} 
                disabled={importState === 'analyzing' || importState === 'uploading'} 
              />
            </label>
          </div>

          {/* AI Status Bar */}
          <AiStatusBar 
            status={importState} 
            fileName={selectedFile?.name || null} 
            model={modelUsed} 
            startTime={analysisStartTime}
            aiMode={mode === 'ai'}
          />

          {error && <div role="alert" className="rounded-xl border border-red-300 bg-red-50 p-4 text-sm text-red-800">{error}</div>}
          {(importState === 'analyzing' || importState === 'uploading') && (
            <p role="status" aria-live="polite" className="text-sm text-gray-600 dark:text-gray-300">{logs[0]}</p>
          )}

          {/* Results Preview */}
          {summary && importState === 'done' && (
            <ResultsPreview summary={summary} previewData={previewData} aiEnriched={modelUsed?.startsWith('Cloudflare')} />
          )}

          {/* Manual Mode Separator */}
          <div className="pt-8 pb-4">
            {/* Create Project Button (Only if analysis is done and no project selected) */}
            {importState === 'done' && !projectId && (
                <div className="flex justify-center mb-8">
                    <Button onClick={() => setShowCreateModal(true)} className="flex items-center gap-2 text-lg px-8 py-4 shadow-xl shadow-primary-500/20">
                        <Plus size="1em" className="inline-block align-[-0.125em]" aria-hidden="true" />
                        {t('create_project')}
                    </Button>
                </div>
            )}

            <div className="relative flex items-center justify-center">
              <div className="absolute inset-0 flex items-center">
                <div className="w-full border-t border-dashed border-gray-300 dark:border-gray-600"></div>
              </div>
              <div className="relative bg-gray-50 dark:bg-gray-950 px-4 text-xs text-gray-500 uppercase tracking-widest font-bold">
                {t('or_divider')}
              </div>
            </div>
          </div>

          {/* Manual CTA */}
          <div className="bg-white dark:bg-gray-900/50 border border-gray-200 dark:border-gray-800 rounded-2xl p-8 text-center space-y-4 shadow-sm">
            <div>
              <h3 className="text-gray-900 dark:text-white font-bold text-2xl mb-2">{t('manual_creation_title')}</h3>
              <p className="text-gray-500 dark:text-gray-400 text-sm">{t('manual_creation_desc')}</p>
            </div>
            <Button 
              variant="secondary" 
              onClick={() => navigate('/stripboard/manual/create')}
              className="w-full py-4 text-base font-bold"
            >
              <SquarePen size="1em" className="inline-block align-[-0.125em] mr-2" aria-hidden="true" /> {t('create_new_pdl')}
            </Button>
          </div>
      </div>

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
