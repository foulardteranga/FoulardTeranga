/**
 * Contrôle lecture seule : la séquence `orders_ref_seq` donnera-t-elle un
 * numéro #TER-… déjà pris ? Utilisé par `npm run check:order-ref`, à lancer
 * après tout import, restauration ou INSERT manuel de commandes.
 */

/** Requête lecture seule (aucune écriture, aucun `nextval`). */
export const ORDER_REF_SEQUENCE_QUERY = `
select
  s.last_value as "lastValue",
  s.start_value as "startValue",
  s.cycle as "cycle",
  (select max((substring(ref from '^#TER-([0-9]+)$'))::bigint) from "Order") as "maxRef",
  (select count(*) from "Order" where ref !~ '^#TER-[0-9]+$') as "nonStandardRefs"
from pg_sequences s
where s.schemaname = 'public' and s.sequencename = 'orders_ref_seq'
`;

export interface OrderRefSequenceRow {
  lastValue: bigint | null; // null tant que nextval n'a jamais été appelé
  startValue: bigint;
  cycle: boolean;
  maxRef: bigint | null; // null s'il n'existe aucune commande
  nonStandardRefs: bigint;
}

export type OrderRefSequenceVerdict =
  | { ok: true; nextValue: bigint; maxRef: bigint | null; warnings: string[] }
  | { ok: false; nextValue: bigint; maxRef: bigint; warnings: string[]; fixSql: string };

export function assessOrderRefSequence(row: OrderRefSequenceRow): OrderRefSequenceVerdict {
  const nextValue = row.lastValue === null ? row.startValue : row.lastValue + BigInt(1);
  const warnings: string[] = [];
  if (row.cycle) warnings.push("La séquence est en CYCLE : elle repartirait de zéro au maximum.");
  if (row.nonStandardRefs > BigInt(0)) {
    warnings.push(`${row.nonStandardRefs} commande(s) ont un numéro hors format #TER-<chiffres>.`);
  }

  if (row.maxRef !== null && row.maxRef >= nextValue) {
    return {
      ok: false,
      nextValue,
      maxRef: row.maxRef,
      warnings,
      // À faire valider avant exécution (écriture en base) : avance la séquence
      // juste au-dessus du plus grand numéro existant, sans jamais la reculer.
      fixSql: `select setval('orders_ref_seq', greatest(${row.maxRef}, coalesce((select last_value from pg_sequences where schemaname = 'public' and sequencename = 'orders_ref_seq'), 0)), true);`,
    };
  }
  return { ok: true, nextValue, maxRef: row.maxRef, warnings };
}
