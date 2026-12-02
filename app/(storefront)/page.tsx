import type { Metadata } from "next";
import { getCurrentTenantOrNull, requireActiveStorefrontTenant } from "@/lib/tenant";
import { getCatalog } from "@/lib/data/catalog.server";
import { getTenantSettings } from "@/lib/data/tenant.server";
import { getPublishedPage } from "@/lib/data/storefrontPage.server";
import { HomeShell } from "@/components/storefront/HomeShell";

/** Image d'aperçu de la page d'accueil : celle du Hero publié, sinon la première photo produit. */
export async function generateMetadata(): Promise<Metadata> {
  const tenant = await getCurrentTenantOrNull();
  if (!tenant || tenant.status !== "active") return {};
  const [page, products] = await Promise.all([getPublishedPage(), getCatalog()]);
  const hero = page.blocks.find((b) => b.type === "hero" && b.visible)?.settings;
  const heroImages = Array.isArray(hero?.images) ? hero.images.filter((x): x is string => typeof x === "string" && x !== "") : [];
  const heroBg = typeof hero?.backgroundImage === "string" ? hero.backgroundImage : "";
  const image = heroBg || heroImages[0] || products.find((p) => p.image)?.image;
  return image ? { openGraph: { images: [{ url: image, alt: tenant.name }] } } : {};
}

export default async function StorefrontHomePage() {
  // Le layout rend déjà un 404 (hôte inconnu/archivée) ou StoreUnavailable
  // (suspendue), mais Next rend layout et page en parallèle : sans ce garde,
  // ce segment appelle getCurrentTenant() (via
  // getCatalog()/getTenantSettings()/getPublishedPage()) et lève une exception
  // non capturée dans les logs, en plus de la réponse déjà décidée par le layout.
  await requireActiveStorefrontTenant();

  const [products, tenant, page] = await Promise.all([
    getCatalog(),
    getTenantSettings(),
    getPublishedPage(),
  ]);
  return <HomeShell page={page} products={products} whatsappPhone={tenant.phone} shopName={tenant.shopName} tagline={tenant.tagline} />;
}
