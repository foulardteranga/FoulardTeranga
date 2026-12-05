import { describe, expect, it } from "vitest";
import {
  catalogColorOptions,
  catalogMotifOptions,
  catalogPriceCeiling,
  defaultFilters,
  filtersFromParams,
  filtersToParams,
} from "./catalogParams";
import { filterCatalog, colorKey } from "@/lib/data/catalog";
import type { Product, ProductVariantData } from "@/lib/data/types";

function variant(productId: string, colorName: string, colorHex: string, active = true): ProductVariantData {
  return { id: `${productId}-${colorName}`, productId, colorName, colorHex, stock: 2, active, position: 0 };
}
function product(id: string, over: Partial<Product> = {}): Product {
  return {
    id, cat: "Turbans", name: id, variant: "", price: 2500, stock: 3, swatch: "", colors: [], motif: "Uni",
    lengths: [], description: "", gallery: [], ...over,
  } as Product;
}

const products = [
  product("a", { price: 2500, motif: "Wax", variants: [variant("a", "Bleu roi", "#2244CC"), variant("a", "Bordeaux", "#6B1E2E")] }),
  product("b", { price: 21000, motif: "Wax", variants: [variant("b", "bleu  roi", "#2345CB"), variant("b", "Or", "#C9A227", false)] }),
  product("c", { price: 8000, motif: "Bazin", colors: ["#1E1B18"] }),
];

describe("catalogPriceCeiling", () => {
  it("arrondit le prix maximal au palier de 500 supérieur", () => {
    expect(catalogPriceCeiling(products)).toBe(21000);
    expect(catalogPriceCeiling([product("x", { price: 21100 })])).toBe(21500);
  });
});

describe("filtres ⇄ URL", () => {
  const defaults = defaultFilters(products);
  it("n'écrit que ce qui diffère des valeurs par défaut", () => {
    expect(filtersToParams(defaults, defaults).toString()).toBe("");
    const qs = filtersToParams({ ...defaults, cat: "Turbans", color: "bleu roi", priceMax: 8000, sort: "asc" }, defaults).toString();
    expect(qs).toBe("cat=Turbans&couleur=bleu+roi&prix=8000&tri=asc");
  });
  it("relit exactement ce qu'il a écrit", () => {
    const f = { ...defaults, cat: "Turbans" as const, color: "bleu roi", motif: "Wax", priceMax: 8000, query: "rubi", sort: "desc" as const, isNew: true };
    expect(filtersFromParams(filtersToParams(f, defaults), defaults)).toEqual(f);
  });
  it("ignore les valeurs invalides", () => {
    const f = filtersFromParams(new URLSearchParams("cat=Inconnu&tri=hasard&prix=abc"), defaults);
    expect(f).toMatchObject({ cat: "Tous", sort: "new", priceMax: defaults.priceMax });
  });
});

describe("catalogColorOptions", () => {
  it("regroupe les teintes par nom, ignore les variantes inactives, trie par fréquence", () => {
    const opts = catalogColorOptions(products);
    expect(opts.map((o) => o.value)).toEqual(["bleu roi", "#1e1b18", "bordeaux"]);
    expect(opts[0]).toMatchObject({ label: "Bleu roi", count: 2 });
  });
});

describe("filtre couleur par nom", () => {
  it("retrouve les produits par nom de teinte, insensible à la casse et aux espaces", () => {
    const f = { ...defaultFilters(products), color: colorKey("Bleu Roi") };
    expect(filterCatalog(products, f).map((p) => p.id)).toEqual(["a", "b"]);
  });
  it("une variante inactive ne fait pas remonter le produit", () => {
    const f = { ...defaultFilters(products), color: "or" };
    expect(filterCatalog(products, f)).toHaveLength(0);
  });
  it("accepte encore un hex (produits sans variantes)", () => {
    const f = { ...defaultFilters(products), color: "#1e1b18" };
    expect(filterCatalog(products, f).map((p) => p.id)).toEqual(["c"]);
  });
});

describe("catalogMotifOptions", () => {
  it("fusionne les saisies qui ne diffèrent que par la casse", () => {
    const list = [product("x", { motif: "UNI" }), product("y", { motif: "uni" }), product("z", { motif: "Kente" })];
    expect(catalogMotifOptions(list)).toEqual(["Uni", "Kente"]);
    expect(filterCatalog(list, { ...defaultFilters(list), motif: "Uni" }).map((p) => p.id)).toEqual(["x", "y"]);
  });
  it("liste les motifs présents, du plus fréquent au plus rare", () => {
    expect(catalogMotifOptions(products)).toEqual(["Wax", "Bazin"]);
  });
});
