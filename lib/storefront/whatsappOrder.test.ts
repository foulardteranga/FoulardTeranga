import { describe, expect, it } from "vitest";
import { orderWhatsappMessage } from "./whatsappOrder";
import type { Order } from "@/lib/data/types";

const order = {
  id: "#TER-1042",
  client: "Awa Koné",
  place: "Cocody Riviera 3",
  total: "7 000 FCFA",
  promoCode: null,
  promoDiscount: 0,
  pointsDiscount: 0,
  lines: [
    { name: "Bandeau Rubi", variantName: "Bordeaux", qty: 2, price: "2 500", total: "5 000", productId: "p1" },
    { name: "Bonnet Ek", variantName: null, qty: 1, price: "2 500", total: "2 500", productId: "p2" },
  ],
} as unknown as Order;

describe("orderWhatsappMessage", () => {
  const msg = orderWhatsappMessage(order, { shopName: "Foulard Teranga", origin: "https://ft.ci" });

  it("cite la référence de la commande et la boutique", () => {
    expect(msg.split("\n")[0]).toBe("Bonjour Foulard Teranga, je viens d'envoyer ma demande de commande #TER-1042.");
  });
  it("détaille chaque ligne avec la teinte, le prix et le lien produit", () => {
    expect(msg).toContain("• 2 × Bandeau Rubi — Bordeaux · 5 000 FCFA\n   https://ft.ci/produit/p1");
    expect(msg).toContain("• 1 × Bonnet Ek · 2 500 FCFA\n   https://ft.ci/produit/p2");
  });
  it("termine par total, livraison et nom", () => {
    expect(msg).toContain("Total : 7 000 FCFA\nLivraison : Cocody Riviera 3\nNom : Awa Koné");
  });
  it("affiche les remises quand il y en a", () => {
    const m = orderWhatsappMessage({ ...order, promoCode: "TABASKI", promoDiscount: 1500, pointsDiscount: 500 }, { shopName: "S", origin: "" });
    expect(m).toContain("Code TABASKI : −1 500 FCFA");
    expect(m).toContain("Points fidélité : −500 FCFA");
    expect(m).not.toContain("/produit/");
  });
});
