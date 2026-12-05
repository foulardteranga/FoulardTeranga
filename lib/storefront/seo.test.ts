import { describe, expect, it } from "vitest";
import { productJsonLd, productMetaDescription, serializeJsonLd, truncate } from "./seo";
import type { Product } from "@/lib/data/types";

const base: Product = {
  id: "p1",
  cat: null,
  name: "Bandeau Rubi",
  variant: "Standard",
  price: 2500,
  stock: 3,
  swatch: "#26326B",
  colors: ["#26326B", "#D07A34"],
  motif: "Uni",
  lengths: ["Standard"],
  description: "Accessoire idéal pour vos sorties.",
  gallery: [],
} as unknown as Product;

describe("truncate", () => {
  it("laisse un texte court intact et normalise les espaces", () => {
    expect(truncate("  Foulards   wax  ")).toBe("Foulards wax");
  });
  it("coupe au dernier mot avec une ellipse", () => {
    const out = truncate("mot ".repeat(60), 40);
    expect(out.length).toBeLessThanOrEqual(40);
    expect(out.endsWith("…")).toBe(true);
    expect(out).not.toMatch(/ …$/);
  });
});

describe("productMetaDescription", () => {
  it("place le prix et le nombre de teintes en tête", () => {
    expect(productMetaDescription(base)).toBe("2 500 FCFA · 2 teintes — Accessoire idéal pour vos sorties.");
  });
  it("se contente du prix sans description ni teintes multiples", () => {
    expect(productMetaDescription({ ...base, description: " ", colors: ["#000"] })).toBe("2 500 FCFA");
  });
});

describe("productJsonLd", () => {
  it("expose le prix en XOF et la disponibilité réelle", () => {
    const ld = productJsonLd(base, "Foulard Teranga", "https://x.test/produit/p1");
    expect(ld.offers).toMatchObject({ priceCurrency: "XOF", price: 2500, availability: "https://schema.org/InStock" });
    const out = productJsonLd({ ...base, stock: 0 }, "Foulard Teranga", "u");
    expect((out.offers as { availability: string }).availability).toBe("https://schema.org/OutOfStock");
  });
  it("omet l'image absente", () => {
    expect(productJsonLd(base, "S", "u")).not.toHaveProperty("image");
  });
});

describe("serializeJsonLd", () => {
  it("empêche de fermer la balise script", () => {
    expect(serializeJsonLd({ name: "</script><b>" })).not.toContain("</script>");
  });
});
