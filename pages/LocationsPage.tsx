import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Download, MapPin } from 'lucide-react';
import { db } from '../services/store';
import { Project, Scene } from '../types';
import { locationReport, locationReportCsv, downloadText } from '../lib/reports';
import { formatEighths, parseDay } from '../lib/strips';

const shortDay = (d: string) => parseDay(d).toLocaleDateString('it-IT', { weekday: 'short', day: 'numeric', month: 'short' });

export const LocationsPage: React.FC = () => {
  const navigate = useNavigate();
  const [scenes, setScenes] = useState<Scene[]>([]);
  const [project, setProject] = useState<Project | null>(null);

  useEffect(() => {
    const pid = localStorage.getItem('currentProjectId');
    if (!pid) { navigate('/projects'); return; }
    Promise.all([db.getProjectScenes(pid), db.getProjects()]).then(([sc, projects]) => {
      setScenes(sc);
      setProject(projects.find(p => p.id === pid) || null);
    });
  }, [navigate]);

  // Locations come from the scenes themselves (location, then set name).
  const rows = useMemo(() => locationReport(scenes), [scenes]);
  const splitCount = rows.filter(r => r.split).length;

  return (
    <div className="flex flex-col gap-5">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex flex-col gap-1">
          <span className="text-xs font-semibold text-gray-500 dark:text-gray-400 uppercase tracking-widest">{project?.name}</span>
          <h1 className="text-3xl font-extrabold tracking-tight">Location <span className="text-gray-500 dark:text-gray-400 font-mono text-2xl">{rows.length}</span></h1>
          <p className="text-sm text-gray-600 dark:text-gray-400">Scene, pagine e giornate per luogo di ripresa.</p>
        </div>
        <button type="button" disabled={!rows.length}
          onClick={() => downloadText(locationReportCsv(rows), `${project?.name || 'progetto'}_location.csv`)}
          className="flex items-center gap-2 h-10 px-3.5 rounded-lg border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-900 text-sm font-semibold hover:bg-gray-50 dark:hover:bg-gray-800 disabled:opacity-40">
          <Download size={16} aria-hidden="true" /> Excel (CSV)
        </button>
      </header>

      {splitCount > 0 && (
        <p className="rounded-lg border border-blue-200 dark:border-blue-900 bg-blue-50 dark:bg-blue-950/40 px-4 py-3 text-sm text-blue-950 dark:text-blue-100">
          {splitCount === 1 ? 'Una location è' : `${splitCount} location sono`} distribuite su più giornate: valuta se accorpare le scene per ridurre gli spostamenti.
        </p>
      )}

      {rows.length === 0 ? (
        <div className="rounded-xl border border-dashed border-gray-300 dark:border-gray-700 py-16 text-center text-sm text-gray-600 dark:text-gray-400">Nessuna scena: importa una sceneggiatura.</div>
      ) : (
        <ul className="grid gap-3 lg:grid-cols-2">
          {rows.map(r => (
            <li key={r.location} className="rounded-xl border border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900 p-4 flex flex-col gap-2">
              <div className="flex items-start justify-between gap-3">
                <h2 className="font-extrabold text-lg flex items-center gap-2"><MapPin size={18} className="text-gray-500 shrink-0" aria-hidden="true" />{r.location}</h2>
                <span className="font-mono text-sm font-bold whitespace-nowrap">{formatEighths(r.eighths)} pag.</span>
              </div>
              {r.sets.length > 0 && <p className="text-sm text-gray-700 dark:text-gray-300">Set: {r.sets.join(' · ')}</p>}
              <p className="text-sm text-gray-700 dark:text-gray-300 font-mono">Scene {r.scenes.join(', ')}</p>
              <div className="flex flex-wrap gap-1.5 pt-1">
                {r.days.map(d => (
                  <span key={d} className="px-2 py-1 rounded-md bg-gray-900 text-white dark:bg-gray-100 dark:text-gray-900 text-xs font-semibold capitalize">{shortDay(d)}</span>
                ))}
                {r.unscheduled > 0 && (
                  <span className="px-2 py-1 rounded-md border border-dashed border-gray-400 text-xs font-semibold text-gray-700 dark:text-gray-300">{r.unscheduled} da pianificare</span>
                )}
              </div>
              {r.split && <p className="text-xs font-semibold text-blue-800 dark:text-blue-300">Su {r.days.length} giornate diverse</p>}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
};
