import { ElementCategory, type ODGCallEntry, type ProductionElement, type Scene } from '../types.ts';

const CAST_NAMES = [ElementCategory.Cast.toLowerCase(), 'character', 'attore', 'personaggio'];

/** Characters in the given scenes, once each, in order of appearance. */
export function castOfScenes(scenes: Scene[], elements: ProductionElement[]): ProductionElement[] {
  const byId = new Map(elements.map(e => [e.id, e]));
  const cast = new Map<string, ProductionElement>();
  for (const id of scenes.flatMap(s => s.elementIds || [])) {
    const el = byId.get(id);
    if (el && CAST_NAMES.includes(el.category?.toLowerCase())) cast.set(id, el);
  }
  return [...cast.values()];
}

/** Empty call for a character: the actor name and times are filled in by the user. */
export const castCall = (el: ProductionElement): ODGCallEntry =>
  ({ id: crypto.randomUUID(), role: el.name, name: '', callTime: '', readyTime: '', notes: '' });
