import type { Product } from "@/lib/data/types";

/** Repli quand la boutique n'a pas renseigné de slogan. */
export const DEFAULT_STORE_DESCRIPTION =
  "Foulards, turbans et accessoires africains élégants pour la femme moderne.";

const DESCRIPTION_MAX = 160;

/** Coupe proprement au dernier mot avant `max` caractères. */
export function truncate(text: string, max = DESCRIPTION_MAX): string {
  const clean = text.replace(/\s+/g, " ").trim();
  if (clean.length <= max) return clean;
  const cut = clean.slice(0, max - 1);
  const lastSpace = cut.lastIndexOf(" ");
  return `${(lastSpace > max * 0.6 ? cut.slice(0, lastSpace) : cut).trimEnd()}…`;
}

/** Prix lisible dans un aperçu de partage (espace insécable fine absente des polices WhatsApp → espace simple). */
function priceLabel(amount: number): string {
  return `${amount.toLocaleString("fr-FR").replace(/ | /g, " ")} FCFA`;
}

/**
 * Description d'aperçu (WhatsApp, Google) : le prix d'abord — c'est ce que la
 * cliente cherche dans un lien partagé — puis la description produit.
 */
export function productMetaDescription(product: Product): string {
  const lead = `${priceLabel(product.price)}${product.colors.length > 1 ? ` · ${product.colors.length} teintes` : ""}`;
  const body = product.description.trim();
  return truncate(body ? `${lead} — ${body}` : lead);
}

/** Données structurées schema.org/Product (prix en XOF, disponibilité réelle). */
export function productJsonLd(product: Product, shopName: string, url: string): Record<string, unknown> {
  return {
    "@context": "https://schema.org",
    "@type": "Product",
    name: product.name,
    ...(product.description.trim() ? { description: product.description.trim() } : {}),
    ...(product.image ? { image: [product.image] } : {}),
    brand: { "@type": "Brand", name: shopName },
    offers: {
      "@type": "Offer",
      url,
      priceCurrency: "XOF",
      price: product.price,
      availability: product.stock > 0 ? "https://schema.org/InStock" : "https://schema.org/OutOfStock",
    },
  };
}

/** Sérialise un objet JSON-LD sans permettre de sortir de la balise <script>. */
export function serializeJsonLd(data: Record<string, unknown>): string {
  return JSON.stringify(data).replace(/</g, "\\u003c");
}
