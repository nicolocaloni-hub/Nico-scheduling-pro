
import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { db } from '../services/store';
import { Settings, Plus } from 'lucide-react';
import { Project, ProductionType } from '../types';
import { ProjectCard } from '../components/ProjectCard';
import { Button } from '../components/Button';
import { CreateProjectModal } from '../components/CreateProjectModal';
import { SettingsModal } from '../components/SettingsModal';
import { ConfirmationModal } from '../components/ConfirmationModal';
import { useTranslation } from '../services/i18n';

export const Dashboard: React.FC = () => {
  const navigate = useNavigate();
  const [projects, setProjects] = useState<Project[]>([]);
  const [loading, setLoading] = useState(true);
  const [showNewModal, setShowNewModal] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [projectToDelete, setProjectToDelete] = useState<Project | null>(null);
  const { t } = useTranslation();

  useEffect(() => {
    loadProjects();
  }, []);

  const loadProjects = async () => {
    const data = await db.getProjects();
    setProjects(data);
    setLoading(false);
  };

  const handleCreate = async (name: string, type: ProductionType) => {
    await db.createProject(name, type);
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

  const openProject = (id: string) => {
    localStorage.setItem('currentProjectId', id);
    navigate('/stripboard');
  };

  return (
    <div className="space-y-6 pb-24">
      {/* Header Centrato con Settings a Sinistra e Nuovo a Destra */}
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex flex-col gap-1">
            <span className="text-sm text-gray-500 dark:text-gray-400">{t('welcome_back')}</span>
            <h1 className="text-3xl font-extrabold tracking-tight text-gray-900 dark:text-white">I tuoi progetti</h1>
        </div>
        <div className="flex gap-2">
            <button
                type="button"
                onClick={() => setShowSettings(!showSettings)}
                className="md:hidden w-11 h-11 flex items-center justify-center rounded-lg border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-900 text-gray-700 dark:text-gray-300"
                aria-label={t('settings')}
            >
                <Settings size={20} />
            </button>
            <button
                type="button"
                onClick={() => setShowNewModal(true)}
                className="flex items-center gap-2 h-11 px-4 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold"
            >
                <Plus size={18} aria-hidden="true" /> Nuovo progetto
            </button>
        </div>
      </header>

      {loading ? (
        <div className="animate-pulse space-y-4">
            <div className="h-40 bg-gray-200 dark:bg-gray-800 rounded-3xl"></div>
            <div className="h-40 bg-gray-200 dark:bg-gray-800 rounded-3xl"></div>
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {projects.map((p) => (
                <ProjectCard 
                    key={p.id} 
                    project={p} 
                    onOpen={openProject} 
                    onDelete={handleDeleteRequest} 
                />
            ))}
            
            {projects.length === 0 && (
                <div className="sm:col-span-2 xl:col-span-3 py-20 text-center text-gray-500 dark:text-gray-400 border border-dashed border-gray-300 dark:border-gray-700 rounded-xl">
                    <p>{t('no_projects')}</p>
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
