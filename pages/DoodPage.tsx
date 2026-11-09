import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { Download, Printer, TriangleAlert } from 'lucide-react';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { db } from '../services/store';
import { ElementCategory, Project, ProductionElement, Scene, Stripboard } from '../types';
import { buildDood, doodToCsv, DoodCode } from '../lib/dood';
import { collectShootDays, parseDay } from '../lib/strips';

const CODE_CLASS: Record<DoodCode, string> = {
  SW: 'bg-blue-600 text-white',
  SWF: 'bg-blue-600 text-white',
  WF: 'bg-blue-600 text-white',
  W: 'bg-blue-100 text-blue-900 dark:bg-blue-900/50 dark:text-blue-100',
  H: 'bg-gray-200 text-gray-700 dark:bg-gray-800 dark:text-gray-300',
  '': '',
};

const LEGEND: [DoodCode, string][] = [
  ['SW', 'Inizio lavoro'], ['W', 'Lavoro'], ['WF', 'Fine lavoro'], ['SWF', 'Inizio e fine nello stesso giorno'], ['H', 'Attesa (pagata)'],
];

const dayHead = (d: string) => parseDay(d).toLocaleDateString('it-IT', { weekday: 'short', day: 'numeric', month: 'short' });

export const DoodPage: React.FC = () => {
  const navigate = useNavigate();
  const [project, setProject] = useState<Project | null>(null);
  const [board, setBoard] = useState<Stripboard | undefined>();
  const [scenes, setScenes] = useState<Scene[]>([]);
  const [cast, setCast] = useState<ProductionElement[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const pid = localStorage.getItem('currentProjectId');
    if (!pid) { navigate('/projects'); return; }
    Promise.all([db.getProjects(), db.getStripboards(pid), db.getProjectScenes(pid), db.getElements(pid)]).then(([projects, boards, sc, els]) => {
      setProject(projects.find(p => p.id === pid) || null);
      setBoard(boards[0]);
      setScenes(sc);
      setCast(els.filter(e => e.category === ElementCategory.Cast).sort((a, b) => (a.castId ?? 999) - (b.castId ?? 999) || a.name.localeCompare(b.name)));
      setLoading(false);
    });
  }, [navigate]);

  const days = useMemo(() => collectShootDays(board, project, scenes), [board, project, scenes]);
  const rows = useMemo(() => buildDood(days, cast, scenes), [days, cast, scenes]);
  const conflictCount = rows.reduce((n, r) => n + r.conflicts.length, 0);

  const exportCsv = () => {
    const csv = doodToCsv(days, rows, (d, i) => `G${i + 1} ${d}`);
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    const a = document.createElement('a');
    a.href = url; a.download = `${project?.name || 'progetto'}_DOOD.csv`; a.click();
    URL.revokeObjectURL(url);
  };

  const exportPdf = () => {
    const doc = new jsPDF({ orientation: 'landscape' });
    doc.setFontSize(14);
    doc.text(`${project?.name || ''} – Day Out of Days`, 14, 14);
    autoTable(doc, {
      startY: 20,
      head: [['N.', 'Cast', ...days.map((d, i) => `G${i + 1}\n${dayHead(d)}`), 'Lav.', 'Att.', 'Tot.']],
      body: rows.map((r, i) => [r.member.castId ?? i + 1, r.member.name, ...days.map(d => r.cells[d]), r.work, r.hold, r.work + r.hold]),
      styles: { fontSize: 8, halign: 'center', cellPadding: 1.5 },
      columnStyles: { 1: { halign: 'left' } },
      didParseCell: data => {
        if (data.section !== 'body') return;
        const v = String(data.cell.raw ?? '');
        if (v === 'SW' || v === 'WF' || v === 'SWF') data.cell.styles.fillColor = [201, 216, 255];
        if (v === 'W') data.cell.styles.fillColor = [228, 234, 255];
        if (v === 'H') data.cell.styles.fillColor = [228, 226, 219];
      },
    });
    doc.save(`${project?.name || 'progetto'}_DOOD.pdf`);
  };

  const btn = 'flex items-center gap-2 h-10 px-3.5 rounded-lg border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-900 text-sm font-semibold hover:bg-gray-50 dark:hover:bg-gray-800 disabled:opacity-40';

  if (loading) return <div className="h-40 rounded-xl bg-gray-200 dark:bg-gray-800 animate-pulse" />;

  return (
    <div className="flex flex-col gap-5">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex flex-col gap-1">
          <span className="text-xs font-semibold text-gray-500 dark:text-gray-400 uppercase tracking-widest">{project?.name}</span>
          <h1 className="text-3xl font-extrabold tracking-tight">Day Out of Days</h1>
          <p className="text-sm text-gray-600 dark:text-gray-400">Presenze del cast calcolate dal piano di lavorazione.</p>
        </div>
        <div className="flex gap-2">
          <button type="button" className={btn} onClick={exportCsv} disabled={!rows.length || !days.length}><Download size={16} aria-hidden="true" /> Excel (CSV)</button>
          <button type="button" className={btn} onClick={exportPdf} disabled={!rows.length || !days.length}><Printer size={16} aria-hidden="true" /> PDF</button>
        </div>
      </header>

      {conflictCount > 0 && (
        <div role="alert" className="flex gap-3 rounded-lg border border-orange-300 bg-orange-50 dark:bg-orange-950/40 dark:border-orange-800 px-4 py-3 text-sm text-orange-950 dark:text-orange-100">
          <TriangleAlert size={18} className="shrink-0 mt-0.5" aria-hidden="true" />
          <span>{conflictCount === 1 ? 'Un attore è' : `${conflictCount} presenze sono`} in scena in un giorno segnato come non disponibile (cella bordata in arancione). Modifica le disponibilità in <Link to="/characters" className="underline font-semibold">Cast</Link> o sposta le scene.</span>
        </div>
      )}

      {!days.length || !cast.length ? (
        <div className="rounded-xl border border-dashed border-gray-300 dark:border-gray-700 py-16 text-center text-sm text-gray-600 dark:text-gray-400">
          {!cast.length ? 'Nessun attore nel progetto: importa una sceneggiatura o aggiungi il cast.' : 'Nessuna giornata di ripresa: aggiungile nel piano di lavorazione.'}
        </div>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900">
          <table className="min-w-full text-sm border-collapse">
            <thead>
              <tr className="bg-gray-100 dark:bg-gray-800 text-[11px] uppercase tracking-wider text-gray-600 dark:text-gray-300">
                <th scope="col" className="sticky left-0 z-10 bg-gray-100 dark:bg-gray-800 text-left px-3 py-2 min-w-[180px]">Cast</th>
                {days.map((d, i) => (
                  <th scope="col" key={d} className="px-2 py-2 font-bold whitespace-nowrap text-center"><span className="block">G{i + 1}</span><span className="block font-medium normal-case tracking-normal">{dayHead(d)}</span></th>
                ))}
                <th scope="col" className="px-3 py-2 text-center">Lav.</th>
                <th scope="col" className="px-3 py-2 text-center">Att.</th>
                <th scope="col" className="px-3 py-2 text-center">Tot.</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r, i) => {
                const off = new Set(r.member.unavailableDays || []);
                return (
                  <tr key={r.member.id} className="border-t border-gray-200 dark:border-gray-800">
                    <th scope="row" className="sticky left-0 z-10 bg-white dark:bg-gray-900 text-left px-3 py-2 font-semibold whitespace-nowrap">
                      <span className="font-mono text-gray-500 dark:text-gray-400 mr-2">{r.member.castId ?? i + 1}</span>{r.member.name}
                    </th>
                    {days.map(d => {
                      const code = r.cells[d];
                      const conflict = r.conflicts.includes(d);
                      const title = [r.scenesByDay[d] ? `Scene ${r.scenesByDay[d].join(', ')}` : '', off.has(d) ? 'non disponibile' : ''].filter(Boolean).join(' · ');
                      return (
                        <td key={d} className="p-1 text-center" title={title || undefined}>
                          <span className={`inline-flex items-center justify-center min-w-[42px] h-8 rounded font-mono text-xs font-bold ${CODE_CLASS[code]} ${conflict ? 'ring-2 ring-orange-500' : ''} ${!code && off.has(d) ? 'text-gray-400 line-through' : ''}`}>
                            {code || (off.has(d) ? 'N.D.' : '')}
                          </span>
                        </td>
                      );
                    })}
                    <td className="px-3 text-center font-mono font-bold">{r.work}</td>
                    <td className="px-3 text-center font-mono">{r.hold}</td>
                    <td className="px-3 text-center font-mono font-bold">{r.work + r.hold}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      <ul className="flex flex-wrap gap-x-5 gap-y-2 text-xs text-gray-700 dark:text-gray-300" aria-label="Legenda codici">
        {LEGEND.map(([code, label]) => (
          <li key={code} className="flex items-center gap-2"><span className={`inline-flex items-center justify-center min-w-[36px] h-6 rounded font-mono font-bold ${CODE_CLASS[code]}`}>{code}</span>{label}</li>
        ))}
        <li className="flex items-center gap-2"><span className="inline-flex items-center justify-center min-w-[36px] h-6 rounded font-mono font-bold text-gray-400 line-through">N.D.</span>Non disponibile</li>
      </ul>
    </div>
  );
};
