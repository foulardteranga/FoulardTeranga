import { cache } from "react";
import type { Metadata } from "next";
import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { getCurrentTenantOrNull, requireActiveStorefrontTenant } from "@/lib/tenant";
import { getCatalog, getProductById } from "@/lib/data/catalog.server";
import { relatedTo } from "@/lib/data/catalog";
import { ProductView } from "@/components/storefront/views/ProductView";
import { productJsonLd, productMetaDescription, serializeJsonLd } from "@/lib/storefront/seo";

type Props = { params: Promise<{ id: string }> };

/** Dédoublonne la lecture entre generateMetadata et la page (même requête). */
const getProduct = cache((id: string) => getProductById(id));

export async function generateStaticParams() {
  try {
    const products = await getCatalog("foulard-teranga");
    return products.map((p) => ({ id: p.id }));
  } catch {
    return [];
  }
}

/** Aperçu de lien produit : nom, prix, photo — ce qui s'affiche quand on partage la fiche sur WhatsApp. */
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const tenant = await getCurrentTenantOrNull();
  if (!tenant || tenant.status !== "active") return {};
  const { id } = await params;
  const product = await getProduct(id);
  if (!product) return { title: "Produit introuvable" };
  const description = productMetaDescription(product);
  return {
    title: product.name,
    description,
    alternates: { canonical: `/produit/${product.id}` },
    openGraph: {
      title: product.name,
      description,
      url: `/produit/${product.id}`,
      ...(product.image ? { images: [{ url: product.image, alt: product.name }] } : {}),
    },
  };
}

export default async function ProductPage({ params }: Props) {
  // Le layout rend déjà un 404 (hôte inconnu/archivée) ou StoreUnavailable
  // (suspendue), mais Next rend layout et page en parallèle : sans ce garde,
  // ce segment appelle getCurrentTenant() et lève une exception non capturée
  // dans les logs, en plus de la réponse déjà décidée par le layout.
  const tenant = await requireActiveStorefrontTenant();

  const { id } = await params;
  const product = await getProduct(id);
  if (!product) notFound();
  const products = await getCatalog();
  const related = relatedTo(products, product.id);
  const h = await headers();
  const origin = `${h.get("x-forwarded-proto") || "https"}://${h.get("x-forwarded-host") || h.get("host")}`;
  const jsonLd = productJsonLd(product, tenant.name, `${origin}/produit/${product.id}`);
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: serializeJsonLd(jsonLd) }} />
      <ProductView product={product} related={related} catalog={products} />
    </>
  );
}
