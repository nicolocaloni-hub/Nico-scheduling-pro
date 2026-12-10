import { createClient, type Session } from '@supabase/supabase-js';
import { onLocalChange, readState, writeState } from './store';
import { applyPull, planPush, recordPush, removeProject, type CloudRow, type SyncMeta } from '../lib/cloudSync';

/**
 * Optional SmartSet account (shared Supabase project with RunSet).
 * Guests keep working only on this device; signed-in users get their projects saved online
 * and a personal daily AI quota. The publishable key is public by design: Row Level Security
 * lets each user read and write only their own rows.
 */
export const SUPABASE_URL = 'https://fkgyrjmgyipazskqnxwd.supabase.co';
export const SUPABASE_KEY = 'sb_publishable_5QvKJlW0lDFmcmeqwMIjog_atOpG4Ar';
export const supabase = createClient(SUPABASE_URL, SUPABASE_KEY, {
  // The app handles ?code= itself (OpenRouter uses it too); see completePasswordRecovery.
  auth: { flowType: 'pkce', detectSessionInUrl: false, persistSession: true, storageKey: 'smartset-auth' },
});

const TABLE = 'scheduling_projects';
const META_KEY = 'nsp_cloud_meta_v1';

export type SyncStatus = 'guest' | 'syncing' | 'synced' | 'error';
export interface CloudState { status: SyncStatus; email: string | null; error: string | null }
let cloud: CloudState = { status: 'guest', email: null, error: null };
let session: Session | null = null;
const listeners = new Set<(state: CloudState) => void>();
const setCloud = (next: Partial<CloudState>) => { cloud = { ...cloud, ...next }; listeners.forEach(l => l(cloud)); };
export const getCloud = () => cloud;
export const subscribeCloud = (listener: (state: CloudState) => void) => { listeners.add(listener); return () => { listeners.delete(listener); }; };
export const getAccessToken = () => session?.access_token || '';

const errorText = (error: unknown) => {
  const message = (error as Error)?.message || String(error);
  if (/fetch|network/i.test(message)) return 'Connessione assente: le modifiche restano su questo dispositivo e verranno salvate appena torni online.';
  return message;
};

function loadMeta(userId: string): SyncMeta {
  let meta: SyncMeta | null = null;
  try { meta = JSON.parse(localStorage.getItem(META_KEY) || 'null'); } catch { meta = null; }
  if (meta && meta.userId === userId) return meta;
  if (meta && meta.userId !== userId) {
    // Projects of another account must not end up in this one: remove them from this device.
    const state = readState();
    Object.keys(meta.projects).forEach(id => removeProject(state, id));
    writeState(state);
  }
  return { userId, projects: {} };
}
const saveMeta = (meta: SyncMeta) => localStorage.setItem(META_KEY, JSON.stringify(meta));

async function pull(userId: string): Promise<boolean> {
  const { data, error } = await supabase.from(TABLE).select('project_id,name,data,deleted,updated_at');
  if (error) throw error;
  const state = readState();
  const meta = loadMeta(userId);
  const changed = applyPull(state, meta, (data || []) as CloudRow[]);
  if (changed) writeState(state);
  saveMeta(meta);
  return changed;
}

let pushing: Promise<void> | null = null;
let pushAgain = false;
async function push(): Promise<void> {
  if (!session) return;
  if (pushing) { pushAgain = true; return pushing; }
  const userId = session.user.id;
  pushing = (async () => {
    setCloud({ status: 'syncing', error: null });
    try {
      do {
        pushAgain = false;
        const meta = loadMeta(userId);
        // One row per request: a project with a long script can be large.
        for (const row of planPush(readState(), meta)) {
          const { data, error } = await supabase.from(TABLE)
            .upsert({ ...row, user_id: userId }, { onConflict: 'user_id,project_id' })
            .select('project_id,updated_at');
          if (error) throw error;
          recordPush(meta, [row], data || []);
          saveMeta(meta);
        }
      } while (pushAgain);
      setCloud({ status: 'synced', error: null });
    } catch (error) {
      setCloud({ status: 'error', error: errorText(error) });
      throw error;
    } finally { pushing = null; }
  })();
  return pushing;
}

let timer: ReturnType<typeof setTimeout> | undefined;
const schedulePush = () => {
  if (!session) return;
  clearTimeout(timer);
  timer = setTimeout(() => { push().catch(() => {}); }, 1500);
};
onLocalChange(schedulePush);
if (typeof window !== 'undefined') {
  window.addEventListener('online', schedulePush);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden' && session) push().catch(() => {}); });
}

async function syncAfterLogin(current: Session) {
  session = current;
  setCloud({ email: current.user.email || null, status: 'syncing', error: null });
  try { await pull(current.user.id); } catch (error) { setCloud({ status: 'error', error: errorText(error) }); return; }
  // Guest work done on this device is uploaded to the account.
  await push().catch(() => {});
}

/** Runs before the first render, so pages read already-synced data. Never blocks longer than `timeoutMs`. */
export async function startCloud(timeoutMs = 6000): Promise<void> {
  const work = (async () => {
    const { data } = await supabase.auth.getSession();
    if (data.session && !data.session.user.is_anonymous) await syncAfterLogin(data.session);
  })().catch(() => {});
  await Promise.race([work, new Promise(resolve => setTimeout(resolve, timeoutMs))]);
  supabase.auth.onAuthStateChange((event, next) => {
    if (event === 'TOKEN_REFRESHED' || event === 'USER_UPDATED') session = next;
    if (event === 'SIGNED_OUT') { session = null; setCloud({ status: 'guest', email: null, error: null }); }
  });
}

const authError = (message: string) => {
  if (/invalid login credentials/i.test(message)) return 'Email o password non corretti.';
  if (/already registered|already been registered/i.test(message)) return 'Esiste già un account con questa email: accedi.';
  if (/password should be at least|weak password/i.test(message)) return 'La password deve avere almeno 8 caratteri, con lettere e numeri.';
  if (/email not confirmed/i.test(message)) return 'Conferma prima l’indirizzo email dal link che ti abbiamo inviato.';
  if (/rate limit/i.test(message)) return 'Troppi tentativi. Riprova tra qualche minuto.';
  return message;
};

export async function signIn(email: string, password: string): Promise<void> {
  const { data, error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
  if (error) throw new Error(authError(error.message));
  await syncAfterLogin(data.session);
}

/** Returns 'confirm' when the account must be confirmed from the email before signing in. */
export async function signUp(email: string, password: string): Promise<'signed-in' | 'confirm'> {
  const { data, error } = await supabase.auth.signUp({ email: email.trim(), password,
    options: { emailRedirectTo: `${window.location.origin}/?sb_confirmed=1` } });
  if (error) throw new Error(authError(error.message));
  if (!data.session) return 'confirm';
  await syncAfterLogin(data.session);
  return 'signed-in';
}

/** Saves everything, then removes the account's projects from this device (they stay online). */
export async function signOut(): Promise<void> {
  if (session) {
    try { await push(); } catch { throw new Error('Impossibile salvare le ultime modifiche online. Controlla la connessione e riprova: non ti ho disconnesso.'); }
    const meta = loadMeta(session.user.id);
    const state = readState();
    Object.keys(meta.projects).forEach(id => removeProject(state, id));
    writeState(state);
    localStorage.removeItem(META_KEY);
    if (!state.projects.some(p => p.id === localStorage.getItem('currentProjectId'))) localStorage.removeItem('currentProjectId');
  }
  await supabase.auth.signOut();
}

export async function sendPasswordReset(email: string): Promise<void> {
  const { error } = await supabase.auth.resetPasswordForEmail(email.trim(),
    { redirectTo: `${window.location.origin}/?sb_recovery=1` });
  if (error) throw new Error(authError(error.message));
}

export async function updatePassword(password: string): Promise<void> {
  const { error } = await supabase.auth.updateUser({ password });
  if (error) throw new Error(authError(error.message));
}

/**
 * Runs once at startup. Email links come back as /?sb_recovery=1&code=... (password reset)
 * or /?sb_confirmed=1&code=... (signup confirmed). Returns true if the URL was ours.
 */
export async function completePasswordRecovery(): Promise<boolean> {
  const params = new URLSearchParams(window.location.search);
  const code = params.get('code');
  const recovery = params.has('sb_recovery');
  if (!recovery && !params.has('sb_confirmed')) return false;
  window.history.replaceState(null, '', `${window.location.origin}/#/account${recovery ? '?reset=1' : ''}`);
  // Opened in another browser the exchange fails (no PKCE verifier): the email is confirmed anyway, the user signs in.
  if (code) await supabase.auth.exchangeCodeForSession(code).catch(() => {});
  return true;
}
