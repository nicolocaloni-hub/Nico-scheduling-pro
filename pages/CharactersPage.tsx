import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { db } from '../services/store';
import { ProductionElement, ElementCategory, Project, Scene, Stripboard } from '../types';
import { buildDood } from '../lib/dood';
import { collectShootDays, parseDay } from '../lib/strips';

const isCast = (e: ProductionElement) => e.category === ElementCategory.Cast || (e.category as string) === 'character'; // AI may return 'character'

export const CharactersPage: React.FC = () => {
  const navigate = useNavigate();
  const [pid, setPid] = useState<string | null>(null);
  const [elements, setElements] = useState<ProductionElement[]>([]);
  const [scenes, setScenes] = useState<Scene[]>([]);
  const [project, setProject] = useState<Project | null>(null);
  const [board, setBoard] = useState<Stripboard | undefined>();
  const [saveError, setSaveError] = useState('');

  useEffect(() => {
    const id = localStorage.getItem('currentProjectId');
    if (!id) { navigate('/projects'); return; }
    setPid(id);
    Promise.all([db.getElements(id), db.getProjectScenes(id), db.getProjects(), db.getStripboards(id)]).then(([els, sc, projects, boards]) => {
      setElements(els);
      setScenes(sc);
      setProject(projects.find(p => p.id === id) || null);
      setBoard(boards[0]);
    });
  }, [navigate]);

  const cast = useMemo(
    () => elements.filter(isCast).sort((a, b) => (a.castId ?? 999) - (b.castId ?? 999) || a.name.localeCompare(b.name)),
    [elements],
  );
  const days = useMemo(() => collectShootDays(board, project, scenes), [board, project, scenes]);
  const dood = useMemo(() => new Map(buildDood(days, cast, scenes).map(r => [r.member.id, r])), [days, cast, scenes]);

  const toggleDay = async (member: ProductionElement, day: string) => {
    if (!pid) return;
    const off = new Set(member.unavailableDays || []);
    if (off.has(day)) off.delete(day); else off.add(day);
    const next = elements.map(e => (e.id === member.id ? { ...e, unavailableDays: Array.from(off).sort() } : e));
    setElements(next);
    try {
      await db.saveElements(pid, next);
      setSaveError('');
    } catch {
      setSaveError('Disponibilità non salvata: riprova.');
    }
  };

  return (
    <div className="flex flex-col gap-5">
      <header className="flex flex-col gap-1">
        <span className="text-xs font-semibold text-gray-500 dark:text-gray-400 uppercase tracking-widest">{project?.name}</span>
        <h1 className="text-3xl font-extrabold tracking-tight">Cast <span className="text-gray-500 dark:text-gray-400 font-mono text-2xl">{cast.length}</span></h1>
        <p className="text-sm text-gray-600 dark:text-gray-400">
          {days.length ? 'Tocca una giornata per segnarla come non disponibile: i conflitti compaiono nel piano e nel Day Out of Days.' : 'Aggiungi le giornate di ripresa nel piano per gestire le disponibilità.'}
        </p>
      </header>

      {saveError && <p role="alert" className="text-sm text-red-700 dark:text-red-400">{saveError}</p>}

      {cast.length === 0 ? (
        <div className="rounded-xl border border-dashed border-gray-300 dark:border-gray-700 py-16 text-center text-sm text-gray-600 dark:text-gray-400">Nessun personaggio: importa una sceneggiatura.</div>
      ) : (
        <ul className="grid gap-3 lg:grid-cols-2">
          {cast.map((m, i) => {
            const row = dood.get(m.id);
            const sceneCount = scenes.filter(s => s.elementIds.includes(m.id)).length;
            const off = new Set(m.unavailableDays || []);
            return (
              <li key={m.id} className="rounded-xl border border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900 p-4 flex flex-col gap-3">
                <div className="flex items-baseline justify-between gap-3">
                  <h2 className="font-extrabold text-lg"><span className="font-mono text-gray-500 dark:text-gray-400 mr-2">{m.castId ?? i + 1}</span>{m.name}</h2>
                  <span className="text-xs text-gray-600 dark:text-gray-400 font-mono">{sceneCount} scene · {row?.work ?? 0} gg lavoro · {row?.hold ?? 0} attesa</span>
                </div>
                {row && row.conflicts.length > 0 && (
                  <p className="text-xs font-semibold text-orange-800 dark:text-orange-300">
                    In scena in {row.conflicts.length === 1 ? 'un giorno' : `${row.conflicts.length} giorni`} non disponibili.
                  </p>
                )}
                {days.length > 0 && (
                  <div className="flex flex-wrap gap-1.5" role="group" aria-label={`Disponibilità di ${m.name}`}>
                    {days.map((d, di) => {
                      const unavailable = off.has(d);
                      const works = !!row?.scenesByDay[d];
                      const conflict = unavailable && works;
                      return (
                        <button
                          key={d}
                          type="button"
                          aria-pressed={unavailable}
                          aria-label={`G${di + 1}, ${parseDay(d).toLocaleDateString('it-IT', { weekday: 'long', day: 'numeric', month: 'long' })}: ${unavailable ? 'non disponibile' : 'disponibile'}${works ? ', in scena' : ''}`}
                          onClick={() => toggleDay(m, d)}
                          className={`min-h-11 px-2.5 rounded-lg border text-xs font-semibold flex flex-col items-center justify-center leading-tight ${
                            conflict ? 'border-orange-500 bg-orange-50 text-orange-900 dark:bg-orange-950/40 dark:text-orange-100'
                            : unavailable ? 'border-gray-300 bg-gray-100 text-gray-500 line-through dark:bg-gray-800 dark:border-gray-700'
                            : works ? 'border-blue-300 bg-blue-50 text-blue-900 dark:bg-blue-950/40 dark:text-blue-100 dark:border-blue-800'
                            : 'border-gray-300 bg-white text-gray-700 dark:bg-gray-900 dark:border-gray-700 dark:text-gray-300'
                          }`}
                        >
                          <span className="font-mono">G{di + 1}</span>
                          <span className="font-normal">{parseDay(d).toLocaleDateString('it-IT', { day: 'numeric', month: 'short' })}</span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
      {days.length > 0 && cast.length > 0 && (
        <ul className="flex flex-wrap gap-x-5 gap-y-1 text-xs text-gray-700 dark:text-gray-300" aria-label="Legenda">
          <li className="flex items-center gap-2"><span className="w-4 h-4 rounded border border-blue-300 bg-blue-50" aria-hidden="true" />In scena</li>
          <li className="flex items-center gap-2"><span className="w-4 h-4 rounded border border-gray-300 bg-gray-100" aria-hidden="true" />Non disponibile</li>
          <li className="flex items-center gap-2"><span className="w-4 h-4 rounded border border-orange-500 bg-orange-50" aria-hidden="true" />Conflitto</li>
        </ul>
      )}
    </div>
  );
};
