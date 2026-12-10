/**
 * App dialogs instead of the browser's alert/confirm. Plain TypeScript (no React) so that
 * services like the store can use it too; components/DialogHost renders the queue.
 */
export type Dialog =
  | { id: number; kind: 'confirm'; title: string; message: string; confirmText: string; danger: boolean; resolve: (ok: boolean) => void }
  | { id: number; kind: 'error'; title: string; message: string; resolve: (ok: boolean) => void }
  | { id: number; kind: 'notice'; message: string };

let queue: Dialog[] = [];
let nextId = 1;
const listeners = new Set<(dialogs: Dialog[]) => void>();
const emit = () => listeners.forEach(listener => listener(queue));

export const subscribeDialogs = (listener: (dialogs: Dialog[]) => void) => { listeners.add(listener); listener(queue); return () => { listeners.delete(listener); }; };
export const closeDialog = (id: number, ok = false) => {
  const dialog = queue.find(d => d.id === id);
  queue = queue.filter(d => d.id !== id);
  if (dialog && dialog.kind !== 'notice') dialog.resolve(ok);
  emit();
};

/** Asks for confirmation. Resolves true only if the user confirms. */
export function confirmDialog(options: { title: string; message: string; confirmText?: string; danger?: boolean }): Promise<boolean> {
  return new Promise(resolve => {
    queue = [...queue, { id: nextId++, kind: 'confirm', confirmText: 'Continua', danger: false, ...options, resolve }];
    emit();
  });
}

/** Shows an error that the user must acknowledge. */
export function showError(message: string, title = 'Qualcosa non ha funzionato'): Promise<boolean> {
  return new Promise(resolve => { queue = [...queue, { id: nextId++, kind: 'error', title, message, resolve }]; emit(); });
}

/** Short confirmation that disappears by itself. */
export function showNotice(message: string) {
  const id = nextId++;
  queue = [...queue, { id, kind: 'notice', message }];
  emit();
  setTimeout(() => closeDialog(id), 4000);
}
