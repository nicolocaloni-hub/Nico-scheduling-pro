import test from 'node:test';
import assert from 'node:assert/strict';
import { makeAiChunks, mergeAiResults, enrichWithFreeAi, FreeAiError } from './freeAiClient.ts';
import { parseScreenplayLines } from './screenplayParser.ts';

const source = () => parseScreenplayLines(['1 INT. CUCINA - GIORNO', 'MARCO (30) prende un orologio rosso.', '2 EST. STRADA - NOTTE', 'Una radio gracchia.'].map((text, i) => ({ text, x: 50, top: 100 + i * 40, page: 1, height: 12, pageHeight: 800 })));
const output = (text: string) => ({ synopsis: 'Sinossi sintetica', elements: [{ name: text.includes('orologio') ? 'Orologio rosso' : 'Radio', category: 'Arredamento/Attrezzeria', evidence: text.includes('orologio') ? 'orologio rosso' : 'radio gracchia' }] });

test('long scenes are split without losing source, boundaries or scene association', () => {
  const text = 'A'.repeat(16000) + '\nFINALE';
  const chunks = makeAiChunks([{ scriptText: text }, { scriptText: 'Scena due' }]);
  assert.equal(chunks.length, 4);
  assert.ok(chunks.every(c => c.text.length <= 6000));
  assert.equal(chunks[0].text + chunks[1].text.slice(120) + chunks[2].text.slice(120), text);
  assert.equal(chunks[3].sceneIndex, 1);
});

test('AI merge preserves source/scene numbers/eighths, links props, rejects partial imports', () => {
  const local = source(); const before = structuredClone(local); const chunks = makeAiChunks(local.data.scenes);
  const merged = mergeAiResults(local, chunks, chunks.map(c => output(c.text)));
  assert.deepEqual(local, before);
  assert.equal(merged.data.scenes[0].scriptText, before.data.scenes[0].scriptText);
  assert.equal(merged.data.scenes[0].pageCountInEighths, before.data.scenes[0].pageCountInEighths);
  assert.ok(merged.data.sceneElements['1'].includes('Orologio rosso'));
  assert.ok(merged.data.sceneElements['2'].includes('Radio'));
  assert.throws(() => mergeAiResults(local, chunks, []));
});

test('quota interruption preserves original result and resumes only unfinished chunks in same tab', async t => {
  const storage = new Map<string, string>();
  Object.defineProperty(globalThis, 'sessionStorage', { configurable: true, value: {
    getItem: (key: string) => storage.get(key) || null, setItem: (key: string, value: string) => storage.set(key, value),
  } });
  t.after(() => { delete (globalThis as any).sessionStorage; });
  const requested: string[] = []; let block = true;
  t.mock.method(globalThis, 'fetch', async (url: string, init: RequestInit) => {
    if (url.endsWith('/session')) return Response.json({ token: 'fake-session' });
    const { text } = JSON.parse(init.body as string); requested.push(text);
    if (block && requested.length === 2) return Response.json({ code: 'QUOTA_EXHAUSTED', message: 'Quota gratuita esaurita', retryAt: Date.now() + 10000 }, { status: 429 });
    return Response.json({ result: output(text) });
  });
  const local = source(); const before = structuredClone(local);
  const options = { workerUrl: 'https://test.workers.dev', turnstileToken: 'test', signal: new AbortController().signal, onProgress: () => {} };
  await assert.rejects(enrichWithFreeAi(local, options), FreeAiError);
  assert.deepEqual(local, before);
  block = false;
  const result = await enrichWithFreeAi(local, options);
  assert.equal(requested.length, 3); assert.equal(requested[1], requested[2]);
  assert.equal(result.data.scenes.length, 2);
  await enrichWithFreeAi(local, options);
  assert.equal(requested.length, 3); // Completed analysis can be reused without new inference.
});
