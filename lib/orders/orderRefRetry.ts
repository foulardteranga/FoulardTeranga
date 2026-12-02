/**
 * Filet de sécurité sur le numéro de commande (`Order.ref`, `#TER-NNNN`).
 *
 * Le numéro vient d'une séquence Postgres (bigint, NO CYCLE) : en temps normal
 * elle ne produit jamais deux fois le même numéro. Un doublon ne peut venir que
 * d'une intervention extérieure (import, restauration, insertion SQL manuelle
 * au-dessus de la séquence). Dans ce cas l'insertion échoue sur l'index unique
 * et la transaction est annulée en entier (aucun stock touché). Comme
 * `nextval` est consommé même en cas d'échec, relancer la transaction obtient
 * le numéro suivant : on réessaie donc automatiquement avant d'abandonner.
 */

export const ORDER_REF_MAX_ATTEMPTS = 3;

export const ORDER_REF_EXHAUSTED_MESSAGE =
  "Impossible d'attribuer un numéro de commande pour le moment. Rien n'a été perdu : réessayez dans un instant.";

/** Levée quand tous les essais sont tombés sur un numéro déjà pris. */
export class OrderRefExhaustedError extends Error {
  readonly attempts: number;
  constructor(attempts: number) {
    super(ORDER_REF_EXHAUSTED_MESSAGE);
    this.name = "OrderRefExhaustedError";
    this.attempts = attempts;
  }
}

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null;
}

function asStringArray(v: unknown): string[] {
  return Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : [];
}

/**
 * Vrai si l'erreur est une violation d'unicité Prisma (P2002) portant sur la
 * colonne `ref`. Formes gérées : Prisma 7 + adaptateur pg
 * (`meta.driverAdapterError.cause.constraint.fields`) et forme historique
 * (`meta.target`).
 */
export function isOrderRefConflict(err: unknown): boolean {
  if (!isRecord(err) || err.code !== "P2002" || !isRecord(err.meta)) return false;
  const meta = err.meta;

  const target = meta.target;
  const targetFields = typeof target === "string" ? [target] : asStringArray(target);

  const adapterError = isRecord(meta.driverAdapterError) ? meta.driverAdapterError : null;
  const cause = adapterError && isRecord(adapterError.cause) ? adapterError.cause : null;
  const constraint = cause && isRecord(cause.constraint) ? cause.constraint : null;
  const adapterFields = constraint ? asStringArray(constraint.fields) : [];

  return [...targetFields, ...adapterFields].some((f) => f === "ref" || f.endsWith("_ref_key"));
}

/**
 * Exécute `fn` (une transaction de création de commande) et la relance si le
 * numéro attribué est déjà pris. Toute autre erreur est relancée telle quelle.
 */
export async function withOrderRefRetry<T>(
  fn: () => Promise<T>,
  opts: { attempts?: number; onRetry?: (attempt: number) => void } = {}
): Promise<T> {
  const attempts = Math.max(1, opts.attempts ?? ORDER_REF_MAX_ATTEMPTS);
  for (let attempt = 1; ; attempt++) {
    try {
      return await fn();
    } catch (err) {
      if (!isOrderRefConflict(err)) throw err;
      if (attempt >= attempts) throw new OrderRefExhaustedError(attempts);
      opts.onRetry?.(attempt);
    }
  }
}
