import { storeColors } from "@/lib/theme/storefrontTheme";

/**
 * Nom de la boutique en logotype : premier mot en encre, la suite en couleur
 * d'accent (« Foulard Teranga »). Suit le nom saisi dans « Personnalisation ».
 */
export function ShopWordmark({ name }: { name: string }) {
  const [first, ...rest] = name.trim().split(/\s+/);
  return (
    <>
      {first}
      {rest.length > 0 && <span style={{ color: storeColors.accentText }}> {rest.join(" ")}</span>}
    </>
  );
}
