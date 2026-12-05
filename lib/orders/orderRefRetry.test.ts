import { describe, it, expect, vi } from "vitest";
import {
  isOrderRefConflict,
  withOrderRefRetry,
  OrderRefExhaustedError,
  ORDER_REF_EXHAUSTED_MESSAGE,
} from "@/lib/orders/orderRefRetry";

/** Forme réelle d'un doublon remonté par Prisma 7 + @prisma/adapter-pg. */
function uniqueViolation(fields: string[] | undefined) {
  return Object.assign(new Error("Unique constraint failed"), {
    code: "P2002",
    meta: {
      driverAdapterError: {
        cause: { kind: "UniqueConstraintViolation", constraint: fields ? { fields } : undefined },
      },
    },
  });
}

describe("isOrderRefConflict", () => {
  it("detects a duplicate on the order number", () => {
    expect(isOrderRefConflict(uniqueViolation(["ref"]))).toBe(true);
  });

  it("detects the legacy meta.target shape", () => {
    const err = Object.assign(new Error("x"), { code: "P2002", meta: { target: ["ref"] } });
    expect(isOrderRefConflict(err)).toBe(true);
  });

  it("ignores a duplicate on another column", () => {
    expect(isOrderRefConflict(uniqueViolation(["phone"]))).toBe(false);
  });

  it("ignores a duplicate whose column is unknown", () => {
    expect(isOrderRefConflict(uniqueViolation(undefined))).toBe(false);
  });

  it("ignores any other error", () => {
    expect(isOrderRefConflict(new Error("Stock insuffisant pour X."))).toBe(false);
    expect(isOrderRefConflict(null)).toBe(false);
    expect(isOrderRefConflict("P2002")).toBe(false);
  });
});

describe("withOrderRefRetry", () => {
  it("returns the result on first success", async () => {
    const fn = vi.fn().mockResolvedValue("ok");
    await expect(withOrderRefRetry(fn)).resolves.toBe("ok");
    expect(fn).toHaveBeenCalledTimes(1);
  });

  it("retries after a duplicate order number and succeeds", async () => {
    const fn = vi.fn().mockRejectedValueOnce(uniqueViolation(["ref"])).mockResolvedValue("ok");
    const onRetry = vi.fn();
    await expect(withOrderRefRetry(fn, { onRetry })).resolves.toBe("ok");
    expect(fn).toHaveBeenCalledTimes(2);
    expect(onRetry).toHaveBeenCalledWith(1);
  });

  it("gives up after the maximum attempts with a dedicated error", async () => {
    const fn = vi.fn().mockRejectedValue(uniqueViolation(["ref"]));
    const err = await withOrderRefRetry(fn, { attempts: 3 }).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(OrderRefExhaustedError);
    expect((err as Error).message).toBe(ORDER_REF_EXHAUSTED_MESSAGE);
    expect(fn).toHaveBeenCalledTimes(3);
  });

  it("does not retry other errors and rethrows them unchanged", async () => {
    const business = new Error("Stock insuffisant pour X.");
    const fn = vi.fn().mockRejectedValue(business);
    await expect(withOrderRefRetry(fn)).rejects.toBe(business);
    expect(fn).toHaveBeenCalledTimes(1);
  });
});
