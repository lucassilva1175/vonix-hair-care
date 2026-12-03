import { readFileSync } from "node:fs";
import * as ts from "typescript";
import { describe, expect, it } from "vitest";

const source = readFileSync("src/start.ts", "utf8");
const ast = ts.createSourceFile("src/start.ts", source, ts.ScriptTarget.Latest, true);

function nodesMatching<T extends ts.Node>(guard: (node: ts.Node) => node is T): T[] {
  const found: T[] = [];
  function visit(node: ts.Node) {
    if (guard(node)) found.push(node);
    ts.forEachChild(node, visit);
  }
  visit(ast);
  return found;
}

/** O login global do Supabase derrubou as funções da loja em 03/12.
 * A proteção de erros privados do portal não depende de login nem altera a loja.
 */
describe("início do site", () => {
  it("não pendura o login do Supabase nas funções do servidor", () => {
    expect(source).not.toMatch(/integrations\/supabase/);
    expect(nodesMatching(ts.isIdentifier).map((node) => node.text)).not.toContain(
      "attachSupabaseAuth",
    );
  });

  it("registra exclusivamente a proteção de erros privados como middleware de função", () => {
    const middleware = nodesMatching(ts.isPropertyAssignment).filter(
      (node) => node.name.getText(ast).replace(/^["']|["']$/g, "") === "functionMiddleware",
    );
    expect(middleware).toHaveLength(1);
    const [entry] = middleware;
    if (!entry) throw new Error("missing middleware");
    const initializer = entry.initializer;
    expect(ts.isArrayLiteralExpression(initializer)).toBe(true);
    if (!ts.isArrayLiteralExpression(initializer)) throw new Error("unexpected middleware");
    expect(initializer.elements.map((node) => node.getText(ast))).toEqual(["affiliateFunctionErrors"]);
    const declarations = nodesMatching(ts.isVariableDeclaration).filter(
      (node) => node.name.getText(ast) === "affiliateFunctionErrors",
    );
    expect(declarations).toHaveLength(1);
    const [declaration] = declarations;
    if (!declaration) throw new Error("missing declaration");
    expect(declaration.initializer?.getText(ast).replace(/\s+/g, "")).toBe(
      'createMiddleware({type:"function"}).server(async({next,serverFnMeta})=>protectAffiliateFunctionResult(serverFnMeta?.filename,next),)',
    );
    const imports = nodesMatching(ts.isImportDeclaration).filter(
      (node) => ts.isStringLiteral(node.moduleSpecifier) &&
        node.moduleSpecifier.text === "./lib/affiliate-function-errors",
    );
    expect(imports).toHaveLength(1);
    const [importEntry] = imports;
    if (!importEntry) throw new Error("missing import");
    expect(importEntry.importClause?.getText(ast)).toBe("{ protectAffiliateFunctionResult }");
  });
});
