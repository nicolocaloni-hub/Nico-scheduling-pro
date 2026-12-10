

import { Plus, Trash2, Users, RefreshCw } from 'lucide-react';
import { type Odg } from './useOdg';

/** Ordine del giorno: Convocazioni cast. */
export function OdgCastSection({ odg }: { odg: Odg }) {
  const {
    odgData,
    addCallEntry,
    removeCallEntry,
    updateCallEntry,
    syncFromPdl,
  } = odg;
  // Rendered only inside `odgData && …` in ODGPage.
  if (!odgData) return null;
  return (
    <>
          {/* Sezione 3: Convocazioni Cast */}
          <section className="space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-4">
                <div className="flex items-center gap-2 text-gray-900 dark:text-white font-black uppercase tracking-tight">
                  <div className="w-8 h-8 rounded-lg bg-purple-50 dark:bg-purple-900/30 flex items-center justify-center text-purple-600">
                    <Users size={18} />
                  </div>
                  <h2>Convocazioni Cast</h2>
                </div>
                <button 
                  onClick={syncFromPdl}
                  className="p-1.5 rounded-full bg-gray-100 dark:bg-gray-800 text-gray-400 hover:text-blue-500 transition-colors"
                  title="Sincronizza dal PDL"
                >
                  <RefreshCw size={14} />
                </button>
              </div>
              <button 
                onClick={() => addCallEntry('cast')}
                className="text-xs font-bold text-purple-600 hover:underline flex items-center gap-1"
              >
                <Plus size={14} />
                <span>Aggiungi Attore</span>
              </button>
            </div>
            <div className="bg-white dark:bg-gray-900 rounded-3xl border border-gray-100 dark:border-gray-800 shadow-sm overflow-x-auto">
              <table className="w-full text-left text-sm min-w-[800px]">
                <thead className="bg-gray-50 dark:bg-gray-800/50 text-[10px] font-black text-gray-400 uppercase tracking-widest">
                  <tr>
                    <th className="px-4 py-3">Personaggio / Attore</th>
                    <th className="px-2 py-3">Scene</th>
                    <th className="px-2 py-3">Pick-Up</th>
                    <th className="px-2 py-3">Trucco</th>
                    <th className="px-2 py-3">Cost.</th>
                    <th className="px-2 py-3">Pronto</th>
                    <th className="px-2 py-3">Set</th>
                    <th className="px-2 py-3 w-10"></th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-50 dark:divide-gray-800">
                  {odgData.castCalls.map(c => (
                    <tr key={c.id}>
                      <td className="px-4 py-3 min-w-[200px]">
                        <div className="flex flex-col gap-1">
                          <input 
                            type="text" 
                            value={c.role}
                            onChange={(e) => updateCallEntry('cast', c.id, 'role', e.target.value)}
                            className="w-full bg-transparent border-none p-0 focus:ring-0 text-sm font-black uppercase tracking-tight text-gray-900 dark:text-white"
                            placeholder="PERSONAGGIO"
                          />
                          <input 
                            type="text" 
                            value={c.name}
                            onChange={(e) => updateCallEntry('cast', c.id, 'name', e.target.value)}
                            className="w-full bg-blue-50/50 dark:bg-blue-900/10 border-none px-2 py-0.5 focus:ring-0 text-[11px] text-blue-700 dark:text-blue-400 font-bold placeholder:text-blue-300 dark:placeholder:text-blue-700/50 rounded"
                            placeholder="Attore..."
                          />
                        </div>
                      </td>
                      <td className="px-2 py-2">
                        <input type="text" value={c.scenes || ''} onChange={(e) => updateCallEntry('cast', c.id, 'scenes', e.target.value)} className="w-12 bg-transparent border-none p-0 focus:ring-0 text-xs text-center" placeholder="1,2" />
                      </td>
                      <td className="px-2 py-2">
                        <input type="time" value={c.pickupTime || ''} onChange={(e) => updateCallEntry('cast', c.id, 'pickupTime', e.target.value)} className="w-16 bg-transparent border-none p-0 focus:ring-0 text-xs" />
                      </td>
                      <td className="px-2 py-2">
                        <input type="time" value={c.makeupTime || ''} onChange={(e) => updateCallEntry('cast', c.id, 'makeupTime', e.target.value)} className="w-16 bg-transparent border-none p-0 focus:ring-0 text-xs" />
                      </td>
                      <td className="px-2 py-2">
                        <input type="time" value={c.costumeTime || ''} onChange={(e) => updateCallEntry('cast', c.id, 'costumeTime', e.target.value)} className="w-16 bg-transparent border-none p-0 focus:ring-0 text-xs" />
                      </td>
                      <td className="px-2 py-2">
                        <input type="time" value={c.readyTime || ''} onChange={(e) => updateCallEntry('cast', c.id, 'readyTime', e.target.value)} className="w-16 bg-transparent border-none p-0 focus:ring-0 text-xs font-bold text-blue-600" />
                      </td>
                      <td className="px-2 py-2">
                        <input type="time" value={c.setTime || ''} onChange={(e) => updateCallEntry('cast', c.id, 'setTime', e.target.value)} className="w-16 bg-transparent border-none p-0 focus:ring-0 text-xs" />
                      </td>
                      <td className="px-2 py-2">
                        <button onClick={() => removeCallEntry('cast', c.id)} className="text-red-400 hover:text-red-600">
                          <Trash2 size={14} />
                        </button>
                      </td>
                    </tr>
                  ))}
                  {odgData.castCalls.length === 0 && (
                    <tr>
                      <td colSpan={6} className="px-4 py-8 text-center text-gray-400 text-xs italic">
                        Nessun attore inserito. Clicca "+" per aggiungere.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </section>

    </>
  );
}
