import { test } from 'node:test';
import assert from 'node:assert/strict';
import { extractJson, OPENROUTER_MODEL } from './openRouter.ts';

test('only the free router is used', () => {
  assert.equal(OPENROUTER_MODEL, 'openrouter/free');
});

test('extractJson reads plain JSON', () => {
  assert.deepEqual(extractJson('{"synopsis":"x","elements":[]}'), { synopsis: 'x', elements: [] });
});

test('extractJson strips code fences and reasoning', () => {
  const content = '<think>ragiono {non json}</think>\n```json\n{"synopsis":"Marco entra","elements":[]}\n```';
  assert.deepEqual(extractJson(content), { synopsis: 'Marco entra', elements: [] });
});

test('extractJson rejects text without an object', () => {
  assert.throws(() => extractJson('nessun risultato'));
});
