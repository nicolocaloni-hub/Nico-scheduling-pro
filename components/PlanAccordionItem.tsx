import React, { useState, useMemo, useEffect } from 'react';
import { Calendar, CalendarCheck, CalendarDays, ChevronDown, ChevronUp, FileText, Printer, Settings } from 'lucide-react';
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
import { DragDropContext, Droppable, Draggable, DropResult } from '@hello-pangea/dnd';

const getMovieMagicColor = (intExt: string, dayNight: string) => {
  const ie = (intExt || '').toUpperCase();
  const dn = (dayNight || '').toUpperCase();
  // IntExt.EXT is stored as 'EST'; legacy parser data may still say 'EXT'.
  const isExt = ie.includes('EST') || ie.includes('EXT');

  if (ie.includes('INT') && dn.includes('GIORNO')) return { bg: 'bg-white', text: 'text-gray-900', pdf: [255, 255, 255] };
  if (isExt && dn.includes('GIORNO')) return { bg: 'bg-yellow-50 dark:bg-yellow-900/20', text: 'text-yellow-900 dark:text-yellow-100', pdf: [255, 255, 200] };
  if (ie.includes('INT') && dn.includes('NOTTE')) return { bg: 'bg-green-50 dark:bg-green-900/20', text: 'text-green-900 dark:text-green-100', pdf: [200, 255, 200] };
  if (isExt && dn.includes('NOTTE')) return { bg: 'bg-blue-50 dark:bg-blue-900/20', text: 'text-blue-900 dark:text-blue-100', pdf: [200, 230, 255] };
  if (dn.includes('MATTINA')) return { bg: 'bg-pink-50 dark:bg-pink-900/20', text: 'text-pink-900 dark:text-pink-100', pdf: [255, 220, 230] };
  if (dn.includes('SERA')) return { bg: 'bg-orange-50 dark:bg-orange-900/20', text: 'text-orange-900 dark:text-orange-100', pdf: [255, 230, 200] };
  return null;
};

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
  const [printSetup, setPrintSetup] = useState<PrintSetup | null>(null);
  const [showAddDayModal, setShowAddDayModal] = useState(false);
  const { t } = useTranslation();

  useEffect(() => {
    db.getPrintSetup(board.projectId).then(setPrintSetup);
  }, [board.projectId, showPrintSetup]);

  const handleDelete = () => {
    console.log(`longPress/delete triggered for plan ${board.id}`);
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
    const daysSet = new Set<string>(board.shootingDays || []);
    if (project && project.shootDays) {
        project.shootDays.forEach((d: string) => daysSet.add(d));
    }
    Object.values(scenes).forEach((s: Scene) => {
      if (s.shootDay) daysSet.add(s.shootDay);
    });
    const sortedDays = Array.from(daysSet).sort();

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

  const totalPages = board.strips.reduce((acc, strip) => {
    const scene = scenes[strip.sceneId];
    return acc + (scene?.pages || 0);
  }, 0);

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

  const renderStrip = (strip: Strip, index: number) => {
    const scene = scenes[strip.sceneId];
    if (!scene) return null;

    const currentDay = scene.shootDay;
    const currentList = currentDay ? groupedStrips[currentDay] || [] : unscheduledStrips;
    const indexInList = currentList.findIndex(s => s.id === strip.id);
    
    // Determine if can move UP
    let canMoveUp = false;
    if (indexInList > 0) {
        canMoveUp = true;
    } else {
        // At top of current list
        if (!currentDay) {
            // Top of Unscheduled -> Cannot move up further
            canMoveUp = false;
        } else {
            // Top of a Day -> Can move to previous day (or Unscheduled)
            // Always true if we are in a day, because Unscheduled is always "above" Day 1
            canMoveUp = true;
        }
    }

    // Determine if can move DOWN
    let canMoveDown = false;
    if (indexInList < currentList.length - 1) {
        canMoveDown = true;
    } else {
        // At bottom of current list
        if (!currentDay) {
            // Bottom of Unscheduled -> Can move to Day 1 if it exists
            if (allDays.length > 0) canMoveDown = true;
        } else {
            // Bottom of a Day -> Can move to next day if it exists
            const dayIndex = allDays.indexOf(currentDay);
            if (dayIndex < allDays.length - 1) canMoveDown = true;
        }
    }

    // Get Cast Names
    const castNames = scene.elementIds
        .map(id => elements.find(e => e.id === id))
        .filter(e => e && e.category === ElementCategory.Cast)
        .map(e => e!.name)
        .join(', ');

    const mmColor = printSetup?.useMovieMagicColors ? getMovieMagicColor(scene.intExt, scene.dayNight) : null;

    return (
        <Draggable draggableId={strip.id} index={index} key={strip.id}>
            {(provided, snapshot) => (
                <div 
                    ref={provided.innerRef}
                    {...provided.draggableProps}
                    {...provided.dragHandleProps}
                    onClick={() => setEditingScene(scene)}
                    className={`p-3 rounded border flex justify-between items-center hover:border-primary-500 dark:hover:border-primary-500 cursor-pointer shadow-sm overflow-hidden mb-2 transition-colors ${snapshot.isDragging ? 'shadow-2xl ring-2 ring-primary-500 z-50' : ''} ${mmColor ? `${mmColor.bg} border-gray-300 dark:border-gray-600` : 'bg-white dark:bg-gray-800 border-gray-200 dark:border-gray-700'}`}
                    style={provided.draggableProps.style}
                >
                    <div className="flex items-center gap-1 w-full">
                        <div className="flex flex-col gap-0 shrink-0">
                        <button 
                            onClick={(e) => { e.stopPropagation(); moveStrip(strip.id, 'up'); }}
                            className="text-gray-400 hover:text-primary-600 dark:text-gray-500 dark:hover:text-primary-400 hover:scale-110 transition-all disabled:opacity-30 p-0.5 leading-none"
                            disabled={!canMoveUp}
                            aria-label="Sposta su"
                        >
                            <ChevronUp size={20} strokeWidth={2.5} />
                        </button>
                        <button 
                            onClick={(e) => { e.stopPropagation(); moveStrip(strip.id, 'down'); }}
                            className="text-gray-400 hover:text-primary-600 dark:text-gray-500 dark:hover:text-primary-400 hover:scale-110 transition-all disabled:opacity-30 p-0.5 leading-none"
                            disabled={!canMoveDown}
                            aria-label="Sposta giù"
                        >
                            <ChevronDown size={20} strokeWidth={2.5} />
                        </button>
                        </div>
                        <span className={`font-bold w-6 text-center shrink-0 ${mmColor ? mmColor.text : 'text-gray-900 dark:text-white'}`}>{scene.sceneNumber}</span>
                        <div className="flex-1 min-w-0 ml-1">
                        <div className={`text-xs font-bold truncate ${mmColor ? mmColor.text : 'text-gray-700 dark:text-gray-300'}`}>
                            {scene.intExt} {scene.setName} - {scene.dayNight}
                        </div>
                        <div className={`text-[10px] truncate ${mmColor ? mmColor.text : 'text-gray-500'}`}>
                            {scene.synopsis}
                        </div>
                        {castNames && (
                            <div className={`text-[10px] truncate mt-0.5 font-medium ${mmColor ? mmColor.text : 'text-primary-600 dark:text-primary-400'}`}>
                                {castNames}
                            </div>
                        )}
                        </div>
                    </div>
                </div>
            )}
        </Draggable>
    );
  };

  return (
    <div className="bg-white dark:bg-gray-800 rounded-2xl border border-gray-200 dark:border-gray-700 overflow-hidden transition-all duration-300 shadow-lg mb-4">
      {/* ... Header ... */}
      <div 
        {...handlers}
        className={`w-full px-5 py-4 flex items-center justify-between cursor-pointer hover:bg-gray-50 dark:hover:bg-gray-700/50 transition-colors select-none ${isOpen ? 'bg-gray-50 dark:bg-gray-700/30 border-b border-gray-200 dark:border-gray-700' : ''}`}
      >
        <div className="flex items-center gap-4">
          <div className={`w-12 h-12 rounded-2xl flex items-center justify-center transition-colors ${isOpen ? 'bg-primary-600 text-white shadow-md shadow-primary-500/30' : 'bg-gray-100 dark:bg-gray-800 text-gray-500 dark:text-gray-400'}`}>
            {isOpen ? <CalendarCheck size={24} strokeWidth={1.5} /> : <CalendarDays size={24} strokeWidth={1.5} />}
          </div>
          <div>
            <h3 className="font-bold text-gray-900 dark:text-white text-lg">{displayName}</h3>
            <p className="text-xs text-gray-500 dark:text-gray-400 flex items-center gap-2 mt-1">
              <span><Calendar size="1em" className="inline-block align-[-0.125em] mr-1" aria-hidden="true" />{allDays.length} {t('days')}</span>
              <span className="w-1 h-1 rounded-full bg-gray-300 dark:bg-gray-600"></span>
              <span><FileText size="1em" className="inline-block align-[-0.125em] mr-1" aria-hidden="true" />{totalPages.toFixed(1)} {t('pages')}</span>
            </p>
          </div>
        </div>
        <div className="text-gray-400 dark:text-gray-500">
          <ChevronDown size="1em" className={`inline-block align-[-0.125em] transition-transform ${isOpen ? 'rotate-180' : ''}`} aria-hidden="true" />
        </div>
      </div>

      {isOpen && (
        <div className="p-4 bg-gray-50 dark:bg-gray-900/50">
           <div className="flex gap-3 mb-6 items-center justify-center">
             <button 
               onClick={() => setShowAddDayModal(true)} 
               className="text-primary-600 hover:text-primary-700 text-[10px] font-bold uppercase tracking-wider px-3 py-2 border border-primary-200 rounded-xl hover:bg-primary-50 transition-all"
             >
                + Aggiungi Giorni
             </button>
             
             <button 
               onClick={() => setShowBreakdownModal(true)}
               className="bg-green-600 hover:bg-green-700 text-white text-[10px] font-bold uppercase tracking-wider px-4 py-2.5 rounded-xl flex items-center gap-2 shadow-sm transition-all"
             >
               Genera Spoglio
             </button>

             <div className="flex items-center gap-2">
               <button 
                 onClick={() => setShowPrintSetup(true)} 
                 className="bg-blue-600 hover:bg-blue-700 text-white w-10 h-10 rounded-xl flex items-center justify-center shadow-sm transition-all" 
                 title={t('download_pdf')}
               >
                 <Printer size={20} strokeWidth={2} />
               </button>
             </div>
           </div>

           <DragDropContext onDragEnd={handleDragEnd}>
             <div className="space-y-6">
               {/* Unscheduled */}
               {unscheduledStrips && unscheduledStrips.length > 0 && (
                  <Droppable droppableId="unscheduled">
                      {(provided) => (
                          <div ref={provided.innerRef} {...provided.droppableProps}>
                              <div className="bg-gray-200 dark:bg-gray-700 p-2 rounded text-center text-xs font-bold text-gray-600 dark:text-gray-300 uppercase tracking-widest mb-2">
                                  {projectName || 'NON PROGRAMMATO'}
                              </div>
                              {unscheduledStrips.map((strip, index) => renderStrip(strip, index))}
                              {provided.placeholder}
                          </div>
                      )}
                  </Droppable>
               )}

               {/* Scheduled Days */}
               {allDays.map(day => (
                   <Droppable droppableId={`day-${day}`} key={day}>
                       {(provided) => (
                           <div ref={provided.innerRef} {...provided.droppableProps}>
                               <div className="bg-primary-100 dark:bg-primary-900/30 p-2 rounded text-center text-xs font-bold text-primary-700 dark:text-primary-400 uppercase tracking-widest mb-2 border border-primary-200 dark:border-primary-800">
                                  {new Date(day).toLocaleDateString('it-IT', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}
                               </div>
                               {groupedStrips[day]?.map((strip, index) => renderStrip(strip, index))}
                               {(!groupedStrips[day] || groupedStrips[day].length === 0) && (
                                   <div className="text-center text-xs text-gray-400 italic py-2">Nessuna scena assegnata</div>
                               )}
                               {provided.placeholder}
                           </div>
                       )}
                   </Droppable>
               ))}
             </div>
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
