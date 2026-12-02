import { prisma } from "@/lib/db/client";
import { getCurrentTenant } from "@/lib/tenant";
import { money } from "@/lib/format";
import { formatOrderAgo, formatOrderDate } from "./orderStatus";
import { toOrderLineView } from "./orderLineView";
import { validatePromo } from "@/lib/discounts/engine";
import type { Prisma, PromoCode } from "@/lib/generated/prisma/client";
import type { Order, OrderStatus } from "./types";

/** Lignes + photo de la teinte et du produit, pour la vignette du récapitulatif. */
const ORDER_LINES_INCLUDE = {
  lines: {
    include: {
      variant: { select: { image: true } },
      product: { select: { image: true } },
    },
  },
} satisfies Prisma.OrderInclude;

type PrismaOrderWithLines = Prisma.OrderGetPayload<{ include: typeof ORDER_LINES_INCLUDE }>;

export interface OrderStatusEventView {
  status: OrderStatus;
  date: string;
  authorName: string | null;
}

/** Convertit une commande Prisma (+ lignes) vers le type applicatif `Order`. */
function toOrder(row: PrismaOrderWithLines, promoValidity: Map<string, boolean>): Order {
  const items = row.lines.reduce((sum, l) => sum + l.qty, 0);
  return {
    id: row.ref,
    trackingToken: row.id,
    cid: row.customerId ?? "web",
    client: row.clientName,
    place: row.place,
    phone: row.phone,
    items,
    channel: row.channel,
    ago: formatOrderAgo(row.createdAt),
    date: formatOrderDate(row.createdAt),
    total: money(row.total),
    status: row.status,
    vip: row.vipAtOrder,
    lines: row.lines.map(toOrderLineView),
    subtotal: money(row.lines.reduce((s, l) => s + l.lineTotal, 0)),
    promoCode: row.promoCode,
    promoDiscount: row.promoDiscount,
    pointsUsed: row.pointsUsed,
    pointsDiscount: row.pointsDiscount,
    promoStillValid: promoValidity.get(row.id) ?? true,
    archivedAt: row.archivedAt ? formatOrderDate(row.archivedAt) : null,
    paymentMethod: row.paymentMethod,
    amountReceived: row.amountReceived,
    changeGiven: row.changeGiven,
    paymentDetails: (row.paymentDetails as Array<{
      method: string;
      amount: number;
      amountReceived?: number | null;
      changeGiven?: number | null;
    }> | null) ?? null,
    isCustom: row.isCustom,
    customColorName: row.customColorName,
    customColorHex: row.customColorHex,
    customFabricNote: row.customFabricNote,
    customModel: row.customModel,
    customModelImageUrl: row.customModelImageUrl,
    customDueDate: row.customDueDate
      ? row.customDueDate.toLocaleDateString("fr-FR", { day: "2-digit", month: "2-digit", year: "numeric" })
      : null,
    customDeposit: row.customDeposit != null ? money(row.customDeposit) : null,
    customBalanceDue:
      row.customDeposit != null ? money(Math.max(0, row.total - row.customDeposit)) : null,
  };
}

/**
 * Pour chaque commande `nouvelle` avec un `promoCode`, vérifie si le code passe
 * toujours (actif/période/minimum). `isVip: true` volontairement : le vrai
 * statut VIP n'est connu qu'à la validation, on ne signale ici que les
 * invalidités sûres (indépendantes de la cliente).
 */
async function buildPromoValidityMap(
  tenantId: string,
  rows: PrismaOrderWithLines[]
): Promise<Map<string, boolean>> {
  const pending = rows.filter((r) => r.status === "nouvelle" && r.promoCode);
  const map = new Map<string, boolean>();
  if (pending.length === 0) return map;

  const codes = await prisma.promoCode.findMany({ where: { tenantId } });
  const byCode = new Map<string, PromoCode>(codes.map((c) => [c.code, c]));
  const now = new Date();
  for (const row of pending) {
    const subtotal = row.lines.reduce((s, l) => s + l.lineTotal, 0);
    const promo = row.promoCode ? (byCode.get(row.promoCode) ?? null) : null;
    const verdict = validatePromo(promo, { now, subtotal, isVip: true });
    map.set(row.id, verdict.ok);
  }
  return map;
}

/** Lit toutes les commandes du tenant courant, les plus récentes d'abord. */
export async function getOrders(): Promise<Order[]> {
  const tenant = await getCurrentTenant();
  const rows = await prisma.order.findMany({
    where: { tenantId: tenant.id },
    include: ORDER_LINES_INCLUDE,
    orderBy: { createdAt: "desc" },
  });
  const promoValidity = await buildPromoValidityMap(tenant.id, rows);
  return rows.map((row) => toOrder(row, promoValidity));
}

/** Lit une commande par son jeton de suivi (cuid interne, non devinable) — seul
 *  identifiant utilisable pour un accès public (suivi client sans compte). */
export async function getOrderByTrackingToken(token: string): Promise<Order | null> {
  const tenant = await getCurrentTenant();
  const row = await prisma.order.findFirst({
    where: { id: token, tenantId: tenant.id },
    include: ORDER_LINES_INCLUDE,
  });
  if (!row) return null;
  const promoValidity = await buildPromoValidityMap(tenant.id, [row]);
  return toOrder(row, promoValidity);
}

/** Historique des changements de statut d'une commande, du plus ancien au plus récent. */
export async function getOrderStatusHistory(ref: string): Promise<OrderStatusEventView[]> {
  const tenant = await getCurrentTenant();
  const order = await prisma.order.findFirst({ where: { ref, tenantId: tenant.id } });
  if (!order) return [];
  const now = new Date();
  const rows = await prisma.orderStatusEvent.findMany({
    where: { orderId: order.id, tenantId: tenant.id },
    include: { author: { select: { name: true } } },
    orderBy: { createdAt: "asc" },
  });
  return rows.map((r) => ({
    status: r.status,
    date: formatOrderDate(r.createdAt, now),
    authorName: r.author?.name ?? null,
  }));
}

export async function getPendingOrdersCount(): Promise<number> {
  try {
    const tenant = await getCurrentTenant();
    return await prisma.order.count({ where: { tenantId: tenant.id, status: "nouvelle" } });
  } catch (err) {
    console.error("[getPendingOrdersCount] Échec comptage commandes en attente:", err);
    return 0;
  }
}
