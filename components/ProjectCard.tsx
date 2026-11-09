import React from 'react';
import { Clapperboard, Trash2 } from 'lucide-react';
import { Project, ProductionType } from '../types';
import { useTranslation } from '../services/i18n';
import { useLongPress } from '../hooks/useLongPress';
import { formatEighths } from '../lib/strips';

interface ProjectCardProps {
  project: Project;
  onOpen: (id: string) => void;
  onDelete: (id: string) => void;
}

export const ProjectCard: React.FC<ProjectCardProps> = ({ project, onOpen, onDelete }) => {
  const { t } = useTranslation();

  const handleDelete = () => {
    console.log(`longPress/delete triggered for project ${project.id}`);
    onDelete(project.id);
  };

  const handlers = useLongPress({
    onLongPress: handleDelete,
    onClick: () => onOpen(project.id),
    threshold: 1500
  });

  return (
    <div
        {...handlers}
        className="bg-white dark:bg-gray-900 p-5 rounded-xl border border-gray-200 dark:border-gray-800 hover:border-gray-400 dark:hover:border-gray-600 cursor-pointer transition-colors select-none flex flex-col gap-4"
    >
        <div className="flex justify-between items-center">
            <span className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-widest text-gray-600 dark:text-gray-400">
              <Clapperboard size={14} aria-hidden="true" />
              {project.type === ProductionType.Feature ? 'Lungometraggio' : project.type}
            </span>
            <span className="font-mono text-xs font-bold text-gray-500 dark:text-gray-400">{project.code}</span>
        </div>

        <h3 className="text-xl font-extrabold tracking-tight text-gray-900 dark:text-white">{project.name}</h3>

        <div>
            <div className="flex justify-between items-end">
                <div className="grid grid-cols-3 gap-5">
                    <span className="flex flex-col"><span className="font-mono text-lg font-bold">{project.totalScenes}</span><span className="text-xs text-gray-500 dark:text-gray-400">{t('scenes')}</span></span>
                    <span className="flex flex-col"><span className="font-mono text-lg font-bold">{formatEighths(Math.round(project.totalPages * 8))}</span><span className="text-xs text-gray-500 dark:text-gray-400">{t('pages')}</span></span>
                    <span className="flex flex-col"><span className="font-mono text-lg font-bold">{project.shootDays?.length ?? 0}</span><span className="text-xs text-gray-500 dark:text-gray-400">giornate</span></span>
                </div>
                <button 
                    onPointerDown={(e) => e.stopPropagation()}
                    onPointerUp={(e) => e.stopPropagation()}
                    onClick={(e) => {
                        e.stopPropagation();
                        handleDelete();
                    }}
                    className="w-10 h-10 flex items-center justify-center rounded-lg text-gray-500 hover:text-red-700 hover:bg-red-50 dark:hover:bg-red-900/20 transition-colors"
                    title={t('delete_project')}
                    aria-label={t('delete_project')}
                >
                    <Trash2 size={18} strokeWidth={1.6} />
                </button>
            </div>
        </div>
    </div>
  );
};
