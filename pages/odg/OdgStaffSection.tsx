

import { Users } from 'lucide-react';
import { type Odg } from './useOdg';

/** Ordine del giorno: Responsabili e meteo. */
export function OdgStaffSection({ odg }: { odg: Odg }) {
  const {
    odgData,
    updateField,
  } = odg;
  // Rendered only inside `odgData && …` in ODGPage.
  if (!odgData) return null;
  return (
    <>
          {/* Sezione Nuova: Responsabili e Meteo */}
          <section className="space-y-4">
            <div className="flex items-center gap-2 text-gray-900 dark:text-white font-black uppercase tracking-tight">
              <div className="w-8 h-8 rounded-lg bg-gray-50 dark:bg-gray-800 flex items-center justify-center text-gray-600">
                <Users size={18} />
              </div>
              <h2>Responsabili</h2>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 bg-white dark:bg-gray-900 p-6 rounded-3xl border border-gray-100 dark:border-gray-800 shadow-sm">
              <div className="space-y-1">
                <label className="text-[10px] font-bold text-gray-400 uppercase">Produttore Esecutivo</label>
                <input 
                  type="text" 
                  value={odgData.executiveProducer || ''} 
                  onChange={(e) => updateField('executiveProducer', e.target.value)} 
                  placeholder="es. Nome e cognome, Numero di Telefono"
                  className="w-full bg-gray-50 dark:bg-gray-800 border-none rounded-xl p-2 text-xs" 
                />
              </div>
              <div className="space-y-1">
                <label className="text-[10px] font-bold text-gray-400 uppercase">Organizzatrice Prod.</label>
                <input 
                  type="text" 
                  value={odgData.productionOrganizer || ''} 
                  onChange={(e) => updateField('productionOrganizer', e.target.value)} 
                  placeholder="es. Nome e cognome, Numero di Telefono"
                  className="w-full bg-gray-50 dark:bg-gray-800 border-none rounded-xl p-2 text-xs" 
                />
              </div>
              <div className="space-y-1">
                <label className="text-[10px] font-bold text-gray-400 uppercase">Regista</label>
                <input 
                  type="text" 
                  value={odgData.director || ''} 
                  onChange={(e) => updateField('director', e.target.value)} 
                  placeholder="es. Nome e cognome, Numero di Telefono"
                  className="w-full bg-gray-50 dark:bg-gray-800 border-none rounded-xl p-2 text-xs" 
                />
              </div>
              <div className="space-y-1">
                <label className="text-[10px] font-bold text-gray-400 uppercase">Aiuto Regia</label>
                <input 
                  type="text" 
                  value={odgData.assistantDirector || ''} 
                  onChange={(e) => updateField('assistantDirector', e.target.value)} 
                  placeholder="es. Nome e cognome, Numero di Telefono"
                  className="w-full bg-gray-50 dark:bg-gray-800 border-none rounded-xl p-2 text-xs" 
                />
              </div>
              <div className="space-y-1">
                <label className="text-[10px] font-bold text-gray-400 uppercase">DoP</label>
                <input 
                  type="text" 
                  value={odgData.dop || ''} 
                  onChange={(e) => updateField('dop', e.target.value)} 
                  placeholder="es. Nome e cognome"
                  className="w-full bg-gray-50 dark:bg-gray-800 border-none rounded-xl p-2 text-xs" 
                />
              </div>
              <div className="space-y-1">
                <label className="text-[10px] font-bold text-gray-400 uppercase">Fonico</label>
                <input 
                  type="text" 
                  value={odgData.soundMixer || ''} 
                  onChange={(e) => updateField('soundMixer', e.target.value)} 
                  placeholder="es. Nome e cognome"
                  className="w-full bg-gray-50 dark:bg-gray-800 border-none rounded-xl p-2 text-xs" 
                />
              </div>
              <div className="space-y-1">
                <label className="text-[10px] font-bold text-gray-400 uppercase">Scenografia</label>
                <input 
                  type="text" 
                  value={odgData.productionDesigner || ''} 
                  onChange={(e) => updateField('productionDesigner', e.target.value)} 
                  placeholder="es. Nome e cognome"
                  className="w-full bg-gray-50 dark:bg-gray-800 border-none rounded-xl p-2 text-xs" 
                />
              </div>
              <div className="space-y-1">
                <label className="text-[10px] font-bold text-gray-400 uppercase">Costumista</label>
                <input 
                  type="text" 
                  value={odgData.costumeDesigner || ''} 
                  onChange={(e) => updateField('costumeDesigner', e.target.value)} 
                  placeholder="es. Nome e cognome"
                  className="w-full bg-gray-50 dark:bg-gray-800 border-none rounded-xl p-2 text-xs" 
                />
              </div>
              <div className="space-y-1">
                <label className="text-[10px] font-bold text-gray-400 uppercase">Meteo</label>
                <input 
                  type="text" 
                  value={odgData.weather || ''} 
                  onChange={(e) => updateField('weather', e.target.value)} 
                  placeholder="pioggia, nuvoloso, soleggiato ecc."
                  className="w-full bg-gray-50 dark:bg-gray-800 border-none rounded-xl p-2 text-xs" 
                />
              </div>
              <div className="space-y-1">
                <label className="text-[10px] font-bold text-gray-400 uppercase">Temperatura (Max / Min)</label>
                <div className="flex gap-2">
                  <input type="text" placeholder="Max" value={odgData.weatherMaxTemp || ''} onChange={(e) => updateField('weatherMaxTemp', e.target.value)} className="w-1/2 bg-gray-50 dark:bg-gray-800 border-none rounded-xl p-2 text-xs" />
                  <input type="text" placeholder="Min" value={odgData.weatherMinTemp || ''} onChange={(e) => updateField('weatherMinTemp', e.target.value)} className="w-1/2 bg-gray-50 dark:bg-gray-800 border-none rounded-xl p-2 text-xs" />
                </div>
              </div>
              <div className="space-y-1">
                <label className="text-[10px] font-bold text-gray-400 uppercase">Alba / Tramonto</label>
                <div className="flex gap-2">
                  <input type="text" placeholder="Alba" value={odgData.sunriseTime || ''} onChange={(e) => updateField('sunriseTime', e.target.value)} className="w-1/2 bg-gray-50 dark:bg-gray-800 border-none rounded-xl p-2 text-xs" />
                  <input type="text" placeholder="Tramonto" value={odgData.sunsetTime || ''} onChange={(e) => updateField('sunsetTime', e.target.value)} className="w-1/2 bg-gray-50 dark:bg-gray-800 border-none rounded-xl p-2 text-xs" />
                </div>
              </div>
              <div className="space-y-1 md:col-span-3">
                <label className="text-[10px] font-bold text-gray-400 uppercase">Motto del Giorno</label>
                <input type="text" value={odgData.mottoOfTheDay || ''} onChange={(e) => updateField('mottoOfTheDay', e.target.value)} className="w-full bg-gray-50 dark:bg-gray-800 border-none rounded-xl p-2 text-xs italic" placeholder="es. Il tempo vola quando ci si diverte!" />
              </div>
            </div>
          </section>
    </>
  );
}
