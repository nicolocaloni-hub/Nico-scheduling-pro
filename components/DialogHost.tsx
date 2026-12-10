import { useEffect, useRef, useState } from 'react';
import { CircleCheck, TriangleAlert } from 'lucide-react';
import { closeDialog, subscribeDialogs, type Dialog } from '../services/dialogs';

/** Renders services/dialogs: one modal at a time (oldest first) and short notices. */
export function DialogHost() {
  const [dialogs, setDialogs] = useState<Dialog[]>([]);
  useEffect(() => subscribeDialogs(setDialogs), []);
  const modal = dialogs.find(d => d.kind !== 'notice') as Exclude<Dialog, { kind: 'notice' }> | undefined;
  const notices = dialogs.filter(d => d.kind === 'notice');
  const primary = useRef<HTMLButtonElement>(null);
  const cancel = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!modal) return;
    const previous = document.activeElement as HTMLElement | null;
    // A destructive confirm starts on Annulla: an accidental Enter must not delete anything.
    (modal.kind === 'confirm' && modal.danger ? cancel : primary).current?.focus();
    const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape') closeDialog(modal.id, false); };
    document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('keydown', onKey); previous?.focus?.(); };
  }, [modal?.id]);

  return <>
    {modal && (
      <div className="fixed inset-0 z-[200] flex items-end sm:items-center justify-center p-4 bg-black/50">
        <div role="alertdialog" aria-modal="true" aria-labelledby={`dlg-${modal.id}-t`} aria-describedby={`dlg-${modal.id}-m`}
          className="w-full max-w-sm bg-white dark:bg-gray-900 rounded-xl shadow-xl border border-gray-200 dark:border-gray-800 p-6 flex flex-col gap-4">
          <div className="flex items-start gap-3">
            {(modal.kind === 'error' || modal.danger) && <TriangleAlert size={22} className="text-red-600 shrink-0 mt-0.5" aria-hidden="true" />}
            <div className="flex flex-col gap-1.5">
              <h2 id={`dlg-${modal.id}-t`} className="text-lg font-bold text-gray-900 dark:text-white">{modal.title}</h2>
              <p id={`dlg-${modal.id}-m`} className="text-sm text-gray-700 dark:text-gray-300 whitespace-pre-line">{modal.message}</p>
            </div>
          </div>
          <div className="flex justify-end gap-2">
            {modal.kind === 'confirm' && (
              <button ref={cancel} type="button" onClick={() => closeDialog(modal.id, false)}
                className="h-11 px-4 rounded-lg border border-gray-300 dark:border-gray-700 text-sm font-semibold text-gray-900 dark:text-white hover:bg-gray-50 dark:hover:bg-gray-800">
                Annulla
              </button>
            )}
            <button ref={primary} type="button" onClick={() => closeDialog(modal.id, true)}
              className={`h-11 px-4 rounded-lg text-sm font-semibold text-white ${modal.kind === 'confirm' && modal.danger ? 'bg-red-600 hover:bg-red-700' : 'bg-blue-600 hover:bg-blue-700'}`}>
              {modal.kind === 'confirm' ? modal.confirmText : 'OK'}
            </button>
          </div>
        </div>
      </div>
    )}
    <div aria-live="polite" className="fixed bottom-20 md:bottom-6 left-1/2 -translate-x-1/2 z-[210] flex flex-col gap-2 w-[min(92vw,420px)]">
      {notices.map(n => n.kind === 'notice' && (
        <div key={n.id} role="status" className="flex items-center gap-2 rounded-lg bg-gray-900 text-white dark:bg-white dark:text-gray-900 px-4 py-3 text-sm shadow-lg">
          <CircleCheck size={18} className="shrink-0" aria-hidden="true" /> {n.message}
        </div>
      ))}
    </div>
  </>;
}
