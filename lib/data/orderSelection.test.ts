import { describe, it, expect } from "vitest";
import { filterOrders, initialFilterKey, pickSelectedOrder, ORDER_FILTERS } from "@/lib/data/orderSelection";
import type { OrderStatus } from "@/lib/data/types";

const o = (id: string, status: OrderStatus) => ({ id, status });
const orders = [o("#TER-3", "confirmee"), o("#TER-2", "nouvelle"), o("#TER-1", "archivee")];

describe("filterOrders", () => {
  it("keeps only the orders of the filter's status", () => {
    expect(filterOrders(orders, "toValidate").map((x) => x.id)).toEqual(["#TER-2"]);
  });

  it("'all' shows every order except archived ones", () => {
    expect(filterOrders(orders, "all").map((x) => x.id)).toEqual(["#TER-3", "#TER-2"]);
  });
});

describe("pickSelectedOrder", () => {
  it("returns the selected order when it is in the visible list", () => {
    expect(pickSelectedOrder(orders, "#TER-2")?.id).toBe("#TER-2");
  });

  it("falls back to the first visible order", () => {
    expect(pickSelectedOrder(filterOrders(orders, "confirmee"), null)?.id).toBe("#TER-3");
  });

  it("never returns an order outside the visible list", () => {
    const visible = filterOrders(orders, "toValidate");
    expect(pickSelectedOrder(visible, "#TER-3")?.id).toBe("#TER-2");
  });

  it("returns nothing when the filter is empty", () => {
    expect(pickSelectedOrder(filterOrders(orders, "livree"), "#TER-3")).toBeUndefined();
  });
});

describe("initialFilterKey", () => {
  it("defaults to 'À valider'", () => {
    expect(initialFilterKey(orders, undefined)).toBe("toValidate");
  });

  it("opens on the filter that contains a deep-linked order", () => {
    expect(initialFilterKey(orders, "#TER-3")).toBe("confirmee");
    expect(initialFilterKey(orders, "#TER-1")).toBe("archivees");
  });

  it("defaults to 'À valider' for an unknown order", () => {
    expect(initialFilterKey(orders, "#TER-404")).toBe("toValidate");
  });

  it("maps every order status to a filter", () => {
    const statuses: OrderStatus[] = ["nouvelle", "confirmee", "preparation", "livree", "refusee", "archivee"];
    for (const s of statuses) {
      expect(ORDER_FILTERS.some(([, , st]) => st === s)).toBe(true);
    }
  });
});
