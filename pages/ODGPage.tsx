import React from 'react';
import { Save, FileText, ChevronLeft, RefreshCw, Download } from 'lucide-react';
import { Button } from '../components/Button';
import { ODGPrintTemplate } from '../components/ODGPrintTemplate';
import { OdgInfoSection } from './odg/OdgInfoSection';
import { OdgStaffSection } from './odg/OdgStaffSection';
import { OdgScenesSection } from './odg/OdgScenesSection';
import { OdgCastSection } from './odg/OdgCastSection';
import { OdgCrewSection } from './odg/OdgCrewSection';
import { OdgDepartmentNotes } from './odg/OdgDepartmentNotes';
import { OdgLogisticsSection } from './odg/OdgLogisticsSection';
import { OdgCrewModal } from './odg/OdgCrewModal';
import { useOdg } from './odg/useOdg';

export const ODGPage: React.FC = () => {
  const odg = useOdg();
  const {
    navigate,
    projects,
    selectedProjectId,
    setSelectedProjectId,
    selectedDate,
    setSelectedDate,
    loading,
    saving,
    odgData,
    projectScenes,
    elements,
    handleSave,
    syncFromPdl,
    handleExportPDF,
  } = odg;

  if (loading && projects.length === 0) {
    return <div className="p-8 text-center">Caricamento...</div>;
  }

  return (
    <div className="max-w-4xl mx-auto py-8 px-4 space-y-8 pb-32">
      {/* Back Button */}
      <button 
        onClick={() => navigate('/')}
        className="flex items-center gap-2 text-gray-400 hover:text-gray-900 dark:hover:text-white transition-colors group"
      >
        <div className="w-8 h-8 rounded-full bg-gray-100 dark:bg-gray-800 flex items-center justify-center group-hover:bg-gray-200 dark:group-hover:bg-gray-700">
          <ChevronLeft size={18} />
        </div>
        <span className="text-xs font-bold uppercase tracking-widest">Torna alla Suite</span>
      </button>

      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-gray-200 dark:border-gray-800 pb-6">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-blue-600 dark:text-blue-400 font-bold text-xs uppercase tracking-widest">
            <FileText size={14} />
            <span>Ordine del Giorno</span>
          </div>
          <h1 className="text-3xl font-black text-gray-900 dark:text-white uppercase tracking-tighter">ODG DAILY</h1>
          <p className="text-gray-500 dark:text-gray-400 text-sm">Compila il programma di lavoro per questa giornata di riprese.</p>
        </div>
        
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex flex-col gap-1">
            <label className="text-[10px] font-bold text-gray-400 uppercase">Progetto</label>
            <select 
              value={selectedProjectId}
              onChange={(e) => setSelectedProjectId(e.target.value)}
              className="bg-gray-100 dark:bg-gray-800 border-none rounded-lg text-sm font-bold p-2 focus:ring-2 focus:ring-blue-500"
            >
              {projects.length === 0 && <option value="generic">Nuovo ODG</option>}
              {projects.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
              {projects.length > 0 && <option value="generic">+ Nuovo ODG (Libero)</option>}
            </select>
          </div>
          <div className="flex flex-col gap-1">
            <label className="text-[10px] font-bold text-gray-400 uppercase">Data</label>
            <input 
              type="date"
              value={selectedDate}
              onChange={(e) => setSelectedDate(e.target.value)}
              className="bg-gray-100 dark:bg-gray-800 border-none rounded-lg text-sm font-bold p-2 focus:ring-2 focus:ring-blue-500"
            />
          </div>
          <Button variant="secondary" onClick={syncFromPdl} disabled={selectedProjectId === 'generic'} className="h-10" title={selectedProjectId === 'generic' ? "Crea scene manualmente per ODG liberi" : "Sincronizza scene e cast dal PDL"}>
            <RefreshCw size={18} />
            <span className="hidden md:inline">Sincronizza</span>
          </Button>
          <Button variant="secondary" onClick={handleSave} disabled={saving} className="h-10">
            <Save size={18} className={saving ? 'animate-spin' : ''} />
            <span className="hidden md:inline">{saving ? 'Salvataggio...' : 'Salva'}</span>
          </Button>
          <Button onClick={handleExportPDF} className="h-10 bg-blue-600 hover:bg-blue-700">
            <Download size={18} />
            <span>Esporta PDF</span>
          </Button>
        </div>
      </div>

      {odgData && (
        <div className="space-y-10">
          <OdgInfoSection odg={odg} />
          <OdgStaffSection odg={odg} />
          <OdgScenesSection odg={odg} />
          <OdgCastSection odg={odg} />
          <OdgCrewSection odg={odg} />
          <OdgDepartmentNotes odg={odg} />
          <OdgLogisticsSection odg={odg} />
          {/* Riepilogo e Export */}
          <div className="pt-10 border-t border-gray-200 dark:border-gray-800 flex flex-col items-center gap-6">
            <div className="text-center space-y-2">
              <h3 className="text-xl font-black text-gray-900 dark:text-white uppercase tracking-tight">Pronto per il set?</h3>
              <p className="text-gray-500 dark:text-gray-400 text-sm">Verifica i dati e genera il PDF professionale da condividere con la troupe.</p>
            </div>
            <div className="flex gap-4">
              <Button onClick={handleSave} variant="secondary" disabled={saving} className="h-12 px-8">
                <Save size={18} />
                <span>{saving ? 'Salvataggio...' : 'Salva'}</span>
              </Button>
              <Button onClick={handleExportPDF} className="h-12 px-8 bg-blue-600 hover:bg-blue-700">
                <Download size={18} />
                <span>Esporta PDF</span>
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* Hidden Print Template */}
      <div id="odg-print-container" style={{ position: 'absolute', left: '-9999px', top: 0 }}>
        {odgData && <ODGPrintTemplate data={odgData} projectScenes={projectScenes} elements={elements} />}
      </div>

      <OdgCrewModal odg={odg} />
    </div>
  );
};

