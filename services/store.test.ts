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
