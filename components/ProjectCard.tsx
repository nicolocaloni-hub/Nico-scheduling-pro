import React from 'react';
import { Clapperboard, Trash2, FileUp } from 'lucide-react';
import { Project, ProductionType, Scene } from '../types';
import { useTranslation } from '../services/i18n';
import { useLongPress } from '../hooks/useLongPress';
import { formatEighths, sceneEighths, stripTone, TONE_CLASSES } from '../lib/strips';

interface ProjectCardProps {
  project: Project;
  scenes: Scene[];
  onOpen: (id: string) => void;
  onDelete: (id: string) => void;
}

const byNumber = (a: Scene, b: Scene) => a.sceneNumber.localeCompare(b.sceneNumber, 'it', { numeric: true });

const status = (total: number, planned: number) =>
  total === 0 ? { label: 'Da importare', cls: 'bg-gray-100 text-gray-700 dark:bg-gray-800 dark:text-gray-300' }
  : planned === total ? { label: 'Pianificato', cls: 'bg-green-100 text-green-900 dark:bg-green-950/60 dark:text-green-200' }
  : planned > 0 ? { label: 'In pianificazione', cls: 'bg-blue-100 text-blue-900 dark:bg-blue-950/60 dark:text-blue-200' }
  : { label: 'Spoglio pronto', cls: 'bg-amber-100 text-amber-900 dark:bg-amber-950/60 dark:text-amber-200' };

export const ProjectCard: React.FC<ProjectCardProps> = ({ project, scenes, onOpen, onDelete }) => {
  const { t } = useTranslation();

  const handleDelete = () => onDelete(project.id);

  const handlers = useLongPress({
    onLongPress: handleDelete,
    onClick: () => onOpen(project.id),
    threshold: 1500
  });

  const sorted = [...scenes].sort(byNumber);
  const planned = scenes.filter(s => s.shootDay).length;
  const days = new Set(scenes.map(s => s.shootDay).filter(Boolean)).size || project.shootDays?.length || 0;
  const eighths = scenes.reduce((n, s) => n + sceneEighths(s), 0);
  const st = status(scenes.length, planned);

  return (
    <div
        {...handlers}
        role="button"
        tabIndex={0}
        onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onOpen(project.id); } }}
        aria-label={`Apri ${project.name}`}
        className="bg-white dark:bg-gray-900 p-5 rounded-xl border border-gray-200 dark:border-gray-800 hover:border-gray-400 dark:hover:border-gray-600 cursor-pointer transition-colors select-none flex flex-col gap-4 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
    >
        <div className="flex justify-between items-center gap-3">
            <span className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-widest text-gray-600 dark:text-gray-400 min-w-0">
              <Clapperboard size={14} aria-hidden="true" className="shrink-0" />
              <span className="truncate">{project.type === ProductionType.Feature ? 'Lungometraggio' : project.type}</span>
            </span>
            <span className={`text-xs font-bold px-2 py-1 rounded-full whitespace-nowrap ${st.cls}`}>{st.label}</span>
        </div>

        <div className="flex items-baseline justify-between gap-3">
            <h3 className="text-xl font-extrabold tracking-tight text-gray-900 dark:text-white truncate">{project.name}</h3>
            <span className="font-mono text-xs font-bold text-gray-500 dark:text-gray-400">{project.code}</span>
        </div>

        {sorted.length > 0 ? (
            /* The script at a glance: one segment per scene, in strip colours */
            <div className="flex h-3 gap-[2px] rounded-sm overflow-hidden" role="img" aria-label={`${scenes.length} scene in ordine di sceneggiatura`}>
                {sorted.slice(0, 80).map(s => (
                    <span key={s.id} className={`flex-1 min-w-[3px] border ${TONE_CLASSES[stripTone(s.intExt, s.dayNight)]}`} />
                ))}
            </div>
        ) : (
            <div className="flex items-center gap-2 rounded-lg border border-dashed border-gray-300 dark:border-gray-700 px-3 py-2.5 text-sm text-gray-600 dark:text-gray-400">
                <FileUp size={16} aria-hidden="true" className="shrink-0" /> Importa la sceneggiatura per iniziare
            </div>
        )}

        <div className="flex justify-between items-end">
            <div className="grid grid-cols-3 gap-5">
                <span className="flex flex-col"><span className="font-mono text-lg font-bold text-gray-900 dark:text-white">{scenes.length}</span><span className="text-xs text-gray-500 dark:text-gray-400">{t('scenes')}</span></span>
                <span className="flex flex-col"><span className="font-mono text-lg font-bold text-gray-900 dark:text-white">{formatEighths(eighths)}</span><span className="text-xs text-gray-500 dark:text-gray-400">{t('pages')}</span></span>
                <span className="flex flex-col"><span className="font-mono text-lg font-bold text-gray-900 dark:text-white">{days}</span><span className="text-xs text-gray-500 dark:text-gray-400">giornate</span></span>
            </div>
            <button
                type="button"
                onPointerDown={(e) => e.stopPropagation()}
                onPointerUp={(e) => e.stopPropagation()}
                onKeyDown={(e) => e.stopPropagation()}
                onClick={(e) => {
                    e.stopPropagation();
                    handleDelete();
                }}
                className="w-11 h-11 flex items-center justify-center rounded-lg text-gray-500 hover:text-red-700 hover:bg-red-50 dark:hover:bg-red-900/20 transition-colors"
                title={t('delete_project')}
                aria-label={`${t('delete_project')} ${project.name}`}
            >
                <Trash2 size={18} strokeWidth={1.6} />
            </button>
        </div>

        {scenes.length > 0 && (
            <div className="flex flex-col gap-1.5">
                <div className="h-1.5 rounded bg-gray-100 dark:bg-gray-800 overflow-hidden" aria-hidden="true">
                    <div className="h-full bg-blue-600" style={{ width: `${Math.round((planned / scenes.length) * 100)}%` }} />
                </div>
                <span className="text-xs text-gray-600 dark:text-gray-400">{planned} di {scenes.length} scene pianificate</span>
            </div>
        )}
    </div>
  );
};
