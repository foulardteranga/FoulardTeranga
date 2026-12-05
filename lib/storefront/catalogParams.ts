import { categories, colorKey, type CatalogFilters } from "@/lib/data/catalog";
import type { Product, ProductCategory } from "@/lib/data/types";

/**
 * Filtres du catalogue ⇄ URL. L'état vit dans l'adresse : le bouton retour
 * le restitue, et un lien « Turbans · Bleu roi » se partage tel quel.
 */

export interface ColorOption {
  /** Valeur du filtre (clé de nom de teinte, ou hex pour les produits sans variantes). */
  value: string;
  label: string;
  hex: string;
  count: number;
}

/** Prix plafond par défaut : le produit le plus cher, arrondi au palier de 500 supérieur. */
export function catalogPriceCeiling(products: Product[]): number {
  const max = products.reduce((m, p) => Math.max(m, p.price), 0);
  return Math.max(500, Math.ceil(max / 500) * 500);
}

export function defaultFilters(products: Product[]): CatalogFilters {
  return { cat: "Tous", color: "", motif: "", priceMax: catalogPriceCeiling(products), query: "", sort: "new", isNew: false };
}

const SORTS = new Set<CatalogFilters["sort"]>(["new", "asc", "desc"]);

export function filtersFromParams(params: URLSearchParams, defaults: CatalogFilters): CatalogFilters {
  const cat = params.get("cat");
  const sort = params.get("tri") as CatalogFilters["sort"] | null;
  const prix = Number(params.get("prix"));
  return {
    cat: cat && (categories as string[]).includes(cat) ? (cat as "Tous" | ProductCategory) : defaults.cat,
    color: params.get("couleur") ?? defaults.color,
    motif: params.get("motif") ?? defaults.motif,
    priceMax: Number.isFinite(prix) && prix > 0 ? prix : defaults.priceMax,
    query: params.get("q") ?? defaults.query,
    sort: sort && SORTS.has(sort) ? sort : defaults.sort,
    isNew: params.get("isNew") === "1",
  };
}

/** Sérialise uniquement ce qui diffère des valeurs par défaut (URL courte et lisible). */
export function filtersToParams(filters: CatalogFilters, defaults: CatalogFilters): URLSearchParams {
  const out = new URLSearchParams();
  if (filters.cat !== defaults.cat) out.set("cat", filters.cat);
  if (filters.isNew) out.set("isNew", "1");
  if (filters.color) out.set("couleur", filters.color);
  if (filters.motif) out.set("motif", filters.motif);
  if (filters.priceMax < defaults.priceMax) out.set("prix", String(filters.priceMax));
  if (filters.query.trim()) out.set("q", filters.query);
  if (filters.sort !== defaults.sort) out.set("tri", filters.sort);
  return out;
}

/**
 * Teintes réellement proposées, regroupées par nom (« Bleu roi » sur 6 produits
 * = une pastille), les plus fréquentes d'abord. Les produits sans variantes
 * apportent leurs couleurs hex brutes.
 */
export function catalogColorOptions(products: Product[], limit = 12): ColorOption[] {
  const groups = new Map<string, { label: string; hexCounts: Map<string, number>; products: Set<string> }>();
  const add = (value: string, label: string, hex: string, productId: string) => {
    const g = groups.get(value) ?? { label, hexCounts: new Map(), products: new Set() };
    g.hexCounts.set(hex, (g.hexCounts.get(hex) ?? 0) + 1);
    g.products.add(productId);
    groups.set(value, g);
  };
  for (const p of products) {
    const active = (p.variants ?? []).filter((v) => v.active && v.colorName.trim());
    if (active.length > 0) {
      for (const v of active) add(colorKey(v.colorName), v.colorName.trim(), v.colorHex, p.id);
    } else {
      for (const hex of p.colors) add(hex.toLowerCase(), hex.toUpperCase(), hex, p.id);
    }
  }
  return [...groups.entries()]
    .map(([value, g]) => ({
      value,
      label: g.label.charAt(0).toUpperCase() + g.label.slice(1),
      hex: [...g.hexCounts.entries()].sort((a, b) => b[1] - a[1])[0][0],
      count: g.products.size,
    }))
    .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label, "fr"))
    .slice(0, limit);
}

/**
 * Motifs présents dans le catalogue, du plus fréquent au plus rare. Les saisies
 * qui ne diffèrent que par la casse ou les accents (« UNI », « uni ») ne font
 * qu'une puce, libellée avec une majuscule initiale.
 */
export function catalogMotifOptions(products: Product[]): string[] {
  const groups = new Map<string, { label: string; count: number }>();
  for (const p of products) {
    const m = p.motif.trim();
    if (!m) continue;
    const key = colorKey(m);
    const g = groups.get(key) ?? { label: m.charAt(0).toUpperCase() + m.slice(1).toLowerCase(), count: 0 };
    g.count += 1;
    groups.set(key, g);
  }
  return [...groups.values()].sort((a, b) => b.count - a.count || a.label.localeCompare(b.label, "fr")).map((g) => g.label);
}

/** Libellé lisible d'une valeur de filtre couleur, pour la puce « filtre actif ». */
export function colorFilterLabel(value: string, options: ColorOption[]): string {
  return options.find((o) => o.value === value)?.label ?? value;
}
