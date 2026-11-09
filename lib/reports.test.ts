import test from 'node:test';
import assert from 'node:assert/strict';
import { locationReport, locationReportCsv, scheduleCsv } from './reports.ts';

const s = (n: string, loc: string, set: string, pg: string, day?: string) =>
  ({ sceneNumber: n, intExt: 'INT', dayNight: 'GIORNO', setName: set, locationName: loc, pageCountInEighths: pg, shootDay: day, elementIds: [] });
const scenes = [
  s('10', 'Via Merulana 12', 'Cucina', '2 4/8', '2026-11-16'),
  s('2', 'Via Merulana 12', 'Camera', '1 3/8', '2026-11-18'),
  s('3', 'Piazza Navona', 'Piazza', '4/8'),
];

test('location report groups, totals and flags split shoots', () => {
  const [merulana, navona] = locationReport(scenes);
  assert.equal(merulana.location, 'Via Merulana 12');
  assert.deepEqual(merulana.scenes, ['2', '10']);
  assert.deepEqual(merulana.sets, ['Camera', 'Cucina']);
  assert.equal(merulana.eighths, 31);
  assert.equal(merulana.split, true);
  assert.equal(navona.unscheduled, 1);
  assert.equal(navona.split, false);
  assert.ok(locationReportCsv(locationReport(scenes)).includes('Via Merulana 12;Camera, Cucina;2, 10;3 7/8;2026-11-16, 2026-11-18;0'));
});

test('schedule CSV keeps shooting order and lists unscheduled scenes last', () => {
  const out = scheduleCsv([{ day: '2026-11-16', label: 'G1', scenes: [scenes[0]] }], [scenes[2]], () => 'MARIO; GIULIA');
  const lines = out.replace('﻿', '').split('\r\n');
  assert.equal(lines[1], 'G1;2026-11-16;10;INT;Cucina;Via Merulana 12;GIORNO;2 4/8;"MARIO; GIULIA";');
  assert.ok(lines[2].startsWith('Da pianificare;;3;'));
});
