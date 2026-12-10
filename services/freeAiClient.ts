import { BATCH_MAX_CHARS, BATCH_MAX_ITEMS, MAX_CHUNK_CHARS, PROMPT_VERSION, validateBatchResult, validateChunkResult, type AiChunkResult, type FreeAiStatus } from './freeAiContract.ts';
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

const CACHE_KEY = 'nsp_ai_cache_v1';
const CACHE_MAX_CHARS = 1_500_000;
async function digest(value: string): Promise<string> {
  return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value))), b => b.toString(16).padStart(2, '0')).join('');
}

/**
 * Answers already paid for, by text: a quota stop resumes where it ended (even another day) and a
 * revised script only sends new or changed scenes. Local to this browser, like the projects.
 */
type AiCache = { entries: Record<string, AiChunkResult>; order: string[] };
function readCache(): AiCache {
  try {
    const cache = JSON.parse(localStorage.getItem(CACHE_KEY) || 'null');
    if (cache && typeof cache.entries === 'object' && Array.isArray(cache.order)) return cache;
  } catch { /* unreadable cache: start empty */ }
  return { entries: {}, order: [] };
}
function writeCache(cache: AiCache) {
  let text = JSON.stringify(cache);
  while (text.length > CACHE_MAX_CHARS && cache.order.length) {   // drop the oldest answers first
    delete cache.entries[cache.order.shift()!];
    text = JSON.stringify(cache);
  }
  try { localStorage.setItem(CACHE_KEY, text); } catch { /* full storage: the analysis still works, only without memory */ }
}
export const clearAiCache = () => { try { localStorage.removeItem(CACHE_KEY); } catch { /* nothing stored */ } };

/** Consecutive parts packed into requests of at most BATCH_MAX_ITEMS parts and BATCH_MAX_CHARS characters. */
export function makeBatches(indexes: number[], chunks: AiChunk[]): number[][] {
  const batches: number[][] = [];
  let current: number[] = []; let size = 0;
  for (const i of indexes) {
    const length = chunks[i].text.length;
    if (current.length && (current.length >= BATCH_MAX_ITEMS || size + length > BATCH_MAX_CHARS)) { batches.push(current); current = []; size = 0; }
    current.push(i); size += length;
  }
  if (current.length) batches.push(current);
  return batches;
}

const isTooLong = (error: unknown) => (error instanceof FreeAiError && error.status.code === 'TOO_LONG') || (error as Error)?.message === 'TOO_LONG';

/** Provider-independent loop: cached parts are free, the rest go in batches; the project is written only when all parts are done. */
export async function enrichWithAnalyzer(local: LocalResult, options: {
  analyze: (texts: string[], known: string[], signal: AbortSignal) => Promise<unknown>;
  signal: AbortSignal; onProgress: (message: string) => void; label: string; modelUsed?: string;
}): Promise<LocalResult> {
  const chunks = makeAiChunks(local.data.scenes);
  const keys = await Promise.all(chunks.map(c => digest(`${PROMPT_VERSION}\n${c.text}`)));
  const cache = readCache();
  const results: (AiChunkResult | undefined)[] = keys.map((key, i) => {
    try { return cache.entries[key] ? validateChunkResult(cache.entries[key], chunks[i].text) : undefined; } catch { return undefined; }
  });
  const pending = chunks.map((_, i) => i).filter(i => !results[i]);
  const batches = makeBatches(pending, chunks);
  const reused = chunks.length - pending.length;
  options.onProgress(`${options.label}: ${batches.length} ${batches.length === 1 ? 'richiesta' : 'richieste'} AI per ${pending.length} parti`
    + (reused ? ` (${reused} già analizzate in precedenza, senza costi).` : '.'));
  // Characters the local parser already found: the AI need not list them again (shorter, cheaper answers).
  const castNames = new Set(local.data.elements.filter(e => e.category === ElementCategory.Cast).map(e => e.name.toLocaleLowerCase('it')));
  const knownFor = (batch: number[]) => [...new Set(batch.flatMap(i => {
    const scene = local.data.scenes[chunks[i].sceneIndex];
    return (local.data.sceneElements[scene.sceneNumber] || []).filter(name => castNames.has(name.toLocaleLowerCase('it')));
  }))];
  const run = async (batch: number[]): Promise<void> => {
    options.signal.throwIfAborted();
    let raw: unknown;
    try { raw = await options.analyze(batch.map(i => chunks[i].text), knownFor(batch), options.signal); }
    catch (error) {
      if (!isTooLong(error) || batch.length < 2) throw error;
      const half = Math.ceil(batch.length / 2);   // answer did not fit: retry in two smaller requests
      await run(batch.slice(0, half)); return run(batch.slice(half));
    }
    options.signal.throwIfAborted();
    validateBatchResult(raw, batch.map(i => chunks[i].text)).forEach((result, j) => {
      const i = batch[j];
      results[i] = result;
      if (!result.synopsis && !result.elements.length) return;   // an empty answer is retried next time, not remembered
      if (!cache.entries[keys[i]]) cache.order.push(keys[i]);
      cache.entries[keys[i]] = result;
    });
    writeCache(cache);
  };
  for (let b = 0; b < batches.length; b++) {
    options.onProgress(`${options.label}: richiesta ${b + 1} di ${batches.length}.`);
    await run(batches[b]);
  }
  options.signal.throwIfAborted();
  return mergeAiResults(local, chunks, results as AiChunkResult[], options.modelUsed);
}

export async function enrichWithFreeAi(local: LocalResult, options: {
  workerUrl: string; turnstileToken: string; signal: AbortSignal; onProgress: (message: string) => void; accessToken?: string;
}): Promise<LocalResult> {
  let token = '';
  return enrichWithAnalyzer(local, {
    signal: options.signal, onProgress: options.onProgress,
    label: 'AI gratuita',
    analyze: async (texts, known, signal) => {
      // The Turnstile-backed session is opened only when a part actually needs the AI.
      if (!token) {
        const session = await requestJson(options.workerUrl, '/session', { turnstileToken: options.turnstileToken, ...(options.accessToken ? { accessToken: options.accessToken } : {}) }, signal);
        if (typeof session.token !== 'string') throw new Error('Sessione AI non valida.');
        token = session.token;
      }
      return { parts: (await requestJson(options.workerUrl, '/analyze', { token, texts, known }, signal)).results
        ?.map((r: AiChunkResult, i: number) => ({ part: i + 1, ...r })) };
    },
  });
}
