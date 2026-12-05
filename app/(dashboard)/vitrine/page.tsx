import { getCatalog } from "@/lib/data/catalog.server";
import { getTenantSettings } from "@/lib/data/tenant.server";
import { getDraftPage } from "@/lib/data/storefrontPage.server";
import { VitrineEditor } from "@/components/editor/VitrineEditor";
import { storefrontThemeVars } from "@/lib/theme/storefrontTheme";

export default async function VitrineEditorPage() {
  const [products, tenant, page] = await Promise.all([
    getCatalog(),
    getTenantSettings(),
    getDraftPage(),
  ]);
  // Le canevas reprend le thème de la boutique : l'aperçu = la vitrine publiée.
  return (
    <VitrineEditor initialPage={page} products={products} whatsappPhone={tenant.phone} themeVars={storefrontThemeVars(tenant)} />
  );
}
