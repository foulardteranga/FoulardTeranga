import { describe, expect, it } from "vitest";
import { assessOrderRefSequence } from "./orderRefSequence";

const base = { startValue: BigInt(2701), cycle: false, nonStandardRefs: BigInt(0) };

describe("assessOrderRefSequence", () => {
  it("valide une séquence en avance sur les numéros existants (état actuel de la prod)", () => {
    const v = assessOrderRefSequence({ ...base, lastValue: BigInt(2719), maxRef: BigInt(2719) });
    expect(v).toEqual({ ok: true, nextValue: BigInt(2720), maxRef: BigInt(2719), warnings: [] });
  });

  it("valide une séquence jamais utilisée sans commande", () => {
    const v = assessOrderRefSequence({ ...base, lastValue: null, maxRef: null });
    expect(v.ok).toBe(true);
    expect(v.nextValue).toBe(BigInt(2701));
  });

  it("signale un doublon futur quand un numéro existant atteint la prochaine valeur", () => {
    const v = assessOrderRefSequence({ ...base, lastValue: BigInt(2719), maxRef: BigInt(2725) });
    expect(v.ok).toBe(false);
    if (!v.ok) {
      expect(v.nextValue).toBe(BigInt(2720));
      expect(v.fixSql).toContain("setval('orders_ref_seq', greatest(2725");
    }
  });

  it("signale le cas limite où le plus grand numéro est exactement la prochaine valeur", () => {
    const v = assessOrderRefSequence({ ...base, lastValue: BigInt(2719), maxRef: BigInt(2720) });
    expect(v.ok).toBe(false);
  });

  it("avertit sur CYCLE et les numéros hors format", () => {
    const v = assessOrderRefSequence({
      ...base,
      cycle: true,
      nonStandardRefs: BigInt(2),
      lastValue: BigInt(10),
      maxRef: BigInt(5),
    });
    expect(v.ok).toBe(true);
    expect(v.warnings).toHaveLength(2);
  });
});
