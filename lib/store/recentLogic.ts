/** Nombre maximal de produits retenus dans « Vus récemment ». */
export const RECENT_MAX = 12;

/** Place `id` en tête de la liste (sans doublon), tronquée à `max`. */
export function pushRecent(list: string[], id: string, max = RECENT_MAX): string[] {
  return [id, ...list.filter((x) => x !== id)].slice(0, max);
}
