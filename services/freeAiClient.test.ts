import test from 'node:test';
import assert from 'node:assert/strict';
import { makeAiChunks, makeBatches, mergeAiResults, enrichWithAnalyzer, enrichWithFreeAi, FreeAiError } from './freeAiClient.ts';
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

test('quota stop keeps the project untouched; resume sends only missing parts, batched; cached parts cost nothing', async t => {
  const storage = new Map<string, string>();
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: {
    getItem: (key: string) => storage.get(key) ?? null, setItem: (key: string, value: string) => storage.set(key, value),
    removeItem: (key: string) => storage.delete(key),
  } });
  t.after(() => { delete (globalThis as any).localStorage; });
  const requests: string[][] = []; let block = true;
  t.mock.method(globalThis, 'fetch', async (url: string, init: RequestInit) => {
    if (url.endsWith('/session')) return Response.json({ token: 'fake-session' });
    const { texts } = JSON.parse(init.body as string); requests.push(texts);
    if (block) return Response.json({ code: 'QUOTA_EXHAUSTED', message: 'Quota gratuita esaurita', retryAt: Date.now() + 10000 }, { status: 429 });
    return Response.json({ results: texts.map(output) });
  });
  const local = source(); const before = structuredClone(local);
  const options = { workerUrl: 'https://test.workers.dev', turnstileToken: 'test', signal: new AbortController().signal, onProgress: () => {} };
  await assert.rejects(enrichWithFreeAi(local, options), FreeAiError);
  assert.deepEqual(local, before);
  block = false;
  const result = await enrichWithFreeAi(local, options);
  assert.equal(requests.length, 2); assert.equal(requests[1].length, 2);   // both scenes in one request
  assert.ok(result.data.sceneElements['2'].includes('Radio'));
  await enrichWithFreeAi(local, options);
  assert.equal(requests.length, 2);   // already analysed: no new request
});

test('batches respect part and size limits; a truncated answer is retried in halves', async t => {
  const chunks = Array.from({ length: 8 }, (_, i) => ({ sceneIndex: i, text: 'x'.repeat(i === 7 ? 8500 : 1000) }));
  assert.deepEqual(makeBatches(chunks.map((_, i) => i), chunks), [[0, 1, 2, 3, 4, 5], [6], [7]]);
  const storage = new Map<string, string>();
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: {
    getItem: (key: string) => storage.get(key) ?? null, setItem: (key: string, value: string) => storage.set(key, value) } });
  t.after(() => { delete (globalThis as any).localStorage; });
  const sizes: number[] = [];
  const result = await enrichWithAnalyzer(source(), { signal: new AbortController().signal, onProgress: () => {}, label: 'test',
    analyze: async texts => { sizes.push(texts.length); if (texts.length > 1) throw new Error('TOO_LONG');
      return { parts: texts.map((text, i) => ({ part: i + 1, ...output(text) })) }; } });
  assert.deepEqual(sizes, [2, 1, 1]);
  assert.ok(result.data.sceneElements['1'].includes('Orologio rosso'));
});
