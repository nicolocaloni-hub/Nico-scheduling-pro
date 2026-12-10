import React, { useEffect, useState, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { db } from '../../services/store';
import { showError } from '../../services/dialogs';
import { Project, Scene, ODGData, ODGSceneEntry, ODGCallEntry, ElementCategory, ProductionElement } from '../../types';
import { parseDocumentLocally } from '../../services/documentParser';
import html2canvas from 'html2canvas';
import jsPDF from 'jspdf';
import { localISODate } from '../../lib/date';

/** Crew roles offered by the department picker. */
export const CREW_DEPARTMENTS: Record<string, string[]> = {
  'REGIA': ['Regista', 'Aiuto Regista', 'Assistente alla Regia', "Segretaria d'edizione"],
  'PRODUZIONE': ['Produttore Esecutivo', 'Organizzatrice di Produzione', 'Direttrice di Produzione', 'Runner'],
  'FOTOGRAFIA': ['DOP', 'Operatore (Steady)', 'Assistente Operatore', 'Aiuto Operatore', 'Video assist', 'Fotografo di Scena'],
  'ELETTRICISTI': ['Gaffer', 'Elettricista', 'Grip'],
  'COSTUMI': ['Costumista'],
  'TRUCCO': ['Truccatrice'],
  'SCENOGRAFIA': ['Scenografa', 'Aiuto Scenografia'],
  'SUONO': ['Fonico', 'Microfonista'],
  'VFX': ['Supervisore effetti visivi']
};

/** All state and actions of the Ordine del giorno page; the sections only render. */
export function useOdg() {
  const navigate = useNavigate();
  const [projects, setProjects] = useState<Project[]>([]);
  const [selectedProjectId, setSelectedProjectId] = useState<string>('');
  const [selectedDate, setSelectedDate] = useState<string>(localISODate());
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [showCrewModal, setShowCrewModal] = useState(false);
  const [selectedDepartment, setSelectedDepartment] = useState<string | null>(null);
  const [isImportingCrew, setIsImportingCrew] = useState(false);
  const logoInputRef = useRef<HTMLInputElement>(null);
  const crewFileInputRef = useRef<HTMLInputElement>(null);

  // ODG State
  const [odgData, setOdgData] = useState<ODGData | null>(null);
  const [projectScenes, setProjectScenes] = useState<Scene[]>([]);
  const [elements, setElements] = useState<ProductionElement[]>([]);
  const [touchedTimeFields, setTouchedTimeFields] = useState<Record<string, boolean>>({});

  useEffect(() => {
    loadProjects();
  }, []);

  useEffect(() => {
    if (selectedProjectId && selectedDate) {
      setTouchedTimeFields({});
      loadODGData();
    }
  }, [selectedProjectId, selectedDate]);

  const handleTimeFieldTouch = (fieldName: string) => {
    if (!touchedTimeFields[fieldName]) {
      setTouchedTimeFields(prev => ({ ...prev, [fieldName]: true }));
    }
  };

  const loadProjects = async () => {
    const data = await db.getProjects();
    setProjects(data);
    
    const currentId = localStorage.getItem('currentProjectId');
    if (currentId && (data.find(p => p.id === currentId) || currentId === 'generic')) {
      setSelectedProjectId(currentId);
    } else if (data.length > 0) {
      setSelectedProjectId(data[0].id);
    } else {
      // Default to generic if no projects exist
      setSelectedProjectId('generic');
    }
    setLoading(false);
  };

  const loadODGData = async () => {
    setLoading(true);
    const existingOdg = await db.getODG(selectedProjectId, selectedDate);
    
    let scenes: Scene[] = [];
    let elementsData: ProductionElement[] = [];
    
    if (selectedProjectId !== 'generic') {
      scenes = await db.getProjectScenes(selectedProjectId);
      elementsData = await db.getElements(selectedProjectId);
    }
    
    setProjectScenes(scenes);
    setElements(elementsData);

    if (existingOdg) {
      // If ODG exists but has no cast calls, try to auto-sync from PDL to help the user
      if (existingOdg.castCalls.length === 0) {
        const dayScenesFromPdl = scenes.filter(s => s.shootDay === selectedDate);
        const castMap = new Map<string, ProductionElement>();
        dayScenesFromPdl.forEach(s => {
          (s.elementIds || []).forEach(eid => {
            const el = elementsData.find(e => e.id === eid);
            const isCast = el && (
              el.category === ElementCategory.Cast || 
              el.category?.toLowerCase() === 'cast' || 
              el.category?.toLowerCase() === 'character' ||
              el.category?.toLowerCase() === 'attore' ||
              el.category?.toLowerCase() === 'personaggio'
            );
            if (el && isCast) {
              castMap.set(el.id, el);
            }
          });
        });

        if (castMap.size > 0) {
          const syncedCast: ODGCallEntry[] = Array.from(castMap.values()).map(el => ({
            id: crypto.randomUUID(),
            role: el.name,
            name: '',
            callTime: '',
            readyTime: '',
            notes: ''
          }));
          setOdgData({ ...existingOdg, castCalls: syncedCast });
        } else {
          setOdgData(existingOdg);
        }
      } else {
        setOdgData(existingOdg);
      }
    } else {
      const project = projects.find(p => p.id === selectedProjectId);
      
      // Identify scenes for this day in PDL
      const dayScenesFromPdl = scenes.filter(s => s.shootDay === selectedDate);
      
      // Create new default ODG scenes
      const odgScenes = dayScenesFromPdl.map((s, i) => ({
        sceneId: s.id,
        selected: true,
        order: i,
        notes: ''
      }));

      // Extract unique cast members from these scenes
      const castMap = new Map<string, ProductionElement>();
      dayScenesFromPdl.forEach(s => {
        (s.elementIds || []).forEach(eid => {
          const el = elements.find(e => e.id === eid);
          const isCast = el && (
            el.category === ElementCategory.Cast || 
            el.category?.toLowerCase() === 'cast' || 
            el.category?.toLowerCase() === 'character' ||
            el.category?.toLowerCase() === 'attore' ||
            el.category?.toLowerCase() === 'personaggio'
          );
          if (el && isCast) {
            castMap.set(el.id, el);
          }
        });
      });

      setOdgData({
        id: crypto.randomUUID(),
        projectId: selectedProjectId,
        date: selectedDate,
        shootDayNumber: 1, 
        projectName: project?.name || '',
        director: '',
        odgNumber: 1,
        baseCamp: '',
        locationCity: '',
        mainSet: '',
        setAddress: '',
        startTime: '08:00',
        readyToShootTime: '10:30',
        lunchTime: '13:00',
        wrapTime: '18:30',
        endTime: '19:00',
        metroStation: '',
        parkingInfo: '',
        hospitalInfo: '',
        executiveProducer: '',
        productionOrganizer: '',
        assistantDirector: '',
        dop: '',
        soundMixer: '',
        productionDesigner: '',
        costumeDesigner: '',
        weatherMaxTemp: '',
        weatherMinTemp: '',
        weather: '',
        sunriseTime: '',
        sunsetTime: '',
        mottoOfTheDay: '',
        scenes: odgScenes,
        castCalls: Array.from(castMap.values()).map(el => ({
          id: crypto.randomUUID(),
          role: el.name, // Character name from breakdown
          name: '', // Actor name to be filled by user
          callTime: '',
          readyTime: '',
          notes: ''
        })),
        crewCalls: [],
        transportNotes: '',
        weatherNotes: '',
        backgroundNotes: '',
        productionNotes: '',
        propsNotes: '',
        soundNotes: '',
        costumeNotes: '',
        makeupNotes: '',
        photographyNotes: '',
        regiaNotes: '',
        animaliNotes: ''
      });
    }
    setLoading(false);
  };

  const handleSave = async () => {
    if (!odgData) return;
    setSaving(true);
    await db.saveODG(odgData);
    setSaving(false);
    // Show a small toast or feedback if possible, but for now just stop loading
  };

  const updateField = <K extends keyof ODGData>(field: K, value: ODGData[K]) => {
    if (!odgData) return;
    setOdgData({ ...odgData, [field]: value });
  };

  const addManualScene = () => {
    if (!odgData) return;
    const newSceneId = 'manual-' + crypto.randomUUID();
    const newManualScene: ODGSceneEntry = {
      sceneId: newSceneId,
      selected: true,
      order: odgData.scenes.length,
      isManual: true,
      manualData: {
        sceneNumber: '1',
        slugline: 'NUOVA SCENA',
        intExt: 'INT',
        dayNight: 'GIORNO',
        locationName: '',
        castIds: '',
        pages: '1',
      }
    };
    setOdgData({
      ...odgData,
      scenes: [...odgData.scenes, newManualScene]
    });
  };

  const updateManualSceneData = (sceneId: string, field: string, value: string) => {
    if (!odgData) return;
    setOdgData({
      ...odgData,
      scenes: odgData.scenes.map(s => {
        if (s.sceneId === sceneId && s.isManual && s.manualData) {
          return {
            ...s,
            manualData: {
              ...s.manualData,
              [field]: value
            }
          };
        }
        return s;
      })
    });
  };

  const removeManualScene = (sceneId: string) => {
    if (!odgData) return;
    setOdgData({
      ...odgData,
      scenes: odgData.scenes.filter(s => s.sceneId !== sceneId)
    });
  };

  const handleLogoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file && odgData) {
      const reader = new FileReader();
      reader.onloadend = () => {
        updateField('productionLogo', reader.result as string);
      };
      reader.readAsDataURL(file);
    }
  };

  const addCallEntry = (type: 'cast' | 'crew') => {
    if (!odgData) return;
    const newEntry: ODGCallEntry = {
      id: crypto.randomUUID(),
      role: '',
      name: '',
      callTime: '08:00',
      readyTime: '',
      notes: ''
    };
    if (type === 'cast') {
      setOdgData({ ...odgData, castCalls: [...odgData.castCalls, newEntry] });
    } else {
      setOdgData({ ...odgData, crewCalls: [...odgData.crewCalls, newEntry] });
    }
  };

  const removeCallEntry = (type: 'cast' | 'crew', id: string) => {
    if (!odgData) return;
    if (type === 'cast') {
      setOdgData({ ...odgData, castCalls: odgData.castCalls.filter(c => c.id !== id) });
    } else {
      setOdgData({ ...odgData, crewCalls: odgData.crewCalls.filter(c => c.id !== id) });
    }
  };

  const updateCallEntry = (type: 'cast' | 'crew', id: string, field: keyof ODGCallEntry, value: string) => {
    if (!odgData) return;
    const list = type === 'cast' ? [...odgData.castCalls] : [...odgData.crewCalls];
    const idx = list.findIndex(c => c.id === id);
    if (idx >= 0) {
      list[idx] = { ...list[idx], [field]: value };
      if (type === 'cast') {
        setOdgData({ ...odgData, castCalls: list });
      } else {
        setOdgData({ ...odgData, crewCalls: list });
      }
    }
  };

  const handleCrewImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !odgData) return;

    setIsImportingCrew(true);
    try {
      const extractedCrew = await parseDocumentLocally(file);
      
      if (extractedCrew.length === 0) {
        void showError("Non ho trovato membri della troupe nel documento. Controlla che il formato sia corretto.", "Nessun membro trovato");
        return;
      }

      const newEntries: ODGCallEntry[] = extractedCrew.map(crew => ({
        id: crypto.randomUUID(),
        role: crew.role || '',
        name: crew.name || '',
        department: crew.department || '',
        callTime: odgData.startTime || '08:00',
        readyTime: odgData.startTime || '08:00',
        notes: ''
      }));

      setOdgData(prev => {
        if (!prev) return prev;
        return {
          ...prev,
          crewCalls: [...prev.crewCalls, ...newEntries]
        };
      });

    } catch (error) {
      console.error("Error importing crew:", error);
      void showError("Importazione della troupe non riuscita. Controlla che il file sia valido e riprova.");
    } finally {
      setIsImportingCrew(false);
      if (crewFileInputRef.current) {
        crewFileInputRef.current.value = '';
      }
    }
  };

  const toggleSceneSelection = (sceneId: string) => {
    if (!odgData) return;
    const newScenes = odgData.scenes.map(s => 
      s.sceneId === sceneId ? { ...s, selected: !s.selected } : s
    );
    setOdgData({ ...odgData, scenes: newScenes });
  };

  const moveScene = (idx: number, direction: 'up' | 'down') => {
    if (!odgData) return;
    const newScenes = [...odgData.scenes];
    const targetIdx = direction === 'up' ? idx - 1 : idx + 1;
    if (targetIdx >= 0 && targetIdx < newScenes.length) {
      [newScenes[idx], newScenes[targetIdx]] = [newScenes[targetIdx], newScenes[idx]];
      // Update orders
      const updated = newScenes.map((s, i) => ({ ...s, order: i }));
      setOdgData({ ...odgData, scenes: updated });
    }
  };

  const updateSceneNote = (sceneId: string, note: string) => {
    if (!odgData) return;
    const newScenes = odgData.scenes.map(s => 
      s.sceneId === sceneId ? { ...s, notes: note } : s
    );
    setOdgData({ ...odgData, scenes: newScenes });
  };

  const syncFromPdl = async () => {
    if (!odgData) return;
    const scenes = await db.getProjectScenes(selectedProjectId);
    const elements = await db.getElements(selectedProjectId);
    
    const dayScenesFromPdl = scenes.filter(s => s.shootDay === selectedDate);
    
    // Update scenes (keep existing notes if scene still exists)
    const newOdgScenes = dayScenesFromPdl.map((s, i) => {
      const existing = odgData.scenes.find(os => os.sceneId === s.id);
      return {
        sceneId: s.id,
        selected: existing ? existing.selected : true,
        order: i,
        notes: existing ? existing.notes : ''
      };
    });

    // Update cast (don't duplicate, keep existing if role matches)
    const castMap = new Map<string, ProductionElement>();
    dayScenesFromPdl.forEach(s => {
      (s.elementIds || []).forEach(eid => {
        const el = elements.find(e => e.id === eid);
        const isCast = el && (
          el.category === ElementCategory.Cast || 
          el.category?.toLowerCase() === 'cast' || 
          el.category?.toLowerCase() === 'character' ||
          el.category?.toLowerCase() === 'attore' ||
          el.category?.toLowerCase() === 'personaggio'
        );
        if (el && isCast) {
          castMap.set(el.id, el);
        }
      });
    });

    const currentCastCalls = [...odgData.castCalls];
    const newCastCalls: ODGCallEntry[] = [];

    // Process elements from PDL
    Array.from(castMap.values()).forEach(el => {
      // Find if this character is already in the list
      const existing = currentCastCalls.find(c => c.role.toLowerCase() === el.name.toLowerCase());
      if (existing) {
        newCastCalls.push(existing);
      } else {
        newCastCalls.push({
          id: crypto.randomUUID(),
          role: el.name,
          name: '',
          callTime: '',
          readyTime: '',
          notes: ''
        });
      }
    });

    // Keep manually added ones that have content and are not duplicates
    currentCastCalls.forEach(c => {
      const isFromPdl = Array.from(castMap.values()).some(el => el.name.toLowerCase() === c.role.toLowerCase());
      const hasContent = c.role.trim() !== '' || c.name.trim() !== '';
      if (!isFromPdl && hasContent) {
        newCastCalls.push(c);
      }
    });

    setOdgData({
      ...odgData,
      scenes: newOdgScenes,
      castCalls: newCastCalls
    });
  };

  const handleExportPDF = async () => {
    if (!odgData) return;
    
    // First save the data
    await handleSave();
    
    const element = document.getElementById('odg-print-template');
    if (!element) return;

    try {
      // Small delay to ensure rendering is complete
      await new Promise(resolve => setTimeout(resolve, 500));

      const canvas = await html2canvas(element, {
        scale: 2,
        useCORS: true,
        logging: false,
        backgroundColor: '#ffffff',
        allowTaint: true
      });

      const imgData = canvas.toDataURL('image/jpeg', 1.0);
      const pdf = new jsPDF('p', 'mm', 'a4');
      
      const pdfWidth = pdf.internal.pageSize.getWidth();
      const pdfHeight = pdf.internal.pageSize.getHeight();
      
      const canvasWidth = canvas.width;
      const canvasHeight = canvas.height;
      
      if (canvasWidth === 0 || canvasHeight === 0) {
        throw new Error('Canvas dimensions are zero');
      }
      
      const ratio = pdfWidth / canvasWidth;
      let finalHeight = canvasHeight * ratio;

      if (!isFinite(finalHeight) || isNaN(finalHeight) || finalHeight <= 0) {
        console.warn('Invalid final height calculated, using default page height');
        finalHeight = pdfHeight;
      }

      let heightLeft = finalHeight;
      let position = 0;

      pdf.addImage(imgData, 'JPEG', 0, position, pdfWidth, finalHeight, undefined, 'FAST');
      heightLeft -= pdfHeight;

      while (heightLeft > 0) {
        position = heightLeft - finalHeight;
        pdf.addPage();
        pdf.addImage(imgData, 'JPEG', 0, position, pdfWidth, finalHeight, undefined, 'FAST');
        heightLeft -= pdfHeight;
      }
      
      pdf.save(`ODG_${odgData.projectName}_${odgData.date}.pdf`);
    } catch (error) {
      console.error('Error generating PDF:', error);
      void showError('Non è stato possibile generare il PDF. Riprova.');
    }
  };

  return {
    navigate,
    projects,
    setProjects,
    selectedProjectId,
    setSelectedProjectId,
    selectedDate,
    setSelectedDate,
    loading,
    setLoading,
    saving,
    setSaving,
    showCrewModal,
    setShowCrewModal,
    selectedDepartment,
    setSelectedDepartment,
    isImportingCrew,
    setIsImportingCrew,
    logoInputRef,
    crewFileInputRef,
    odgData,
    setOdgData,
    projectScenes,
    setProjectScenes,
    elements,
    setElements,
    touchedTimeFields,
    setTouchedTimeFields,
    handleTimeFieldTouch,
    loadProjects,
    loadODGData,
    handleSave,
    updateField,
    addManualScene,
    updateManualSceneData,
    removeManualScene,
    handleLogoUpload,
    addCallEntry,
    removeCallEntry,
    updateCallEntry,
    handleCrewImport,
    toggleSceneSelection,
    moveScene,
    updateSceneNote,
    syncFromPdl,
    handleExportPDF,
  };
}

export type Odg = ReturnType<typeof useOdg>;
