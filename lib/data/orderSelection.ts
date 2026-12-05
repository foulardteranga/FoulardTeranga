import type { OrderStatus } from "./types";

/** [clé, libellé, statut filtré — null = toutes sauf archivées]. Ordre = ordre d'affichage. */
export const ORDER_FILTERS: ReadonlyArray<readonly [string, string, OrderStatus | null]> = [
  ["toValidate", "À valider", "nouvelle"],
  ["confirmee", "Confirmées", "confirmee"],
  ["preparation", "En préparation", "preparation"],
  ["livree", "Livrées", "livree"],
  ["all", "Toutes", null],
  // Statuts de fin de parcours : en bout de ligne, plus discrets.
  ["refusee", "Refusées", "refusee"],
  ["archivees", "Archivées", "archivee"],
];

export const DEFAULT_ORDER_FILTER = "toValidate";

interface Selectable {
  id: string;
  status: OrderStatus;
}

/** Commandes visibles pour un filtre (« Toutes » exclut les archivées). */
export function filterOrders<T extends Selectable>(orders: T[], filterKey: string): T[] {
  const f = ORDER_FILTERS.find(([key]) => key === filterKey);
  const status = f ? f[2] : null;
  return orders.filter((o) => (status === null ? o.status !== "archivee" : o.status === status));
}

/**
 * Commande affichée dans le panneau de détail : la sélection si elle est
 * visible, sinon la première de la liste — jamais une commande hors filtre.
 */
export function pickSelectedOrder<T extends Selectable>(visible: T[], selId: string | null): T | undefined {
  return visible.find((o) => o.id === selId) ?? visible[0];
}

/** Filtre de départ : celui qui contient la commande ciblée par `?sel=`, sinon « À valider ». */
export function initialFilterKey(orders: Selectable[], initialSel: string | undefined): string {
  const target = initialSel ? orders.find((o) => o.id === initialSel) : undefined;
  if (!target) return DEFAULT_ORDER_FILTER;
  return ORDER_FILTERS.find(([, , st]) => st === target.status)?.[0] ?? DEFAULT_ORDER_FILTER;
}
