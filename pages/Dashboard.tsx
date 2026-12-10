
import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { db } from '../services/store';
import { Settings, Plus, FileUp, ArrowRight, UserRound } from 'lucide-react';
import { Project, ProductionType, Scene, ProductionElement, ElementCategory } from '../types';
import { localISODate } from '../lib/date';
import { formatEighths, sceneEighths, stripTone, TONE_CLASSES, parseDay } from '../lib/strips';
import { ProjectCard } from '../components/ProjectCard';
import { Button } from '../components/Button';
import { CreateProjectModal } from '../components/CreateProjectModal';
import { SettingsModal } from '../components/SettingsModal';
import { ConfirmationModal } from '../components/ConfirmationModal';
import { useTranslation } from '../services/i18n';
import { useAnalysis } from '../contexts/AnalysisContext';

export const Dashboard: React.FC = () => {
  const navigate = useNavigate();
  const [projects, setProjects] = useState<Project[]>([]);
  const [scenesBy, setScenesBy] = useState<Record<string, Scene[]>>({});
  const [elementsBy, setElementsBy] = useState<Record<string, ProductionElement[]>>({});
  const [loading, setLoading] = useState(true);
  const [showNewModal, setShowNewModal] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [projectToDelete, setProjectToDelete] = useState<Project | null>(null);
  const { t } = useTranslation();
  const analysis = useAnalysis();

  useEffect(() => {
    loadProjects();
  }, []);

  const loadProjects = async () => {
    const data = await db.getProjects();
    const [sc, els] = await Promise.all([
      Promise.all(data.map(p => db.getProjectScenes(p.id))),
      Promise.all(data.map(p => db.getElements(p.id))),
    ]);
    setScenesBy(Object.fromEntries(data.map((p, i) => [p.id, sc[i]])));
    setElementsBy(Object.fromEntries(data.map((p, i) => [p.id, els[i]])));
    setProjects(data);
    setLoading(false);
  };

  const handleCreate = async (name: string, type: ProductionType) => {
    const project = await db.createProject(name, type);
    // A script analysed before any project existed belongs to the first project created afterwards.
    if (analysis.importState === 'done' && analysis.previewData && !analysis.projectId) {
      try {
        await analysis.saveResultsToDb(analysis.previewData, project.id, analysis.selectedFile?.name || 'Sceneggiatura Salvata',
          { summary: analysis.summary, modelUsed: analysis.modelUsed });
        localStorage.setItem('currentProjectId', project.id);
      } catch (err) {
        await db.deleteProject(project.id);
        setShowNewModal(false);
        alert(err instanceof Error ? err.message : 'Salvataggio non riuscito. Riprova.');
        return;
      }
    }
    setShowNewModal(false);
    loadProjects();
  };

  const handleDeleteRequest = (id: string) => {
    const project = projects.find(p => p.id === id);
    if (project) {
      setProjectToDelete(project);
    }
  };

  const confirmDelete = async () => {
    if (projectToDelete) {
      console.log(`delete confirmed for project ${projectToDelete.id}`);
      await db.deleteProject(projectToDelete.id);
      setProjectToDelete(null);
      loadProjects();
    }
  };

  const openProject = (id: string, path?: string) => {
    localStorage.setItem('currentProjectId', id);
    // A project without scenes starts from the script import.
    navigate(path ?? ((scenesBy[id]?.length ?? 0) > 0 ? '/stripboard' : '/script'));
  };

  // Nearest upcoming shooting day across all projects.
  const today = localISODate();
  const next = projects
    .flatMap(p => [...new Set((scenesBy[p.id] || []).map(s => s.shootDay).filter((d): d is string => !!d && d >= today))].map(day => ({ p, day })))
    .sort((a, b) => a.day.localeCompare(b.day))[0];
  const nextScenes = next ? (scenesBy[next.p.id] || []).filter(s => s.shootDay === next.day) : [];
  const nextCast = next ? [...new Set(nextScenes.flatMap(s => s.elementIds))]
    .map(id => (elementsBy[next.p.id] || []).find(e => e.id === id))
    .filter((e): e is ProductionElement => !!e && e.category === ElementCategory.Cast)
    .map(e => e.name) : [];
  const daysAway = next ? Math.round((parseDay(next.day).getTime() - parseDay(today).getTime()) / 86_400_000) : 0;

  return (
    <div className="space-y-6 pb-24">
      <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="flex flex-col gap-1">
            <span className="text-sm text-gray-500 dark:text-gray-400">{t('welcome_back')}</span>
            <h1 className="text-3xl font-extrabold tracking-tight text-gray-900 dark:text-white">I tuoi progetti</h1>
        </div>
        <div className="flex gap-2">
            <button
                type="button"
                onClick={() => setShowSettings(!showSettings)}
                className="md:hidden w-11 h-11 shrink-0 flex items-center justify-center rounded-lg border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-900 text-gray-700 dark:text-gray-300"
                aria-label={t('settings')}
            >
                <Settings size={20} />
            </button>
            <button
                type="button"
                onClick={() => navigate('/account')}
                className="md:hidden w-11 h-11 shrink-0 flex items-center justify-center rounded-lg border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-900 text-gray-700 dark:text-gray-300"
                aria-label="Account"
            >
                <UserRound size={20} />
            </button>
            <button
                type="button"
                onClick={() => navigate('/script')}
                className="hidden sm:flex items-center gap-2 h-11 px-4 rounded-lg border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-900 text-sm font-semibold text-gray-900 dark:text-white hover:bg-gray-50 dark:hover:bg-gray-800"
            >
                <FileUp size={18} aria-hidden="true" /> Importa sceneggiatura
            </button>
            <button
                type="button"
                onClick={() => setShowNewModal(true)}
                className="flex-1 sm:flex-none flex items-center justify-center gap-2 h-11 px-4 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold"
            >
                <Plus size={18} aria-hidden="true" /> Nuovo progetto
            </button>
        </div>
      </header>

      {next && (
        <section aria-label="Prossima giornata di ripresa" className="flex flex-col sm:flex-row rounded-xl overflow-hidden border border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900">
          <div className="sm:w-44 shrink-0 bg-gray-900 dark:bg-gray-100 text-white dark:text-gray-900 px-5 py-4 flex sm:flex-col justify-between sm:justify-center gap-1">
            <span className="text-xs font-bold tracking-widest uppercase opacity-80">{daysAway === 0 ? 'Oggi' : daysAway === 1 ? 'Domani' : `Tra ${daysAway} giorni`}</span>
            <span className="text-xl font-extrabold capitalize">{parseDay(next.day).toLocaleDateString('it-IT', { weekday: 'short', day: 'numeric', month: 'short' })}</span>
          </div>
          <div className="flex-1 min-w-0 flex flex-col gap-2.5 px-5 py-4">
            <div className="flex items-baseline justify-between gap-3">
              <span className="font-extrabold text-gray-900 dark:text-white truncate">
                {next.p.name}{nextScenes[0]?.locationName ? ` · ${[...new Set(nextScenes.map(s => s.locationName))].join(', ')}` : ''}
              </span>
              <button type="button" onClick={() => openProject(next.p.id, '/odg')} className="flex items-center gap-1 text-sm font-semibold text-blue-700 dark:text-blue-400 shrink-0">
                Apri ODG <ArrowRight size={14} aria-hidden="true" />
              </button>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {nextScenes.map(s => (
                <span key={s.id} className={`inline-flex items-center h-7 px-2 rounded-md border font-mono text-xs font-bold ${TONE_CLASSES[stripTone(s.intExt, s.dayNight)]}`}>
                  Sc. {s.sceneNumber} · {formatEighths(sceneEighths(s))}
                </span>
              ))}
            </div>
            <span className="text-sm text-gray-600 dark:text-gray-400">
              {formatEighths(nextScenes.reduce((n, s) => n + sceneEighths(s), 0))} pagine{nextCast.length ? ` · Cast: ${nextCast.join(', ')}` : ''}
            </span>
          </div>
        </section>
      )}

      {loading ? (
        <div className="animate-pulse space-y-4">
            <div className="h-40 bg-gray-200 dark:bg-gray-800 rounded-xl"></div>
            <div className="h-40 bg-gray-200 dark:bg-gray-800 rounded-xl"></div>
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {projects.map((p) => (
                <ProjectCard 
                    key={p.id} 
                    project={p}
                    scenes={scenesBy[p.id] || []}
                    onOpen={id => openProject(id)}
                    onDelete={handleDeleteRequest} 
                />
            ))}
            
            {projects.length === 0 && (
                <div className="sm:col-span-2 xl:col-span-3 py-16 px-6 flex flex-col items-center gap-4 text-center border border-dashed border-gray-300 dark:border-gray-700 rounded-xl">
                    <p className="text-gray-600 dark:text-gray-400">{t('no_projects')}</p>
                    <button type="button" onClick={() => setShowNewModal(true)} className="flex items-center gap-2 h-11 px-4 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold">
                        <Plus size={18} aria-hidden="true" /> Crea il primo progetto
                    </button>
                </div>
            )}
        </div>
      )}

      {showNewModal && (
        <CreateProjectModal 
            onClose={() => setShowNewModal(false)}
            onCreate={handleCreate}
        />
      )}

      {showSettings && <SettingsModal onClose={() => setShowSettings(false)} />}

      <ConfirmationModal
        isOpen={!!projectToDelete}
        title="Attenzione"
        message={`Stai per cancellare definitivamente il progetto "${projectToDelete?.name}". Vuoi continuare?`}
        onConfirm={confirmDelete}
        onCancel={() => setProjectToDelete(null)}
      />
    </div>
  );
};
