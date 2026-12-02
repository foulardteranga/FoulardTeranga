import { describe, expect, it } from "vitest";
import { pushRecent } from "./recentLogic";

describe("pushRecent", () => {
  it("ajoute en tête", () => {
    expect(pushRecent(["a", "b"], "c")).toEqual(["c", "a", "b"]);
  });
  it("remonte un produit déjà vu sans le dupliquer", () => {
    expect(pushRecent(["a", "b", "c"], "b")).toEqual(["b", "a", "c"]);
  });
  it("tronque à la taille maximale", () => {
    expect(pushRecent(["a", "b", "c"], "d", 3)).toEqual(["d", "a", "b"]);
  });
});
