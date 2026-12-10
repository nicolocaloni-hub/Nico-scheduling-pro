import { BATCH_MAX_CHARS, BATCH_MAX_ITEMS, EXTRACTION_PROMPT, FREE_MODEL, GUEST_DAILY_CALLS, MAX_CHUNK_CHARS, MAX_DAILY_CALLS, USER_DAILY_CALLS,
  MAX_OUTPUT_TOKENS, OUTPUT_SCHEMA, buildBatchMessage, extractJson, nextUtcDay, validateBatchResult } from '../services/freeAiContract.ts';

/** Parts of one request: `texts` (batched), or `text` from older clients. null = invalid. */
function requestParts(body: { texts?: unknown; text?: unknown; known?: unknown }): { texts: string[]; known: string[] } | null {
  const texts = Array.isArray(body.texts) ? body.texts : typeof body.text === 'string' ? [body.text] : null;
  if (!texts || !texts.length || texts.length > BATCH_MAX_ITEMS) return null;
  if (!texts.every(t => typeof t === 'string' && t.trim() && t.length <= MAX_CHUNK_CHARS)) return null;
  if (texts.reduce((sum, t) => sum + t.length, 0) > BATCH_MAX_CHARS) return null;
  const known = Array.isArray(body.known) ? body.known : [];
  if (known.length > 80 || !known.every(k => typeof k === 'string' && k.length <= 80)) return null;
  return { texts, known };
}

// Structural interfaces keep the site's TypeScript build independent of Wrangler.
interface Storage {
  get<T>(key: string): Promise<T | undefined>;
  put(key: string, value: unknown): Promise<void>;
  transaction<T>(callback: (storage: Storage) => Promise<T>): Promise<T>;
}
interface Env {
  AI: { run(model: string, input: unknown): Promise<any> };
  QUOTA: { idFromName(name: string): unknown; get(id: unknown): { fetch(request: Request): Promise<Response> } };
  FREE_PLAN_CONFIRMED: string;
  ALLOWED_ORIGINS: string;
  TURNSTILE_SITE_KEY: string;
  TURNSTILE_SECRET_KEY: string;
  SUPABASE_URL?: string;
  SUPABASE_KEY?: string;
}
type Session = { ip: string; expires: number; remaining: number; user?: string | null };
type Ledger = { resetAt: number; calls: number; blocked: boolean; sessions: Record<string, Session>;
  ips: Record<string, { sessions: number; calls: number; last: number }>; attempts: number;
  flights: Record<string, { ip: string; expires: number }>;
  users: Record<string, number>; guestCalls: number };
const reply = (value: unknown, status = 200) => Response.json(value, { status, headers: { 'Cache-Control': 'no-store' } });
const fail = (code: string, message: string, status: number, retryAt?: number) => {
  const response = reply({ available: false, code, message, ...(retryAt ? { retryAt } : {}) }, status);
  if (retryAt) response.headers.set('Retry-After', String(Math.max(1, Math.ceil((retryAt - Date.now()) / 1000))));
  return response;
};
export function isFreeQuotaError(error: unknown): boolean {
  const e = error as { code?: unknown; message?: unknown };
  return String(e?.code) === '3036' || /\b3036\b|daily free allocation|daily.*neuron.*limit/i.test(String(e?.message || ''));
}
const freshLedger = (now: number): Ledger => ({ resetAt: nextUtcDay(now), calls: 0, blocked: false,
  sessions: {}, ips: {}, attempts: 0, flights: {}, users: {}, guestCalls: 0 });

/** One durable, transactional ledger for ALL visitors and Worker instances. Never stores scripts. */
export class FreeQuota {
  private storage: Storage;
  constructor(state: { storage: Storage }) { this.storage = state.storage; }
  async fetch(request: Request): Promise<Response> {
    const path = new URL(request.url).pathname;
    const body = request.method === 'POST' ? await request.json() as any : {};
    const now = Date.now();
    return this.storage.transaction(async storage => {
      let state = await storage.get<Ledger>('ledger');
      if (!state || now >= state.resetAt) state = freshLedger(now);
      state.users ??= {}; state.guestCalls ??= 0; // ledgers saved before per-account quotas
      // Fair share: each account has its own daily cap, guests share a smaller one.
      const shareLeft = (user?: string | null) => user ? USER_DAILY_CALLS - (state!.users[user] || 0) : GUEST_DAILY_CALLS - state!.guestCalls;
      const shareExhausted = (user?: string | null) => user
        ? fail('USER_QUOTA', `Hai usato la tua quota AI personale di oggi (${USER_DAILY_CALLS} parti). Si rinnova a mezzanotte UTC; le parti già analizzate restano in questa scheda.`, 429, state!.resetAt)
        : fail('GUEST_QUOTA', `La riserva AI per gli ospiti è esaurita per oggi. Accedi con un account per avere la tua quota personale (${USER_DAILY_CALLS} parti al giorno).`, 429, state!.resetAt);
      for (const [id, session] of Object.entries(state.sessions)) if (session.expires <= now) delete state.sessions[id];
      for (const [id, flight] of Object.entries(state.flights)) if (flight.expires <= now) delete state.flights[id];
      const exhausted = () => fail('QUOTA_EXHAUSTED', 'Quota AI gratuita o limite giornaliero di sicurezza esaurito. Nessun servizio a pagamento verrà utilizzato.', 429, state.resetAt);
      const save = async (response: Response) => { await storage.put('ledger', state); return response; };
      if (path === '/status') {
        if (state.blocked || state.calls >= MAX_DAILY_CALLS) return exhausted();
        const ip = body.ip ? state.ips[body.ip] : undefined;
        if (ip && (ip.calls >= 60 || ip.sessions >= 8)) return fail('RATE_LIMITED', 'Limite AI giornaliero di questa connessione raggiunto.', 429, state.resetAt);
        if (shareLeft(body.user) <= 0) return shareExhausted(body.user);
        return reply({ available: true, code: 'READY', message: body.user ? 'AI gratuita disponibile · quota personale' : 'AI gratuita disponibile',
          remainingCalls: Math.min(MAX_DAILY_CALLS - state.calls, shareLeft(body.user)), retryAt: state.resetAt });
      }
      if (path === '/block') {
        // Ignore a late failure from a request admitted before the UTC reset.
        if (body.resetAt === state.resetAt) state.blocked = true;
        return save(reply({ ok: true }));
      }
      if (path === '/finish') { delete state.flights[body.id]; return save(reply({ ok: true })); }
      if (state.blocked || state.calls >= MAX_DAILY_CALLS) return exhausted();
      if (path === '/attempt') {
        // Bound state and Turnstile verification traffic, including invalid tokens.
        if (state.attempts >= 500) return fail('BUSY', 'Troppe richieste di accesso AI. Riprova domani.', 429, state.resetAt);
        const ip = state.ips[body.ip] || { sessions: 0, calls: 0, last: 0 };
        if (now - ip.last < 10_000 || ip.sessions >= 8) return fail('RATE_LIMITED', 'Troppe richieste da questa connessione. Riprova più tardi.', 429, ip.sessions >= 8 ? state.resetAt : ip.last + 10_000);
        ip.last = now; ip.sessions++; state.ips[body.ip] = ip; state.attempts++;
        return save(reply({ ok: true }));
      }
      if (path === '/session') {
        if (Object.keys(state.sessions).length >= 100) return fail('BUSY', 'Servizio occupato. Riprova più tardi.', 429, now + 60_000);
        const token = crypto.randomUUID() + crypto.randomUUID();
        state.sessions[token] = { ip: body.ip, expires: now + 60 * 60_000, remaining: 80, user: typeof body.user === 'string' ? body.user : null };
        return save(reply({ token }));
      }
      if (path === '/reserve') {
        const session = Object.hasOwn(state.sessions, body.token) ? state.sessions[body.token] : undefined;
        if (!session || session.ip !== body.ip || session.remaining <= 0) return fail('SESSION_EXPIRED', 'Verifica anti-bot scaduta. Esegui una nuova verifica e riprendi.', 401);
        if (shareLeft(session.user) <= 0) return shareExhausted(session.user);
        const ip = state.ips[body.ip];
        if (!ip || ip.calls >= 60) return fail('RATE_LIMITED', 'Limite AI giornaliero di questa connessione raggiunto.', 429, state.resetAt);
        if (Object.values(state.flights).some(f => f.ip === body.ip) || Object.keys(state.flights).length >= 3) return fail('BUSY', 'Analisi già in corso o servizio occupato. Riprova tra poco.', 429, now + 15_000);
        const id = crypto.randomUUID();
        state.calls++; ip.calls++; session.remaining--;
        if (session.user) state.users[session.user] = (state.users[session.user] || 0) + 1; else state.guestCalls++;
        state.flights[id] = { ip: body.ip, expires: now + 100_000 };
        // Reserve before inference. Errors/timeouts are NOT refunded or automatically retried.
        return save(reply({ id, resetAt: state.resetAt }));
      }
      return fail('NOT_FOUND', 'Risorsa inesistente.', 404);
    });
  }
}

async function limitedJson(request: Request): Promise<any> {
  if (!request.headers.get('content-type')?.startsWith('application/json')) throw new Error('BAD_BODY');
  if (Number(request.headers.get('content-length')) > 48_000) throw new Error('BAD_BODY');
  const reader = request.body?.getReader();
  if (!reader) throw new Error('BAD_BODY');
  const decoder = new TextDecoder(); let size = 0; let text = '';
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > 48_000) { await reader.cancel(); throw new Error('BAD_BODY'); }
      text += decoder.decode(value, { stream: true });
    }
    return JSON.parse(text + decoder.decode());
  } finally { reader.releaseLock(); }
}
/** Structure of a model answer for the logs (types, keys, lengths): no screenplay text. */
function shapeOf(value: unknown, depth = 0): string {
  if (typeof value === 'string') { try { return `json:${shapeOf(JSON.parse(value), depth)}`; } catch { return `text(${value.length})`; } }
  if (Array.isArray(value)) return `array(${value.length})${value.length && depth < 2 ? `[${shapeOf(value[0], depth + 1)}]` : ''}`;
  if (value && typeof value === 'object') return `{${Object.entries(value).slice(0, 8).map(([k, v]) => `${k}:${depth < 2 ? shapeOf(v, depth + 1) : typeof v}`).join(',')}}`;
  return typeof value;
}

/**
 * Signed-in SmartSet user id, asked to Supabase itself (no JWT secret needed here).
 * null = guest (no token, or an anonymous account: those could be created without limit).
 */
async function accountOf(token: unknown, env: Env): Promise<string | null | 'invalid'> {
  if (!token) return null;
  if (typeof token !== 'string' || token.length > 4096 || !env.SUPABASE_URL || !env.SUPABASE_KEY) return 'invalid';
  const response = await fetch(`${env.SUPABASE_URL}/auth/v1/user`, {
    headers: { apikey: env.SUPABASE_KEY, Authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(8_000),
  });
  if (!response.ok) return 'invalid';
  const user = await response.json() as { id?: unknown; is_anonymous?: unknown; email?: unknown };
  if (user.is_anonymous || !user.email || typeof user.id !== 'string') return null;
  return user.id;
}
const bearer = (request: Request) => request.headers.get('Authorization')?.replace(/^Bearer\s+/i, '') || null;
const loginExpired = () => fail('LOGIN_EXPIRED', 'Accesso scaduto: esci e rientra dall’account, oppure continua come ospite.', 401);

async function fingerprint(ip: string, secret: string): Promise<string> {
  const bytes = new TextEncoder().encode(`${secret}:${new Date().toISOString().slice(0, 10)}:${ip}`);
  return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', bytes)), b => b.toString(16).padStart(2, '0')).join('');
}
async function route(request: Request, env: Env): Promise<Response> {
  // The flag is an operator attestation, not proof of the provider's billing plan.
  // Enabling requires checking the account is Workers FREE. Never enable Paid/Gateway credits.
  if (env.FREE_PLAN_CONFIRMED !== 'true' || !env.AI || !env.QUOTA || !env.TURNSTILE_SITE_KEY || !env.TURNSTILE_SECRET_KEY) {
    return fail('NOT_CONFIGURED', 'AI gratuita in attesa di attivazione. Lo spoglio locale è disponibile.', 503);
  }
  const path = new URL(request.url).pathname;
  const stub = env.QUOTA.get(env.QUOTA.idFromName('screenplay-free-v1'));
  const ledger = (path: string, body?: unknown) => stub.fetch(new Request(`https://quota.internal${path}`, body === undefined ? {} : {
    method: 'POST', body: JSON.stringify(body), headers: { 'Content-Type': 'application/json' },
  }));
  if (path === '/status' && request.method === 'GET') {
    const address = request.headers.get('CF-Connecting-IP');
    if (!address) return fail('FORBIDDEN', 'Connessione non verificabile.', 403);
    const user = await accountOf(bearer(request), env);
    if (user === 'invalid') return loginExpired();
    const result = await ledger('/status', { ip: await fingerprint(address, env.TURNSTILE_SECRET_KEY), user });
    const response = reply({ ...await result.json() as object, siteKey: env.TURNSTILE_SITE_KEY }, result.status);
    if (result.headers.has('Retry-After')) response.headers.set('Retry-After', result.headers.get('Retry-After')!);
    return response;
  }
  if (request.method !== 'POST' || !['/session', '/analyze'].includes(path)) return fail('NOT_FOUND', 'Risorsa inesistente.', 404);
  const address = request.headers.get('CF-Connecting-IP');
  if (!address) return fail('FORBIDDEN', 'Connessione non verificabile.', 403);
  const ip = await fingerprint(address, env.TURNSTILE_SECRET_KEY);
  let body: any;
  try { body = await limitedJson(request); } catch { return fail('BAD_BODY', 'Richiesta non valida o troppo grande.', 400); }
  if (!body || typeof body !== 'object' || Array.isArray(body)) return fail('BAD_BODY', 'Richiesta non valida.', 400);
  if (path === '/session') {
    if (typeof body.turnstileToken !== 'string' || body.turnstileToken.length > 2048 || !body.turnstileToken) return fail('BOT_CHECK', 'Completa la verifica anti-bot.', 403);
    const admitted = await ledger('/attempt', { ip });
    if (!admitted.ok) return admitted;
    const checked = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, signal: AbortSignal.timeout(10_000),
      body: JSON.stringify({ secret: env.TURNSTILE_SECRET_KEY, response: body.turnstileToken, remoteip: address }),
    });
    const check = await checked.json() as any;
    if (!check.success || check.action !== 'screenplay' || check.hostname !== new URL(request.headers.get('Origin')!).hostname) {
      return fail('BOT_CHECK', 'Verifica anti-bot non valida o scaduta. Ripeti la verifica.', 403);
    }
    const user = await accountOf(body.accessToken, env);
    if (user === 'invalid') return loginExpired();
    return ledger('/session', { ip, user });
  }
  const parts = requestParts(body);
  if (!parts || typeof body.token !== 'string' || !/^[0-9a-f-]{72}$/.test(body.token)) return fail('BAD_BODY', 'Testo o sessione non validi.', 400);
  const reservation = await ledger('/reserve', { ip, token: body.token });
  if (!reservation.ok) return reservation;
  const { id, resetAt } = await reservation.json() as { id: string; resetAt: number };
  let timeout: ReturnType<typeof setTimeout> | undefined;
  let lastOutput: unknown;
  try {
    const result = await Promise.race([
      env.AI.run(FREE_MODEL, {
        messages: [{ role: 'system', content: EXTRACTION_PROMPT }, { role: 'user', content: buildBatchMessage(parts.texts, parts.known) }],
        max_tokens: MAX_OUTPUT_TOKENS, temperature: 0, stream: false,
        response_format: { type: 'json_schema', json_schema: OUTPUT_SCHEMA },
      }),
      new Promise<never>((_, reject) => { timeout = setTimeout(() => reject(new Error('AI_TIMEOUT')), 80_000); }),
    ]);
    const choice = result?.choices?.[0];
    // Truncated answer: tell the client to split the request instead of storing half a result.
    if (choice?.finish_reason === 'length') return fail('TOO_LONG', 'Risposta AI troppo lunga per questa parte del copione. Riprova o usa lo spoglio locale.', 422);
    const output = choice?.message?.content ?? result?.response;
    lastOutput = output;
    const parsed = typeof output === 'string' ? extractJson(output) : output;
    const results = validateBatchResult(parsed, parts.texts);
    return reply({ results, ...(typeof body.text === 'string' ? { result: results[0] } : {}), model: FREE_MODEL });
  } catch (error) {
    // Only the error kind and the answer's structure are logged, never the screenplay text.
    console.error('analyze failed', String((error as Error)?.message || error).slice(0, 300), shapeOf(lastOutput));
    if (isFreeQuotaError(error)) {
      await ledger('/block', { resetAt });
      return fail('QUOTA_EXHAUSTED', 'Quota AI gratuita esaurita. L’analisi si sbloccherà al rinnovo. Nessun addebito o passaggio a modelli a pagamento.', 429, resetAt);
    }
    // Capacity, malformed output and timeouts are not mistaken for a daily reset.
    return fail('AI_UNAVAILABLE', 'AI temporaneamente non disponibile o risposta non valida. I dati salvati non sono stati modificati.', 503, Date.now() + 60_000);
  } finally {
    if (timeout) clearTimeout(timeout);
    await ledger('/finish', { id });
  }
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const origin = request.headers.get('Origin') || '';
    const allowed = (env.ALLOWED_ORIGINS || '').split(',').map(s => s.trim()).filter(Boolean);
    if (!allowed.includes(origin)) return fail('FORBIDDEN', 'Origine non autorizzata.', 403);
    let response: Response;
    try {
      response = request.method === 'OPTIONS' ? new Response(null, { status: 204 }) : await route(request, env);
    } catch {
      // Storage/network/config failures fail closed. Never fall back to a paid provider.
      response = fail('SERVICE_UNAVAILABLE', 'AI non disponibile. Riprova più tardi o usa lo spoglio locale.', 503, Date.now() + 60_000);
    }
    // Responses relayed from the Durable Object have immutable headers: copy before adding CORS.
    response = new Response(response.body, response);
    response.headers.set('Access-Control-Allow-Origin', origin);
    response.headers.set('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
    response.headers.set('Access-Control-Allow-Headers', 'Content-Type, Authorization');
    response.headers.set('Vary', 'Origin');
    response.headers.set('Cache-Control', 'no-store');
    response.headers.set('X-Content-Type-Options', 'nosniff');
    return response;
  },
};
