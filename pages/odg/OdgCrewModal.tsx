

import { ODGCallEntry } from '../../types';
import { ChevronDown, ChevronLeft } from 'lucide-react';
import { CREW_DEPARTMENTS, type Odg } from './useOdg';

/** Ordine del giorno: Scelta ruolo troupe. */
export function OdgCrewModal({ odg }: { odg: Odg }) {
  const {
    showCrewModal,
    setShowCrewModal,
    selectedDepartment,
    setSelectedDepartment,
    odgData,
    setOdgData,
  } = odg;
  return (
    <>
      {/* Crew Modal */}
      {showCrewModal && (
        <div 
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          onClick={() => {
            setShowCrewModal(false);
            setSelectedDepartment(null);
          }}
        >
          <div 
            className="bg-white dark:bg-gray-900 border-2 border-orange-500/20 dark:border-orange-500/30 rounded-3xl shadow-[0_0_50px_-12px_rgba(0,0,0,0.5)] w-full max-w-[320px] overflow-hidden flex flex-col max-h-[60vh]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="p-5 border-b border-gray-100 dark:border-gray-800 flex justify-between items-center bg-gray-50/50 dark:bg-gray-800/50">
              <h3 className="text-sm font-black uppercase tracking-widest text-orange-600 dark:text-orange-500">
                {selectedDepartment ? selectedDepartment : 'Aggiungi Reparto'}
              </h3>
              <button 
                onClick={() => {
                  if (selectedDepartment) {
                    setSelectedDepartment(null);
                  } else {
                    setShowCrewModal(false);
                  }
                }}
                className="text-gray-400 hover:text-gray-600 p-1"
              >
                {selectedDepartment ? <ChevronLeft size={20} /> : <span className="text-lg">✕</span>}
              </button>
            </div>
            
            <div className="p-4 overflow-y-auto flex-1 custom-scrollbar">
              {!selectedDepartment ? (
                <div className="grid grid-cols-1 gap-2">
                  {Object.keys(CREW_DEPARTMENTS).map(dept => (
                    <button
                      key={dept}
                      onClick={() => setSelectedDepartment(dept)}
                      className="p-3 text-left bg-gray-50 dark:bg-gray-800/50 hover:bg-orange-50 dark:hover:bg-orange-900/20 rounded-xl font-bold text-[11px] uppercase tracking-wider transition-all border border-transparent hover:border-orange-200 dark:hover:border-orange-800 flex justify-between items-center group"
                    >
                      <span className="group-hover:text-orange-600 transition-colors">{dept}</span>
                      <ChevronDown size={14} className="-rotate-90 text-gray-300 group-hover:text-orange-400" />
                    </button>
                  ))}
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-2">
                  {CREW_DEPARTMENTS[selectedDepartment].map(role => (
                    <button
                      key={role}
                      onClick={() => {
                        if (!odgData) return;
                        const newEntry: ODGCallEntry = {
                          id: Date.now().toString() + Math.random().toString(36).substring(7),
                          role: role,
                          name: '',
                          department: selectedDepartment,
                          callTime: odgData.startTime || '08:00',
                          readyTime: odgData.startTime || '08:00',
                          notes: ''
                        };
                        setOdgData({
                          ...odgData,
                          crewCalls: [...odgData.crewCalls, newEntry]
                        });
                        setShowCrewModal(false);
                        setSelectedDepartment(null);
                      }}
                      className="p-3 text-left bg-gray-50 dark:bg-gray-800/50 hover:bg-orange-50 dark:hover:bg-orange-900/20 rounded-xl text-xs font-medium transition-all border border-transparent hover:border-orange-200 dark:hover:border-orange-800"
                    >
                      {role}
                    </button>
                  ))}
                  <button
                    onClick={() => {
                      if (!odgData) return;
                      const newEntry: ODGCallEntry = {
                        id: Date.now().toString() + Math.random().toString(36).substring(7),
                        role: '',
                        name: '',
                        department: selectedDepartment,
                        callTime: odgData.startTime || '08:00',
                        readyTime: odgData.startTime || '08:00',
                        notes: ''
                      };
                      setOdgData({
                        ...odgData,
                        crewCalls: [...odgData.crewCalls, newEntry]
                      });
                      setShowCrewModal(false);
                      setSelectedDepartment(null);
                    }}
                    className="p-3 text-left bg-gray-50 dark:bg-gray-800/50 hover:bg-orange-50 dark:hover:bg-orange-900/20 rounded-xl text-xs font-medium transition-all italic text-gray-400 border border-transparent hover:border-orange-200 dark:hover:border-orange-800"
                  >
                    + Altro (inserisci manualmente)
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
