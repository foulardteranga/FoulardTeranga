"use client";

import Image from "next/image";
import Link from "next/link";
import { useMemo } from "react";
import { colors, fonts } from "@/lib/theme/tokens";
import { storeColors } from "@/lib/theme/storefrontTheme";
import { stripe } from "@/lib/theme/storefront";
import { money } from "@/lib/format";
import { useStorefront } from "@/lib/store/useStorefront";
import type { Product } from "@/lib/data/types";

/**
 * Rangée « Vus récemment » (liste locale, sans compte). Ne s'affiche qu'après
 * réhydratation du store et s'il reste au moins un produit à montrer : rien
 * pour une première visite, et aucun écart entre rendu serveur et client.
 * Les produits archivés depuis disparaissent d'eux-mêmes (absents du catalogue).
 */
export function RecentlyViewed({
  products,
  excludeId,
  variant,
}: {
  products: Product[];
  excludeId?: string;
  /** `strip` : bandeau compact en haut du catalogue · `section` : section de bas de fiche. */
  variant: "strip" | "section";
}) {
  const recent = useStorefront((s) => s.recent);
  const clearRecent = useStorefront((s) => s.clearRecent);

  const items = useMemo(() => {
    const byId = new Map(products.map((p) => [p.id, p]));
    return recent
      .filter((id) => id !== excludeId)
      .map((id) => byId.get(id))
      .filter((p): p is Product => Boolean(p))
      .slice(0, variant === "strip" ? 10 : 8);
  }, [recent, products, excludeId, variant]);

  if (items.length === 0) return null;

  const thumb = variant === "strip" ? 84 : 120;

  return (
    <section aria-labelledby={`ft-recent-${variant}`} style={variant === "section" ? { marginTop: 48 } : { marginBottom: 20 }}>
      <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", gap: 12, marginBottom: variant === "section" ? 16 : 10 }}>
        {variant === "section" ? (
          <h2 id={`ft-recent-${variant}`} className="ft-store-h2" style={{ fontFamily: fonts.display, fontWeight: 600, margin: 0, letterSpacing: "-.01em" }}>
            Vus récemment
          </h2>
        ) : (
          <h2 id={`ft-recent-${variant}`} style={{ font: `600 14px ${fonts.ui}`, color: colors.ink, margin: 0 }}>
            Vus récemment
          </h2>
        )}
        <button
          type="button"
          onClick={clearRecent}
          style={{ border: "none", background: "none", padding: "4px 2px", font: `500 13px ${fonts.ui}`, color: colors.muted, cursor: "pointer" }}
        >
          Effacer
        </button>
      </div>

      <ul className="ft-chip-scroll" style={{ listStyle: "none", margin: variant === "strip" ? undefined : "0 -16px", gap: variant === "strip" ? 10 : 14 }}>
        {items.map((p) => (
          <li key={p.id} style={{ flexShrink: 0, width: thumb }}>
            <Link href={`/produit/${p.id}`} aria-label={`${p.name}, ${money(p.price)}`} style={{ display: "block", color: colors.ink }}>
              <span
                style={{
                  position: "relative", display: "block", width: thumb, aspectRatio: "4 / 5", borderRadius: variant === "strip" ? 10 : 12,
                  overflow: "hidden", background: stripe(p.colors[0] ?? "#E7DECF"), border: "1px solid rgba(30,27,24,.08)",
                }}
              >
                {p.image && <Image src={p.image} alt="" fill sizes={`${thumb}px`} style={{ objectFit: "cover" }} />}
              </span>
              {variant === "section" && (
                <span style={{ display: "block", marginTop: 8, font: `600 13px ${fonts.ui}`, lineHeight: 1.3, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                  {p.name}
                </span>
              )}
              <span style={{ display: "block", marginTop: variant === "section" ? 2 : 6, font: `700 ${variant === "section" ? 13.5 : 12}px ${fonts.ui}`, color: storeColors.primaryText, fontVariantNumeric: "tabular-nums", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                {money(p.price)}
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
