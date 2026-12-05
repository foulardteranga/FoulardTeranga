import { describe, expect, it, vi, beforeEach } from "vitest";
import { logOrderError } from "./logOrderError";

/** Dernier objet JSON journalisé par logOrderError. */
function lastLogged(spy: ReturnType<typeof vi.spyOn>): Record<string, unknown> {
  const call = spy.mock.calls.at(-1) as [string, string];
  return JSON.parse(call[1]) as Record<string, unknown>;
}

describe("logOrderError — aucune donnée personnelle", () => {
  let spy: ReturnType<typeof vi.spyOn>;
  beforeEach(() => {
    spy = vi.spyOn(console, "error").mockImplementation(() => {});
  });

  it("ne recopie pas le message d'une erreur Prisma, qui peut contenir les arguments de la requête (fiche KYC)", () => {
    const prismaValidation = Object.assign(
      new Error('Invalid `tx.order.create()` invocation:\n{ data: { clientName: "Awa Diop", phone: "0102030405" } }'),
      { name: "PrismaClientValidationError" }
    );

    logOrderError("submitWebOrder", prismaValidation, { tenantId: "t1" });

    const raw = (spy.mock.calls.at(-1) as [string, string])[1];
    expect(raw).not.toContain("Awa Diop");
    expect(raw).not.toContain("0102030405");
    expect(lastLogged(spy)).toMatchObject({ tenantId: "t1", error: "PrismaClientValidationError" });
  });

  it("garde le code d'une erreur Prisma connue, sans son message", () => {
    const known = Object.assign(new Error("Unique constraint failed on the fields: (`ref`)"), {
      name: "PrismaClientKnownRequestError",
      code: "P2002",
    });

    logOrderError("encaisserVente", known);

    const logged = lastLogged(spy);
    expect(logged).toMatchObject({ error: "PrismaClientKnownRequestError", code: "P2002" });
    expect(logged.message).toBeUndefined();
  });

  it("garde le message (tronqué) d'une erreur applicative", () => {
    logOrderError("createCustomOrder", new Error("Numéro de commande impossible à attribuer."));
    expect(lastLogged(spy)).toMatchObject({ error: "Error", message: "Numéro de commande impossible à attribuer." });

    logOrderError("createCustomOrder", new Error("x".repeat(500)));
    expect((lastLogged(spy).message as string).length).toBe(200);
  });

  it("ne journalise pas le contenu d'une valeur levée qui n'est pas une Error", () => {
    logOrderError("submitWebOrder", { clientName: "Awa Diop" });
    const raw = (spy.mock.calls.at(-1) as [string, string])[1];
    expect(raw).not.toContain("Awa Diop");
    expect(lastLogged(spy)).toMatchObject({ error: "object" });
  });
});
