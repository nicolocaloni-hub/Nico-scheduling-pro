import test from 'node:test';
import assert from 'node:assert/strict';
import worker, { FreeQuota, isFreeQuotaError } from './worker.ts';
import { FREE_MODEL, GUEST_DAILY_CALLS, MAX_DAILY_CALLS, MAX_OUTPUT_TOKENS, USER_DAILY_CALLS, nextUtcDay, validateBatchResult, validateChunkResult } from '../services/freeAiContract.ts';

class MemoryStorage {
  values = new Map<string, any>();
  queue: Promise<unknown> = Promise.resolve();
  async get<T>(key: string): Promise<T> { return structuredClone(this.values.get(key)); }
  async put(key: string, value: unknown) { this.values.set(key, structuredClone(value)); }
  transaction<T>(fn: (storage: MemoryStorage) => Promise<T>): Promise<T> {
    const result = this.queue.then(() => fn(this)); this.queue = result.catch(() => {}); return result;
  }
}
const origin = 'https://schedulingpro.smart-set.it';
const sample = 'MARCO prende un orologio rosso.';
const output = { synopsis: 'Marco prende un orologio.', elements: [{ name: 'Orologio rosso', category: 'Arredamento/Attrezzeria', evidence: 'orologio rosso' }] };
const internal = (quota: FreeQuota, path: string, body?: unknown) => quota.fetch(new Request(`https://quota.test${path}`, body ? { method: 'POST', body: JSON.stringify(body) } : {}));
const clientRequest = (path: string, body?: unknown, requestedOrigin = origin) => new Request(`https://worker.example.workers.dev${path}`, {
  method: body === undefined ? 'GET' : 'POST', headers: { Origin: requestedOrigin, 'CF-Connecting-IP': '192.0.2.1', 'Content-Type': 'application/json' },
  body: body === undefined ? undefined : JSON.stringify(body),
});
function setup() {
  const storage = new MemoryStorage();
  const quota = new FreeQuota({ storage });
  let calls = 0;
  const env = { FREE_PLAN_CONFIRMED: 'true', ALLOWED_ORIGINS: origin, TURNSTILE_SITE_KEY: 'test-public', TURNSTILE_SECRET_KEY: 'test-secret',
    QUOTA: { idFromName: (name: string) => name, get: () => quota },
    AI: { run: async (model: string, input: any) => {
      calls++; assert.equal(model, FREE_MODEL); assert.equal(input.max_tokens, MAX_OUTPUT_TOKENS);
      assert.equal(input.messages.length, 2); assert.equal(input.stream, false);
      assert.match(input.messages[1].content, /^\[\[1\]\]/);   // parts are numbered for the batch schema
      return { choices: [{ finish_reason: 'stop', message: { content: JSON.stringify({ parts: [{ part: 1, ...output }] }) } }] };
    } },
  };
  return { env, storage, quota, calls: () => calls };
}
async function newSession(quota: FreeQuota, ip: string, user: string | null = null) {
  assert.equal((await internal(quota, '/attempt', { ip })).status, 200);
  const response = await internal(quota, '/session', { ip, user });
  return (await response.json() as any).token as string;
}

test('default/missing configuration and forbidden origins cannot invoke inference', async () => {
  const s = setup();
  assert.equal((await worker.fetch(clientRequest('/status'), { ...s.env, FREE_PLAN_CONFIRMED: 'false' })).status, 503);
  assert.equal((await worker.fetch(clientRequest('/status'), { ...s.env, TURNSTILE_SECRET_KEY: '' })).status, 503);
  assert.equal((await worker.fetch(clientRequest('/analyze', { text: sample, token: 'x' }, 'https://evil.example'), s.env)).status, 403);
  assert.equal(s.calls(), 0);
});

test('Turnstile hostname/action required, fixed model, oversized input rejected, no secret in status', async t => {
  const s = setup(); let verification: any = { success: true, hostname: 'evil.example', action: 'screenplay' };
  let now = Date.now(); t.mock.method(Date, 'now', () => now);
  t.mock.method(globalThis, 'fetch', async () => Response.json(verification));
  assert.equal((await worker.fetch(clientRequest('/session', { turnstileToken: 'test' }), s.env)).status, 403);
  now += 11000; verification = { success: true, hostname: new URL(origin).hostname, action: 'login' };
  assert.equal((await worker.fetch(clientRequest('/session', { turnstileToken: 'test' }), s.env)).status, 403);
  now += 11000; verification.action = 'screenplay';
  const session = await worker.fetch(clientRequest('/session', { turnstileToken: 'test' }), s.env);
  const { token } = await session.json() as any;
  assert.ok(token);
  assert.equal((await worker.fetch(clientRequest('/analyze', { text: 'a'.repeat(6001), token }), s.env)).status, 400);
  const result = await worker.fetch(clientRequest('/analyze', { text: sample, token, model: 'paid-model' }), s.env);
  assert.equal(result.status, 200); assert.equal(s.calls(), 1);
  assert.deepEqual((await result.json() as any).result, output);
  const status = await worker.fetch(clientRequest('/status'), s.env);
  assert.equal(status.headers.get('Access-Control-Allow-Origin'), origin);
  assert.equal(status.headers.get('Cache-Control'), 'no-store');
  assert.ok(!(await status.text()).includes('test-secret'));
});

test('daily account exhaustion blocks all visitors durably; midnight UTC automatically reopens', async t => {
  const s = setup(); let now = Date.UTC(2026, 8, 17, 23, 59);
  t.mock.method(Date, 'now', () => now);
  const resetAt = nextUtcDay(now);
  await internal(s.quota, '/block', { resetAt });
  const restarted = new FreeQuota({ storage: s.storage });
  const closed = await internal(restarted, '/status');
  assert.equal(closed.status, 429); assert.equal((await closed.json() as any).retryAt, resetAt);
  now = resetAt;
  assert.equal((await internal(restarted, '/status')).status, 200);
  await internal(restarted, '/block', { resetAt }); // Previous-day completion must not block the new day.
  assert.equal((await internal(restarted, '/status')).status, 200);
});

test('atomic concurrent reservations, durable shared daily safety cap, no reset by new client', async () => {
  // Accounts, so the per-account and guest shares do not hide the global cap.
  const s = setup(); const tokens: string[] = []; const n = Math.ceil(MAX_DAILY_CALLS / USER_DAILY_CALLS) + 1;
  for (let i = 0; i < n; i++) tokens.push(await newSession(s.quota, `ip-${i}`, `user-${i}`));
  const reserved = await Promise.all(tokens.slice(0, 4).map((token, i) => internal(s.quota, '/reserve', { ip: `ip-${i}`, token })));
  assert.equal(reserved.filter(r => r.ok).length, 3);
  for (const response of reserved.filter(r => r.ok)) await internal(s.quota, '/finish', { id: (await response.json() as any).id });
  for (let i = 3; i < MAX_DAILY_CALLS; i++) {
    const ip = `ip-${i % n}`; const response = await internal(s.quota, '/reserve', { ip, token: tokens[i % n] });
    assert.equal(response.status, 200);
    await internal(s.quota, '/finish', { id: (await response.json() as any).id });
  }
  assert.equal((await internal(new FreeQuota({ storage: s.storage }), '/status')).status, 429);
  assert.equal((await internal(s.quota, '/session', { ip: 'another-visitor' })).status, 429);
});

test('session expiry and per-connection caps enforced by server, not browser storage', async t => {
  const s = setup(); let now = Date.UTC(2026, 8, 17, 10);
  t.mock.method(Date, 'now', () => now);
  // Several accounts behind one connection: the per-connection cap still applies.
  const tokens: string[] = [];
  for (let i = 0; i < Math.ceil(60 / USER_DAILY_CALLS); i++) { tokens.push(await newSession(s.quota, 'test-ip', `user-${i}`)); now += 11_000; }
  const token = tokens[tokens.length - 1];
  assert.equal((await internal(s.quota, '/reserve', { token, ip: 'wrong-ip' })).status, 401);
  for (let i = 0; i < 60; i++) {
    const response = await internal(s.quota, '/reserve', { ip: 'test-ip', token: tokens[Math.floor(i / USER_DAILY_CALLS)] });
    assert.equal(response.status, 200);
    await internal(s.quota, '/finish', { id: (await response.json() as any).id });
  }
  assert.equal((await internal(s.quota, '/reserve', { ip: 'test-ip', token })).status, 429);
  assert.equal((await internal(s.quota, '/status', { ip: 'test-ip' })).status, 429);
  assert.equal((await internal(s.quota, '/status', { ip: 'another-ip' })).status, 200);
  now += 60 * 60_000;
  assert.equal((await internal(s.quota, '/reserve', { ip: 'test-ip', token })).status, 401);
});

test('provider quota 3036 blocks globally; transient capacity and invalid JSON do not trigger paid fallback', async t => {
  const s = setup();
  t.mock.method(globalThis, 'fetch', async () => Response.json({ success: true, hostname: new URL(origin).hostname, action: 'screenplay' }));
  const { token } = await (await worker.fetch(clientRequest('/session', { turnstileToken: 'test' }), s.env)).json() as any;
  let attempts = 0;
  s.env.AI.run = async () => { attempts++; throw new Error('3040: Out of capacity'); };
  assert.equal((await worker.fetch(clientRequest('/analyze', { text: sample, token }), s.env)).status, 503);
  assert.equal((await internal(s.quota, '/status')).status, 200);
  s.env.AI.run = async () => { attempts++; return { choices: [{ finish_reason: 'stop', message: { content: '{bad-json' } }] }; };
  assert.equal((await worker.fetch(clientRequest('/analyze', { text: sample, token }), s.env)).status, 503);
  s.env.AI.run = async () => { attempts++; throw new Error('3036: You have used up your daily free allocation'); };
  assert.equal((await worker.fetch(clientRequest('/analyze', { text: sample, token }), s.env)).status, 429);
  assert.equal((await worker.fetch(clientRequest('/analyze', { text: sample, token }), s.env)).status, 429);
  assert.equal(attempts, 3);
  assert.equal(isFreeQuotaError(new Error('5035: Requires Workers Paid plan')), false);
});

test('model output is strictly validated and unsupported evidence cannot add invented props', () => {
  assert.deepEqual(validateChunkResult({ synopsis: 'x', elements: [{ name: 'x', category: 'invented', evidence: 'xxx' }, ...output.elements] }, sample).elements.length, 1);
  assert.equal(validateChunkResult({ synopsis: 'x'.repeat(801), elements: [] }, sample).synopsis.length, 800);
  assert.deepEqual(validateChunkResult({ elements: [] }, sample), { synopsis: '', elements: [] });
  assert.throws(() => validateChunkResult('not an object', sample));
  assert.deepEqual(validateChunkResult(output, 'Empty scene').elements, []);
  assert.equal(validateChunkResult(output, sample).elements.length, 1);
});

test('relayed Durable Object responses (immutable headers) still get CORS', async t => {
  const s = setup();
  // In production a stub.fetch() Response has immutable headers; mimic it.
  const quota = { fetch: async (request: Request) => {
    const response = await s.quota.fetch(request);
    const headers = new Headers(response.headers);
    headers.set = () => { throw new TypeError("Can't modify immutable headers."); };
    Object.defineProperty(response, 'headers', { value: headers });
    return response;
  } };
  const env = { ...s.env, QUOTA: { idFromName: (name: string) => name, get: () => quota } };
  t.mock.method(globalThis, 'fetch', async () => Response.json({ success: true, hostname: new URL(origin).hostname, action: 'screenplay' }));
  const session = await worker.fetch(clientRequest('/session', { turnstileToken: 'test' }), env);
  assert.equal(session.status, 200);
  assert.equal(session.headers.get('Access-Control-Allow-Origin'), origin);
});

test('each account has its own daily share; guests share a smaller one', async () => {
  const s = setup();
  const reserve = async (ip: string, token: string) => {
    const response = await internal(s.quota, '/reserve', { ip, token });
    if (response.ok) await internal(s.quota, '/finish', { id: (await response.json() as any).id });
    return response;
  };
  const anna = await newSession(s.quota, 'ip-a', 'anna');
  for (let i = 0; i < USER_DAILY_CALLS; i++) assert.equal((await reserve('ip-a', anna)).status, 200);
  const blocked = await reserve('ip-a', anna);
  assert.equal(blocked.status, 429); assert.equal((await blocked.json() as any).code, 'USER_QUOTA');
  assert.equal((await internal(s.quota, '/status', { ip: 'ip-b', user: 'anna' })).status, 429);
  // Anna's usage does not consume Bruno's share.
  const bruno = await newSession(s.quota, 'ip-b', 'bruno');
  assert.equal((await reserve('ip-b', bruno)).status, 200);
  const status = await (await internal(s.quota, '/status', { ip: 'ip-b', user: 'bruno' })).json() as any;
  assert.equal(status.remainingCalls, USER_DAILY_CALLS - 1);
  const guest = await newSession(s.quota, 'ip-c');
  for (let i = 0; i < GUEST_DAILY_CALLS; i++) assert.equal((await reserve('ip-c', guest)).status, 200);
  assert.equal((await (await reserve('ip-c', guest)).json() as any).code, 'GUEST_QUOTA');
});

test('account token: verified with Supabase; anonymous accounts count as guests; bad token rejected', async t => {
  const s = setup(); let now = Date.now(); t.mock.method(Date, 'now', () => now);
  const env = { ...s.env, SUPABASE_URL: 'https://sb.test', SUPABASE_KEY: 'sb_publishable_test' };
  let user: any = { id: 'u-1', email: 'a@b.it', is_anonymous: false }; let userStatus = 200; const seen: string[] = [];
  t.mock.method(globalThis, 'fetch', async (url: string, init: any) => {
    if (String(url).startsWith('https://sb.test/auth/v1/user')) { seen.push(init.headers.Authorization); return Response.json(user, { status: userStatus }); }
    return Response.json({ success: true, hostname: new URL(origin).hostname, action: 'screenplay' });
  });
  const status = await worker.fetch(new Request('https://worker.example.workers.dev/status', {
    headers: { Origin: origin, 'CF-Connecting-IP': '192.0.2.9', Authorization: 'Bearer tok-1' } }), env);
  assert.equal((await status.json() as any).remainingCalls, USER_DAILY_CALLS);
  assert.deepEqual(seen, ['Bearer tok-1']);
  user = { id: 'anon', is_anonymous: true };
  const anonymous = await worker.fetch(clientRequest('/session', { turnstileToken: 't', accessToken: 'tok-2' }), env);
  assert.equal(anonymous.status, 200);
  userStatus = 401; now += 11_000;
  const expired = await worker.fetch(clientRequest('/session', { turnstileToken: 't', accessToken: 'tok-3' }), env);
  assert.equal(expired.status, 401); assert.equal((await expired.json() as any).code, 'LOGIN_EXPIRED');
});

test('batch answers are read in the shapes models actually return', () => {
  const part = { synopsis: 'Marco prende un orologio.', elements: output.elements };
  for (const shape of [{ parts: [{ part: 1, ...part }] }, [part], { parts: JSON.stringify([part]) }, part, { scene: [{ part: '1', ...part }] }, JSON.stringify({ parts: [part] })]) {
    assert.equal(validateBatchResult(shape, [sample])[0].elements.length, 1, JSON.stringify(shape).slice(0, 40));
  }
  assert.throws(() => validateBatchResult({ nothing: true }, [sample]));
});
