import React, { useState, useMemo } from 'react';
import { ChevronDown, Printer, Rows3, Columns3, CalendarPlus, ListChecks, Users, Download } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Stripboard, Scene, Strip, ElementCategory, ProductionElement, PrintSetup } from '../types';
import { db } from '../services/store';
import { SceneEditorModal } from './SceneEditorModal';
import { PrintSetupModal } from './PrintSetupModal';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { useTranslation } from '../services/i18n';
import { useLongPress } from '../hooks/useLongPress';
import { AddDayModal } from './AddDayModal';
import { BreakdownModal } from './BreakdownModal';
import { DragDropContext, DropResult } from '@hello-pangea/dnd';
import { stripTone, TONE_PDF, formatEighths, collectShootDays, parseDay } from '../lib/strips';
import { buildDood, doodConflicts } from '../lib/dood';
import { scheduleCsv, downloadText } from '../lib/reports';
import { ListView, DaysView, StripLegend, StripView, totalEighths } from './StripboardViews';

// PDF strip colours, same convention as the on-screen stripboard.
const getMovieMagicColor = (intExt: string, dayNight: string) => {
  const tone = stripTone(intExt, dayNight);
  return tone === 'other' ? null : { pdf: TONE_PDF[tone] };
};

const VIEW_KEY = 'nsp_stripboard_view';

interface PlanAccordionItemProps {
  board: Stripboard;
  scenes: Record<string, Scene>;
  elements?: ProductionElement[];
  isOpen: boolean;
  onToggle: () => void;
  onUpdate: (updatedBoard: Stripboard) => void;
  onSceneUpdate?: (updatedScene: Scene) => void;
  onDelete: () => void;
  onElementDeleted?: (elementId: string) => void;
  projectName?: string;
  project?: any;
}

export const PlanAccordionItem: React.FC<PlanAccordionItemProps> = ({ 
  board, 
  scenes,
  elements = [],
  isOpen, 
  onToggle,
  onUpdate,
  onSceneUpdate,
  onDelete,
  onElementDeleted,
  projectName,
  project
}) => {
  const [editingScene, setEditingScene] = useState<Scene | null>(null);
  const [showPrintSetup, setShowPrintSetup] = useState(false);
  const [showBreakdownModal, setShowBreakdownModal] = useState(false);
  const [showAddDayModal, setShowAddDayModal] = useState(false);
  const [view, setView] = useState<StripView>(() => {
    try { return localStorage.getItem(VIEW_KEY) === 'days' ? 'days' : 'list'; } catch { return 'list'; }
  });
  const changeView = (v: StripView) => {
    setView(v);
    try { localStorage.setItem(VIEW_KEY, v); } catch { /* per-viewer convenience only */ }
  };
  const { t } = useTranslation();

  const handleDelete = () => {
    if (import.meta.env.DEV) console.log(`longPress/delete triggered for plan ${board.id}`);
    onDelete();
  };

  const handlers = useLongPress({
    onLongPress: handleDelete,
    onClick: onToggle,
    threshold: 1500
  });

  const handleSceneSave = async (updatedScene: Scene) => {
    await db.updateScene(updatedScene);
    setEditingScene(null);
    if (onSceneUpdate) {
        onSceneUpdate(updatedScene);
    } else {
        console.error("onSceneUpdate not provided");
    }
  };

  // Compute derived state
  const { groupedStrips, allDays, sortedStrips, unscheduledStrips } = useMemo(() => {
    const sortedDays = collectShootDays(board, project, Object.values(scenes));

    const realStrips = board.strips.filter(s => !s.isDayBreak && scenes[s.sceneId]);

    const groups: Record<string, Strip[]> = {};
    const unscheduled: Strip[] = [];

    realStrips.forEach(strip => {
      const scene = scenes[strip.sceneId];
      if (scene?.shootDay) {
        if (!groups[scene.shootDay]) groups[scene.shootDay] = [];
        groups[scene.shootDay].push(strip);
      } else {
        unscheduled.push(strip);
      }
    });

    Object.keys(groups).forEach(day => {
        groups[day].sort((a, b) => a.order - b.order);
    });
    unscheduled.sort((a, b) => a.order - b.order);

    const flatList: Strip[] = [...unscheduled];
    sortedDays.forEach(day => {
      if (groups[day]) {
        flatList.push(...groups[day]);
      }
    });

    return { 
      groupedStrips: groups, 
      unscheduledStrips: unscheduled, 
      allDays: sortedDays,
      sortedStrips: flatList
    };
  }, [board, scenes, project]);

  const generatePDF = async () => {
    const setup = await db.getPrintSetup(board.projectId);
    const doc = new jsPDF();
    const title = board.name;
    
    // 1. Cast Page
    doc.setFontSize(18);
    doc.text("CAST MEMBERS", 14, 20);
    doc.setFontSize(12);
    doc.text(title, 14, 30);
    
    const allElements = await db.getElements(board.projectId);
    const cast = allElements.filter(e => e.category === ElementCategory.Cast);
    const castData = cast.map((c, i) => [i + 1, c.name]);
    
    autoTable(doc, {
      startY: 40,
      head: [['ID', 'Name']],
      body: castData,
    });

    // 2. Schedule Pages
    doc.addPage();
    doc.setFontSize(16);
    doc.text("SHOOTING SCHEDULE", 14, 20);
    
    const rows: any[] = [];
    
    // Use sortedStrips to generate PDF in order
    let currentDayLabel = '';
    
    sortedStrips.forEach(strip => {
      const s = scenes[strip.sceneId];
      if (!s) return;

      const dayLabel = s.shootDay ? new Date(s.shootDay).toLocaleDateString('it-IT', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }) : (projectName || 'NON PROGRAMMATO');
      
      if (dayLabel !== currentDayLabel) {
        // Extra Banners (Time/Pause)
        if (setup?.includeExtraBanners) {
          const dayKey = s.shootDay || '';
          const daySetting = setup.daySettings?.[dayKey];
          const startTime = daySetting?.startTime || '10:00';
          const endTime = daySetting?.endTime || '19:00';
          const pauseStart = daySetting?.pauseStart || '14:00';
          const pauseEnd = daySetting?.pauseEnd || '15:00';

          rows.push([{ 
            content: `${startTime} / ${endTime} - PAUSA ${pauseStart}/${pauseEnd}`, 
            colSpan: 6, 
            styles: { fillColor: [240, 240, 240], fontStyle: 'italic', halign: 'center', fontSize: 10 } 
          }]);
        }
        
        rows.push([{ content: dayLabel.toUpperCase(), colSpan: 6, styles: { fillColor: [200, 200, 200], fontStyle: 'bold', halign: 'center' } }]);
        currentDayLabel = dayLabel;
      }

      const castIds = s.elementIds
        .map(eid => {
          const idx = cast.findIndex(c => c.id === eid);
          return idx >= 0 ? idx + 1 : null;
        })
        .filter(id => id !== null)
        .join(', ');

      const shortSynopsis = s.synopsis ? (s.synopsis.length > 80 ? s.synopsis.substring(0, 80).trim() + '...' : s.synopsis) : '';

      const rowData: any = [
        s.sceneNumber,
        s.intExt,
        `${s.slugline}${shortSynopsis ? '\n' + shortSynopsis : ''}`,
        s.dayNight,
        s.pageCountInEighths,
        castIds
      ];

      if (setup?.useMovieMagicColors) {
        const mmColor = getMovieMagicColor(s.intExt, s.dayNight);
        if (mmColor) {
          rowData.movieMagicColor = mmColor.pdf;
        }
      }

      rows.push(rowData);
    });

    autoTable(doc, {
      startY: 30,
      head: [['Scena', 'I/E', 'Set/Desc', 'D/N', 'Pgs', 'Cast']],
      body: rows,
      styles: { cellPadding: 3, valign: 'middle' },
      columnStyles: {
        2: { cellWidth: 'auto' } // Ensure description column takes available space
      },
      didParseCell: (data) => {
        const row: any = data.row.raw;
        if (row && row.movieMagicColor) {
          data.cell.styles.fillColor = row.movieMagicColor;
        }
      }
    });

    doc.save(`${title}_PDL.pdf`);
  };

  const displayName = board.name === 'Main Board' && projectName ? projectName : board.name;

  const moveStrip = async (stripId: string, direction: 'up' | 'down') => {
    const strip = board.strips.find(s => s.id === stripId);
    if (!strip) return;
    const scene = scenes[strip.sceneId];
    if (!scene) return;

    const currentDay = scene.shootDay;
    const currentList = currentDay ? groupedStrips[currentDay] || [] : unscheduledStrips;
    const indexInDay = currentList.findIndex(s => s.id === stripId);

    if (indexInDay === -1) return;

    // Moving UP
    if (direction === 'up') {
        if (indexInDay > 0) {
            // Swap with previous in same list
            const prevStrip = currentList[indexInDay - 1];
            // Swap orders
            const newStrips = board.strips.map(s => {
                if (s.id === strip.id) return { ...s, order: prevStrip.order };
                if (s.id === prevStrip.id) return { ...s, order: strip.order };
                return s;
            });
            const updatedBoard = { ...board, strips: newStrips };
            onUpdate(updatedBoard);
            await db.saveStripboard(updatedBoard);
        } else {
            // Move to bottom of previous day
            let prevDay: string | undefined;
            if (!currentDay) {
                // Already at top of Unscheduled (first group)
                return;
            } else {
                const dayIndex = allDays.indexOf(currentDay);
                if (dayIndex === 0) prevDay = undefined; // Move to Unscheduled
                else if (dayIndex > 0) prevDay = allDays[dayIndex - 1];
                else return; // Should not happen
            }

            const prevList = prevDay ? groupedStrips[prevDay] || [] : unscheduledStrips;
            const newOrder = prevList.length > 0 ? prevList[prevList.length - 1].order + 1 : 0;

            // Update Scene Day
            const updatedScene = { ...scene, shootDay: prevDay };
            await db.updateScene(updatedScene);
            if (onSceneUpdate) onSceneUpdate(updatedScene);

            // Update Strip Order
            const newStrips = board.strips.map(s => {
                if (s.id === strip.id) return { ...s, order: newOrder };
                return s;
            });
            const updatedBoard = { ...board, strips: newStrips };
            onUpdate(updatedBoard);
            await db.saveStripboard(updatedBoard);
        }
    } 
    // Moving DOWN
    else {
        if (indexInDay < currentList.length - 1) {
            // Swap with next in same list
            const nextStrip = currentList[indexInDay + 1];
            // Swap orders
            const newStrips = board.strips.map(s => {
                if (s.id === strip.id) return { ...s, order: nextStrip.order };
                if (s.id === nextStrip.id) return { ...s, order: strip.order };
                return s;
            });
            const updatedBoard = { ...board, strips: newStrips };
            onUpdate(updatedBoard);
            await db.saveStripboard(updatedBoard);
        } else {
            // Move to top of next day
            let nextDay: string | undefined;
            if (!currentDay) {
                if (allDays.length > 0) nextDay = allDays[0];
                else return;
            } else {
                const dayIndex = allDays.indexOf(currentDay);
                if (dayIndex < allDays.length - 1) nextDay = allDays[dayIndex + 1];
                else return; // Already at bottom of last day
            }

            const nextList = nextDay ? groupedStrips[nextDay] || [] : unscheduledStrips;
            const newOrder = nextList.length > 0 ? nextList[0].order - 1 : 0;

            // Update Scene Day
            const updatedScene = { ...scene, shootDay: nextDay };
            await db.updateScene(updatedScene);
            if (onSceneUpdate) onSceneUpdate(updatedScene);

            // Update Strip Order
            const newStrips = board.strips.map(s => {
                if (s.id === strip.id) return { ...s, order: newOrder };
                return s;
            });
            const updatedBoard = { ...board, strips: newStrips };
            onUpdate(updatedBoard);
            await db.saveStripboard(updatedBoard);
        }
    }
  };

  const handleSaveDays = async (start: string, end: string) => {
    const startDate = new Date(start);
    const endDate = new Date(end);
    
    // 1. Generate new days list
    const newDays: string[] = [];
    for (let d = new Date(startDate); d <= endDate; d.setUTCDate(d.getUTCDate() + 1)) {
        const dateStr = d.toISOString().split('T')[0];
        newDays.push(dateStr);
    }
    newDays.sort();
    
    // 2. Get old days sorted
    const currentDays = [...(board.shootingDays || [])].sort();
    
    // 3. Build mapping (Old Day -> New Day by index)
    const dayMapping: Record<string, string> = {};
    const daysToUnschedule: string[] = [];
    
    currentDays.forEach((oldDay, index) => {
        if (index < newDays.length) {
            dayMapping[oldDay] = newDays[index];
        } else {
            daysToUnschedule.push(oldDay);
        }
    });
    
    // 4. Find scenes to update
    const scenesToUpdate: Scene[] = [];
    (Object.values(scenes) as Scene[]).forEach(scene => {
        if (!scene.shootDay) return;
        
        if (dayMapping[scene.shootDay]) {
            // Only update if the day actually changed
            if (dayMapping[scene.shootDay] !== scene.shootDay) {
                scenesToUpdate.push({ ...scene, shootDay: dayMapping[scene.shootDay] });
            }
        } else if (daysToUnschedule.includes(scene.shootDay)) {
            scenesToUpdate.push({ ...scene, shootDay: undefined });
        }
    });

    // 5. Update scenes in DB and UI
    await Promise.all(scenesToUpdate.map(s => db.updateScene(s)));
    
    if (onSceneUpdate) {
        scenesToUpdate.forEach(s => onSceneUpdate(s));
    }
    
    // 6. Update Board
    const updatedBoard = { ...board, shootingDays: newDays };
    onUpdate(updatedBoard);
    await db.saveStripboard(updatedBoard);
    setShowAddDayModal(false);
  };

  const handleDragEnd = async (result: DropResult) => {
    const { source, destination } = result;
    if (!destination) return;
    if (source.droppableId === destination.droppableId && source.index === destination.index) return;

    const getListForDroppable = (droppableId: string): Strip[] => {
        if (droppableId === 'unscheduled') return [...unscheduledStrips];
        const day = droppableId.replace('day-', '');
        return [...(groupedStrips[day] || [])];
    }

    const sourceList = getListForDroppable(source.droppableId);
    const destList = getListForDroppable(destination.droppableId);

    const sourceStrip = sourceList[source.index];
    if (!sourceStrip) return;

    const destDay = destination.droppableId === 'unscheduled' ? undefined : destination.droppableId.replace('day-', '');

    const scene = scenes[sourceStrip.sceneId];
    if (!scene) return;

    if (source.droppableId === destination.droppableId) {
        const newList = Array.from(sourceList);
        const [movedStrip] = newList.splice(source.index, 1);
        newList.splice(destination.index, 0, movedStrip);

        const updatedStrips = board.strips.map(s => {
            const idx = newList.findIndex(ns => ns.id === s.id);
            if (idx !== -1) return { ...s, order: idx };
            return s;
        });
        
        const updatedBoard = { ...board, strips: updatedStrips };
        onUpdate(updatedBoard);
        await db.saveStripboard(updatedBoard);
    } else {
        const sourceListCopy = Array.from(sourceList);
        const destListCopy = Array.from(destList);
        const [movedStrip] = sourceListCopy.splice(source.index, 1);
        destListCopy.splice(destination.index, 0, movedStrip);

        const updatedStrips = board.strips.map(s => {
            if (s.id === movedStrip.id) return { ...s, order: destination.index };
            const destIdx = destListCopy.findIndex(x => x.id === s.id);
            if (destIdx !== -1) return { ...s, order: destIdx };
            const sourceIdx = sourceListCopy.findIndex(x => x.id === s.id);
            if (sourceIdx !== -1) return { ...s, order: sourceIdx };
            return s;
        });

        const updatedScene = { ...scene, shootDay: destDay };
        await db.updateScene(updatedScene);
        if (onSceneUpdate) onSceneUpdate(updatedScene);

        const updatedBoard = { ...board, strips: updatedStrips };
        onUpdate(updatedBoard);
        await db.saveStripboard(updatedBoard);
    }
  };

  // Up/down availability for the keyboard/touch alternative to drag and drop.
  const canMove = (strip: Strip) => {
    const scene = scenes[strip.sceneId];
    if (!scene) return { up: false, down: false };
    const currentDay = scene.shootDay;
    const currentList = currentDay ? groupedStrips[currentDay] || [] : unscheduledStrips;
    const i = currentList.findIndex(s => s.id === strip.id);
    // Unscheduled sits "above" day 1: a day's first strip can always go up.
    const up = i > 0 || !!currentDay;
    const down = i < currentList.length - 1
      || (!currentDay && allDays.length > 0)
      || (!!currentDay && allDays.indexOf(currentDay) < allDays.length - 1);
    return { up, down };
  };

  const castOf = (scene: Scene) => scene.elementIds
    .map(id => elements.find(e => e.id === id))
    .filter(e => e && e.category === ElementCategory.Cast)
    .map(e => e!.name)
    .join(', ');

  const conflicts = useMemo(
    () => doodConflicts(buildDood(allDays, elements.filter(e => e.category === ElementCategory.Cast), Object.values(scenes))),
    [allDays, elements, scenes],
  );

  const exportScheduleCsv = () => {
    const sceneOf = (s: Strip) => scenes[s.sceneId];
    const days = allDays.map((day, i) => ({
      day, label: `G${i + 1}`,
      scenes: (groupedStrips[day] || []).map(sceneOf).filter(Boolean),
    }));
    downloadText(scheduleCsv(days, unscheduledStrips.map(sceneOf).filter(Boolean), s => castOf(s as Scene)), `${displayName}_PDL.csv`);
  };

  const scheduledEighths = allDays.reduce((sum, d) => sum + totalEighths(groupedStrips[d] || [], scenes), 0);
  const viewProps = {
    days: allDays, grouped: groupedStrips, unscheduled: unscheduledStrips, scenes,
    castOf, onEdit: setEditingScene, onMove: moveStrip, canMove,
  };
  const toggleBtn = (v: StripView) =>
    `flex items-center gap-1.5 h-9 px-3 rounded-md text-sm font-semibold transition-colors ${
      view === v ? 'bg-gray-900 text-white dark:bg-gray-100 dark:text-gray-900' : 'text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-800'
    }`;
  const secondaryBtn = 'flex items-center gap-2 h-10 px-3.5 rounded-lg border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-900 text-sm font-semibold text-gray-900 dark:text-gray-100 hover:bg-gray-50 dark:hover:bg-gray-800';

  return (
    <div className="bg-white dark:bg-gray-900 rounded-xl border border-gray-200 dark:border-gray-800 overflow-hidden mb-4">
      <div
        {...handlers}
        className={`w-full px-5 py-4 flex items-center justify-between cursor-pointer hover:bg-gray-50 dark:hover:bg-gray-800/50 transition-colors select-none ${isOpen ? 'border-b border-gray-200 dark:border-gray-800' : ''}`}
        title="Tieni premuto per eliminare il piano"
      >
        <div className="min-w-0">
          <h3 className="font-extrabold text-gray-900 dark:text-white text-lg truncate">{displayName}</h3>
          <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5 font-mono">
            {allDays.length} {t('days')} · {formatEighths(scheduledEighths)} pag. pianificate · {unscheduledStrips.length} da pianificare
          </p>
        </div>
        <ChevronDown size={20} className={`text-gray-500 shrink-0 transition-transform ${isOpen ? 'rotate-180' : ''}`} aria-hidden="true" />
      </div>

      {isOpen && (
        <div className="p-4 md:p-5 bg-paper dark:bg-gray-950 space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex p-1 rounded-lg bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800" role="group" aria-label="Vista">
              <button type="button" className={toggleBtn('list')} aria-pressed={view === 'list'} onClick={() => changeView('list')}>
                <Rows3 size={16} aria-hidden="true" /> Elenco
              </button>
              <button type="button" className={toggleBtn('days')} aria-pressed={view === 'days'} onClick={() => changeView('days')}>
                <Columns3 size={16} aria-hidden="true" /> Giornate
              </button>
            </div>
            <div className="flex-1" />
            <Link to="/dood" className={secondaryBtn}>
              <Users size={16} aria-hidden="true" /> Day Out of Days
            </Link>
            <button type="button" onClick={() => setShowBreakdownModal(true)} className={secondaryBtn}>
              <ListChecks size={16} aria-hidden="true" /> Spoglio
            </button>
            <button type="button" onClick={exportScheduleCsv} className={secondaryBtn}>
              <Download size={16} aria-hidden="true" /> Excel
            </button>
            <button type="button" onClick={() => setShowPrintSetup(true)} className={secondaryBtn} title={t('download_pdf')}>
              <Printer size={16} aria-hidden="true" /> Stampa PDL
            </button>
            <button type="button" onClick={() => setShowAddDayModal(true)}
              className="flex items-center gap-2 h-10 px-4 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold">
              <CalendarPlus size={16} aria-hidden="true" /> Giornate
            </button>
          </div>

          {conflicts.length > 0 && (
            <div role="alert" className="rounded-lg border border-orange-300 bg-orange-50 dark:bg-orange-950/40 dark:border-orange-800 px-4 py-3 text-sm text-orange-950 dark:text-orange-100">
              <strong>{conflicts.length === 1 ? 'Conflitto di disponibilità' : `${conflicts.length} conflitti di disponibilità`}:</strong>
              <ul className="mt-1 space-y-0.5">
                {conflicts.map(c => (
                  <li key={`${c.memberId}-${c.day}`}>
                    {c.name} non è disponibile {parseDay(c.day).toLocaleDateString('it-IT', { weekday: 'long', day: 'numeric', month: 'long' })}, ma è in scena {c.scenes.join(', ')}.
                  </li>
                ))}
              </ul>
            </div>
          )}

          <StripLegend />

          <DragDropContext onDragEnd={handleDragEnd}>
            {view === 'list' ? <ListView {...viewProps} /> : <DaysView {...viewProps} />}
          </DragDropContext>
        </div>
      )}

      {editingScene && (
        <SceneEditorModal 
          scene={editingScene} 
          elements={elements}
          onClose={() => setEditingScene(null)} 
          onSave={handleSceneSave} 
          onDeleteElement={onElementDeleted}
        />
      )}

      {showPrintSetup && (
        <PrintSetupModal 
          projectId={board.projectId}
          availableDays={allDays}
          onClose={() => setShowPrintSetup(false)}
          onPrint={generatePDF}
        />
      )}

      {showAddDayModal && (
        <AddDayModal 
            onClose={() => setShowAddDayModal(false)}
            onSave={handleSaveDays}
        />
      )}

      {showBreakdownModal && (
        <BreakdownModal 
          board={board}
          scenes={scenes}
          elements={elements}
          projectName={projectName}
          onClose={() => setShowBreakdownModal(false)}
          onSceneUpdate={handleSceneSave}
          onElementDeleted={onElementDeleted}
        />
      )}
    </div>
  );
};
