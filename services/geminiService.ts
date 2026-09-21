import type { BreakdownResult, Scene } from '../types';

export const parseEighthsToFloat = (value: string): number => {
  if (!value) return 0;
  const match = value.match(/(\d+)?\s*(\d+)\/8/);
  return match ? Number(match[1] || 0) + Number(match[2]) / 8 : Number.parseFloat(value) || 0;
};

/** Legacy entry point must never contact a billable provider. */
export const analyzeScriptPdf = async (_pdf: string, _onDebugInfo?: (info: any) => void): Promise<{ data: BreakdownResult; summary: any; modelUsed: string }> => {
  throw new Error('API Gemini disattivata: usa l’analisi locale o Cloudflare gratuita.');
};

export const optimizeSchedule = async (scenes: Scene[]): Promise<string[]> => scenes.map(scene => scene.id);
