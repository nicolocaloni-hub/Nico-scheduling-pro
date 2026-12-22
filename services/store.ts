
import type { Project, Scene, ProductionElement, Stripboard, ProductionType, ScriptVersion, CalendarEvent, ODGData, PrintSetup, ManualPdlDraft } from "../types";
import { showError } from './dialogs.ts';
import type { StoredAnalysis } from './screenplayParser.ts';

const LOCAL_STORAGE_KEY = 'nico_schedule_pro_db_v2';

export interface DBState {
  projects: Project[];
  scenes: Record<string, Scene[]>; 
  elements: Record<string, ProductionElement[]>; 
  stripboards: Record<string, Stripboard[]>; 
  scripts: Record<string, ScriptVersion[]>; 
  calendarEvents: Record<string, CalendarEvent[]>;
  odgs: Record<string, ODGData[]>; // projectId -> ODGData[]
  // projectId -> per-project extras: last script analysis plus print setup and manual draft.
  analysisResults: Record<string, ProjectExtras>;
}

/** The analysis fields are absent until a script is imported. */
export type ProjectExtras = Partial<StoredAnalysis> & { printSetup?: PrintSetup; manualDraft?: ManualPdlDraft };
const ANALYSIS_KEYS = ['summary', 'data', 'modelUsed', 'fileName'] as const;

// A new object every time: callers modify the state they receive.
const emptyState = (): DBState => ({ 
  projects: [], 
  scenes: {}, 
  elements: {}, 
  stripboards: {}, 
  scripts: {}, 
  calendarEvents: {}, 
  odgs: {},
  analysisResults: {} 
});

/** Where an unreadable database is set aside, so that the next save cannot destroy it. */
export const DAMAGED_KEY = `${LOCAL_STORAGE_KEY}_damaged`;
export const CLOUD_META_KEY = 'nsp_cloud_meta_v1';

function setAsideDamaged(raw: string) {
  localStorage.removeItem(LOCAL_STORAGE_KEY);   // first: there may not be room for two copies
  try { localStorage.setItem(DAMAGED_KEY, raw); } catch (e) { localStorage.setItem(LOCAL_STORAGE_KEY, raw); throw e; }
  // Without this the account sync would read the empty database as "all projects deleted" and delete them online.
  localStorage.removeItem(CLOUD_META_KEY);
  void showError('I dati salvati in questo browser non sono leggibili. Ne ho conservato una copia e riparto da un archivio vuoto. Se hai un account, ricarica la pagina: i progetti tornano dal salvataggio online. Altrimenti ripristina un backup da Impostazioni.', 'Archivio danneggiato');
}

const loadState = (): DBState => {
  const stored = localStorage.getItem(LOCAL_STORAGE_KEY);
  if (!stored) return emptyState();
  try {
    const parsed = JSON.parse(stored);
    if (!Array.isArray(parsed?.projects)) throw new Error('projects missing');
    // Merge with default state to ensure all keys exist
    return { ...emptyState(), ...parsed };
  } catch (e) {
    console.error("Failed to load state", e);
    setAsideDamaged(stored);
    return emptyState();
  }
};

// Account sync listens here: every successful local write is announced.
const changeListeners = new Set<() => void>();
export const onLocalChange = (listener: () => void) => { changeListeners.add(listener); return () => { changeListeners.delete(listener); }; };
const notifyChange = () => changeListeners.forEach(listener => listener());
/** Raw access for the account sync; writeState does not notify (pulled data must not be pushed back). */
export const readState = (): DBState => loadState();
export const writeState = (state: DBState) => localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(state));

let quotaWarningOpen = false;
const saveState = (state: DBState): boolean => {
  try {
    localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(state));
    notifyChange();
    return true;
  } catch (e) {
    console.error("Failed to save state (Quota Exceeded?)", e);
    // Never fail silently: the user would believe the change was saved.
    if (!quotaWarningOpen) {
      quotaWarningOpen = true;
      void showError('Memoria del browser piena: l’ultima modifica non è stata salvata. Esporta un backup da Impostazioni e libera spazio.', 'Salvataggio non riuscito').then(() => { quotaWarningOpen = false; });
    }
    return false;
  }
};

const BACKUP_FORMAT = 'nico-scheduling-pro-backup';

/** Parses and validates a backup file. Throws a readable Italian error if invalid. */
export const parseBackup = (text: string): DBState => {
  let parsed: any;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new Error('Il file non è un backup valido (JSON non leggibile).');
  }
  const data = parsed?.format === BACKUP_FORMAT ? parsed.data : parsed;
  if (!data || !Array.isArray(data.projects)) {
    throw new Error('Il file non è un backup di Nico Scheduling Pro.');
  }
  for (const key of ['scenes', 'elements', 'stripboards', 'scripts', 'calendarEvents', 'odgs', 'analysisResults'] as const) {
    if (data[key] !== undefined && (typeof data[key] !== 'object' || data[key] === null || Array.isArray(data[key]))) {
      throw new Error(`Backup danneggiato: sezione "${key}" non valida.`);
    }
  }
  return { ...emptyState(), ...data };
};

export const db = {
  exportBackup: (): string => JSON.stringify({
    format: BACKUP_FORMAT,
    version: 1,
    exportedAt: new Date().toISOString(),
    data: loadState(),
  }),

  /** Replaces ALL local data with the backup. Throws if invalid or storage is full. */
  importBackup: (text: string): void => {
    const state = parseBackup(text);
    try {
      localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(state));
      notifyChange();
    } catch {
      throw new Error('Memoria del browser insufficiente per ripristinare il backup. I dati attuali non sono stati modificati.');
    }
  },

  getProjects: async (): Promise<Project[]> => {
    const state = loadState();
    return state.projects;
  },

  createProject: async (name: string, type: ProductionType, startDate?: string, endDate?: string, shootDays?: string[]): Promise<Project> => {
    const state = loadState();
    const newProject: Project = {
      id: crypto.randomUUID(),
      name,
      code: name.substring(0, 3).toUpperCase(),
      type,
      startDate: startDate || new Date().toISOString(),
      endDate,
      totalPages: 0,
      totalScenes: 0,
      shootDays
    };
    state.projects.push(newProject);
    saveState(state);
    return newProject;
  },
  
  getAnalysisResult: async (projectId: string): Promise<StoredAnalysis | null> => {
    const extras = loadState().analysisResults?.[projectId];
    // Print setup or a manual draft alone is not an analysis.
    return extras?.summary && extras.data ? extras as StoredAnalysis : null;
  },

  clearAnalysisResult: async (projectId: string): Promise<void> => {
    const state = loadState();
    const extras = state.analysisResults?.[projectId];
    if (extras) {
      // Only the analysis: print setup and manual draft stay.
      ANALYSIS_KEYS.forEach(key => delete extras[key]);
      saveState(state);
    }
  },

  deleteProject: async (projectId: string): Promise<void> => {
    const state = loadState();
    state.projects = state.projects.filter(p => p.id !== projectId);
    // Cleanup related data
    delete state.scenes[projectId];
    delete state.elements[projectId];
    delete state.stripboards[projectId];
    delete state.scripts[projectId];
    delete state.calendarEvents[projectId];
    delete state.odgs[projectId];
    if (state.analysisResults) delete state.analysisResults[projectId];
    saveState(state);
  },

  deleteStripboard: async (projectId: string, boardId: string): Promise<void> => {
    const state = loadState();
    if (state.stripboards[projectId]) {
      state.stripboards[projectId] = state.stripboards[projectId].filter(b => b.id !== boardId);
      saveState(state);
    }
  },

  getProjectScenes: async (projectId: string): Promise<Scene[]> => {
    const state = loadState();
    return state.scenes[projectId] || [];
  },

  // One localStorage write: a quota error must not leave half an imported script.
  saveImportedScript: async (projectId: string, scenes: Scene[], elements: ProductionElement[], fileName: string, analysisResult?: StoredAnalysis): Promise<void> => {
    const state = loadState();
    const project = state.projects.find(p => p.id === projectId);
    if (!project) throw new Error('Il progetto non esiste più. Crea o seleziona un progetto e riprova.');
    state.scenes[projectId] = scenes;
    state.elements[projectId] = elements;
    state.stripboards[projectId] = [{ id: crypto.randomUUID(), projectId, name: 'Main Board',
      strips: scenes.map((scene, order) => ({ id: crypto.randomUUID(), sceneId: scene.id, order })) }];
    project.totalScenes = scenes.length;
    project.totalPages = scenes.reduce((sum, scene) => sum + scene.pages, 0);
    state.scripts[projectId] = [...(state.scripts[projectId] || []), {
      id: crypto.randomUUID(), projectId, fileName, fileUrl: '#local',
      version: (state.scripts[projectId]?.length || 0) + 1, createdAt: new Date().toISOString()
    }];
    // A new import replaces the analysis but keeps the print setup (times per shooting day).
    const { printSetup, manualDraft } = state.analysisResults[projectId] || {};
    state.analysisResults[projectId] = { printSetup, manualDraft, ...analysisResult };
    try {
      localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(state));
      notifyChange();
    } catch {
      throw new Error('Memoria locale insufficiente: importazione non salvata. I dati precedenti sono rimasti intatti. Esporta un backup da Impostazioni e libera spazio.');
    }
  },

  saveScenes: async (projectId: string, scenes: Scene[]): Promise<void> => {
    const state = loadState();
    state.scenes[projectId] = scenes;
    
    // Update project totals
    const project = state.projects.find(p => p.id === projectId);
    if (project) {
        project.totalScenes = scenes.length;
        project.totalPages = scenes.reduce((acc, s) => acc + s.pages, 0);
    }
    saveState(state);
  },

  getStripboards: async (projectId: string): Promise<Stripboard[]> => {
    const state = loadState();
    return state.stripboards[projectId] || [];
  },

  saveStripboard: async (board: Stripboard): Promise<void> => {
    const state = loadState();
    if (!state.stripboards[board.projectId]) state.stripboards[board.projectId] = [];
    const index = state.stripboards[board.projectId].findIndex(b => b.id === board.id);
    if (index >= 0) {
        state.stripboards[board.projectId][index] = board;
    } else {
        state.stripboards[board.projectId].push(board);
    }
    saveState(state);
  },

  createDefaultStripboard: async (projectId: string, scenes: Scene[]): Promise<Stripboard> => {
    const newBoard: Stripboard = {
        id: crypto.randomUUID(),
        projectId,
        name: 'Main Board',
        strips: scenes.map((s, i) => ({
            id: crypto.randomUUID(),
            sceneId: s.id,
            order: i
        }))
    };
    await db.saveStripboard(newBoard);
    return newBoard;
  },

  saveElements: async (projectId: string, elements: ProductionElement[]): Promise<void> => {
    const state = loadState();
    state.elements[projectId] = elements;
    saveState(state);
  },

  getElements: async (projectId: string): Promise<ProductionElement[]> => {
    const state = loadState();
    return state.elements[projectId] || [];
  },

  deleteElement: async (projectId: string, elementId: string): Promise<void> => {
    const state = loadState();
    if (state.elements[projectId]) {
      state.elements[projectId] = state.elements[projectId].filter(e => e.id !== elementId);
      // Also remove this elementId from all scenes in the project
      if (state.scenes[projectId]) {
        state.scenes[projectId] = state.scenes[projectId].map(scene => ({
          ...scene,
          elementIds: (scene.elementIds || []).filter(id => id !== elementId)
        }));
      }
      saveState(state);
    }
  },

  saveScriptVersion: async (version: ScriptVersion): Promise<void> => {
    const state = loadState();
    if (!state.scripts[version.projectId]) state.scripts[version.projectId] = [];
    state.scripts[version.projectId].push(version);
    saveState(state);
  },

  getEvents: async (projectId: string): Promise<CalendarEvent[]> => {
    const state = loadState();
    return state.calendarEvents[projectId] || [];
  },

  saveEvent: async (event: CalendarEvent): Promise<void> => {
    const state = loadState();
    if (!state.calendarEvents[event.projectId]) state.calendarEvents[event.projectId] = [];
    const index = state.calendarEvents[event.projectId].findIndex(e => e.id === event.id);
    if (index >= 0) {
      state.calendarEvents[event.projectId][index] = event;
    } else {
      state.calendarEvents[event.projectId].push(event);
    }
    saveState(state);
  },

  deleteEvent: async (projectId: string, eventId: string): Promise<void> => {
    const state = loadState();
    if (state.calendarEvents[projectId]) {
      state.calendarEvents[projectId] = state.calendarEvents[projectId].filter(e => e.id !== eventId);
      saveState(state);
    }
  },

  saveManualPdlDraft: async (projectId: string, draft: ManualPdlDraft): Promise<void> => {
    const state = loadState();
    if (!state.analysisResults) state.analysisResults = {};
    if (!state.analysisResults[projectId]) state.analysisResults[projectId] = {};
    state.analysisResults[projectId].manualDraft = draft;
    saveState(state);
  },

  loadManualPdlDraft: async (projectId: string): Promise<ManualPdlDraft | null> => {
    const state = loadState();
    return state.analysisResults?.[projectId]?.manualDraft || null;
  },

  clearManualPdlDraft: async (projectId: string): Promise<void> => {
    const state = loadState();
    if (state.analysisResults?.[projectId]?.manualDraft) {
      delete state.analysisResults[projectId].manualDraft;
      saveState(state);
    }
  },

  updateScene: async (scene: Scene): Promise<void> => {
    const state = loadState();
    const scenes = state.scenes[scene.projectId];
    if (scenes) {
      const idx = scenes.findIndex(s => s.id === scene.id);
      if (idx >= 0) {
        scenes[idx] = scene;
        saveState(state);
      }
    }
  },

  savePrintSetup: async (projectId: string, setup: PrintSetup): Promise<void> => {
    const state = loadState();
    if (!state.analysisResults) state.analysisResults = {};
    if (!state.analysisResults[projectId]) state.analysisResults[projectId] = {};
    state.analysisResults[projectId].printSetup = setup;
    saveState(state);
  },

  getPrintSetup: async (projectId: string): Promise<PrintSetup | null> => {
    const state = loadState();
    return state.analysisResults?.[projectId]?.printSetup || null;
  },

  getODG: async (projectId: string, date: string): Promise<ODGData | null> => {
    const state = loadState();
    if (!state.odgs[projectId]) return null;
    return state.odgs[projectId].find(o => o.date === date) || null;
  },

  /** False when the browser is out of space (the user has already been told). */
  saveODG: async (odg: ODGData): Promise<boolean> => {
    const state = loadState();
    if (!state.odgs[odg.projectId]) state.odgs[odg.projectId] = [];
    const index = state.odgs[odg.projectId].findIndex(o => o.date === odg.date);
    if (index >= 0) {
      state.odgs[odg.projectId][index] = odg;
    } else {
      state.odgs[odg.projectId].push(odg);
    }
    return saveState(state);
  },

  resetProjectScriptData: async (projectId: string): Promise<void> => {
    const state = loadState();
    // Clear scenes
    delete state.scenes[projectId];
    // Clear elements
    delete state.elements[projectId];
    // Clear stripboards (since they depend on scenes)
    delete state.stripboards[projectId];
    // Clear script versions (PDFs)
    delete state.scripts[projectId];
    // Clear analysis results
    if (state.analysisResults) delete state.analysisResults[projectId];
    
    // Reset project counters
    const project = state.projects.find(p => p.id === projectId);
    if (project) {
        project.totalScenes = 0;
        project.totalPages = 0;
    }
    
    saveState(state);
  }
};
