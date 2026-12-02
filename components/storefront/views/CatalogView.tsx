"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { fonts, colors } from "@/lib/theme/tokens";
import { storeColors } from "@/lib/theme/storefrontTheme";
import { Icon, ICONS } from "@/components/ui/Icon";
import { filterCatalog, categories, categoryLabel, type CatalogFilters } from "@/lib/data/catalog";
import {
  catalogColorOptions,
  catalogMotifOptions,
  colorFilterLabel,
  defaultFilters,
  filtersFromParams,
  filtersToParams,
} from "@/lib/storefront/catalogParams";
import { useStorefront } from "@/lib/store/useStorefront";
import { ProductCard } from "@/components/storefront/ProductCard";
import { RecentlyViewed } from "@/components/storefront/RecentlyViewed";
import { Breadcrumb } from "@/components/storefront/Breadcrumb";
import { money } from "@/lib/format";
import type { Product } from "@/lib/data/types";

export function CatalogView({ products }: { products: Product[] }) {
  const searchParams = useSearchParams();
  const defaults = useMemo(() => defaultFilters(products), [products]);
  const colorOptions = useMemo(() => catalogColorOptions(products), [products]);
  const motifOptions = useMemo(() => catalogMotifOptions(products), [products]);

  // L'URL est la source de vérité : retour arrière et liens partagés
  // restituent exactement la même sélection.
  const filters = useMemo(() => filtersFromParams(searchParams, defaults), [searchParams, defaults]);
  const writeFilters = (next: CatalogFilters) => {
    const qs = filtersToParams(next, defaults).toString();
    window.history.replaceState(null, "", qs ? `?${qs}` : window.location.pathname);
  };
  const setFilter = <K extends keyof CatalogFilters>(key: K, value: CatalogFilters[K]) =>
    writeFilters({ ...filters, [key]: value });
  // « Tous » sort aussi de la vue Nouveautés (vue en lecture seule, sans puce propre).
  const setCategory = (cat: CatalogFilters["cat"]) =>
    writeFilters({ ...filters, cat, isNew: cat === "Tous" ? false : filters.isNew });
  const clearFilters = () => writeFilters(defaults);

  const [filtersOpen, setFiltersOpen] = useState(false);
  const searchRef = useRef<HTMLInputElement>(null);

  // La loupe de l'en-tête mène ici avec `?q=` : curseur directement dans le champ.
  const searchRequested = useRef(searchParams.has("q"));
  useEffect(() => {
    if (searchRequested.current) searchRef.current?.focus();
  }, []);

  const addToCart = useStorefront((s) => s.addToCart);
  const showToast = useStorefront((s) => s.showToast);

  const filtered = useMemo(() => filterCatalog(products, filters), [products, filters]);

  const refinements: Array<{ key: string; label: string; clear: () => void }> = [
    ...(filters.color ? [{ key: "color", label: colorFilterLabel(filters.color, colorOptions), clear: () => setFilter("color", "") }] : []),
    ...(filters.motif ? [{ key: "motif", label: filters.motif, clear: () => setFilter("motif", "") }] : []),
    ...(filters.priceMax < defaults.priceMax
      ? [{ key: "price", label: `≤ ${money(filters.priceMax)}`, clear: () => setFilter("priceMax", defaults.priceMax) }]
      : []),
  ];

  const pageTitle = filters.isNew
    ? filters.cat === "Tous"
      ? "Nouveautés"
      : `Nouveautés · ${categoryLabel(filters.cat)}`
    : filters.cat === "Tous"
      ? "Toute la boutique"
      : categoryLabel(filters.cat);

  return (
    <div className="ft-store-page" style={{ maxWidth: 1200, margin: "0 auto" }}>
      <Breadcrumb items={[{ label: "Accueil", href: "/" }, { label: pageTitle }]} />
      <h1 className="ft-store-h1" style={{ fontFamily: fonts.display, fontWeight: 600, margin: "0 0 4px", letterSpacing: "-.01em" }}>
        {pageTitle}
      </h1>
      <p role="status" style={{ fontSize: 14, color: colors.muted, margin: "0 0 20px" }}>
        {filtered.length} produit{filtered.length > 1 ? "s" : ""}
      </p>

      <div style={{ display: "flex", gap: 10, marginBottom: 12, flexWrap: "wrap" }}>
        <div style={{ flex: 1, minWidth: 200, display: "flex", alignItems: "center", height: 46, padding: "0 14px", border: `1.5px solid ${colors.borderField}`, borderRadius: 10, background: "#fff", gap: 10 }}>
          <Icon path={ICONS.search} size={18} stroke={colors.muted} strokeWidth={1.75} />
          <input
            ref={searchRef}
            type="search"
            aria-label="Rechercher dans la boutique"
            enterKeyHint="search"
            value={filters.query}
            onChange={(e) => setFilter("query", e.target.value)}
            placeholder="Rechercher un foulard, un motif…"
            style={{ flex: 1, minWidth: 0, border: "none", outline: "none", font: `400 15px ${fonts.ui}`, color: colors.ink, background: "transparent" }}
          />
        </div>
        <select
          aria-label="Trier"
          value={filters.sort}
          onChange={(e) => setFilter("sort", e.target.value as CatalogFilters["sort"])}
          style={{ height: 46, padding: "0 14px", border: `1.5px solid ${colors.borderField}`, borderRadius: 10, background: "#fff", font: `500 14px ${fonts.ui}`, color: colors.ink, cursor: "pointer" }}
        >
          <option value="new">Nouveautés</option>
          <option value="asc">Prix croissant</option>
          <option value="desc">Prix décroissant</option>
        </select>
        <button
          type="button"
          onClick={() => setFiltersOpen((v) => !v)}
          aria-expanded={filtersOpen}
          aria-controls="ft-catalog-filters"
          className="ft-mobile-only"
          style={{ height: 46, padding: "0 16px", border: `1.5px solid ${colors.borderField}`, borderRadius: 10, background: "#fff", font: `600 14px ${fonts.ui}`, color: colors.ink, display: "flex", alignItems: "center", gap: 8, cursor: "pointer" }}
        >
          <Icon path='<path d="M4 6h16M7 12h10M10 18h4"/>' size={18} stroke={colors.ink} strokeWidth={1.75} />
          Filtres{refinements.length > 0 ? ` · ${refinements.length}` : ""}
        </button>
      </div>

      {/* Catégories en puces défilantes : sur mobile, toujours à portée de pouce */}
      <div className="ft-mobile-only ft-chip-scroll" role="group" aria-label="Catégories" style={{ marginBottom: 12 }}>
        {categories.map((c) => (
          <Chip key={c} active={filters.cat === c} onClick={() => setCategory(c)}>
            {categoryLabel(c)}
          </Chip>
        ))}
      </div>

      <RecentlyViewed products={products} variant="strip" />

      {refinements.length > 0 && (
        <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginBottom: 16, alignItems: "center" }}>
          {refinements.map((r) => (
            <button
              key={r.key}
              type="button"
              onClick={r.clear}
              aria-label={`Retirer le filtre ${r.label}`}
              style={{ height: 32, padding: "0 10px 0 12px", display: "inline-flex", alignItems: "center", gap: 6, borderRadius: 999, border: "none", background: storeColors.primarySoft, color: storeColors.primaryText, font: `600 13px ${fonts.ui}`, cursor: "pointer" }}
            >
              {r.label}
              <Icon path={ICONS.close} size={14} stroke="currentColor" strokeWidth={2} />
            </button>
          ))}
          <button type="button" onClick={clearFilters} style={linkBtn}>
            Tout effacer
          </button>
        </div>
      )}

      <div className="ft-store-catalog-layout" style={{ display: "grid", gap: 24, alignItems: "start" }}>
        <aside
          id="ft-catalog-filters"
          aria-label="Filtres"
          className={filtersOpen ? undefined : "ft-desktop-only"}
          style={{ background: "#fff", border: "1px solid rgba(30,27,24,.08)", borderRadius: 14, padding: "20px 22px" }}
        >
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 16 }}>
            <span style={{ font: `600 15px ${fonts.ui}` }}>Filtres</span>
            <button type="button" onClick={clearFilters} style={linkBtn}>
              Réinitialiser
            </button>
          </div>

          {filters.isNew && (
            <>
              <FilterLabel>Nouveautés</FilterLabel>
              <div style={{ marginBottom: 20 }}>
                <span
                  style={{
                    minHeight: 34, padding: "6px 13px", display: "inline-flex", alignItems: "center", borderRadius: 999,
                    font: `600 13px ${fonts.ui}`, background: storeColors.primary, color: storeColors.onPrimary,
                  }}
                >
                  Ajoutés cette semaine ou la semaine dernière
                </span>
              </div>
            </>
          )}

          <div className="ft-desktop-only">
            <FilterLabel>Catégorie</FilterLabel>
            <div role="group" aria-label="Catégorie" style={{ display: "flex", flexDirection: "column", gap: 2, marginBottom: 20 }}>
              {categories.map((c) => {
                const active = filters.cat === c;
                return (
                  <button
                    key={c}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setCategory(c)}
                    style={{
                      textAlign: "left", padding: "8px 10px", borderRadius: 8, border: "none", font: `500 14px ${fonts.ui}`, cursor: "pointer",
                      background: active ? storeColors.primarySoft : "transparent",
                      color: active ? storeColors.primaryText : colors.ink,
                    }}
                  >
                    {categoryLabel(c)}
                  </button>
                );
              })}
            </div>
          </div>

          {colorOptions.length > 0 && (
            <>
              <FilterLabel>Couleur</FilterLabel>
              <div role="group" aria-label="Couleur" style={{ display: "flex", flexWrap: "wrap", gap: 10, marginBottom: 20 }}>
                {colorOptions.map((c) => {
                  const active = filters.color === c.value;
                  return (
                    <button
                      key={c.value}
                      type="button"
                      aria-pressed={active}
                      aria-label={`${c.label} (${c.count} produit${c.count > 1 ? "s" : ""})`}
                      title={c.label}
                      onClick={() => setFilter("color", active ? "" : c.value)}
                      style={{
                        width: 32, height: 32, padding: 0, borderRadius: 999, background: c.hex, cursor: "pointer",
                        border: "none", boxShadow: "inset 0 0 0 1px rgba(30,27,24,.14)",
                        outline: active ? `2px solid ${colors.ink}` : "2px solid transparent", outlineOffset: 2,
                      }}
                    />
                  );
                })}
              </div>
            </>
          )}

          {motifOptions.length > 0 && (
            <>
              <FilterLabel>Motif</FilterLabel>
              <div role="group" aria-label="Motif" style={{ display: "flex", flexWrap: "wrap", gap: 8, marginBottom: 20 }}>
                {motifOptions.map((m) => (
                  <Chip key={m} active={filters.motif === m} onClick={() => setFilter("motif", filters.motif === m ? "" : m)}>
                    {m}
                  </Chip>
                ))}
              </div>
            </>
          )}

          <label htmlFor="ft-price-max" style={{ display: "block" }}>
            <FilterLabel>Prix max · {money(filters.priceMax)}</FilterLabel>
          </label>
          <input
            id="ft-price-max"
            type="range"
            min={500}
            max={defaults.priceMax}
            step={500}
            value={Math.min(filters.priceMax, defaults.priceMax)}
            onChange={(e) => setFilter("priceMax", parseInt(e.target.value, 10))}
            style={{ width: "100%", accentColor: storeColors.primary, cursor: "pointer" }}
          />
        </aside>

        <div>
          {filtered.length === 0 ? (
            <div style={{ background: "#fff", border: "1px solid rgba(30,27,24,.08)", borderRadius: 14, padding: "56px 24px", textAlign: "center", display: "flex", flexDirection: "column", alignItems: "center" }}>
              <div style={{ width: 60, height: 60, borderRadius: 999, background: "#F4F0E9", display: "flex", alignItems: "center", justifyContent: "center", marginBottom: 16 }}>
                <Icon path={ICONS.search} size={28} stroke="#B6AEA1" strokeWidth={1.6} />
              </div>
              <div style={{ fontFamily: fonts.display, fontWeight: 600, fontSize: 20, marginBottom: 6 }}>Aucun résultat</div>
              <p style={{ fontSize: 14, color: colors.muted, margin: "0 0 20px", maxWidth: 320 }}>
                Aucun produit ne correspond à ces filtres. Essayez d&apos;élargir votre recherche.
              </p>
              <button
                type="button"
                onClick={clearFilters}
                style={{ height: 46, padding: "0 24px", border: "none", borderRadius: 10, background: storeColors.primary, color: storeColors.onPrimary, font: `600 15px ${fonts.ui}`, cursor: "pointer" }}
              >
                Réinitialiser les filtres
              </button>
            </div>
          ) : (
            <div className="ft-store-catalog-grid" style={{ display: "grid", gap: 18 }}>
              {filtered.map((p) => (
                <ProductCard
                  key={p.id}
                  product={p}
                  stock={p.stock}
                  onAdd={() => {
                    addToCart({ productId: p.id, name: p.name, variant: p.lengths[0], colorHex: p.colors[0], price: p.price, image: p.image });
                    showToast("Ajouté au panier", "success");
                  }}
                />
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

const linkBtn: React.CSSProperties = {
  border: "none", background: "none", padding: "4px 2px", font: `500 13px ${fonts.ui}`, color: storeColors.primaryText, cursor: "pointer",
};

function Chip({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      style={{
        height: 36, padding: "0 14px", display: "inline-flex", alignItems: "center", flexShrink: 0, borderRadius: 999,
        font: `600 13px ${fonts.ui}`, cursor: "pointer", whiteSpace: "nowrap",
        border: `1.5px solid ${active ? storeColors.primary : colors.borderField}`,
        background: active ? storeColors.primary : "#fff",
        color: active ? storeColors.onPrimary : colors.muted,
      }}
    >
      {children}
    </button>
  );
}

function FilterLabel({ children }: { children: React.ReactNode }) {
  return (
    <div style={{ font: `600 12px ${fonts.ui}`, textTransform: "uppercase", letterSpacing: ".06em", color: colors.muted, marginBottom: 10 }}>
      {children}
    </div>
  );
}
