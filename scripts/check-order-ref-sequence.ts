/**
 * Vérifie (LECTURE SEULE) que la séquence des numéros de commande ne
 * redonnera pas un #TER-… déjà pris. À lancer après tout import,
 * restauration ou INSERT manuel de commandes :
 *   npm run check:order-ref
 *
 * Code de sortie 1 si un doublon futur est possible ; le correctif SQL est
 * affiché mais JAMAIS exécuté (écriture en base → validation humaine).
 * Même contrôle que scripts/sql/check-order-ref-sequence.sql (éditeur SQL
 * Supabase), en version ligne de commande avec code de sortie.
 */
import { prisma } from "@/lib/db/client";
import {
  ORDER_REF_SEQUENCE_QUERY,
  assessOrderRefSequence,
  type OrderRefSequenceRow,
} from "@/lib/orders/orderRefSequence";

async function main(): Promise<number> {
  const rows = await prisma.$queryRawUnsafe<OrderRefSequenceRow[]>(ORDER_REF_SEQUENCE_QUERY);
  const row = rows[0];
  if (!row) {
    console.error("✗ Séquence orders_ref_seq introuvable.");
    return 1;
  }

  const verdict = assessOrderRefSequence(row);
  for (const w of verdict.warnings) console.warn(`⚠ ${w}`);

  if (!verdict.ok) {
    console.error(
      `✗ Doublon futur possible : prochain numéro #TER-${verdict.nextValue}, mais #TER-${verdict.maxRef} existe déjà.`
    );
    console.error("  Correctif à faire valider avant exécution :");
    console.error(`  ${verdict.fixSql}`);
    return 1;
  }

  console.log(
    `✓ Séquence saine : prochain numéro #TER-${verdict.nextValue}` +
      (verdict.maxRef !== null ? ` (plus grand existant #TER-${verdict.maxRef}).` : " (aucune commande).")
  );
  return 0;
}

main()
  .then((code) => {
    process.exitCode = code;
  })
  .catch((err: unknown) => {
    console.error("✗ Contrôle impossible :", err instanceof Error ? err.message : err);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
