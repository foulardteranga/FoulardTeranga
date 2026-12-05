import { describe, expect, it } from "vitest";
import { contrast, ensureContrast, mix, readableOn, storeColors, storefrontThemeVars } from "./storefrontTheme";

const IVORY = "#FAF7F2";

describe("helpers couleur", () => {
  it("mix interpole entre deux couleurs", () => {
    expect(mix("#000000", "#FFFFFF", 0.5)).toBe("#808080");
    expect(mix("#26326B", "#FFFFFF", 0)).toBe("#26326B");
  });
  it("contrast suit WCAG (noir/blanc = 21)", () => {
    expect(contrast("#000000", "#FFFFFF")).toBeCloseTo(21, 0);
  });
  it("readableOn garde le blanc tant qu'il tient 3:1 (libellés gras), sinon l'encre", () => {
    expect(readableOn("#26326B")).toBe("#FFFFFF");
    expect(readableOn("#D07A34")).toBe("#FFFFFF");
    expect(readableOn("#F2D24B")).toBe("#1E1B18");
  });
  it("ensureContrast assombrit une teinte trop claire jusqu'au seuil AA", () => {
    const out = ensureContrast("#F2D24B", IVORY);
    expect(contrast(out, IVORY)).toBeGreaterThanOrEqual(4.5);
  });
});

describe("storefrontThemeVars", () => {
  it("garantit le contraste AA pour une couleur saisie très claire", () => {
    const v = storefrontThemeVars({ primary: "#F7E27C", accent: "#FFD1DC", font: "Playfair Display" });
    expect(contrast(v["--sf-on-primary"], v["--sf-primary"])).toBeGreaterThanOrEqual(3);
    expect(contrast(v["--sf-on-accent"], v["--sf-accent"])).toBeGreaterThanOrEqual(3);
    expect(contrast(v["--sf-primary-text"], IVORY)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(v["--sf-primary-text"], v["--sf-primary-soft"])).toBeGreaterThanOrEqual(4.5);
    expect(contrast(v["--sf-accent-text"], IVORY)).toBeGreaterThanOrEqual(4.5);
  });
  it("retombe sur la palette Teranga si la valeur stockée est invalide", () => {
    const v = storefrontThemeVars({ primary: "bleu", accent: "", font: "Playfair Display" });
    expect(v["--sf-primary"]).toBe("#26326B");
    expect(v["--sf-accent"]).toBe("#D07A34");
  });
  it("bascule la police des titres sur Inter", () => {
    expect(storefrontThemeVars({ primary: "#26326B", accent: "#D07A34", font: "Inter" })["--font-display"]).toContain("--font-inter");
    expect(storefrontThemeVars({ primary: "#26326B", accent: "#D07A34", font: "Playfair Display" })).not.toHaveProperty("--font-display");
  });
  it("les replis de storeColors correspondent au thème par défaut calculé", () => {
    const v = storefrontThemeVars({ primary: "#26326B", accent: "#D07A34", font: "Playfair Display" });
    for (const [token, varName] of [
      ["primary", "--sf-primary"],
      ["primaryHover", "--sf-primary-hover"],
      ["primarySoft", "--sf-primary-soft"],
      ["accent", "--sf-accent"],
      ["accentHover", "--sf-accent-hover"],
      ["primaryText", "--sf-primary-text"],
      ["accentText", "--sf-accent-text"],
      ["onPrimary", "--sf-on-primary"],
      ["onAccent", "--sf-on-accent"],
    ] as const) {
      expect(storeColors[token]).toBe(`var(${varName}, ${v[varName]})`);
    }
  });
});
