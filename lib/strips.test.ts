import test from 'node:test';
import assert from 'node:assert/strict';
import { stripTone, sceneEighths, formatEighths, parseDay } from './strips.ts';

test('strip tones follow the standard convention, EST and EXT both exterior', () => {
  assert.equal(stripTone('INT', 'GIORNO'), 'int-day');
  assert.equal(stripTone('EST', 'GIORNO'), 'ext-day');
  assert.equal(stripTone('EXT', 'GIORNO'), 'ext-day');
  assert.equal(stripTone('INT', 'NOTTE'), 'int-night');
  assert.equal(stripTone('EST', 'NOTTE'), 'ext-night');
  assert.equal(stripTone('INT/EST', 'NOTTE'), 'int-night');
  assert.equal(stripTone('EST', ''), 'other');
});

test('eighths parse, fall back and format', () => {
  assert.equal(sceneEighths({ pageCountInEighths: '2 4/8' }), 20);
  assert.equal(sceneEighths({ pageCountInEighths: '0 3/8' }), 3);
  assert.equal(sceneEighths({ pageCountInEighths: '5/8' }), 5);
  assert.equal(sceneEighths({ pageCountInEighths: '2' }), 16);
  assert.equal(sceneEighths({ pageCountInEighths: 'boh', pages: 1.25 }), 10);
  assert.equal(formatEighths(3 + 5 + 10), '2 2/8');
  assert.equal(formatEighths(4), '4/8');
  assert.equal(formatEighths(16), '2');
  assert.equal(formatEighths(0), '0');
});

test('parseDay keeps the calendar day', () => {
  const d = parseDay('2027-03-28');
  assert.deepEqual([d.getFullYear(), d.getMonth(), d.getDate()], [2027, 2, 28]);
});
