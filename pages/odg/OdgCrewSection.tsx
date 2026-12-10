

import { Plus, Trash2, Users, RefreshCw, Download } from 'lucide-react';
import { type Odg } from './useOdg';

/** Ordine del giorno: Convocazioni troupe. */
export function OdgCrewSection({ odg }: { odg: Odg }) {
  const {
    setShowCrewModal,
    setSelectedDepartment,
    isImportingCrew,
    crewFileInputRef,
    odgData,
    removeCallEntry,
    updateCallEntry,
    handleCrewImport,
  } = odg;
  // Rendered only inside `odgData && …` in ODGPage.
  if (!odgData) return null;
  return (
    <>
          {/* Sezione 4: Convocazioni Troupe */}
          <section className="space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-gray-900 dark:text-white font-black uppercase tracking-tight">
                <div className="w-8 h-8 rounded-lg bg-orange-50 dark:bg-orange-900/30 flex items-center justify-center text-orange-600">
                  <Users size={18} />
                </div>
                <h2>Convocazioni Troupe</h2>
              </div>
              <div className="flex items-center gap-4">
                <label className="text-xs font-bold text-orange-600 hover:underline flex items-center gap-1 cursor-pointer">
                  {isImportingCrew ? (
                    <RefreshCw size={14} className="animate-spin" />
                  ) : (
                    <Download size={14} />
                  )}
                  <span>{isImportingCrew ? 'Importazione...' : 'Importa'}</span>
                  <input
                    type="file"
                    ref={crewFileInputRef}
                    onChange={handleCrewImport}
                    accept=".pdf,application/pdf"
                    className="hidden"
                    disabled={isImportingCrew}
                  />
                </label>
                <button 
                  onClick={() => {
                    setSelectedDepartment(null);
                    setShowCrewModal(true);
                  }}
                  className="text-xs font-bold text-orange-600 hover:underline flex items-center gap-1"
                >
                  <Plus size={14} />
                  <span>Aggiungi Reparto</span>
                </button>
              </div>
            </div>
            <div className="bg-white dark:bg-gray-900 rounded-3xl border border-gray-100 dark:border-gray-800 shadow-sm overflow-x-auto">
              <table className="w-full text-left text-sm min-w-[600px]">
                <thead className="bg-gray-50 dark:bg-gray-800/50 text-[10px] font-black text-gray-400 uppercase tracking-widest">
                  <tr>
                    <th className="px-4 py-3">Qualifica / Reparto</th>
                    <th className="px-4 py-3">Nome</th>
                    <th className="px-4 py-3">Conv.</th>
                    <th className="px-4 py-3">Note / Logistica</th>
                    <th className="px-4 py-3 w-10"></th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-50 dark:divide-gray-800">
                  {odgData.crewCalls.map(c => (
                    <tr key={c.id}>
                      <td className="px-4 py-2">
                        <div className="flex flex-col">
                          <input
                            type="text"
                            value={c.department || ''}
                            onChange={(e) => updateCallEntry('crew', c.id, 'department', e.target.value)}
                            className="w-full bg-transparent border-none p-0 focus:ring-0 text-[9px] text-gray-400 font-bold uppercase"
                            placeholder="Reparto"
                            aria-label="Reparto troupe"
                          />
                          <input 
                            type="text" 
                            value={c.role}
                            onChange={(e) => updateCallEntry('crew', c.id, 'role', e.target.value)}
                            className="w-full bg-transparent border-none p-0 focus:ring-0 text-sm font-medium"
                            placeholder="es. Regista"
                          />
                        </div>
                      </td>
                      <td className="px-4 py-2">
                        <input 
                          type="text" 
                          value={c.name}
                          onChange={(e) => updateCallEntry('crew', c.id, 'name', e.target.value)}
                          className="w-full bg-transparent border-none p-0 focus:ring-0 text-sm"
                          placeholder="Nome Cognome"
                        />
                      </td>
                      <td className="px-4 py-2">
                        <input 
                          type="time" 
                          value={c.callTime}
                          onChange={(e) => updateCallEntry('crew', c.id, 'callTime', e.target.value)}
                          className="w-full bg-transparent border-none p-0 focus:ring-0 text-sm"
                        />
                      </td>
                      <td className="px-4 py-2">
                        <input 
                          type="text" 
                          value={c.notes || ''}
                          onChange={(e) => updateCallEntry('crew', c.id, 'notes', e.target.value)}
                          className="w-full bg-transparent border-none p-0 focus:ring-0 text-xs text-gray-500"
                          placeholder="es. Arrivo diretto"
                        />
                      </td>
                      <td className="px-4 py-2">
                        <button onClick={() => removeCallEntry('crew', c.id)} className="text-red-400 hover:text-red-600">
                          <Trash2 size={14} />
                        </button>
                      </td>
                    </tr>
                  ))}
                  {odgData.crewCalls.length === 0 && (
                    <tr>
                      <td colSpan={5} className="px-4 py-8 text-center text-gray-400 text-xs italic">
                        Nessun reparto inserito. Clicca "+" per aggiungere.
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
