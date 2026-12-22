import test from 'node:test';
import assert from 'node:assert/strict';

const mem = new Map<string, string>();
(globalThis as any).localStorage = {
  getItem: (k: string) => mem.get(k) ?? null,
  setItem: (k: string, v: string) => { mem.set(k, v); },
  removeItem: (k: string) => { mem.delete(k); },
};

const { db, parseBackup } = await import('./store.ts');

test('backup round-trip restores projects and scenes', async () => {
  const p = await db.createProject('Film Test', 'Lungometraggio' as any);
  const backup = db.exportBackup();
  await db.deleteProject(p.id);
  assert.equal((await db.getProjects()).length, 0);
  db.importBackup(backup);
  assert.deepEqual((await db.getProjects()).map(x => x.name), ['Film Test']);
});

test('invalid backups are rejected and leave data untouched', async () => {
  const before = db.exportBackup();
  assert.throws(() => db.importBackup('non json'), /JSON non leggibile/);
  assert.throws(() => db.importBackup('{"foo":1}'), /non è un backup/);
  assert.throws(() => parseBackup('{"projects":[],"scenes":[]}'), /scenes/);
  assert.equal(JSON.parse(db.exportBackup()).data.projects.length, JSON.parse(before).data.projects.length);
});

test('print setup survives a new script import and the analysis reset', async () => {
  const p = await db.createProject('Stampa', 'Lungometraggio' as any);
  const printSetup = { includeExtraBanners: true, daySettings: { '2026-12-10': { startTime: '07:00' } } };
  await db.savePrintSetup(p.id, printSetup);
  // Print settings alone are not an analysis.
  assert.equal(await db.getAnalysisResult(p.id), null);
  const analysis = { summary: { sceneCount: 0, locationCount: 0, castCount: 0, propsCount: 0 }, data: { scenes: [], elements: [], sceneElements: {}, warnings: [] } };
  await db.saveImportedScript(p.id, [], [], 'copione.pdf', analysis as any);
  assert.deepEqual(await db.getPrintSetup(p.id), printSetup);
  assert.equal((await db.getAnalysisResult(p.id))?.summary.sceneCount, 0);
  await db.clearAnalysisResult(p.id);
  assert.equal(await db.getAnalysisResult(p.id), null);
  assert.deepEqual(await db.getPrintSetup(p.id), printSetup);
});

test('a damaged database is set aside, and the sync cannot read it as "everything deleted"', async () => {
  const key = 'nico_schedule_pro_db_v2';
  mem.set(key, '{"projects":[{"id":"a"');
  mem.set('nsp_cloud_meta_v1', '{"userId":"u","projects":{"a":{}}}');
  assert.deepEqual(await db.getProjects(), []);
  assert.equal(mem.get('nico_schedule_pro_db_v2_damaged'), '{"projects":[{"id":"a"');
  assert.equal(mem.has('nsp_cloud_meta_v1'), false);
  await db.createProject('Nuovo', 'Lungometraggio' as any);
  mem.delete(key);
  assert.deepEqual(await db.getProjects(), []);   // the empty state is never shared between calls
});
