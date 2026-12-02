/**
 * Journal structuré des échecs de création de commande. Avant, ces erreurs
 * disparaissaient dans des `catch` génériques. Aucune donnée personnelle
 * (nom, téléphone, lieu) n'est journalisée : seulement le contexte technique.
 *
 * Les messages des erreurs Prisma (`PrismaClient*`) peuvent recopier les
 * arguments de la requête, donc la fiche KYC : on n'en garde que le nom et le
 * code. Une valeur levée qui n'est pas une `Error` n'est jamais sérialisée.
 */
const MAX_MESSAGE_LENGTH = 200;

export function logOrderError(
  scope: "submitWebOrder" | "createCustomOrder" | "encaisserVente",
  err: unknown,
  context: { tenantId?: string; [key: string]: string | number | boolean | undefined } = {}
): void {
  const e = err instanceof Error ? err : null;
  const code = typeof err === "object" && err !== null && "code" in err ? String((err as { code: unknown }).code) : undefined;
  const message =
    e && !e.name.startsWith("PrismaClient") ? e.message.slice(0, MAX_MESSAGE_LENGTH) : undefined;
  console.error(
    `[orders:${scope}]`,
    JSON.stringify({ ...context, error: e?.name ?? typeof err, code, message })
  );
}

/** Trace d'un nouvel essai après un numéro de commande déjà pris (signal d'un import/restauration à vérifier). */
export function warnOrderRefRetry(
  scope: "submitWebOrder" | "createCustomOrder" | "encaisserVente",
  tenantId: string,
  attempt: number
): void {
  console.warn(`[orders:${scope}]`, JSON.stringify({ tenantId, event: "order_ref_conflict_retry", attempt }));
}
