import Link from "next/link";
import { fonts } from "@/lib/theme/tokens";
import { renderBlock } from "@/components/storefront/blocks/renderBlock";
import { whatsappLink } from "@/lib/format";
import type { StorefrontPageContent } from "@/lib/storefront/pageContent";
import type { Product } from "@/lib/data/types";
import { storefrontCategories, CATEGORY_LABELS } from "@/lib/data/catalog";

export function HomeShell({
  page,
  products,
  whatsappPhone,
  shopName,
  tagline,
}: {
  page: StorefrontPageContent;
  products: Product[];
  whatsappPhone?: string | null;
  shopName: string;
  tagline?: string;
}) {
  const visible = page.blocks.filter((b) => b.visible);

  return (
    <div style={{ display: "flex", flexDirection: "column" }}>
      {visible.map((b, i) => (
        <div key={b.id}>
          {renderBlock(b, {
            products,
            whatsappPhone,
            anchored: visible.findIndex((x) => x.type === b.type) === i,
          })}
        </div>
      ))}

      <footer style={{ background: "#1E1B18", color: "#C9BEB0", marginTop: 20 }}>
        <div style={{ maxWidth: 1200, margin: "0 auto", padding: "36px 20px 100px", display: "flex", justifyContent: "space-between", gap: 24, flexWrap: "wrap" }}>
          <div>
            <div style={{ fontFamily: fonts.display, fontWeight: 600, fontSize: 22, color: "#fff", marginBottom: 8 }}>{shopName}</div>
            <div style={{ fontSize: 13, maxWidth: 280, lineHeight: 1.6 }}>
              {tagline?.trim() || "Foulards & accessoires africains élégants, depuis Abidjan."}
            </div>
          </div>
          <div style={{ fontSize: 13.5, lineHeight: 2 }}>
            <div style={{ color: "#fff", fontWeight: 600, marginBottom: 6 }}>Boutique</div>
            {storefrontCategories.map((cat) => (
              <Link key={cat} href={`/catalogue?cat=${encodeURIComponent(cat)}`} style={{ color: "#C9BEB0", display: "block" }}>
                {CATEGORY_LABELS[cat]}
              </Link>
            ))}
          </div>
          <div style={{ fontSize: 13.5, lineHeight: 2 }}>
            <div style={{ color: "#fff", fontWeight: 600, marginBottom: 6 }}>Aide</div>
            {whatsappPhone && (
              <>
                <a href={whatsappLink(whatsappPhone, "Bonjour, j'ai une question sur la boutique.")} target="_blank" rel="noopener noreferrer" style={{ color: "#C9BEB0", display: "block" }}>
                  Nous écrire sur WhatsApp
                </a>
                <a href={whatsappLink(whatsappPhone, "Bonjour, quels sont les délais et frais de livraison pour ma commune ?")} target="_blank" rel="noopener noreferrer" style={{ color: "#C9BEB0", display: "block" }}>
                  Livraison : délais &amp; frais
                </a>
              </>
            )}
            <Link href="/compte" style={{ color: "#C9BEB0", display: "block" }}>Mes points de fidélité</Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
