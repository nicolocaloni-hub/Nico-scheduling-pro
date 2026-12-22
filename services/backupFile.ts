import { localISODate } from '../lib/date';
import { db } from './store';

/** Downloads every project of this browser as one JSON file. */
export function downloadBackup() {
  const url = URL.createObjectURL(new Blob([db.exportBackup()], { type: 'application/json' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = `nico-scheduling-pro-backup-${localISODate()}.json`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);   // Safari starts the download late
}
