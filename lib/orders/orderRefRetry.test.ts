import { describe, expect, it, vi, beforeEach } from "vitest";
import {
  isOrderRefConflict,
  withOrderRefRetry,
  OrderRefExhaustedError,
  ORDER_REF_MAX_ATTEMPTS,
} from "./orderRefRetry";

/** Erreur telle que Prisma 7 + @prisma/adapter-pg la lève sur une violation d'unicité. */
function adapterP2002(fields?: string[]) {
  return Object.assign(new Error("Unique constraint failed"), {
    name: "PrismaClientKnownRequestError",
    code: "P2002",
    meta: {
      modelName: "Order",
      driverAdapterError: {
        cause: {
          kind: "UniqueConstraintViolation",
          originalCode: "23505",
          constraint: fields ? { fields } : undefined,
        },
      },
    },
  });
}

describe("isOrderRefConflict", () => {
  it("reconnaît un P2002 sur la colonne ref (format driver adapter)", () => {
    expect(isOrderRefConflict(adapterP2002(["ref"]))).toBe(true);
  });

  it("reconnaît un P2002 au format historique meta.target", () => {
    const err = Object.assign(new Error("x"), { code: "P2002", meta: { target: ["ref"] } });
    expect(isOrderRefConflict(err)).toBe(true);
    const byIndex = Object.assign(new Error("x"), { code: "P2002", meta: { target: "Order_ref_key" } });
    expect(isOrderRefConflict(byIndex)).toBe(true);
  });

  it("traite une violation d'unicité sans détail de colonne comme un conflit de numéro (nouvel essai sans risque)", () => {
    expect(isOrderRefConflict(adapterP2002())).toBe(true);
  });

  it("ignore un P2002 qui porte explicitement sur une autre colonne", () => {
    expect(isOrderRefConflict(adapterP2002(["code"]))).toBe(false);
  });

  it("ignore les autres erreurs", () => {
    expect(isOrderRefConflict(new Error("Stock insuffisant pour X."))).toBe(false);
    expect(isOrderRefConflict(Object.assign(new Error("x"), { code: "P2034" }))).toBe(false);
    expect(isOrderRefConflict(null)).toBe(false);
    expect(isOrderRefConflict("P2002")).toBe(false);
  });
});

describe("withOrderRefRetry", () => {
  beforeEach(() => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    vi.spyOn(console, "error").mockImplementation(() => {});
  });

  const ctx = { action: "submitWebOrder", tenantId: "t1" };

  it("renvoie le résultat dès le premier essai réussi", async () => {
    const run = vi.fn(async () => "ok");
    await expect(withOrderRefRetry(run, ctx)).resolves.toBe("ok");
    expect(run).toHaveBeenCalledTimes(1);
  });

  it("relance la transaction après un conflit de numéro puis réussit", async () => {
    const run = vi
      .fn<() => Promise<string>>()
      .mockRejectedValueOnce(adapterP2002(["ref"]))
      .mockResolvedValueOnce("#TER-2721");
    await expect(withOrderRefRetry(run, ctx)).resolves.toBe("#TER-2721");
    expect(run).toHaveBeenCalledTimes(2);
    expect(console.warn).toHaveBeenCalledWith(
      "[order-ref] conflit de numéro, nouvel essai",
      expect.objectContaining({ action: "submitWebOrder", tenantId: "t1", attempt: 1 })
    );
  });

  it(`abandonne après ${ORDER_REF_MAX_ATTEMPTS} conflits avec une erreur dédiée et un log d'erreur`, async () => {
    const run = vi.fn(async () => {
      throw adapterP2002(["ref"]);
    });
    await expect(withOrderRefRetry(run, ctx)).rejects.toBeInstanceOf(OrderRefExhaustedError);
    expect(run).toHaveBeenCalledTimes(ORDER_REF_MAX_ATTEMPTS);
    expect(console.error).toHaveBeenCalledWith(
      "[order-ref] numéro de commande impossible à attribuer",
      expect.objectContaining({ action: "submitWebOrder", tenantId: "t1", attempts: ORDER_REF_MAX_ATTEMPTS })
    );
  });

  it("ne relance pas une erreur métier et la propage telle quelle", async () => {
    const business = new Error("Stock insuffisant pour Foulard.");
    const run = vi.fn(async () => {
      throw business;
    });
    await expect(withOrderRefRetry(run, ctx)).rejects.toBe(business);
    expect(run).toHaveBeenCalledTimes(1);
  });
});
