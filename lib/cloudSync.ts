import type { DBState } from '../services/store.ts';
import type { Project } from '../types.ts';

/**
 * Pure sync rules between the local DB (localStorage) and the account table
 * `scheduling_projects` (one row per user and project). No network here.
 *
 * Rule: a project changed on this device since the last sync is never overwritten by the cloud;
 * it is pushed instead (the most recent writer wins). Unchanged projects follow the cloud.
 */
export const SECTIONS = ['scenes', 'elements', 'stripboards', 'scripts', 'calendarEvents', 'odgs', 'analysisResults'] as const;
export type Slice = { project: Project } & { [K in typeof SECTIONS[number]]?: unknown };
export interface SyncMeta { userId: string; projects: Record<string, { hash: string; cloudAt: string }> }
export interface CloudRow { project_id: string; name: string; data: Slice | Record<string, never>; deleted: boolean; updated_at: string }
export interface PushRow { project_id: string; name: string; data: Slice | Record<string, never>; deleted: boolean }

export function sliceOf(state: DBState, id: string): Slice | null {
  const project = state.projects.find(p => p.id === id);
  if (!project) return null;
  const slice: Slice = { project };
  for (const key of SECTIONS) {
    const value = (state[key] as Record<string, unknown> | undefined)?.[id];
    if (value !== undefined) slice[key] = value;
  }
  return slice;
}

export function removeProject(state: DBState, id: string) {
  state.projects = state.projects.filter(p => p.id !== id);
  for (const key of SECTIONS) if (state[key]) delete (state[key] as Record<string, unknown>)[id];
}

export function putSlice(state: DBState, slice: Slice) {
  const id = slice.project.id;
  const index = state.projects.findIndex(p => p.id === id);
  if (index >= 0) state.projects[index] = slice.project; else state.projects.push(slice.project);
  for (const key of SECTIONS) {
    const section = ((state as unknown as Record<string, Record<string, unknown>>)[key] ??= {});
    if (slice[key] === undefined) delete section[id]; else section[id] = slice[key];
  }
}

/** FNV-1a over the JSON text: only used to notice local changes, not for security. */
export function hashText(text: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) { h ^= text.charCodeAt(i); h = Math.imul(h, 0x01000193); }
  return `${(h >>> 0).toString(16)}:${text.length}`;
}
export const hashSlice = (slice: Slice) => hashText(JSON.stringify(slice));

const isSlice = (data: unknown): data is Slice =>
  !!data && typeof data === 'object' && !!(data as Slice).project && typeof (data as Slice).project.id === 'string';

/** Applies cloud rows to the local state. Returns true if the local state changed. */
export function applyPull(state: DBState, meta: SyncMeta, rows: CloudRow[]): boolean {
  let changed = false;
  for (const row of rows) {
    const id = row.project_id;
    const known = meta.projects[id];
    const local = sliceOf(state, id);
    const localUnchanged = !!known && !!local && hashSlice(local) === known.hash;
    if (known && known.cloudAt === row.updated_at) continue; // nothing new in the cloud
    if (row.deleted) {
      // Deleted elsewhere: drop the local copy unless it was edited here in the meantime.
      if (local && (localUnchanged || !known)) { removeProject(state, id); changed = true; }
      if (!local || localUnchanged || !known) delete meta.projects[id];
      continue;
    }
    if (!isSlice(row.data) || row.data.project.id !== id) continue;
    if (local && !localUnchanged) continue; // edited here: the push will win
    putSlice(state, row.data);
    meta.projects[id] = { hash: hashSlice(row.data), cloudAt: row.updated_at };
    changed = true;
  }
  return changed;
}

/** Rows to send: new or changed projects, plus tombstones for projects deleted on this device. */
export function planPush(state: DBState, meta: SyncMeta): PushRow[] {
  const rows: PushRow[] = [];
  for (const project of state.projects) {
    const slice = sliceOf(state, project.id)!;
    if (meta.projects[project.id]?.hash !== hashSlice(slice)) {
      rows.push({ project_id: project.id, name: project.name || '', data: slice, deleted: false });
    }
  }
  for (const id of Object.keys(meta.projects)) {
    if (!state.projects.some(p => p.id === id)) rows.push({ project_id: id, name: '', data: {}, deleted: true });
  }
  return rows;
}

/** Records a successful push. A row changed again during the request keeps its new hash pending. */
export function recordPush(meta: SyncMeta, sent: PushRow[], saved: { project_id: string; updated_at: string }[]) {
  const at = new Map(saved.map(r => [r.project_id, r.updated_at]));
  for (const row of sent) {
    const cloudAt = at.get(row.project_id);
    if (!cloudAt) continue;
    if (row.deleted) delete meta.projects[row.project_id];
    else meta.projects[row.project_id] = { hash: hashSlice(row.data as Slice), cloudAt };
  }
}
