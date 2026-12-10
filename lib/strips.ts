/** Strip colours and page-length helpers shared by the stripboard, its PDF and the calendar. */

export type StripTone = 'int-day' | 'ext-day' | 'int-night' | 'ext-night' | 'other';

/** Industry-standard (Movie Magic) convention: INT day white, EXT day yellow, INT night blue, EXT night green. */
export const stripTone = (intExt: string, dayNight: string): StripTone => {
  const ie = (intExt || '').toUpperCase();
  const dn = (dayNight || '').toUpperCase();
  // IntExt.EXT is stored as 'EST'; legacy data may say 'EXT'. INT/EST counts as interior.
  const ext = !ie.startsWith('INT') && (ie.includes('EST') || ie.includes('EXT'));
  const night = dn.includes('NOTTE') || dn.includes('NIGHT') || dn.includes('SERA') || dn.includes('TRAMONTO');
  const day = dn.includes('GIORNO') || dn.includes('DAY') || dn.includes('ALBA') || dn.includes('MATTINA');
  if (!night && !day) return 'other';
  return `${ext ? 'ext' : 'int'}-${night ? 'night' : 'day'}` as StripTone;
};

/** Tailwind classes per tone (literal strings so the Tailwind build keeps them). */
export const TONE_CLASSES: Record<StripTone, string> = {
  'int-day': 'bg-strip-int-day border-strip-int-day-b text-gray-900',
  'ext-day': 'bg-strip-ext-day border-strip-ext-day-b text-gray-900',
  'int-night': 'bg-strip-int-night border-strip-int-night-b text-gray-900',
  'ext-night': 'bg-strip-ext-night border-strip-ext-night-b text-gray-900',
  other: 'bg-gray-50 border-gray-300 text-gray-900',
};

export const TONE_PDF: Record<StripTone, [number, number, number]> = {
  'int-day': [255, 255, 255],
  'ext-day': [255, 229, 138],
  'int-night': [201, 216, 255],
  'ext-night': [189, 230, 200],
  other: [246, 245, 241],
};

export const TONE_LABEL: Record<Exclude<StripTone, 'other'>, string> = {
  'int-day': 'Interno giorno',
  'ext-day': 'Esterno giorno',
  'int-night': 'Interno notte',
  'ext-night': 'Esterno notte',
};

/**
 * Length of a scene in eighths of a page. Prefers the editable "2 4/8" text,
 * falls back to the numeric `pages` field.
 */
export const sceneEighths = (scene: { pageCountInEighths?: string; pages?: number }): number => {
  const txt = (scene.pageCountInEighths || '').trim();
  const frac = txt.match(/^(?:(\d+)\s+)?(\d+)\/8$/);
  if (frac) return Number(frac[1] || 0) * 8 + Number(frac[2]);
  const whole = txt.match(/^(\d+)$/);
  if (whole) return Number(whole[1]) * 8;
  return Math.max(0, Math.round((scene.pages || 0) * 8));
};

/** 18 -> "2 2/8", 4 -> "4/8", 16 -> "2", 0 -> "0". */
export const formatEighths = (eighths: number): string => {
  const whole = Math.floor(eighths / 8);
  const rest = eighths % 8;
  if (!rest) return String(whole);
  return whole ? `${whole} ${rest}/8` : `${rest}/8`;
};

/** All shooting days of a plan: the board's, the project's and any day a scene is assigned to. */
export const collectShootDays = (
  board: { shootingDays?: string[] } | undefined,
  project: { shootDays?: string[] } | null | undefined,
  scenes: { shootDay?: string }[],
): string[] => {
  const set = new Set<string>([...(board?.shootingDays || []), ...(project?.shootDays || [])]);
  scenes.forEach(s => { if (s.shootDay) set.add(s.shootDay); });
  return Array.from(set).sort();
};

/** Parse a stored YYYY-MM-DD as a local calendar day (no UTC shift). */
export const parseDay = (day: string): Date => {
  const [y, m, d] = day.split('-').map(Number);
  return new Date(y, m - 1, d);
};

/** Day times shown in the printed stripboard and breakdown: one default for every print. */
export const DEFAULT_DAY_TIMES = { startTime: '10:00', endTime: '19:00', pauseStart: '14:00', pauseEnd: '15:00' };
export const dayTimes = (settings?: Partial<typeof DEFAULT_DAY_TIMES>) => ({
  startTime: settings?.startTime || DEFAULT_DAY_TIMES.startTime,
  endTime: settings?.endTime || DEFAULT_DAY_TIMES.endTime,
  pauseStart: settings?.pauseStart || DEFAULT_DAY_TIMES.pauseStart,
  pauseEnd: settings?.pauseEnd || DEFAULT_DAY_TIMES.pauseEnd,
});
export const dayTimesLabel = (settings?: Partial<typeof DEFAULT_DAY_TIMES>) => {
  const t = dayTimes(settings);
  return `${t.startTime} / ${t.endTime} - PAUSA ${t.pauseStart}/${t.pauseEnd}`;
};
