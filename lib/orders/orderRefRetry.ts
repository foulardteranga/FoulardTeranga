/**
 * Garde-fou des numéros de commande (#TER-NNNN).
 *
 * `Order.ref` est généré par la base (`'#TER-' || nextval('orders_ref_seq')`)
 * et protégé par l'index unique `Order_ref_key`. Si un numéro existe déjà
 * (import, INSERT manuel, séquence désynchronisée), Postgres lève une
 * violation d'unicité → Prisma P2002 et la transaction est annulée en entier.
 * Comme `nextval` est consommé même en cas d'annulation, rejouer la
 * transaction obtient le numéro suivant : on relance donc automatiquement
 * quelques fois avant d'abandonner proprement.
 *
 * Voir docs/analyse-numeros-commande.md.
 */

export const ORDER_REF_MAX_ATTEMPTS = 3;

/** Messages affichés quand tous les essais ont échoué (rien n'a été enregistré). */
export const ORDER_REF_ERROR_MESSAGES = {
  web: "Votre demande n'a pas pu être enregistrée pour le moment. Votre panier est conservé : réessayez dans un instant.",
  custom: "Numéro de commande indisponible : la commande n'a pas été enregistrée. Réessayez dans un instant.",
  pos: "Numéro de commande indisponible : la vente n'a pas été enregistrée. Réessayez dans un instant.",
} as const;

/** Levée quand tous les essais ont buté sur un numéro déjà pris. */
export class OrderRefExhaustedError extends Error {
  constructor(public readonly attempts: number) {
    super("Numéro de commande impossible à attribuer.");
    this.name = "OrderRefExhaustedError";
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

/** Colonnes ou index cités par l'erreur, quel que soit le format Prisma (historique ou driver adapter). */
function conflictTargets(meta: Record<string, unknown>): string[] | null {
  const target = meta.target;
  if (typeof target === "string") return [target];
  if (Array.isArray(target)) return target.filter((t): t is string => typeof t === "string");

  // Prisma 7 + @prisma/adapter-pg : meta.driverAdapterError.cause.constraint = { fields } | { index }
  const adapterError = meta.driverAdapterError;
  if (!isRecord(adapterError) || !isRecord(adapterError.cause)) return null;
  const constraint = adapterError.cause.constraint;
  if (!isRecord(constraint)) return null;
  if (Array.isArray(constraint.fields)) {
    return constraint.fields.filter((f): f is string => typeof f === "string");
  }
  if (typeof constraint.index === "string") return [constraint.index];
  return null;
}

/**
 * Vrai si l'erreur est une violation d'unicité (P2002) sur `Order.ref`.
 * Sans détail de colonne, on la traite aussi comme un conflit de numéro :
 * dans une création de commande, `ref` est la seule clé unique non aléatoire,
 * et rejouer une transaction annulée est sans risque.
 */
export function isOrderRefConflict(err: unknown): boolean {
  if (!isRecord(err) || err.code !== "P2002") return false;
  const targets = conflictTargets(isRecord(err.meta) ? err.meta : {});
  if (targets === null || targets.length === 0) return true;
  return targets.some((t) => t === "ref" || t === "Order_ref_key");
}

/**
 * Résumé loggable d'une erreur inattendue, sans données personnelles : les
 * messages des erreurs Prisma peuvent recopier les arguments de la requête
 * (nom, téléphone, lieu de la fiche KYC), on n'en garde que le nom et le code.
 */
export function errorSummary(err: unknown): { name: string; code?: string; message?: string } {
  if (!isRecord(err)) return { name: typeof err };
  const name = typeof err.name === "string" ? err.name : "UnknownError";
  const code = typeof err.code === "string" ? err.code : undefined;
  if (name.startsWith("PrismaClient")) return { name, code };
  const message = typeof err.message === "string" ? err.message.slice(0, 200) : undefined;
  return { name, code, message };
}

/**
 * Exécute `run` (une transaction complète de création de commande) et la
 * rejoue sur conflit de numéro, jusqu'à ORDER_REF_MAX_ATTEMPTS essais.
 * Toute autre erreur est propagée telle quelle, sans nouvel essai.
 */
export async function withOrderRefRetry<T>(
  run: () => Promise<T>,
  ctx: { action: string; tenantId: string }
): Promise<T> {
  for (let attempt = 1; ; attempt++) {
    try {
      return await run();
    } catch (err) {
      if (!isOrderRefConflict(err)) throw err;
      if (attempt >= ORDER_REF_MAX_ATTEMPTS) {
        console.error("[order-ref] numéro de commande impossible à attribuer", {
          ...ctx,
          attempts: attempt,
          hint: "Vérifier la séquence : npm run check:order-ref",
        });
        throw new OrderRefExhaustedError(attempt);
      }
      console.warn("[order-ref] conflit de numéro, nouvel essai", { ...ctx, attempt });
    }
  }
}
