/** Day Out of Days: which cast member works, holds or is off on each shooting day. */

export type DoodCode = 'SW' | 'W' | 'WF' | 'SWF' | 'H' | '';

export interface DoodMember { id: string; name: string; castId?: number; unavailableDays?: string[] }
export interface DoodScene { sceneNumber: string; shootDay?: string; elementIds: string[] }

export interface DoodRow {
  member: DoodMember;
  cells: Record<string, DoodCode>;
  /** Scene numbers per worked day. */
  scenesByDay: Record<string, string[]>;
  /** Days the member works although marked unavailable. */
  conflicts: string[];
  work: number;
  hold: number;
  start?: string;
  finish?: string;
}

export interface DoodConflict { memberId: string; name: string; day: string; scenes: string[] }

/**
 * Standard codes: SW start work, W work, WF work finish, SWF single-day,
 * H hold (paid day between first and last work day), blank before start / after finish.
 */
export const buildDood = (days: string[], members: DoodMember[], scenes: DoodScene[]): DoodRow[] => {
  const sorted = [...days].sort();
  return members.map(member => {
    const scenesByDay: Record<string, string[]> = {};
    for (const s of scenes) {
      if (s.shootDay && s.elementIds.includes(member.id)) (scenesByDay[s.shootDay] ||= []).push(s.sceneNumber);
    }
    const worked = sorted.filter(d => scenesByDay[d]);
    const start = worked[0];
    const finish = worked[worked.length - 1];
    const cells: Record<string, DoodCode> = {};
    let work = 0, hold = 0;
    for (const d of sorted) {
      if (!start || d < start || d > finish!) { cells[d] = ''; continue; }
      if (scenesByDay[d]) {
        work++;
        cells[d] = start === finish ? 'SWF' : d === start ? 'SW' : d === finish ? 'WF' : 'W';
      } else {
        hold++;
        cells[d] = 'H';
      }
    }
    const off = new Set(member.unavailableDays || []);
    const conflicts = worked.filter(d => off.has(d));
    return { member, cells, scenesByDay, conflicts, work, hold, start, finish };
  });
};

export const doodConflicts = (rows: DoodRow[]): DoodConflict[] =>
  rows.flatMap(r => r.conflicts.map(day => ({ memberId: r.member.id, name: r.member.name, day, scenes: r.scenesByDay[day] || [] })));

/** Excel-friendly CSV (semicolon separator, BOM) for the Italian locale. */
export const doodToCsv = (days: string[], rows: DoodRow[], dayLabel: (d: string, i: number) => string): string => {
  const esc = (v: string | number) => {
    const s = String(v);
    return /[";\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const head = ['N.', 'Cast', ...days.map(dayLabel), 'Lavoro', 'Attesa', 'Totale', 'Inizio', 'Fine'];
  const lines = rows.map((r, i) => [
    r.member.castId ?? i + 1, r.member.name, ...days.map(d => r.cells[d] || ''),
    r.work, r.hold, r.work + r.hold, r.start || '', r.finish || '',
  ]);
  return '﻿' + [head, ...lines].map(l => l.map(esc).join(';')).join('\r\n');
};
