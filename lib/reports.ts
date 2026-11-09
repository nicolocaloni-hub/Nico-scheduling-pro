import { sceneEighths, formatEighths } from './strips.ts';

export interface ReportScene {
  sceneNumber: string; intExt: string; dayNight: string; setName: string; locationName: string;
  synopsis?: string; pageCountInEighths?: string; pages?: number; shootDay?: string; elementIds: string[];
}

export interface LocationRow {
  location: string;
  sets: string[];
  scenes: string[];
  eighths: number;
  days: string[];
  unscheduled: number;
  /** Scheduled on more than one day: worth checking whether the shoot can be grouped. */
  split: boolean;
}

const byNumber = (a: string, b: string) => a.localeCompare(b, 'it', { numeric: true });

export const locationReport = (scenes: ReportScene[]): LocationRow[] => {
  const map = new Map<string, ReportScene[]>();
  for (const s of scenes) {
    const key = (s.locationName || s.setName || 'Senza location').trim();
    map.set(key, [...(map.get(key) || []), s]);
  }
  return [...map.entries()].map(([location, list]) => {
    const days = [...new Set(list.map(s => s.shootDay).filter((d): d is string => !!d))].sort();
    return {
      location,
      sets: [...new Set(list.map(s => s.setName).filter(Boolean))].sort(),
      scenes: list.map(s => s.sceneNumber).sort(byNumber),
      eighths: list.reduce((n, s) => n + sceneEighths(s), 0),
      days,
      unscheduled: list.filter(s => !s.shootDay).length,
      split: days.length > 1,
    };
  }).sort((a, b) => b.eighths - a.eighths || a.location.localeCompare(b.location));
};

const csv = (rows: (string | number)[][]) =>
  '﻿' + rows.map(r => r.map(v => {
    const s = String(v);
    return /[";\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  }).join(';')).join('\r\n');

export const locationReportCsv = (rows: LocationRow[]) => csv([
  ['Location', 'Set', 'Scene', 'Pagine', 'Giornate', 'Da pianificare'],
  ...rows.map(r => [r.location, r.sets.join(', '), r.scenes.join(', '), formatEighths(r.eighths), r.days.join(', '), r.unscheduled]),
]);

/** Shooting schedule as rows: one per scene, in shooting order, with a day column. Excel-friendly CSV. */
export const scheduleCsv = (
  days: { day: string; label: string; scenes: ReportScene[] }[],
  unscheduled: ReportScene[],
  castOf: (s: ReportScene) => string,
) => csv([
  ['Giornata', 'Data', 'Scena', 'I/E', 'Set', 'Location', 'G/N', 'Pagine', 'Cast', 'Sinossi'],
  ...days.flatMap(d => d.scenes.map(s => [d.label, d.day, s.sceneNumber, s.intExt, s.setName, s.locationName, s.dayNight, formatEighths(sceneEighths(s)), castOf(s), s.synopsis || ''])),
  ...unscheduled.map(s => ['Da pianificare', '', s.sceneNumber, s.intExt, s.setName, s.locationName, s.dayNight, formatEighths(sceneEighths(s)), castOf(s), s.synopsis || '']),
]);

/** Triggers a browser download of a text file. */
export const downloadText = (text: string, fileName: string, type = 'text/csv;charset=utf-8') => {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = document.createElement('a');
  a.href = url; a.download = fileName; a.click();
  URL.revokeObjectURL(url);
};
