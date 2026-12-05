"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/db/client";
import { Prisma } from "@/lib/generated/prisma/client";
import { getCurrentTenant } from "@/lib/tenant";
import { requireZone, getSession } from "@/lib/auth";
import { requireWritableSession } from "@/lib/impersonation/guards";
import { posSaleSchema, createWalkInCustomerSchema, type PosSaleInput } from "@/lib/validators/pos";
import { buildOrderLines } from "@/lib/orders/buildOrderLines";
import { aggregateQtyByProduct, aggregateQtyByVariant } from "@/lib/orders/stockCheck";
import { applyLoyaltyOrder } from "@/lib/customers/applyLoyaltyOrder";
import { normalizePhone } from "@/lib/customers/normalizePhone";
import { toCustomer } from "@/lib/data/customers.server";
import { initials } from "@/lib/format";
import { validatePromo, applyDiscounts } from "@/lib/discounts/engine";
import { findPromoByCode } from "@/lib/data/promos.server";
import { OrderRefExhaustedError, withOrderRefRetry } from "@/lib/orders/orderRefRetry";
import { logOrderError, warnOrderRefRetry } from "@/lib/orders/logOrderError";

import { type PosPaymentMethod } from "@/lib/payments/labels";
import type { Customer } from "@/lib/data/types";

export interface PosTicketData {
  shopName: string;
  lines: Array<{ name: string; qty: number; lineTotal: number }>;
  subtotal: number;
  discount: number;
  total: number;
  paymentMethod: PosPaymentMethod;
  amountReceived: number | null;
  changeGiven: number | null;
  splitPayments: Array<{
    method: PosPaymentMethod;
    amount: number;
    amountReceived?: number | null;
    changeGiven?: number | null;
  }> | null;
  customerPhone: string | null;
  loyalty: { pointsEarned: number; newBalance: number } | null;
  promo: { code: string; discount: number } | null;
  pointsUsed: { points: number; discount: number } | null;
}

export async function encaisserVente(
  input: PosSaleInput
): Promise<{ ok: true; ref: string; ticket: PosTicketData } | { ok: false; error: string }> {
  const { allowed } = await requireZone("dashboard");
  if (!allowed) return { ok: false, error: "Une erreur est survenue, réessayez." };

  const session = await getSession();
  if (!session) return { ok: false, error: "Une erreur est survenue, réessayez." };
  const writable = await requireWritableSession();
  if (!writable.ok) return { ok: false, error: writable.error };

  const parsed = posSaleSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Informations invalides." };

  try {
    const tenant = await getCurrentTenant();

    const result = await withOrderRefRetry(() => prisma.$transaction(async (tx) => {
      const products = await tx.product.findMany({
        where: { tenantId: tenant.id, id: { in: parsed.data.lines.map((l) => l.productId) } },
        include: { variants: true },
      });
      const built = buildOrderLines(parsed.data.lines, products);
      if (!built.ok) throw new Error(built.error);

      // Vérifier le stock par variante (couleur) — variantes déjà chargées avec
      // les produits : pas de requête par ligne (sinon un gros panier dépasse
      // le timeout de la transaction).
      const variantsById = new Map(products.flatMap((p) => p.variants).map((v) => [v.id, v]));
      const variantDemand = aggregateQtyByVariant(built.lines);
      for (const [variantId, { qty, nameAtOrder, variantName }] of variantDemand) {
        const variant = variantsById.get(variantId);
        if (!variant || variant.stock < qty) {
          throw new Error(`Stock insuffisant pour ${nameAtOrder}${variantName ? ` (${variantName})` : ""}.`);
        }
      }

      // Vérifier le stock global par produit
      const demand = aggregateQtyByProduct(built.lines);
      for (const [productId, { qty, nameAtOrder }] of demand) {
        const product = products.find((p) => p.id === productId);
        if (!product || product.stock < qty) {
          throw new Error(`Stock insuffisant pour ${nameAtOrder}.`);
        }
      }

      // Décrémenter les variantes
      for (const [variantId, { qty }] of variantDemand) {
        await tx.productVariant.update({
          where: { id: variantId },
          data: { stock: { decrement: qty } },
        });
      }

      // Décrémenter les produits et tracer les mouvements
      for (const [productId, { qty }] of demand) {
        await tx.product.update({ where: { id: productId }, data: { stock: { decrement: qty } } });
      }
      await tx.stockMovement.createMany({
        data: [...demand].map(([productId, { qty }]) => ({
          tenantId: tenant.id,
          productId,
          authorId: session.userId,
          delta: -qty,
          reason: "vente_pos",
        })),
      });

      // Cliente rattachée (facultative) — lue d'abord : ses points/statut VIP
      // conditionnent les remises.
      let customer: Awaited<ReturnType<typeof tx.customer.findFirst>> = null;
      if (parsed.data.customerId) {
        customer = await tx.customer.findFirst({
          where: { id: parsed.data.customerId, tenantId: tenant.id },
        });
        if (!customer) throw new Error("Cliente introuvable.");
      }

      // Remises : code promo (validé serveur, erreur bloquante si invalide) puis points.
      let promoRow = null;
      if (parsed.data.promoCode) {
        promoRow = await findPromoByCode(tx, tenant.id, parsed.data.promoCode);
        const verdict = validatePromo(promoRow, {
          now: new Date(),
          subtotal: built.total,
          isVip: customer?.vip ?? false,
        });
        if (!verdict.ok) throw new Error(`Code promo : ${verdict.reason}.`);
      }
      const discounts = applyDiscounts({
        subtotal: built.total,
        promo: promoRow,
        pointsRequested: customer ? parsed.data.pointsRequested : 0,
        pointsBalance: customer?.points ?? 0,
      });
      if (promoRow && discounts.promoDiscount > 0) {
        await tx.promoCode.update({
          where: { id: promoRow.id },
          data: { usedCount: { increment: 1 } },
        });
      }

      // Validation des paiements fractionnés / montant reçu
      if (parsed.data.paymentMethod === "mixte") {
        if (!parsed.data.splitPayments || parsed.data.splitPayments.length < 2) {
          throw new Error("Le paiement mixte requiert au moins 2 modes de paiement.");
        }
        const splitSum = parsed.data.splitPayments.reduce((acc, p) => acc + p.amount, 0);
        if (splitSum !== discounts.total) {
          throw new Error(
            `Le total des paiements fractionnés (${splitSum} FCFA) ne correspond pas au total dû (${discounts.total} FCFA).`
          );
        }
      }

      let effectiveReceived: number | null = parsed.data.amountReceived ?? null;
      let effectiveChange: number | null = parsed.data.changeGiven ?? null;
      if (parsed.data.paymentMethod === "espece") {
        if (effectiveReceived == null) {
          effectiveReceived = discounts.total;
        }
        if (effectiveChange == null) {
          effectiveChange = Math.max(0, effectiveReceived - discounts.total);
        }
      }

      const splitPaymentsData = parsed.data.splitPayments
        ? parsed.data.splitPayments.map((sp) => {
            const received = sp.amountReceived ?? (sp.method === "espece" ? sp.amount : null);
            const change =
              sp.changeGiven ??
              (sp.method === "espece" && received != null ? Math.max(0, received - sp.amount) : null);
            return {
              ...sp,
              amountReceived: received,
              changeGiven: change,
            };
          })
        : null;

      let clientName = "Client comptoir";
      let phone = "";
      let place = "Vente en boutique";
      let customerId: string | null = null;
      let vipAtOrder = false;
      let loyaltyInfo: { pointsEarned: number; newBalance: number } | null = null;

      if (customer) {
        const loyalty = await applyLoyaltyOrder({
          tx,
          tenantId: tenant.id,
          orderTotal: discounts.total, // points gagnés sur le montant réellement payé
          customerId: customer.id,
          pointsToDebit: discounts.pointsUsed,
        });
        customerId = loyalty.customerId;
        vipAtOrder = loyalty.vipBefore;
        loyaltyInfo = { pointsEarned: loyalty.pointsEarned, newBalance: loyalty.newBalance };
        clientName = customer.name;
        phone = customer.phone;
        place = customer.place;
      }

      const order = await tx.order.create({
        data: {
          tenantId: tenant.id,
          clientName,
          place,
          phone,
          channel: "Boutique",
          status: "livree",
          paymentMethod: parsed.data.paymentMethod,
          amountReceived: effectiveReceived,
          changeGiven: effectiveChange,
          paymentDetails: splitPaymentsData
            ? (splitPaymentsData as unknown as Prisma.InputJsonValue)
            : Prisma.JsonNull,
          vipAtOrder,
          customerId,
          total: discounts.total,
          promoCode: promoRow && discounts.promoDiscount > 0 ? promoRow.code : null,
          promoDiscount: discounts.promoDiscount,
          pointsUsed: discounts.pointsUsed,
          pointsDiscount: discounts.pointsDiscount,
          lines: { create: built.lines },
        },
      });

      return {
        order,
        built,
        phone,
        loyaltyInfo,
        discounts,
        promoRow,
        effectiveReceived,
        effectiveChange,
        splitPaymentsData,
      };
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable, maxWait: 10000, timeout: 30000 }), { onRetry: (attempt) => warnOrderRefRetry("encaisserVente", tenant.id, attempt) });

    revalidatePath("/admin/commandes");
    revalidatePath("/admin/tableau-de-bord");
    revalidatePath("/admin/inventaire");
    revalidatePath("/admin/clientes");
    return {
      ok: true,
      ref: result.order.ref,
      ticket: {
        shopName: tenant.name,
        lines: result.built.lines.map((l) => ({
          name: l.variantName ? `${l.nameAtOrder} · ${l.variantName}` : l.nameAtOrder,
          qty: l.qty,
          lineTotal: l.unitPrice * l.qty,
        })),
        subtotal: result.built.lines.reduce((a, l) => a + l.unitPrice * l.qty, 0),
        discount: result.built.lines.reduce((a, l) => a + l.discount * l.qty, 0),
        total: result.discounts.total,
        paymentMethod: parsed.data.paymentMethod,
        amountReceived: result.effectiveReceived,
        changeGiven: result.effectiveChange,
        splitPayments: result.splitPaymentsData,
        customerPhone: result.phone || null,
        loyalty: result.loyaltyInfo,
        promo:
          result.promoRow && result.discounts.promoDiscount > 0
            ? { code: result.promoRow.code, discount: result.discounts.promoDiscount }
            : null,
        pointsUsed:
          result.discounts.pointsUsed > 0
            ? { points: result.discounts.pointsUsed, discount: result.discounts.pointsDiscount }
            : null,
      },
    };
  } catch (err) {
    const message = err instanceof Error ? err.message : "";
    const known =
      message.startsWith("Produit introuvable") ||
      message === "Quantité invalide." ||
      message === "Le panier est vide." ||
      message.startsWith("Stock insuffisant pour ") ||
      message === "Cliente introuvable." ||
      message.startsWith("Code promo : ") ||
      message.startsWith("Le total des paiements fractionnés") ||
      message.startsWith("Le paiement mixte");
    if (err instanceof OrderRefExhaustedError) {
      logOrderError("encaisserVente", err, { attempts: err.attempts });
      return { ok: false, error: err.message };
    }
    if (!known) logOrderError("encaisserVente", err);
    return { ok: false, error: known ? message : "Une erreur est survenue, réessayez." };
  }
}

/**
 * Crée une fiche cliente au comptoir, depuis la recherche du POS (ClientBlock) :
 * quand un numéro tapé ne correspond à aucune cliente existante, un seul champ
 * (le nom) suffit à l'enregistrer dans le CRM. Retrouve-ou-crée par téléphone
 * normalisé — même convention que les commandes web (`applyLoyaltyOrder`) — pour
 * ne jamais dupliquer une fiche si le numéro existait déjà sous une autre forme.
 */
export async function createWalkInCustomer(
  input: { phone: string; name: string }
): Promise<{ ok: true; customer: Customer } | { ok: false; error: string }> {
  const { allowed } = await requireZone("dashboard");
  if (!allowed) return { ok: false, error: "Une erreur est survenue, réessayez." };
  const writable = await requireWritableSession();
  if (!writable.ok) return { ok: false, error: writable.error };

  const parsed = createWalkInCustomerSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Informations invalides." };

  try {
    const tenant = await getCurrentTenant();
    const normalizedPhone = normalizePhone(parsed.data.phone);
    const candidates = await prisma.customer.findMany({ where: { tenantId: tenant.id } });
    const existing = candidates.find((c) => normalizePhone(c.phone) === normalizedPhone);

    const row = existing
      ? await prisma.customer.update({
          where: { id: existing.id },
          data: { name: parsed.data.name, initials: initials(parsed.data.name) },
        })
      : await prisma.customer.create({
          data: {
            tenantId: tenant.id,
            name: parsed.data.name,
            initials: initials(parsed.data.name),
            phone: parsed.data.phone,
            place: "Vente en boutique",
            segment: "Nouvelle",
          },
        });

    revalidatePath("/admin/clientes");
    return { ok: true, customer: toCustomer(row) };
  } catch {
    return { ok: false, error: "Une erreur est survenue, réessayez." };
  }
}
