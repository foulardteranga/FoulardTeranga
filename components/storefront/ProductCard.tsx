"use client";

import Link from "next/link";
import Image from "next/image";
import { colors, fonts } from "@/lib/theme/tokens";
import { storeColors } from "@/lib/theme/storefrontTheme";
import { stripe, badgeBackground } from "@/lib/theme/storefront";
import { money, fmt } from "@/lib/format";
import type { Product } from "@/lib/data/types";

export function ProductCard({
  product,
  stock,
  onAdd,
}: {
  product: Product;
  /** Stock disponible du produit, transmis par l'appelant. */
  stock: number;
  onAdd: () => void;
}) {
  const soldOut = stock <= 0;
  const activeVariants = product.variants ? product.variants.filter((v) => v.active) : [];
  const hasMultipleVariants = activeVariants.length > 1;

  return (
    <div style={{ background: "#fff", border: "1px solid rgba(30,27,24,.08)", borderRadius: 14, overflow: "hidden", boxShadow: "0 1px 3px rgba(60,40,20,.08)" }}>
      <Link href={`/produit/${product.id}`} style={{ display: "block", position: "relative", aspectRatio: "4 / 5", background: stripe(product.colors[0]) }}>
        {product.image && (
          <Image
            src={product.image}
            alt={product.name}
            fill
            sizes="(max-width: 768px) 50vw, 25vw"
            style={{ objectFit: "cover" }}
          />
        )}
        {product.badge && (
          <span
            style={{
              position: "absolute", top: 10, left: 10,
              font: `700 11px ${fonts.ui}`, padding: "4px 8px", borderRadius: 6,
              background: badgeBackground(product.badge), color: "#fff",
            }}
          >
            {product.badge}
          </span>
        )}
        {hasMultipleVariants && (
          <span
            style={{
              position: "absolute",
              bottom: 8,
              right: 8,
              font: `600 10.5px ${fonts.ui}`,
              padding: "3px 7px",
              borderRadius: 6,
              background: "rgba(255,255,255,.94)",
              color: colors.ink,
              display: "flex",
              alignItems: "center",
              gap: 4,
              boxShadow: "0 2px 5px rgba(0,0,0,0.12)",
            }}
          >
            <span style={{ width: 6, height: 6, borderRadius: 999, background: product.swatch }} />
            {activeVariants.length} teintes
          </span>
        )}
        {soldOut && (
          <div style={{ position: "absolute", inset: 0, background: "rgba(250,247,242,.5)", display: "flex", alignItems: "center", justifyContent: "center" }}>
            <span style={{ font: `600 12px ${fonts.ui}`, padding: "6px 12px", borderRadius: 999, background: colors.ink, color: "#fff" }}>
              Épuisé
            </span>
          </div>
        )}
      </Link>
      <div style={{ padding: "14px 16px 16px" }}>
        <Link href={`/produit/${product.id}`} style={{ fontFamily: fonts.display, fontWeight: 600, fontSize: 17, lineHeight: 1.2, marginBottom: 4, display: "block", color: colors.ink }}>
          {product.name}
        </Link>
        <div style={{ fontSize: 12.5, color: colors.muted, marginBottom: 12 }}>
          {product.motif !== "Uni" ? `${product.motif} · ${product.lengths[0]}` : product.lengths[0]}
        </div>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
          <div style={{ display: "flex", alignItems: "baseline", gap: 7 }}>
            <span style={{ fontSize: 16, fontWeight: 700, color: storeColors.primaryText }}>{money(product.price)}</span>
            {product.oldPrice && <span style={{ fontSize: 12.5, color: "#9a8f7d", textDecoration: "line-through" }}>{fmt(product.oldPrice)}</span>}
          </div>
          <button
            onClick={onAdd}
            disabled={soldOut}
            title="Ajouter"
            style={{
              width: 38, height: 38, flex: "none", borderRadius: 10,
              border: `1.5px solid ${soldOut ? "#EAE4D9" : storeColors.primary}`,
              background: soldOut ? "#F4F0E9" : "#fff",
              display: "flex", alignItems: "center", justifyContent: "center",
              cursor: soldOut ? "not-allowed" : "pointer",
            }}
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke={soldOut ? "#C7BFB2" : storeColors.primaryText} strokeWidth={1.9} strokeLinecap="round">
              <path d="M12 5v14M5 12h14" />
            </svg>
          </button>
        </div>
      </div>
    </div>
  );
}
