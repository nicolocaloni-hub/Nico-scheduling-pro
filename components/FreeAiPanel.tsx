import React, { useEffect, useRef, useState } from 'react';
import type { FreeAiStatus } from '../services/freeAiContract';

interface TurnstileApi {
  render(container: HTMLElement, options: Record<string, unknown>): string;
  remove(id: string): void;
}
declare global { interface Window { turnstile?: TurnstileApi } }
let scriptPromise: Promise<void> | undefined;
function loadTurnstile(): Promise<void> {
  if (window.turnstile) return Promise.resolve();
  if (!scriptPromise) scriptPromise = new Promise<void>((resolve, reject) => {
    const script = document.createElement('script');
    script.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
    script.async = true;
    script.onload = () => resolve();
    script.onerror = () => { script.remove(); scriptPromise = undefined; reject(new Error('Verifica anti-bot non caricata. Ricarica la pagina o usa lo spoglio locale.')); };
    document.head.appendChild(script);
  });
  return scriptPromise;
}
type Mode = 'local' | 'ai' | 'openrouter';
export interface OpenRouterState { connected: boolean; notice: string | null; connect: () => void; disconnect: () => void }
export function FreeAiPanel({ mode, setMode, status, busy, consent, setConsent, onToken, tokenVersion, refresh, openRouter }: {
  mode: Mode; setMode: (mode: Mode) => void; openRouter: OpenRouterState;
  status: FreeAiStatus; busy: boolean; consent: boolean; setConsent: (consent: boolean) => void;
  onToken: (token: string) => void; tokenVersion: number; refresh: () => void;
}) {
  const container = useRef<HTMLDivElement>(null);
  const [widgetError, setWidgetError] = useState('');
  const showWidget = mode === 'ai' && consent && status.available && !busy;
  useEffect(() => {
    let cancelled = false; let widget: string | undefined;
    onToken(''); setWidgetError('');
    if (showWidget && status.siteKey) loadTurnstile().then(() => {
      if (cancelled || !container.current) return;
      widget = window.turnstile!.render(container.current, {
        sitekey: status.siteKey, action: 'screenplay', theme: 'auto',
        callback: (token: string) => { if (!cancelled) onToken(token); },
        'expired-callback': () => onToken(''),
        'error-callback': () => { onToken(''); setWidgetError('Verifica anti-bot non riuscita. Premi Aggiorna disponibilità per riprovare.'); },
      });
    }).catch(error => { if (!cancelled) setWidgetError(error.message); });
    return () => { cancelled = true; if (widget !== undefined) window.turnstile?.remove(widget); };
  }, [showWidget, status.siteKey, tokenVersion, onToken]);

  const notReady = status.code === 'NOT_CONFIGURED';
  const option = (value: Mode, title: string, desc: string, disabled = false) => (
    <label className={`relative flex gap-3 rounded-xl border p-4 transition-colors ${
      disabled ? 'opacity-60 cursor-not-allowed' : 'cursor-pointer'
    } ${mode === value ? 'border-blue-600 bg-blue-50 dark:bg-blue-950/40 ring-1 ring-blue-600' : 'border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900 hover:border-gray-400 dark:hover:border-gray-600'}`}>
      <input type="radio" name="analysisMode" className="mt-1 accent-blue-600" checked={mode === value} disabled={disabled} onChange={() => setMode(value)} />
      <span className="flex flex-col gap-0.5">
        <span className="font-bold text-gray-900 dark:text-white">{title}</span>
        <span className="text-sm text-gray-600 dark:text-gray-400">{desc}</span>
      </span>
    </label>
  );

  return <section aria-label="Modalità di analisi" className="flex flex-col gap-3 text-sm">
    <fieldset disabled={busy} className="grid gap-3 sm:grid-cols-3">
      <legend className="text-xs font-bold uppercase tracking-widest text-gray-500 dark:text-gray-400 mb-2">Come analizzarla</legend>
      {option('local', 'Sul dispositivo', 'Il file non lascia il tuo dispositivo. Riconosce scene, personaggi e ottavi. Sempre disponibile.')}
      {option('ai', notReady ? 'Con AI · presto disponibile' : 'Con AI gratuita', 'In più: sinossi ed elementi di spoglio (oggetti, veicoli, costumi). Il testo viene inviato a Cloudflare.', notReady && mode !== 'ai')}
      {option('openrouter', 'Con il tuo OpenRouter', openRouter.connected ? 'Account collegato. Usa i modelli gratuiti di OpenRouter con i limiti del tuo account.' : 'Collega gratis il tuo account OpenRouter: sinossi ed elementi di spoglio senza dipendere dalla quota condivisa.')}
    </fieldset>
    {openRouter.notice === 'failed' && <p role="alert" className="text-red-700 dark:text-red-400">Collegamento a OpenRouter non riuscito. Riprova da “Con il tuo OpenRouter”.</p>}
    {mode === 'openrouter' && <div className="rounded-xl border border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900 p-4 space-y-3 text-gray-800 dark:text-gray-200">
      {openRouter.connected ? <>
        <p role="status" className="font-semibold">Account OpenRouter collegato su questo dispositivo.</p>
        <label className="flex items-start gap-2"><input className="mt-1 accent-blue-600" type="checkbox" checked={consent} disabled={busy} onChange={e => setConsent(e.target.checked)} />
          <span>Acconsento all’invio del testo del copione a OpenRouter e ai fornitori dei suoi modelli gratuiti, e ho l’autorizzazione a condividerlo. Il file originale non viene caricato.</span>
        </label>
        <p className="text-gray-600 dark:text-gray-400">Vengono usati solo modelli gratuiti: nessun addebito. I modelli disponibili cambiano nel tempo e alcuni fornitori gratuiti possono conservare i testi: per copioni riservati usa lo spoglio sul dispositivo.</p>
        <button type="button" disabled={busy} className="underline font-semibold disabled:opacity-50" onClick={openRouter.disconnect}>Scollega OpenRouter</button>
      </> : <>
        <p>Accedi o registrati gratis su OpenRouter: tornerai qui con l’account collegato. Non serve inserire chiavi né carte.</p>
        <button type="button" disabled={busy} onClick={openRouter.connect}
          className="h-11 px-5 inline-flex items-center rounded-lg bg-blue-600 text-white font-semibold hover:bg-blue-700 disabled:opacity-50">Collega OpenRouter</button>
      </>}
    </div>}
    {mode === 'ai' && <div className="rounded-xl border border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900 p-4 space-y-3 text-gray-800 dark:text-gray-200">
      <p role="status" aria-live="polite" className="font-semibold">{status.message}</p>
      {status.retryAt && !status.available && <p>Nuova verifica automatica: {new Date(status.retryAt).toLocaleString('it-IT')}.</p>}
      {status.remainingCalls !== undefined && status.available && <p className="text-gray-600 dark:text-gray-400">
        {status.message.includes('personale')
          ? <>Parti disponibili oggi con il tuo account: {status.remainingCalls}. Un copione può richiederne diverse.</>
          : <>Parti disponibili oggi nella riserva ospiti: {status.remainingCalls}, condivise con tutti. <a href="#/account" className="underline font-semibold">Accedi</a> per avere la tua quota personale.</>}
      </p>}
      {!notReady && <button type="button" disabled={busy} className="underline font-semibold disabled:opacity-50" onClick={refresh}>Aggiorna disponibilità</button>}
      {status.available && <label className="flex items-start gap-2"><input className="mt-1 accent-blue-600" type="checkbox" checked={consent} disabled={busy} onChange={e => setConsent(e.target.checked)} />
        <span>Acconsento all’invio del testo del copione a Cloudflare per l’analisi e ho l’autorizzazione a condividerlo. Il file originale non viene caricato.</span>
      </label>}
      {showWidget && <div ref={container} className="min-h-16" />}
      {widgetError && <p role="alert" className="text-red-700 dark:text-red-400">{widgetError}</p>}
      {status.available && <p className="text-gray-600 dark:text-gray-400">Se la quota termina a metà, i risultati parziali restano qui: riprendi dopo il rinnovo. Il progetto si aggiorna solo ad analisi completa.</p>}
    </div>}
  </section>;
}
