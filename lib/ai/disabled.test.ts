import test from 'node:test';
import assert from 'node:assert/strict';

test('every legacy Vercel AI endpoint returns 410 without outbound calls, even with keys configured', async t => {
  t.mock.method(globalThis, 'fetch', async () => { throw new Error('OUTBOUND_CALL_FORBIDDEN'); });
  for (const name of ['breakdown', 'breakdown_start', 'breakdown_status', 'breakdown_result', 'optimize-schedule', 'simple-test', 'health', 'env']) {
    const { default: handler } = await import(`../../api/ai/${name}.ts`);
    let code = 0; let result: any;
    const response = { setHeader() {}, status(value: number) { code = value; return this; }, json(value: unknown) { result = value; } };
    await handler({ method: 'POST', body: {} }, response);
    assert.equal(code, 410, name); assert.equal(result.code, 'PAID_AI_DISABLED', name);
  }
  for (const name of ['breakdown', 'suggestions', 'health', 'env']) {
    const handlers = await import(`../../app/api/ai/${name}/route.ts`);
    assert.equal((await handlers.GET()).status, 410);
    assert.equal((await handlers.POST()).status, 410);
  }
});
