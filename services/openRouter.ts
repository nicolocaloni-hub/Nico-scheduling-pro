import { EXTRACTION_PROMPT, MAX_OUTPUT_TOKENS, OUTPUT_SCHEMA, buildBatchMessage, extractJson } from './freeAiContract.ts';
export { extractJson };

/**
 * "Connetti OpenRouter": the user signs in on OpenRouter (OAuth PKCE) and the app receives an API key
 * tied to THEIR account. The key stays in this browser only; requests go straight from the browser to
 * OpenRouter. Only the free router is used, so the user is never charged.
 */
export const OPENROUTER_MODEL = 'openrouter/free';
const KEY_STORAGE = 'nsp_openrouter_key';
const VERIFIER_STORAGE = 'nsp_openrouter_verifier';
const AUTH_URL = 'https://openrouter.ai/auth';
const EXCHANGE_URL = 'https://openrouter.ai/api/v1/auth/keys';
const CHAT_URL = 'https://openrouter.ai/api/v1/chat/completions';

export const getOpenRouterKey = (): string => {
  try { return localStorage.getItem(KEY_STORAGE) || ''; } catch { return ''; }
};
export const disconnectOpenRouter = () => {
  try { localStorage.removeItem(KEY_STORAGE); } catch { /* nothing stored */ }
};

const base64url = (bytes: Uint8Array) =>
  btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

/** The callback is the site root: with a hash router, a ?code= query never collides with app routes. */
const callbackUrl = () => `${window.location.origin}/`;

export async function connectOpenRouter(): Promise<void> {
  const verifier = base64url(crypto.getRandomValues(new Uint8Array(32)));
  const challenge = base64url(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier))));
  sessionStorage.setItem(VERIFIER_STORAGE, verifier);
  const url = new URL(AUTH_URL);
  url.searchParams.set('callback_url', callbackUrl());
  url.searchParams.set('code_challenge', challenge);
  url.searchParams.set('code_challenge_method', 'S256');
  window.location.assign(url.toString());
}

/**
 * Runs once at startup. If OpenRouter sent the user back with ?code=, exchange it for the key
 * (only possible with the verifier kept in this tab), clean the URL and return to the import page.
 */
export async function completeOpenRouterConnect(): Promise<'connected' | 'failed' | 'none'> {
  const params = new URLSearchParams(window.location.search);
  const code = params.get('code');
  let verifier = '';
  try { verifier = sessionStorage.getItem(VERIFIER_STORAGE) || ''; } catch { /* storage blocked */ }
  if (!code || !verifier) return 'none';
  sessionStorage.removeItem(VERIFIER_STORAGE);
  window.history.replaceState(null, '', `${window.location.origin}/#/script`);
  try {
    const response = await fetch(EXCHANGE_URL, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, credentials: 'omit',
      body: JSON.stringify({ code, code_verifier: verifier, code_challenge_method: 'S256' }),
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok || typeof data.key !== 'string' || !data.key) return 'failed';
    localStorage.setItem(KEY_STORAGE, data.key);
    return 'connected';
  } catch {
    return 'failed';
  }
}

export async function analyzeWithOpenRouter(key: string, texts: string[], known: string[], signal: AbortSignal): Promise<unknown> {
  const response = await fetch(CHAT_URL, {
    method: 'POST', credentials: 'omit',
    signal: AbortSignal.any([signal, AbortSignal.timeout(120_000)]),
    headers: {
      Authorization: `Bearer ${key}`,
      'Content-Type': 'application/json',
      'HTTP-Referer': window.location.origin,
      'X-Title': 'Nico Scheduling Pro',
    },
    body: JSON.stringify({
      model: OPENROUTER_MODEL,
      messages: [{ role: 'system', content: EXTRACTION_PROMPT }, { role: 'user', content: buildBatchMessage(texts, known) }],
      max_tokens: MAX_OUTPUT_TOKENS, temperature: 0,
      response_format: { type: 'json_schema', json_schema: { name: 'spoglio', strict: true, schema: OUTPUT_SCHEMA } },
    }),
  });
  if (response.status === 401 || response.status === 403) {
    disconnectOpenRouter();
    throw new Error('Il collegamento a OpenRouter non è più valido: ricollegati e riprendi. I dati del progetto non sono stati modificati.');
  }
  if (response.status === 429) {
    throw new Error('Limite dei modelli gratuiti OpenRouter raggiunto per oggi. Riprendi più tardi: le parti già analizzate restano salvate.');
  }
  if (!response.ok) throw new Error('OpenRouter non disponibile in questo momento. Riprova tra poco: i dati del progetto non sono stati modificati.');
  const data = await response.json();
  const choice = data?.choices?.[0];
  if (choice?.finish_reason === 'length') throw new Error('TOO_LONG');   // the loop retries in smaller requests
  if (typeof choice?.message?.content !== 'string') {
    throw new Error('Risposta di OpenRouter incompleta. Riprova: le parti già analizzate restano salvate.');
  }
  try {
    return extractJson(choice.message.content);
  } catch {
    throw new Error('Il modello gratuito ha dato una risposta non valida. Riprova: OpenRouter sceglierà un altro modello.');
  }
}
