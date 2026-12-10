

import { FileText } from 'lucide-react';
import { type Odg } from './useOdg';

/** Ordine del giorno: Note per reparti. */
export function OdgDepartmentNotes({ odg }: { odg: Odg }) {
  const {
    odgData,
    updateField,
  } = odg;
  // Rendered only inside `odgData && …` in ODGPage.
  if (!odgData) return null;
  return (
    <>
          {/* Sezione 5: Note per Reparti */}
          <section className="space-y-4">
            <div className="flex items-center gap-2 text-gray-900 dark:text-white font-black uppercase tracking-tight">
              <div className="w-8 h-8 rounded-lg bg-gray-50 dark:bg-gray-800 flex items-center justify-center text-gray-600">
                <FileText size={18} />
              </div>
              <h2>Note per Reparti & Fabbisogni</h2>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="space-y-1">
                <label className="text-[10px] font-bold text-gray-400 uppercase">Scenografia / Arredamento</label>
                <textarea value={odgData.propsNotes || ''} onChange={(e) => updateField('propsNotes', e.target.value)} rows={3} className="w-full bg-white dark:bg-gray-900 border border-gray-100 dark:border-gray-800 rounded-2xl p-4 text-sm focus:ring-2 focus:ring-blue-500 shadow-sm" placeholder="Fabbisogni di scena..." />
              </div>
              <div className="space-y-1">
                <label className="text-[10px] font-bold text-gray-400 uppercase">Suono</label>
                <textarea value={odgData.soundNotes || ''} onChange={(e) => updateField('soundNotes', e.target.value)} rows={3} className="w-full bg-white dark:bg-gray-900 border border-gray-100 dark:border-gray-800 rounded-2xl p-4 text-sm focus:ring-2 focus:ring-blue-500 shadow-sm" placeholder="Note per il reparto audio..." />
              </div>
              <div className="space-y-1">
                <label className="text-[10px] font-bold text-gray-400 uppercase">Costumi</label>
                <textarea value={odgData.costumeNotes || ''} onChange={(e) => updateField('costumeNotes', e.target.value)} rows={3} className="w-full bg-white dark:bg-gray-900 border border-gray-100 dark:border-gray-800 rounded-2xl p-4 text-sm focus:ring-2 focus:ring-blue-500 shadow-sm" placeholder="Note costumi..." />
              </div>
              <div className="space-y-1">
                <label className="text-[10px] font-bold text-gray-400 uppercase">Trucco / Parrucco</label>
                <textarea value={odgData.makeupNotes || ''} onChange={(e) => updateField('makeupNotes', e.target.value)} rows={3} className="w-full bg-white dark:bg-gray-900 border border-gray-100 dark:border-gray-800 rounded-2xl p-4 text-sm focus:ring-2 focus:ring-blue-500 shadow-sm" placeholder="Note trucco..." />
              </div>
              <div className="space-y-1">
                <label className="text-[10px] font-bold text-gray-400 uppercase">Fotografia</label>
                <textarea value={odgData.photographyNotes || ''} onChange={(e) => updateField('photographyNotes', e.target.value)} rows={3} className="w-full bg-white dark:bg-gray-900 border border-gray-100 dark:border-gray-800 rounded-2xl p-4 text-sm focus:ring-2 focus:ring-blue-500 shadow-sm" placeholder="Note fotografia..." />
              </div>
              <div className="space-y-1">
                <label className="text-[10px] font-bold text-gray-400 uppercase">Regia</label>
                <textarea value={odgData.regiaNotes || ''} onChange={(e) => updateField('regiaNotes', e.target.value)} rows={3} className="w-full bg-white dark:bg-gray-900 border border-gray-100 dark:border-gray-800 rounded-2xl p-4 text-sm focus:ring-2 focus:ring-blue-500 shadow-sm" placeholder="Note regia..." />
              </div>
              <div className="space-y-1">
                <label className="text-[10px] font-bold text-gray-400 uppercase">Animali / Veicoli / Comparse</label>
                <textarea value={odgData.animaliNotes || ''} onChange={(e) => updateField('animaliNotes', e.target.value)} rows={3} className="w-full bg-white dark:bg-gray-900 border border-gray-100 dark:border-gray-800 rounded-2xl p-4 text-sm focus:ring-2 focus:ring-blue-500 shadow-sm" placeholder="Note animali, veicoli, comparse..." />
              </div>
            </div>
          </section>

          {/* Sezione 6: Note Logistiche */}
    </>
  );
}
