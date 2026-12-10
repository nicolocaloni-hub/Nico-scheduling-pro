

import { MapPin } from 'lucide-react';
import { type Odg } from './useOdg';

/** Ordine del giorno: Note logistiche. */
export function OdgLogisticsSection({ odg }: { odg: Odg }) {
  const {
    odgData,
    updateField,
  } = odg;
  // Rendered only inside `odgData && …` in ODGPage.
  if (!odgData) return null;
  return (
    <>
          <section className="space-y-4">
            <div className="flex items-center gap-2 text-gray-900 dark:text-white font-black uppercase tracking-tight">
              <div className="w-8 h-8 rounded-lg bg-gray-50 dark:bg-gray-800 flex items-center justify-center text-gray-600">
                <MapPin size={18} />
              </div>
              <h2>Note Logistiche & Varie</h2>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="space-y-1">
                <label className="text-[10px] font-bold text-gray-400 uppercase">Trasporti e Parcheggi</label>
                <textarea 
                  value={odgData.transportNotes}
                  onChange={(e) => updateField('transportNotes', e.target.value)}
                  rows={3}
                  className="w-full bg-white dark:bg-gray-900 border border-gray-100 dark:border-gray-800 rounded-2xl p-4 text-sm focus:ring-2 focus:ring-blue-500 shadow-sm"
                  placeholder="Info su parcheggi, navette, permessi ZTL..."
                />
              </div>
              <div className="space-y-1">
                <label className="text-[10px] font-bold text-gray-400 uppercase">Meteo e Note Tecniche</label>
                <textarea 
                  value={odgData.weatherNotes}
                  onChange={(e) => updateField('weatherNotes', e.target.value)}
                  rows={3}
                  className="w-full bg-white dark:bg-gray-900 border border-gray-100 dark:border-gray-800 rounded-2xl p-4 text-sm focus:ring-2 focus:ring-blue-500 shadow-sm"
                  placeholder="Previsioni meteo, necessità gruppi elettrogeni, acqua..."
                />
              </div>
              <div className="space-y-1">
                <label className="text-[10px] font-bold text-gray-400 uppercase">Comparse / Figurazioni / Animali / Veicoli</label>
                <textarea 
                  value={odgData.backgroundNotes}
                  onChange={(e) => updateField('backgroundNotes', e.target.value)}
                  rows={3}
                  className="w-full bg-white dark:bg-gray-900 border border-gray-100 dark:border-gray-800 rounded-2xl p-4 text-sm focus:ring-2 focus:ring-blue-500 shadow-sm"
                  placeholder="Dettagli su figurazioni speciali, animali sul set, veicoli di scena..."
                />
              </div>
              <div className="space-y-1">
                <label className="text-[10px] font-bold text-gray-400 uppercase">Note Produzione / Numeri Utili</label>
                <textarea 
                  value={odgData.productionNotes}
                  onChange={(e) => updateField('productionNotes', e.target.value)}
                  rows={3}
                  className="w-full bg-white dark:bg-gray-900 border border-gray-100 dark:border-gray-800 rounded-2xl p-4 text-sm focus:ring-2 focus:ring-blue-500 shadow-sm"
                  placeholder="Numeri di telefono produzione, aiuto regia, emergenza..."
                />
              </div>
            </div>
          </section>

    </>
  );
}
