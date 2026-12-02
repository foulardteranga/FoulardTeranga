/**
 * Thème de la vitrine, piloté par la gérante (écran « Personnalisation » :
 * couleur principale, couleur d'accent, police des titres).
 *
 * Les composants vitrine lisent `storeColors` (variables CSS avec repli sur
 * la palette Teranga) ; `storefrontThemeVars` pose ces variables sur le
 * conteneur de la vitrine — et sur le canevas de l'éditeur, pour un aperçu
 * fidèle. Le back-office garde ses constantes `colors` : il n'est pas thémé.
 *
 * Une couleur choisie librement peut être trop claire pour du texte blanc ou
 * pour un lien sur fond ivoire : les teintes « on-* » et « *-text » sont
 * calculées pour tenir le contraste AA quelle que soit la couleur saisie.
 */

export const DEFAULT_STORE_THEME = { primary: "#26326B", accent: "#D07A34" } as const;

export const storeColors = {
  /** Fond des actions principales. */
  primary: `var(--sf-primary, ${DEFAULT_STORE_THEME.primary})`,
  primaryHover: "var(--sf-primary-hover, #1F2958)",
  /** Fond doux (sélection, pastille info). */
  primarySoft: "var(--sf-primary-soft, #EEEFF3)",
  /** Texte / liens en couleur principale, lisibles sur ivoire et sur le fond doux. */
  primaryText: "var(--sf-primary-text, #26326B)",
  /** Texte posé sur un fond `primary`. */
  onPrimary: "var(--sf-on-primary, #FFFFFF)",
  accent: `var(--sf-accent, ${DEFAULT_STORE_THEME.accent})`,
  accentHover: "var(--sf-accent-hover, #B76B2E)",
  /** Texte en couleur d'accent (prix barrés, mises en avant) lisible sur ivoire. */
  accentText: "var(--sf-accent-text, #A4622D)",
  onAccent: "var(--sf-on-accent, #FFFFFF)",
} as const;

const INK = "#1E1B18";
const WHITE = "#FFFFFF";
const IVORY = "#FAF7F2";
const HEX_RE = /^#[0-9a-fA-F]{6}$/;

type RGB = [number, number, number];

function toRgb(hex: string): RGB {
  const h = hex.slice(1);
  return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16)) as RGB;
}

function toHex([r, g, b]: RGB): string {
  return `#${[r, g, b].map((c) => Math.round(Math.min(255, Math.max(0, c))).toString(16).padStart(2, "0")).join("")}`.toUpperCase();
}

/** Mélange linéaire : `t` = part de `b` (0 → a, 1 → b). */
export function mix(a: string, b: string, t: number): string {
  const ca = toRgb(a);
  const cb = toRgb(b);
  return toHex([0, 1, 2].map((i) => ca[i] + (cb[i] - ca[i]) * t) as RGB);
}

function luminance(hex: string): number {
  const [r, g, b] = toRgb(hex).map((c) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** Ratio de contraste WCAG 2.1 entre deux couleurs hex. */
export function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

/**
 * Libellé de bouton posé sur un fond coloré. Les boutons de la vitrine sont en
 * gras ≥ 15px : on garde le blanc de la charte (DESIGN.md : blanc sur
 * terracotta) tant qu'il tient 3:1, sinon on passe à l'encre.
 */
export function readableOn(bg: string): string {
  return contrast(WHITE, bg) >= 3 ? WHITE : INK;
}

/** Assombrit `hex` par paliers jusqu'à tenir `ratio` contre `bg` (texte coloré lisible). */
export function ensureContrast(hex: string, bg: string, ratio = 4.5): string {
  let out = hex.toUpperCase();
  for (let i = 1; i <= 20 && contrast(out, bg) < ratio; i++) out = mix(hex, INK, i * 0.05);
  return out;
}

export interface StoreThemeInput {
  primary: string;
  accent: string;
  font: "Playfair Display" | "Inter";
}

/** Variables CSS à poser sur le conteneur vitrine (ou le canevas éditeur). */
export function storefrontThemeVars(theme: StoreThemeInput): Record<string, string> {
  const primary = HEX_RE.test(theme.primary) ? theme.primary.toUpperCase() : DEFAULT_STORE_THEME.primary;
  const accent = HEX_RE.test(theme.accent) ? theme.accent.toUpperCase() : DEFAULT_STORE_THEME.accent;
  const soft = mix(primary, WHITE, 0.92);
  const vars: Record<string, string> = {
    "--sf-primary": primary,
    "--sf-primary-hover": mix(primary, "#000000", 0.18),
    "--sf-primary-soft": soft,
    "--sf-primary-text": ensureContrast(ensureContrast(primary, IVORY), soft),
    "--sf-on-primary": readableOn(primary),
    "--sf-accent": accent,
    "--sf-accent-hover": mix(accent, "#000000", 0.12),
    "--sf-accent-text": ensureContrast(accent, IVORY),
    "--sf-on-accent": readableOn(accent),
  };
  if (theme.font === "Inter") {
    vars["--font-display"] = 'var(--font-inter), "Inter", system-ui, -apple-system, sans-serif';
  }
  return vars;
}
