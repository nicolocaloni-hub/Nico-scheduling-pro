

import { Plus, Trash2, Info } from 'lucide-react';
import { Button } from '../../components/Button';
import { type Odg } from './useOdg';

/** Ordine del giorno: Informazioni generali. */
export function OdgInfoSection({ odg }: { odg: Odg }) {
  const {
    logoInputRef,
    odgData,
    touchedTimeFields,
    handleTimeFieldTouch,
    updateField,
    handleLogoUpload,
  } = odg;
  // Rendered only inside `odgData && …` in ODGPage.
  if (!odgData) return null;
  return (
    <>
          {/* Sezione 1: Info Generali */}
          <section className="space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-gray-900 dark:text-white font-black uppercase tracking-tight">
                <div className="w-8 h-8 rounded-lg bg-blue-50 dark:bg-blue-900/30 flex items-center justify-center text-blue-600">
                  <Info size={18} />
                </div>
                <h2>Info Generali Set</h2>
              </div>
              
              <div className="flex items-center gap-4">
                {odgData.productionLogo && (
                  <div className="w-12 h-12 rounded-xl border border-gray-200 dark:border-gray-800 overflow-hidden bg-white shadow-sm">
                    <img src={odgData.productionLogo} alt="Logo" className="w-full h-full object-contain" />
                  </div>
                )}
                
                <div className="flex items-end gap-2">
                  <div className="flex flex-col items-center gap-1">
                    <span className="text-[9px] font-bold text-gray-400 uppercase whitespace-nowrap">carica logo produzione</span>
                    <input 
                      type="file" 
                      ref={logoInputRef} 
                      onChange={handleLogoUpload} 
                      accept="image/*" 
                      className="hidden" 
                    />
                    <Button 
                      variant="secondary" 
                      onClick={() => logoInputRef.current?.click()}
                      className="h-10 w-10 p-0 rounded-xl border-orange-500/20 hover:border-orange-500/50"
                    >
                      <Plus size={20} />
                    </Button>
                  </div>
                  
                  {odgData.productionLogo && (
                    <Button 
                      variant="ghost" 
                      onClick={() => updateField('productionLogo', undefined)}
                      className="h-10 w-10 p-0 text-red-500 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-900/20"
                    >
                      <Trash2 size={18} />
                    </Button>
                  )}
                </div>
              </div>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 bg-white dark:bg-gray-900 p-6 rounded-3xl border border-gray-100 dark:border-gray-800 shadow-sm">
              <div className="space-y-1">
                <label className="text-[10px] font-bold text-gray-400 uppercase">Progetto / Film</label>
                <input 
                  type="text" 
                  value={odgData.projectName}
                  onChange={(e) => updateField('projectName', e.target.value)}
                  className="w-full bg-gray-50 dark:bg-gray-800 border-none rounded-xl p-3 text-sm focus:ring-2 focus:ring-blue-500"
                />
              </div>
              <div className="space-y-1">
                <label className="text-[10px] font-bold text-gray-400 uppercase">ODG #</label>
                <input 
                  type="number" 
                  value={odgData.odgNumber || odgData.shootDayNumber}
                  onChange={(e) => updateField('odgNumber', parseInt(e.target.value))}
                  className="w-full bg-gray-50 dark:bg-gray-800 border-none rounded-xl p-3 text-sm focus:ring-2 focus:ring-blue-500"
                />
              </div>
              <div className="space-y-1">
                <label className="text-[10px] font-bold text-gray-400 uppercase">N° Giorno di Lav.</label>
                <input 
                  type="number" 
                  value={odgData.shootDayNumber}
                  onChange={(e) => updateField('shootDayNumber', parseInt(e.target.value))}
                  className="w-full bg-gray-50 dark:bg-gray-800 border-none rounded-xl p-3 text-sm focus:ring-2 focus:ring-blue-500"
                />
              </div>
              <div className="space-y-1">
                <label className="text-[10px] font-bold text-gray-400 uppercase">Campo Base / Punto di Ritrovo</label>
                <input 
                  type="text" 
                  value={odgData.baseCamp}
                  onChange={(e) => updateField('baseCamp', e.target.value)}
                  className="w-full bg-gray-50 dark:bg-gray-800 border-none rounded-xl p-3 text-sm focus:ring-2 focus:ring-blue-500"
                />
              </div>
              <div className="space-y-1">
                <label className="text-[10px] font-bold text-gray-400 uppercase">Località</label>
                <input 
                  type="text" 
                  value={odgData.locationCity}
                  onChange={(e) => updateField('locationCity', e.target.value)}
                  className="w-full bg-gray-50 dark:bg-gray-800 border-none rounded-xl p-3 text-sm focus:ring-2 focus:ring-blue-500"
                />
              </div>
              <div className="space-y-1">
                <label className="text-[10px] font-bold text-gray-400 uppercase">Location / Set Principale</label>
                <input 
                  type="text" 
                  value={odgData.mainSet}
                  onChange={(e) => updateField('mainSet', e.target.value)}
                  className="w-full bg-gray-50 dark:bg-gray-800 border-none rounded-xl p-3 text-sm focus:ring-2 focus:ring-blue-500"
                />
              </div>
              <div className="space-y-1">
                <label className="text-[10px] font-bold text-gray-400 uppercase">Indirizzo Set</label>
                <input 
                  type="text" 
                  value={odgData.setAddress}
                  onChange={(e) => updateField('setAddress', e.target.value)}
                  className="w-full bg-gray-50 dark:bg-gray-800 border-none rounded-xl p-3 text-sm focus:ring-2 focus:ring-blue-500"
                />
              </div>
              <div className="space-y-1">
                <label className="text-[10px] font-bold text-gray-400 uppercase">Metro più vicina</label>
                <input 
                  type="text" 
                  value={odgData.metroStation || ''}
                  onChange={(e) => updateField('metroStation', e.target.value)}
                  className="w-full bg-gray-50 dark:bg-gray-800 border-none rounded-xl p-3 text-sm focus:ring-2 focus:ring-blue-500"
                />
              </div>
              <div className="space-y-1">
                <label className="text-[10px] font-bold text-gray-400 uppercase">Parcheggio più vicino</label>
                <input 
                  type="text" 
                  value={odgData.parkingInfo || ''}
                  onChange={(e) => updateField('parkingInfo', e.target.value)}
                  className="w-full bg-gray-50 dark:bg-gray-800 border-none rounded-xl p-3 text-sm focus:ring-2 focus:ring-blue-500"
                />
              </div>
              <div className="space-y-1 md:col-span-2">
                <label className="text-[10px] font-bold text-gray-400 uppercase">Ospedale più vicino</label>
                <input 
                  type="text" 
                  value={odgData.hospitalInfo || ''}
                  onChange={(e) => updateField('hospitalInfo', e.target.value)}
                  className="w-full bg-gray-50 dark:bg-gray-800 border-none rounded-xl p-3 text-sm focus:ring-2 focus:ring-blue-500"
                />
              </div>
              <div className="space-y-1 md:col-span-2">
                <label className="text-[10px] font-bold text-gray-400 uppercase">Pasti Troupe</label>
                <input 
                  type="number" 
                  value={odgData.crewMeals || ''}
                  onChange={(e) => updateField('crewMeals', e.target.value)}
                  placeholder="Es. 36"
                  className="w-full bg-gray-50 dark:bg-gray-800 border-none rounded-xl p-3 text-sm focus:ring-2 focus:ring-blue-500"
                />
              </div>
              <div className="grid grid-cols-5 gap-x-2 gap-y-1 md:col-span-2">
                <label className="text-[10px] font-bold text-gray-400 uppercase leading-tight">Inizio Lav.</label>
                <label className="text-[10px] font-bold text-gray-400 uppercase leading-tight">Pronti Girare</label>
                <label className="text-[10px] font-bold text-gray-400 uppercase leading-tight">Pausa Pranzo</label>
                <label className="text-[10px] font-bold text-gray-400 uppercase leading-tight">Fine Riprese</label>
                <label className="text-[10px] font-bold text-gray-400 uppercase leading-tight">Fine Lav.</label>

                <input 
                  type="time" 
                  value={odgData.startTime}
                  onChange={(e) => { updateField('startTime', e.target.value); handleTimeFieldTouch('startTime'); }}
                  onClick={() => handleTimeFieldTouch('startTime')}
                  className={`w-full bg-gray-50 dark:bg-gray-800 rounded-xl p-3 text-sm focus:ring-2 focus:ring-blue-500 transition-all ${touchedTimeFields['startTime'] ? 'ring-2 ring-blue-500 border-none' : 'border-none'}`}
                />
                <input 
                  type="time" 
                  value={odgData.readyToShootTime || ''}
                  onChange={(e) => { updateField('readyToShootTime', e.target.value); handleTimeFieldTouch('readyToShootTime'); }}
                  onClick={() => handleTimeFieldTouch('readyToShootTime')}
                  className={`w-full bg-gray-50 dark:bg-gray-800 rounded-xl p-3 text-sm focus:ring-2 focus:ring-blue-500 transition-all ${touchedTimeFields['readyToShootTime'] ? 'ring-2 ring-blue-500 border-none' : 'border-none'}`}
                />
                <input 
                  type="time" 
                  value={odgData.lunchTime}
                  onChange={(e) => { updateField('lunchTime', e.target.value); handleTimeFieldTouch('lunchTime'); }}
                  onClick={() => handleTimeFieldTouch('lunchTime')}
                  className={`w-full bg-gray-50 dark:bg-gray-800 rounded-xl p-3 text-sm focus:ring-2 focus:ring-blue-500 transition-all ${touchedTimeFields['lunchTime'] ? 'ring-2 ring-blue-500 border-none' : 'border-none'}`}
                />
                <input 
                  type="time" 
                  value={odgData.wrapTime || ''}
                  onChange={(e) => { updateField('wrapTime', e.target.value); handleTimeFieldTouch('wrapTime'); }}
                  onClick={() => handleTimeFieldTouch('wrapTime')}
                  className={`w-full bg-gray-50 dark:bg-gray-800 rounded-xl p-3 text-sm focus:ring-2 focus:ring-blue-500 transition-all ${touchedTimeFields['wrapTime'] ? 'ring-2 ring-blue-500 border-none' : 'border-none'}`}
                />
                <input 
                  type="time" 
                  value={odgData.endTime}
                  onChange={(e) => { updateField('endTime', e.target.value); handleTimeFieldTouch('endTime'); }}
                  onClick={() => handleTimeFieldTouch('endTime')}
                  className={`w-full bg-gray-50 dark:bg-gray-800 rounded-xl p-3 text-sm focus:ring-2 focus:ring-blue-500 transition-all ${touchedTimeFields['endTime'] ? 'ring-2 ring-blue-500 border-none' : 'border-none'}`}
                />
              </div>
            </div>
          </section>

    </>
  );
}
