import test from 'node:test';
import assert from 'node:assert/strict';
import { castCall, castOfScenes } from './odgCast.ts';

const el = (id: string, category: string) => ({ id, name: id, category, projectId: 'p' }) as any;
const scene = (...elementIds: string[]) => ({ elementIds }) as any;

test('cast is collected once per character, props and unknown ids are ignored', () => {
  const elements = [el('anna', 'Cast'), el('auto', 'Veicoli'), el('luca', 'personaggio')];
  assert.deepEqual(castOfScenes([scene('anna', 'auto'), scene('luca', 'anna', 'sparito'), {} as any], elements).map(e => e.id), ['anna', 'luca']);
  assert.equal(castCall(elements[0]).role, 'anna');
});
