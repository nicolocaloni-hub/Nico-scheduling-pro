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
export function FreeAiPanel({ mode, setMode, status, busy, consent, setConsent, onToken, tokenVersion, refresh }: {
  mode: 'local' | 'ai'; setMode: (mode: 'local' | 'ai') => void;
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

  return <section aria-label="Modalità di analisi" className="rounded-xl border border-blue-200 dark:border-blue-800 bg-blue-50 dark:bg-blue-950/30 p-4 text-sm text-blue-950 dark:text-blue-100 space-y-3">
    <fieldset disabled={busy} className="flex flex-wrap gap-4">
      <legend className="font-bold mb-2">Scegli come analizzare la sceneggiatura</legend>
      <label className="flex items-center gap-2"><input type="radio" name="analysisMode" checked={mode === 'local'} onChange={() => setMode('local')} />Locale, senza AI</label>
      <label className="flex items-center gap-2"><input type="radio" name="analysisMode" checked={mode === 'ai'} onChange={() => setMode('ai')} />AI gratuita Cloudflare</label>
    </fieldset>
    {mode === 'local' ? <p>Il PDF resta nel browser. Scene, personaggi ed elementi vengono riconosciuti con regole e dizionari, senza token né chiavi API.</p> : <>
      <p>Struttura locale + elementi e sinossi con AI. Nessun passaggio a modelli a pagamento. La quota è condivisa da tutti gli utenti, non è un credito personale.</p>
      <p role="status" aria-live="polite" className="font-semibold">{status.message}</p>
      {status.retryAt && !status.available && <p>Nuova verifica automatica: {new Date(status.retryAt).toLocaleString('it-IT')}. Il pulsante si riabilita solo dopo la conferma del servizio.</p>}
      {status.remainingCalls !== undefined && status.available && <p>Richieste disponibili nel limite di sicurezza del sito: {status.remainingCalls}. Una sceneggiatura può richiederne diverse; la quota effettiva Cloudflare può esaurirsi prima.</p>}
      <button type="button" disabled={busy} className="underline font-semibold disabled:opacity-50" onClick={refresh}>Aggiorna disponibilità</button>
      <label className="flex items-start gap-2"><input className="mt-1" type="checkbox" checked={consent} disabled={busy} onChange={e => setConsent(e.target.checked)} />
        <span>Acconsento all’invio del testo del copione a Cloudflare per l’analisi AI. Ho l’autorizzazione a condividerlo. Il PDF originale non viene caricato.</span>
      </label>
      {showWidget && <div ref={container} className="min-h-16" />}
      {widgetError && <p role="alert">{widgetError}</p>}
      <p>Se la quota termina, i risultati parziali restano in questa scheda per riprendere premendo Inizia Analisi dopo il rinnovo. Il progetto viene aggiornato solo ad analisi completa.</p>
    </>}
    <p>PDF con testo selezionabile, massimo 50 MB / 500 pagine. Scansioni e fotografie richiedono prima un OCR.</p>
  </section>;
}
