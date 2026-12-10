import { MAX_CHUNK_CHARS, validateChunkResult, type AiChunkResult, type FreeAiStatus } from './freeAiContract.ts';
import { ElementCategory } from '../types.ts';
import type { parseScreenplayLines } from './screenplayParser.ts';

type LocalResult = ReturnType<typeof parseScreenplayLines>;
export interface AiChunk { sceneIndex: number; text: string }
export class FreeAiError extends Error {
  status: FreeAiStatus;
  constructor(status: FreeAiStatus) { super(status.message); this.name = 'FreeAiError'; this.status = status; }
}
export const NOT_CONFIGURED: FreeAiStatus = { available: false, code: 'NOT_CONFIGURED',
  message: 'AI gratuita in attesa di attivazione Cloudflare. Lo spoglio locale è già disponibile.' };

export async function loadFreeAiUrl(): Promise<string> {
  const response = await fetch('/ai-config.json', { cache: 'no-store' });
  if (!response.ok) return '';
  const config = await response.json();
  if (!config.workerUrl) return '';
  const url = new URL(config.workerUrl);
  // Only the explicitly deployed Cloudflare Worker is an admissible backend.
  if (url.protocol !== 'https:' || !url.hostname.endsWith('.workers.dev') || url.username || url.password || url.port
    || url.search || url.hash || url.pathname !== '/') throw new Error('Configurazione AI non valida.');
  return url.origin;
}

async function requestJson(url: string, path: string, body?: unknown, signal?: AbortSignal, accessToken = ''): Promise<any> {
  const timeout = AbortSignal.timeout(path === '/analyze' ? 95_000 : 15_000);
  const response = await fetch(`${url}${path}`, {
    method: body === undefined ? 'GET' : 'POST', cache: 'no-store', credentials: 'omit',
    headers: { ...(body === undefined ? {} : { 'Content-Type': 'application/json' }), ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
    signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
  });
  let data: any;
  try { data = await response.json(); } catch { throw new Error('Risposta del servizio AI non valida. Nessun dato è stato sovrascritto.'); }
  if (!response.ok) {
    throw new FreeAiError({ available: false, code: String(data.code || 'SERVICE_UNAVAILABLE'),
      message: typeof data.message === 'string' ? data.message : 'Servizio AI non disponibile.',
      retryAt: typeof data.retryAt === 'number' ? data.retryAt : undefined });
  }
  return data;
}
/** With an account token the status reports the personal quota. */
export async function getFreeAiStatus(url: string, accessToken = ''): Promise<FreeAiStatus> {
  if (!url) return NOT_CONFIGURED;
  try {
    const data = await requestJson(url, '/status', undefined, undefined, accessToken);
    if (data.available !== true || typeof data.siteKey !== 'string' || !data.siteKey) throw new Error('Stato AI non valido.');
    return data;
  } catch (error) {
    if (error instanceof FreeAiError) return error.status;
    return { available: false, code: 'SERVICE_UNAVAILABLE', message: 'Impossibile verificare la quota AI. Lo spoglio locale resta disponibile.' };
  }
}

/** Long scenes are split with a little overlap; no silently truncated screenplay. */
export function makeAiChunks(scenes: { scriptText: string }[]): AiChunk[] {
  const chunks: AiChunk[] = [];
  scenes.forEach((scene, sceneIndex) => {
    const text = scene.scriptText.trim();
    for (let offset = 0; offset < text.length;) {
      let end = Math.min(offset + MAX_CHUNK_CHARS, text.length);
      if (end < text.length) {
        const boundary = text.lastIndexOf('\n', end);
        if (boundary > offset + MAX_CHUNK_CHARS / 2) end = boundary;
        // Do not break a surrogate pair.
        if (/[\uD800-\uDBFF]/.test(text[end - 1])) end--;
      }
      chunks.push({ sceneIndex, text: text.slice(offset, end) });
      if (end === text.length) break;
      offset = end - 120;
      if (/[\uDC00-\uDFFF]/.test(text[offset])) offset++;
    }
  });
  if (chunks.length > 1000) throw new Error('Copione troppo lungo per l’AI gratuita: dividilo in parti. Puoi usare lo spoglio locale.');
  return chunks;
}
export function mergeAiResults(local: LocalResult, chunks: AiChunk[], results: AiChunkResult[],
  modelUsed = 'Cloudflare AI gratuita · Llama 3.3 + parser locale'): LocalResult {
  if (chunks.length !== results.length) throw new Error('Analisi AI incompleta: il progetto non è stato modificato.');
  const result: LocalResult = structuredClone(local);
  const elements = new Map(result.data.elements.map(e => [e.name.toLocaleLowerCase('it'), e]));
  const synopses = new Map<number, string[]>();
  chunks.forEach((chunk, index) => {
    const data = validateChunkResult(results[index], chunk.text);
    const scene = result.data.scenes[chunk.sceneIndex];
    if (!scene) throw new Error('Scena AI non valida.');
    if (data.synopsis) synopses.set(chunk.sceneIndex, [...(synopses.get(chunk.sceneIndex) || []), data.synopsis]);
    for (const element of data.elements) {
      let name = element.name;
      let key = name.toLocaleLowerCase('it');
      const existing = elements.get(key);
      // Existing links are name-only: preserve category/name collisions explicitly.
      if (existing && existing.category !== element.category) { name += ` (${element.category})`; key = name.toLocaleLowerCase('it'); }
      if (!elements.has(key)) elements.set(key, { name, category: element.category as ElementCategory });
      const canonical = elements.get(key)!.name;
      const links = result.data.sceneElements[scene.sceneNumber];
      if (!links.includes(canonical)) links.push(canonical);
    }
  });
  for (const [index, texts] of synopses) result.data.scenes[index].synopsis = [...new Set(texts)].join(' ');
  result.data.elements = [...elements.values()];
  result.summary.castCount = result.data.elements.filter(e => e.category === ElementCategory.Cast).length;
  result.summary.propsCount = result.data.elements.filter(e => e.category === ElementCategory.Props).length;
  result.data.warnings.push('Elementi e sinossi integrati con AI: verifica l’anteprima. Struttura, numerazione e ottavi restano quelli del parser locale.');
  result.modelUsed = modelUsed;
  return result;
}

const CHECKPOINT_KEY = 'smartset_free_ai_checkpoint_v1';
async function digest(value: string): Promise<string> {
  return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value))), b => b.toString(16).padStart(2, '0')).join('');
}
/** Provider-independent loop: one call per chunk, resumable in this tab, project written only when all parts succeed. */
export async function enrichWithAnalyzer(local: LocalResult, options: {
  analyze: (text: string, signal: AbortSignal) => Promise<unknown>;
  signal: AbortSignal; onProgress: (message: string) => void; label: string; modelUsed?: string;
}): Promise<LocalResult> {
  const chunks = makeAiChunks(local.data.scenes);
  const id = await digest(JSON.stringify(chunks));
  let completed: AiChunkResult[] = [];
  try {
    const cache = JSON.parse(sessionStorage.getItem(CHECKPOINT_KEY) || 'null');
    if (cache?.id === id && Array.isArray(cache.completed) && cache.completed.length <= chunks.length) {
      completed = cache.completed.map((value: unknown, i: number) => validateChunkResult(value, chunks[i].text));
    }
  } catch { completed = []; }
  if (completed.length) options.onProgress(`Ripresa AI: ${completed.length} parti già completate in questa scheda.`);
  for (let i = completed.length; i < chunks.length; i++) {
    options.signal.throwIfAborted();
    options.onProgress(`${options.label}: parte ${i + 1} di ${chunks.length}.`);
    const raw = await options.analyze(chunks[i].text, options.signal);
    options.signal.throwIfAborted();
    completed.push(validateChunkResult(raw, chunks[i].text));
    try {
      const value = JSON.stringify({ id, completed });
      if (value.length > 2_000_000) throw new Error('CHECKPOINT_TOO_LARGE');
      sessionStorage.setItem(CHECKPOINT_KEY, value);
    } catch { options.onProgress('Spazio locale insufficiente per conservare la ripresa AI. Non chiudere questa scheda.'); }
  }
  options.signal.throwIfAborted();
  return mergeAiResults(local, chunks, completed, options.modelUsed);
}

export async function enrichWithFreeAi(local: LocalResult, options: {
  workerUrl: string; turnstileToken: string; signal: AbortSignal; onProgress: (message: string) => void; accessToken?: string;
}): Promise<LocalResult> {
  let token = '';
  return enrichWithAnalyzer(local, {
    signal: options.signal, onProgress: options.onProgress,
    label: 'AI gratuita (quota condivisa fra tutti gli utenti)',
    analyze: async (text, signal) => {
      // The Turnstile-backed session is opened only when a part actually needs the AI.
      if (!token) {
        const session = await requestJson(options.workerUrl, '/session', { turnstileToken: options.turnstileToken, ...(options.accessToken ? { accessToken: options.accessToken } : {}) }, signal);
        if (typeof session.token !== 'string') throw new Error('Sessione AI non valida.');
        token = session.token;
      }
      return (await requestJson(options.workerUrl, '/analyze', { token, text }, signal)).result;
    },
  });
}
