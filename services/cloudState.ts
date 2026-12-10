/**
 * Account status without the Supabase library: the menu, the AI panel and the analysis read it,
 * so guests never download the account code. services/cloud.ts (loaded at startup in the
 * background) is the only writer.
 */
export type SyncStatus = 'guest' | 'syncing' | 'synced' | 'error';
export interface CloudState { status: SyncStatus; email: string | null; error: string | null }

let cloud: CloudState = { status: 'guest', email: null, error: null };
let accessToken = '';
const listeners = new Set<(state: CloudState) => void>();

export const getCloud = () => cloud;
export const setCloud = (next: Partial<CloudState>) => { cloud = { ...cloud, ...next }; listeners.forEach(l => l(cloud)); };
export const subscribeCloud = (listener: (state: CloudState) => void) => { listeners.add(listener); return () => { listeners.delete(listener); }; };

/** Token of the signed-in account, sent to the AI service for the personal quota ('' for guests). */
export const getAccessToken = () => accessToken;
export const setAccessToken = (token: string) => { accessToken = token; };
