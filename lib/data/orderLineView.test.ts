import { describe, it, expect } from "vitest";
import { toOrderLineView } from "@/lib/data/orderLineView";

const base = {
  nameAtOrder: "BANDEAU RUBI AVEC STRASS",
  qty: 2,
  unitPrice: 5000,
  lineTotal: 10000,
  productId: "p1",
  variantName: "Terracotta",
  colorHex: "#C85A32",
  variant: null,
  product: { image: "https://cdn.test/produit.jpg" },
};

describe("toOrderLineView", () => {
  it("keeps the chosen colour name and hex for the order summary", () => {
    const line = toOrderLineView(base);
    expect(line.name).toBe("BANDEAU RUBI AVEC STRASS");
    expect(line.qty).toBe(2);
    expect(line.productId).toBe("p1");
    expect(line.variantName).toBe("Terracotta");
    expect(line.colorHex).toBe("#C85A32");
  });

  it("prefers the colour variant photo over the product photo", () => {
    const line = toOrderLineView({ ...base, variant: { image: "https://cdn.test/terracotta.jpg" } });
    expect(line.image).toBe("https://cdn.test/terracotta.jpg");
  });

  it("falls back to the product photo when the variant has none", () => {
    const line = toOrderLineView({ ...base, variant: { image: null } });
    expect(line.image).toBe("https://cdn.test/produit.jpg");
  });

  it("returns null image and colour when neither is known", () => {
    const line = toOrderLineView({ ...base, variantName: null, colorHex: null, product: { image: null } });
    expect(line.image).toBeNull();
    expect(line.colorHex).toBeNull();
    expect(line.variantName).toBeNull();
  });
});
