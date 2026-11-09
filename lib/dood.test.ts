import test from 'node:test';
import assert from 'node:assert/strict';
import { buildDood, doodConflicts, doodToCsv } from './dood.ts';

const days = ['2026-11-16', '2026-11-17', '2026-11-18', '2026-11-19'];
const scenes = [
  { sceneNumber: '1', shootDay: '2026-11-16', elementIds: ['mario', 'giulia'] },
  { sceneNumber: '2', shootDay: '2026-11-18', elementIds: ['mario'] },
  { sceneNumber: '3', shootDay: '2026-11-19', elementIds: ['mario'] },
  { sceneNumber: '4', elementIds: ['luca'] }, // unscheduled
];
const members = [
  { id: 'mario', name: 'MARIO', castId: 1, unavailableDays: ['2026-11-18'] },
  { id: 'giulia', name: 'GIULIA', castId: 2 },
  { id: 'luca', name: 'LUCA', castId: 3 },
];

test('codes, holds and totals follow the DOOD convention', () => {
  const [mario, giulia, luca] = buildDood(days, members, scenes);
  assert.deepEqual(days.map(d => mario.cells[d]), ['SW', 'H', 'W', 'WF']);
  assert.equal(mario.work, 3); assert.equal(mario.hold, 1);
  assert.deepEqual(days.map(d => giulia.cells[d]), ['SWF', '', '', '']);
  assert.deepEqual(days.map(d => luca.cells[d]), ['', '', '', '']);
  assert.equal(luca.start, undefined);
});

test('working on an unavailable day is a conflict', () => {
  const c = doodConflicts(buildDood(days, members, scenes));
  assert.deepEqual(c, [{ memberId: 'mario', name: 'MARIO', day: '2026-11-18', scenes: ['2'] }]);
});

test('CSV is semicolon separated with BOM', () => {
  const csv = doodToCsv(days, buildDood(days, members, scenes), (_d, i) => `G${i + 1}`);
  assert.ok(csv.startsWith('﻿N.;Cast;G1;G2;G3;G4;Lavoro'));
  assert.ok(csv.includes('1;MARIO;SW;H;W;WF;3;1;4;2026-11-16;2026-11-19'));
});
