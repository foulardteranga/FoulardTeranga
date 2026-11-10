import type { Metadata } from "next";
import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { StoreHeader } from "@/components/storefront/StoreHeader";
import { MobileMenu } from "@/components/storefront/MobileMenu";
import { BottomTab } from "@/components/storefront/BottomTab";
import { StoreOfflineBanner } from "@/components/storefront/StoreOfflineBanner";
import { StoreToast } from "@/components/storefront/StoreToast";
import { StoreUnavailable } from "@/components/storefront/StoreUnavailable";
import { getCurrentTenantOrNull } from "@/lib/tenant";
import { getTenantSettings } from "@/lib/data/tenant.server";
import { DEFAULT_STORE_DESCRIPTION, truncate } from "@/lib/storefront/seo";
import { storefrontThemeVars } from "@/lib/theme/storefrontTheme";

/**
 * Métadonnées publiques de la boutique. Remplace celles du layout racine
 * (« Back-office »), qui apparaissaient dans l'onglet et dans chaque aperçu
 * de lien partagé sur WhatsApp. `metadataBase` suit l'hôte de la requête :
 * chaque boutique a son domaine, les URL d'aperçu doivent pointer dessus.
 */
export async function generateMetadata(): Promise<Metadata> {
  const tenant = await getCurrentTenantOrNull();
  if (!tenant || tenant.status !== "active") return {};

  const { tagline } = await getTenantSettings();
  const description = truncate(tagline.trim() || DEFAULT_STORE_DESCRIPTION);
  const h = await headers();
  const host = h.get("x-forwarded-host") || h.get("host");
  const proto = h.get("x-forwarded-proto") || "https";

  return {
    ...(host ? { metadataBase: new URL(`${proto}://${host}`) } : {}),
    title: { default: tenant.name, template: `%s · ${tenant.name}` },
    description,
    applicationName: tenant.name,
    openGraph: {
      type: "website",
      locale: "fr_CI",
      siteName: tenant.name,
      title: tenant.name,
      description,
    },
    twitter: { card: "summary_large_image" },
  };
}

export default async function StorefrontLayout({ children }: { children: React.ReactNode }) {
  const tenant = await getCurrentTenantOrNull();
  // Un hôte qui ne correspond à aucune boutique ne doit pas afficher la
  // vitrine d'une cliente au hasard (spec §2). Une boutique archivée est
  // « sortie du parc, invisible partout sauf pour le prestataire » (spec §9) :
  // elle est donc indistinguable d'un hôte inconnu, d'où le même 404.
  if (!tenant || tenant.status === "archived") notFound();

  // Une boutique suspendue existe toujours et le dit (spec §9) : réponse 200
  // avec un message, pas un 404 qui laisserait croire à une erreur de domaine.
  if (tenant.status === "suspended") return <StoreUnavailable tenantName={tenant.name} />;

  const settings = await getTenantSettings();
  // Thème de la boutique (écran Personnalisation) → variables CSS lues par
  // tous les composants vitrine via `storeColors`.
  const themeVars = storefrontThemeVars(settings);
  return (
    <div style={{ ...themeVars, minHeight: "100vh", background: "#FAF7F2", color: "#1E1B18", display: "flex", flexDirection: "column" }}>
      <StoreOfflineBanner />
      <StoreHeader shopName={settings.shopName} />
      <MobileMenu whatsappPhone={settings.phone} shopName={settings.shopName} />
      <main style={{ flex: 1 }}>{children}</main>
      <BottomTab />
      <StoreToast />
    </div>
  );
}
