import { fmt } from "@/lib/format";
import type { OrderLine } from "./types";

/** Forme minimale d'une ligne de commande Prisma lue avec la photo de sa variante et de son produit. */
export interface OrderLineRow {
  nameAtOrder: string;
  qty: number;
  unitPrice: number;
  lineTotal: number;
  productId: string;
  variantName: string | null;
  colorHex: string | null;
  variant: { image: string | null } | null;
  product: { image: string | null } | null;
}

/**
 * Ligne affichable du récapitulatif : nom et teinte figés à la commande,
 * photo de la teinte choisie si elle existe, sinon photo du produit.
 */
export function toOrderLineView(l: OrderLineRow): OrderLine {
  return {
    name: l.nameAtOrder,
    qty: l.qty,
    price: fmt(l.unitPrice),
    total: fmt(l.lineTotal),
    productId: l.productId,
    variantName: l.variantName,
    colorHex: l.colorHex,
    image: l.variant?.image ?? l.product?.image ?? null,
  };
}
