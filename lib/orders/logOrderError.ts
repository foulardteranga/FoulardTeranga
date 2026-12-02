/**
 * Journal structuré des échecs de création de commande. Avant, ces erreurs
 * disparaissaient dans des `catch` génériques. Aucune donnée personnelle
 * (nom, téléphone, lieu) n'est journalisée : seulement le contexte technique.
 */
export function logOrderError(
  scope: "submitWebOrder" | "createCustomOrder" | "encaisserVente",
  err: unknown,
  context: { tenantId?: string; [key: string]: string | number | boolean | undefined } = {}
): void {
  const e = err instanceof Error ? err : null;
  const code = typeof err === "object" && err !== null && "code" in err ? String((err as { code: unknown }).code) : undefined;
  console.error(
    `[orders:${scope}]`,
    JSON.stringify({ ...context, error: e?.name ?? typeof err, code, message: e?.message ?? String(err) })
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
