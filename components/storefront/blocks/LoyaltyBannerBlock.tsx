import Link from "next/link";
import { fonts } from "@/lib/theme/tokens";
import { storeColors } from "@/lib/theme/storefrontTheme";
import type { LoyaltySettings } from "@/lib/storefront/blockSettings";
import { BlockFrame } from "./BlockFrame";

export function LoyaltyBannerBlock({ settings }: { settings: LoyaltySettings }) {
  return (
    <BlockFrame id="loyalty">
      <section className="ft-store-section-tight">
        <div style={{ maxWidth: 1200, margin: "0 auto" }}>
          <div
            className="ft-store-promo"
            style={{ background: storeColors.primary, borderRadius: 16, display: "flex", alignItems: "center", justifyContent: "space-between", gap: 24, flexWrap: "wrap", color: storeColors.onPrimary }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: 18, minWidth: 260 }}>
              <div style={{ width: 52, height: 52, flex: "none", borderRadius: 999, background: "#1E1B18", display: "flex", alignItems: "center", justifyContent: "center" }}>
                <svg width="24" height="24" viewBox="0 0 24 24" fill="#C9A227" stroke="none"><path d="M12 2 15 9l7 .5-5.5 4.5L18.5 21 12 17l-6.5 4 2-7L2 9.5 9 9Z" /></svg>
              </div>
              <div>
                <div className="ft-store-promo-title" style={{ fontFamily: fonts.display, fontWeight: 600, lineHeight: 1.1 }}>
                  {settings.title}
                </div>
                <div style={{ fontSize: 14, opacity: 0.85, marginTop: 4 }}>
                  {settings.text}
                </div>
              </div>
            </div>
            <Link
              href={settings.ctaLink}
              style={{ height: 46, padding: "0 24px", borderRadius: 10, background: storeColors.accent, color: storeColors.onAccent, font: `700 15px ${fonts.ui}`, whiteSpace: "nowrap", display: "flex", alignItems: "center" }}
            >
              {settings.ctaLabel}
            </Link>
          </div>
        </div>
      </section>
    </BlockFrame>
  );
}
