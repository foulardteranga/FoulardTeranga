import { describe, expect, it } from "vitest";
import { readFileSync, readdirSync, statSync } from "node:fs";
import path from "node:path";
import ts from "typescript";

const LIB_ROOT = path.resolve(__dirname, "..");

/** Fichiers Server Actions (`"use server"`) sous `lib/`, hors client Prisma généré. */
function listActionFiles(dir: string): string[] {
  const files: string[] = [];
  for (const entry of readdirSync(dir)) {
    if (entry === "generated") continue;
    const full = path.join(dir, entry);
    if (statSync(full).isDirectory()) files.push(...listActionFiles(full));
    else if (entry.endsWith(".ts") && !entry.endsWith(".test.ts")) {
      if (readFileSync(full, "utf8").trimStart().startsWith('"use server"')) files.push(full);
    }
  }
  return files;
}

function exportedFunctionBodies(filePath: string): { name: string; body: string }[] {
  const text = readFileSync(filePath, "utf8");
  const sf = ts.createSourceFile(filePath, text, ts.ScriptTarget.Latest, true, ts.ScriptKind.TS);
  const out: { name: string; body: string }[] = [];
  sf.forEachChild((node) => {
    if (ts.isFunctionDeclaration(node) && node.name && node.body) {
      if ((node.modifiers ?? []).some((m) => m.kind === ts.SyntaxKind.ExportKeyword)) {
        out.push({ name: node.name.text, body: node.body.getText(sf) });
      }
    }
  });
  return out;
}

/**
 * Toute Server Action qui crée une commande (`order.create(`) doit passer par
 * `withOrderRefRetry` : sinon un numéro #TER-NNNN déjà pris ferait échouer la
 * commande avec un message vague, sans nouvel essai ni trace.
 */
describe("order creation is protected against duplicate order numbers", () => {
  const creators = listActionFiles(LIB_ROOT).flatMap((file) =>
    exportedFunctionBodies(file)
      .filter((fn) => /\.order\.create\(/.test(fn.body))
      .map((fn) => ({ ...fn, file: path.relative(LIB_ROOT, file) }))
  );

  it("finds the known order creation points", () => {
    const names = creators.map((c) => c.name).sort();
    expect(names).toEqual(expect.arrayContaining(["createCustomOrder", "encaisserVente", "submitWebOrder"]));
  });

  it.each(creators.map((c) => [`${c.file} › ${c.name}`, c.body] as const))("%s uses withOrderRefRetry", (_label, body) => {
    expect(body).toContain("withOrderRefRetry(");
  });
});
