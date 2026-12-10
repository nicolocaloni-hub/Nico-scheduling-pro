import test from 'node:test';
import assert from 'node:assert/strict';
import { applyPull, planPush, recordPush, sliceOf, type CloudRow, type SyncMeta } from './cloudSync.ts';

const empty = () => ({ projects: [], scenes: {}, elements: {}, stripboards: {}, scripts: {}, calendarEvents: {}, odgs: {}, analysisResults: {} }) as any;
const project = (id: string, name = id) => ({ id, name, type: 'Film', createdAt: '2026-12-10' }) as any;
const meta = (): SyncMeta => ({ userId: 'u1', projects: {} });

test('local projects are uploaded once, then only when changed', () => {
  const state = empty(); state.projects.push(project('a')); state.scenes.a = [{ id: 's1' }];
  const m = meta();
  const first = planPush(state, m);
  assert.equal(first.length, 1);
  recordPush(m, first, [{ project_id: 'a', updated_at: 't1' }]);
  assert.equal(planPush(state, m).length, 0);
  state.scenes.a.push({ id: 's2' });
  assert.equal(planPush(state, m).length, 1);
});

test('a project from another device is downloaded', () => {
  const remote = empty(); remote.projects.push(project('b')); remote.scenes.b = [{ id: 'x' }];
  const state = empty(); const m = meta();
  const rows: CloudRow[] = [{ project_id: 'b', name: 'b', data: sliceOf(remote, 'b')!, deleted: false, updated_at: 't1' }];
  assert.equal(applyPull(state, m, rows), true);
  assert.deepEqual(state.scenes.b, [{ id: 'x' }]);
  assert.equal(planPush(state, m).length, 0); // nothing to send back
});

test('a local edit is not overwritten by an older cloud copy', () => {
  const state = empty(); state.projects.push(project('c', 'vecchio')); const m = meta();
  recordPush(m, planPush(state, m), [{ project_id: 'c', updated_at: 't1' }]);
  state.projects[0].name = 'modificato qui';
  const cloud = { project: project('c', 'altro dispositivo') };
  applyPull(state, m, [{ project_id: 'c', name: 'x', data: cloud, deleted: false, updated_at: 't2' }]);
  assert.equal(state.projects[0].name, 'modificato qui');
  assert.equal(planPush(state, m)[0].data.project.name, 'modificato qui');
});

test('deletions travel both ways', () => {
  const state = empty(); state.projects.push(project('d'), project('e')); const m = meta();
  recordPush(m, planPush(state, m), [{ project_id: 'd', updated_at: 't1' }, { project_id: 'e', updated_at: 't1' }]);
  state.projects = state.projects.filter((p: any) => p.id !== 'd');
  const push = planPush(state, m);
  assert.deepEqual(push.map(r => [r.project_id, r.deleted]), [['d', true]]);
  recordPush(m, push, [{ project_id: 'd', updated_at: 't2' }]);
  assert.equal(m.projects.d, undefined);
  applyPull(state, m, [{ project_id: 'e', name: '', data: {}, deleted: true, updated_at: 't3' }]);
  assert.equal(state.projects.length, 0);
});
