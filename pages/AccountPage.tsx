import React, { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Cloud, CloudOff, Loader2, LogOut, UserRound } from 'lucide-react';
import { Button } from '../components/Button';
import { getCloud, sendPasswordReset, signIn, signOut, signUp, subscribeCloud, updatePassword, type CloudState } from '../services/cloud';
import { GUEST_DAILY_CALLS, USER_DAILY_CALLS } from '../services/freeAiContract';

export const useCloud = (): CloudState => {
  const [state, setState] = useState(getCloud);
  useEffect(() => subscribeCloud(setState), []);
  return state;
};

type Mode = 'login' | 'signup' | 'forgot';
const input = 'w-full bg-white dark:bg-gray-950 border border-gray-300 dark:border-gray-700 rounded-lg px-4 h-12 text-gray-900 dark:text-white focus:outline-none focus:border-blue-600 focus:ring-1 focus:ring-blue-600';
const label = 'flex flex-col gap-1.5 text-sm font-semibold text-gray-800 dark:text-gray-200';

export const AccountPage: React.FC = () => {
  const cloud = useCloud();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const resetMode = params.has('reset');
  const [mode, setMode] = useState<Mode>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const signedIn = cloud.status !== 'guest';

  const run = async (work: () => Promise<void>) => {
    setBusy(true); setError(''); setNotice('');
    try { await work(); } catch (err) { setError(err instanceof Error ? err.message : 'Operazione non riuscita. Riprova.'); }
    finally { setBusy(false); }
  };

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    if (mode === 'forgot') return run(async () => {
      await sendPasswordReset(email);
      setNotice('Se l’email è registrata, riceverai un link per scegliere una nuova password.');
    });
    if (mode === 'signup') return run(async () => {
      if (await signUp(email, password) === 'confirm') {
        setNotice('Account creato. Apri il link che ti abbiamo inviato per email, poi accedi.');
        setMode('login');
      } else navigate('/projects');
    });
    return run(async () => { await signIn(email, password); navigate('/projects'); });
  };

  if (resetMode && signedIn) {
    return (
      <div className="max-w-md flex flex-col gap-6">
        <header className="flex flex-col gap-1">
          <span className="text-xs font-semibold text-gray-500 dark:text-gray-400 uppercase tracking-widest">Account</span>
          <h1 className="text-3xl font-extrabold tracking-tight">Nuova password</h1>
        </header>
        <form className="flex flex-col gap-4" onSubmit={event => { event.preventDefault(); run(async () => { await updatePassword(password); navigate('/account'); setNotice('Password aggiornata.'); }); }}>
          <label className={label}>Nuova password
            <input className={input} type="password" autoComplete="new-password" minLength={8} required value={password} onChange={e => setPassword(e.target.value)} />
          </label>
          {error && <p role="alert" className="text-sm text-red-700 dark:text-red-400">{error}</p>}
          <Button type="submit" disabled={busy} className="h-12">{busy ? 'Salvataggio…' : 'Salva password'}</Button>
        </form>
      </div>
    );
  }

  if (signedIn) {
    const syncing = cloud.status === 'syncing';
    return (
      <div className="max-w-xl flex flex-col gap-6">
        <header className="flex flex-col gap-1">
          <span className="text-xs font-semibold text-gray-500 dark:text-gray-400 uppercase tracking-widest">Account SmartSet</span>
          <h1 className="text-3xl font-extrabold tracking-tight break-all">{cloud.email}</h1>
        </header>
        <section className="rounded-xl border border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900 p-5 flex flex-col gap-3 text-sm">
          <p role="status" aria-live="polite" className="flex items-center gap-2 font-semibold">
            {syncing ? <Loader2 size={18} className="animate-spin" aria-hidden="true" />
              : cloud.status === 'error' ? <CloudOff size={18} className="text-red-600" aria-hidden="true" />
              : <Cloud size={18} className="text-blue-600" aria-hidden="true" />}
            {syncing ? 'Salvataggio online in corso…' : cloud.status === 'error' ? 'Salvataggio online non riuscito' : 'Progetti salvati nel tuo account'}
          </p>
          {cloud.error && <p className="text-red-700 dark:text-red-400">{cloud.error}</p>}
          <p className="text-gray-600 dark:text-gray-400">Ogni modifica viene salvata online dopo pochi secondi. Accedi da un altro dispositivo per ritrovare i tuoi progetti.</p>
          <p className="text-gray-600 dark:text-gray-400">AI gratuita: hai una quota personale di {USER_DAILY_CALLS} parti di copione al giorno.</p>
        </section>
        {notice && <p role="status" className="text-sm text-gray-700 dark:text-gray-300">{notice}</p>}
        {error && <p role="alert" className="text-sm text-red-700 dark:text-red-400">{error}</p>}
        <div className="flex flex-col gap-2">
          <Button variant="secondary" disabled={busy} className="h-12 self-start" onClick={() => run(async () => { await signOut(); navigate('/projects'); })}>
            <LogOut size={18} aria-hidden="true" /> {busy ? 'Uscita…' : 'Esci'}
          </Button>
          <p className="text-xs text-gray-500 dark:text-gray-400">Uscendo, i progetti restano nel tuo account e vengono tolti da questo dispositivo.</p>
        </div>
      </div>
    );
  }

  const titles: Record<Mode, string> = { login: 'Accedi', signup: 'Crea un account', forgot: 'Password dimenticata' };
  return (
    <div className="max-w-md flex flex-col gap-6">
      <header className="flex flex-col gap-1">
        <span className="text-xs font-semibold text-gray-500 dark:text-gray-400 uppercase tracking-widest">Account SmartSet · facoltativo</span>
        <h1 className="text-3xl font-extrabold tracking-tight">{titles[mode]}</h1>
        <p className="text-sm text-gray-600 dark:text-gray-400">
          Con un account i progetti sono salvati online e hai una quota AI personale ({USER_DAILY_CALLS} parti al giorno).
          Senza account tutto resta su questo dispositivo e l’AI usa una riserva comune ({GUEST_DAILY_CALLS} parti al giorno per tutti gli ospiti).
        </p>
      </header>

      {mode !== 'forgot' && (
        <div role="tablist" aria-label="Accesso" className="grid grid-cols-2 rounded-lg border border-gray-300 dark:border-gray-700 p-1 bg-white dark:bg-gray-900">
          {(['login', 'signup'] as const).map(m => (
            <button key={m} type="button" role="tab" aria-selected={mode === m} onClick={() => { setMode(m); setError(''); setNotice(''); }}
              className={`h-10 rounded-md text-sm font-semibold ${mode === m ? 'bg-blue-600 text-white' : 'text-gray-700 dark:text-gray-300'}`}>
              {m === 'login' ? 'Accedi' : 'Registrati'}
            </button>
          ))}
        </div>
      )}

      <form className="flex flex-col gap-4" onSubmit={submit}>
        <label className={label}>Email
          <input className={input} type="email" autoComplete="email" required value={email} onChange={e => setEmail(e.target.value)} />
        </label>
        {mode !== 'forgot' && (
          <label className={label}>Password
            <input className={input} type="password" autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
              minLength={mode === 'signup' ? 8 : undefined} required value={password} onChange={e => setPassword(e.target.value)} />
            {mode === 'signup' && <span className="text-xs font-normal text-gray-500 dark:text-gray-400">Almeno 8 caratteri.</span>}
          </label>
        )}
        {error && <p role="alert" className="text-sm text-red-700 dark:text-red-400">{error}</p>}
        {notice && <p role="status" className="text-sm text-gray-700 dark:text-gray-300">{notice}</p>}
        <Button type="submit" disabled={busy} className="h-12">
          <UserRound size={18} aria-hidden="true" />
          {busy ? 'Attendi…' : mode === 'login' ? 'Accedi' : mode === 'signup' ? 'Crea account' : 'Invia link'}
        </Button>
      </form>

      <div className="flex flex-col items-start gap-2 text-sm">
        {mode === 'login' && <button type="button" className="underline font-semibold" onClick={() => { setMode('forgot'); setError(''); setNotice(''); }}>Password dimenticata?</button>}
        {mode === 'forgot' && <button type="button" className="underline font-semibold" onClick={() => { setMode('login'); setError(''); setNotice(''); }}>Torna all’accesso</button>}
        <p className="text-gray-500 dark:text-gray-400">I progetti già presenti su questo dispositivo vengono aggiunti al tuo account quando accedi.</p>
      </div>
    </div>
  );
};
