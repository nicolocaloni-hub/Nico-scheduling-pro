import React from 'react';
import { Droppable, Draggable } from '@hello-pangea/dnd';
import { ChevronUp, ChevronDown } from 'lucide-react';
import { Scene, Strip } from '../types';
import { stripTone, TONE_CLASSES, TONE_LABEL, sceneEighths, formatEighths, parseDay } from '../lib/strips';

export type StripView = 'list' | 'days';

export interface StripboardViewProps {
  days: string[];
  grouped: Record<string, Strip[]>;
  unscheduled: Strip[];
  scenes: Record<string, Scene>;
  castOf: (scene: Scene) => string;
  onEdit: (scene: Scene) => void;
  onMove: (stripId: string, dir: 'up' | 'down') => void;
  canMove: (strip: Strip) => { up: boolean; down: boolean };
}

const dayLong = (day: string) => parseDay(day).toLocaleDateString('it-IT', { weekday: 'long', day: 'numeric', month: 'long' });
const dayShort = (day: string) => parseDay(day).toLocaleDateString('it-IT', { weekday: 'short', day: 'numeric', month: 'short' });

export const totalEighths = (strips: Strip[], scenes: Record<string, Scene>) =>
  strips.reduce((sum, s) => sum + (scenes[s.sceneId] ? sceneEighths(scenes[s.sceneId]) : 0), 0);

const locationsOf = (strips: Strip[], scenes: Record<string, Scene>) =>
  Array.from(new Set(strips.map(s => scenes[s.sceneId]?.locationName).filter(Boolean))).join(' · ');

export const StripLegend: React.FC = () => (
  <ul className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-gray-700 dark:text-gray-300" aria-label="Legenda colori">
    {(Object.keys(TONE_LABEL) as (keyof typeof TONE_LABEL)[]).map(tone => (
      <li key={tone} className="flex items-center gap-1.5">
        <span className={`inline-block w-3.5 h-3.5 rounded-[3px] border ${TONE_CLASSES[tone]}`} aria-hidden="true" />
        {TONE_LABEL[tone]}
      </li>
    ))}
  </ul>
);

/* ---------- Vista Elenco (A): strisce in righe, chiusura giornata in nero ---------- */

const ROW_GRID = 'md:grid md:grid-cols-[48px_48px_minmax(0,1fr)_72px_64px_minmax(0,140px)] md:gap-3 md:items-center';

const ListStrip: React.FC<{ strip: Strip; index: number; compact?: boolean } & Pick<StripboardViewProps, 'scenes' | 'castOf' | 'onEdit' | 'onMove' | 'canMove'>> = ({ strip, index, compact, scenes, castOf, onEdit, onMove, canMove }) => {
  const scene = scenes[strip.sceneId];
  if (!scene) return null;
  const tone = stripTone(scene.intExt, scene.dayNight);
  const { up, down } = canMove(strip);
  const cast = castOf(scene);
  return (
    <Draggable draggableId={strip.id} index={index}>
      {(provided, snapshot) => (
        <div
          ref={provided.innerRef}
          {...provided.draggableProps}
          {...provided.dragHandleProps}
          style={provided.draggableProps.style}
          className={`relative flex gap-2 rounded-md border px-3 py-2 mb-1 cursor-pointer ${TONE_CLASSES[tone]} ${snapshot.isDragging ? 'shadow-xl ring-2 ring-blue-600' : 'hover:ring-1 hover:ring-gray-900/30'}`}
          onClick={() => onEdit(scene)}
        >
          <div className="flex flex-col justify-center shrink-0 -ml-1">
            <button type="button" aria-label={`Sposta su la scena ${scene.sceneNumber}`} disabled={!up}
              onClick={e => { e.stopPropagation(); onMove(strip.id, 'up'); }}
              className="p-0.5 rounded text-gray-600 hover:text-gray-900 hover:bg-black/5 disabled:opacity-25">
              <ChevronUp size={18} strokeWidth={2.2} />
            </button>
            <button type="button" aria-label={`Sposta giù la scena ${scene.sceneNumber}`} disabled={!down}
              onClick={e => { e.stopPropagation(); onMove(strip.id, 'down'); }}
              className="p-0.5 rounded text-gray-600 hover:text-gray-900 hover:bg-black/5 disabled:opacity-25">
              <ChevronDown size={18} strokeWidth={2.2} />
            </button>
          </div>
          {compact ? (
            <div className="flex-1 min-w-0 flex flex-col gap-0.5">
              <div className="flex justify-between font-mono font-bold text-xs">
                <span>{scene.sceneNumber} · {scene.intExt} · {scene.dayNight}</span>
                <span>{formatEighths(sceneEighths(scene))}</span>
              </div>
              <span className="font-bold text-[13px] truncate">{scene.setName || scene.slugline}</span>
              {cast && <span className="font-mono text-xs truncate">{cast}</span>}
            </div>
          ) : (
          <div className={`flex-1 min-w-0 flex flex-col gap-0.5 ${ROW_GRID}`}>
            {/* Mobile: compact header line. Desktop: grid columns. */}
            <div className="flex justify-between md:contents font-mono font-bold">
              <span className="text-[15px]">
                {scene.sceneNumber}
                <span className="md:hidden font-sans text-xs font-bold"> · {scene.intExt} · {scene.dayNight}</span>
              </span>
              <span className="hidden md:block font-sans text-[13px]">{scene.intExt}</span>
              <span className="md:hidden text-sm">{formatEighths(sceneEighths(scene))}</span>
            </div>
            <span className="min-w-0 flex flex-col">
              <span className="font-bold text-sm truncate">{scene.setName || scene.slugline}</span>
              {scene.synopsis && <span className="text-xs text-gray-700 truncate">{scene.synopsis}</span>}
            </span>
            <span className="hidden md:block text-xs font-bold">{scene.dayNight}</span>
            <span className="hidden md:block font-mono font-bold text-sm">{formatEighths(sceneEighths(scene))}</span>
            <span className="font-mono text-xs md:text-[13px] truncate">{cast}</span>
          </div>
          )}
        </div>
      )}
    </Draggable>
  );
};

export const ListView: React.FC<StripboardViewProps> = props => {
  const { days, grouped, unscheduled, scenes } = props;
  return (
    <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_280px] items-start">
      <section aria-label="Piano di lavorazione" className="min-w-0 order-2 lg:order-1">
        <div className="hidden md:grid grid-cols-[48px_48px_minmax(0,1fr)_72px_64px_minmax(0,140px)] gap-3 pl-[42px] pr-3 pb-2 text-[11px] font-bold text-gray-500 dark:text-gray-400 uppercase tracking-wider">
          <span>Sc.</span><span>I/E</span><span>Set · descrizione</span><span>G/N</span><span>Pag.</span><span>Cast</span>
        </div>
        {days.length === 0 && (
          <p className="text-sm text-gray-500 dark:text-gray-400 py-6 text-center">Aggiungi delle giornate per iniziare a pianificare.</p>
        )}
        {days.map((day, i) => {
          const strips = grouped[day] || [];
          return (
            <Droppable droppableId={`day-${day}`} key={day}>
              {(provided, snapshot) => (
                <div ref={provided.innerRef} {...provided.droppableProps}
                  className={`mb-4 rounded-lg ${snapshot.isDraggingOver ? 'bg-blue-50 dark:bg-blue-950/40' : ''}`}>
                  {strips.map((strip, index) => <ListStrip key={strip.id} strip={strip} index={index} {...props} />)}
                  {provided.placeholder}
                  {strips.length === 0 && (
                    <div className="rounded-md border border-dashed border-gray-300 dark:border-gray-700 px-3 py-3 mb-1 text-xs text-gray-500 dark:text-gray-400">Nessuna scena: trascina qui una striscia</div>
                  )}
                  <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 min-h-[34px] px-3.5 py-1.5 rounded-md bg-gray-900 dark:bg-gray-100 text-white dark:text-gray-900 text-xs font-bold tracking-wide">
                    <span className="uppercase">Fine giornata {i + 1} · {dayShort(day)}</span>
                    <span className="font-mono">{formatEighths(totalEighths(strips, scenes))} pag.{locationsOf(strips, scenes) && ` · ${locationsOf(strips, scenes)}`}</span>
                  </div>
                </div>
              )}
            </Droppable>
          );
        })}
      </section>

      <aside aria-label="Scene da pianificare" className="order-1 lg:order-2 lg:sticky lg:top-4 rounded-xl border border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900 p-4">
        <div className="flex items-baseline justify-between">
          <h3 className="text-[15px] font-extrabold">Da pianificare</h3>
          <span className="text-xs text-gray-500 dark:text-gray-400">{unscheduled.length} scene · {formatEighths(totalEighths(unscheduled, scenes))} pag.</span>
        </div>
        <p className="text-xs text-gray-500 dark:text-gray-400 mt-1 mb-3">Trascina una striscia in una giornata.</p>
        <Droppable droppableId="unscheduled">
          {(provided, snapshot) => (
            <div ref={provided.innerRef} {...provided.droppableProps}
              className={`min-h-[56px] rounded-md ${snapshot.isDraggingOver ? 'bg-blue-50 dark:bg-blue-950/40' : ''}`}>
              {unscheduled.map((strip, index) => <ListStrip key={strip.id} strip={strip} index={index} compact {...props} />)}
              {provided.placeholder}
              {unscheduled.length === 0 && <p className="text-xs text-gray-500 dark:text-gray-400 py-3 text-center">Tutte le scene sono pianificate.</p>}
            </div>
          )}
        </Droppable>
      </aside>
    </div>
  );
};

/* ---------- Vista Giornate (A3): una colonna per giornata ---------- */

const DayCard: React.FC<{ strip: Strip; index: number } & Pick<StripboardViewProps, 'scenes' | 'castOf' | 'onEdit'>> = ({ strip, index, scenes, castOf, onEdit }) => {
  const scene = scenes[strip.sceneId];
  if (!scene) return null;
  const tone = stripTone(scene.intExt, scene.dayNight);
  const cast = castOf(scene);
  return (
    <Draggable draggableId={strip.id} index={index}>
      {(provided, snapshot) => (
        <button type="button"
          ref={provided.innerRef}
          {...provided.draggableProps}
          {...provided.dragHandleProps}
          style={provided.draggableProps.style}
          onClick={() => onEdit(scene)}
          className={`w-full text-left flex flex-col gap-0.5 rounded-lg border px-3 py-2.5 mb-2 ${TONE_CLASSES[tone]} ${snapshot.isDragging ? 'shadow-xl ring-2 ring-blue-600' : 'hover:ring-1 hover:ring-gray-900/30'}`}
        >
          <span className="flex justify-between font-mono text-xs font-bold">
            <span>{scene.sceneNumber} · {scene.intExt} · {scene.dayNight}</span>
            <span>{formatEighths(sceneEighths(scene))}</span>
          </span>
          <span className="text-[13px] font-bold leading-snug">{scene.setName || scene.slugline}</span>
          {cast && <span className="text-xs text-gray-700 truncate">{cast}</span>}
        </button>
      )}
    </Draggable>
  );
};

export const DaysView: React.FC<StripboardViewProps> = props => {
  const { days, grouped, unscheduled, scenes } = props;
  const loads = days.map(d => totalEighths(grouped[d] || [], scenes));
  const maxLoad = Math.max(8, ...loads);
  const column = 'w-[260px] shrink-0 flex flex-col rounded-xl p-3.5';
  return (
    <div className="flex gap-3.5 overflow-x-auto pb-3 -mx-1 px-1" role="list" aria-label="Giornate di ripresa">
      <section role="listitem" aria-label="Da pianificare" className={`${column} border border-dashed border-gray-400 dark:border-gray-600 bg-gray-50 dark:bg-gray-900/60`}>
        <div className="flex justify-between items-baseline mb-1">
          <h3 className="text-[15px] font-extrabold">Da pianificare</h3>
          <span className="font-mono text-[13px] font-bold">{formatEighths(totalEighths(unscheduled, scenes))}</span>
        </div>
        <span className="text-xs text-gray-600 dark:text-gray-400 mb-3">{unscheduled.length} scene</span>
        <Droppable droppableId="unscheduled">
          {(provided, snapshot) => (
            <div ref={provided.innerRef} {...provided.droppableProps} className={`flex-1 min-h-[80px] rounded-md ${snapshot.isDraggingOver ? 'bg-blue-50 dark:bg-blue-950/40' : ''}`}>
              {unscheduled.map((strip, index) => <DayCard key={strip.id} strip={strip} index={index} {...props} />)}
              {provided.placeholder}
            </div>
          )}
        </Droppable>
      </section>

      {days.map((day, i) => {
        const strips = grouped[day] || [];
        const load = loads[i];
        const locs = locationsOf(strips, scenes);
        return (
          <section role="listitem" key={day} aria-label={`Giornata ${i + 1}`} className={`${column} border border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900`}>
            <div className="flex justify-between items-baseline">
              <h3 className="text-[15px] font-extrabold">G{i + 1} · <span className="capitalize">{dayShort(day)}</span></h3>
              <span className="font-mono text-[13px] font-bold">{formatEighths(load)}</span>
            </div>
            <span className="text-xs text-gray-600 dark:text-gray-400 truncate" title={dayLong(day)}>{locs || 'Nessuna location'}</span>
            <div className="h-1.5 rounded bg-gray-200 dark:bg-gray-800 overflow-hidden mt-2 mb-3" role="img" aria-label={`${formatEighths(load)} pagine`}>
              <div className="h-full bg-blue-600" style={{ width: `${Math.round((load / maxLoad) * 100)}%` }} />
            </div>
            <Droppable droppableId={`day-${day}`}>
              {(provided, snapshot) => (
                <div ref={provided.innerRef} {...provided.droppableProps} className={`flex-1 min-h-[80px] rounded-md ${snapshot.isDraggingOver ? 'bg-blue-50 dark:bg-blue-950/40' : ''}`}>
                  {strips.map((strip, index) => <DayCard key={strip.id} strip={strip} index={index} {...props} />)}
                  {provided.placeholder}
                  {strips.length === 0 && (
                    <div className="flex items-center justify-center h-20 rounded-lg border border-dashed border-gray-300 dark:border-gray-700 text-xs text-gray-500 dark:text-gray-400">Trascina qui le scene</div>
                  )}
                </div>
              )}
            </Droppable>
          </section>
        );
      })}
    </div>
  );
};
