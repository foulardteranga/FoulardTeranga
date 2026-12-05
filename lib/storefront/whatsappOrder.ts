import type { Order } from "@/lib/data/types";

/**
 * Message WhatsApp prérempli envoyé par la cliente juste après sa demande de
 * commande. La commande existe déjà en back-office : la référence permet à la
 * gérante de la retrouver d'un coup d'œil, les montants viennent de la commande
 * recalculée côté serveur (jamais du panier local).
 */
export function orderWhatsappMessage(order: Order, opts: { shopName: string; origin: string }): string {
  const lines = order.lines.map((l) => {
    const label = l.variantName ? `${l.name} — ${l.variantName}` : l.name;
    const link = opts.origin ? `\n   ${opts.origin}/produit/${l.productId}` : "";
    return `• ${l.qty} × ${label} · ${l.total} FCFA${link}`;
  });

  const adjustments: string[] = [];
  if (order.promoDiscount > 0) {
    adjustments.push(`Code ${order.promoCode ?? "promo"} : −${order.promoDiscount.toLocaleString("fr-FR").replace(/ | /g, " ")} FCFA`);
  }
  if (order.pointsDiscount > 0) {
    adjustments.push(`Points fidélité : −${order.pointsDiscount.toLocaleString("fr-FR").replace(/ | /g, " ")} FCFA`);
  }

  return [
    `Bonjour ${opts.shopName}, je viens d'envoyer ma demande de commande ${order.id}.`,
    "",
    ...lines,
    ...(adjustments.length > 0 ? ["", ...adjustments] : []),
    "",
    `Total : ${order.total}`,
    `Livraison : ${order.place}`,
    `Nom : ${order.client}`,
    "",
    "Merci de me confirmer la disponibilité.",
  ].join("\n");
}
