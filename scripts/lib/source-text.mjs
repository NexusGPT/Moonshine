/* Code read as a syntax tree, so line breaks, spaces, comments and strings never matter. For the tests that still read
   screen code instead of importing it (the screens are not modules yet): a declaration or an assignment by its name.
   For scripts/check-code-rules.mjs: the type casts and the places of `any`. */
import ts from "typescript";

const parse = (/** @type {string} */ src) =>
  ts.createSourceFile("screen.js", src, ts.ScriptTarget.Latest, true, ts.ScriptKind.JS);

/**
 * @param {ts.Node} node
 * @param {(node: ts.Node) => void} visit
 */
function walk(node, visit) {
  visit(node);
  ts.forEachChild(node, child => walk(child, visit));
}

/** Each `name = ...` declared with const, let or var in src, as a statement of its own: "const name = ...;". */
export function declarationsOf(/** @type {string} */ src, /** @type {string} */ name) {
  /** @type {string[]} */
  const out = [];
  walk(parse(src), n => {
    if (ts.isVariableDeclaration(n) && ts.isIdentifier(n.name) && n.name.text === name)
      out.push(`const ${n.getText()};`);
  });
  return out;
}

/** Each statement that assigns `target` (written as in the code, e.g. "X.keepFound"), whole. */
export function assignmentsOf(/** @type {string} */ src, /** @type {string} */ target) {
  /** @type {string[]} */
  const out = [];
  walk(parse(src), n => {
    if (ts.isExpressionStatement(n) && ts.isBinaryExpression(n.expression) && n.expression.left.getText() === target)
      out.push(n.getText());
  });
  return out;
}

/** Each declaration of `name` whose statement comes right after `before`, statement by statement, in its block. */
export function declarationsAfter(
  /** @type {string} */ src,
  /** @type {string} */ name,
  /** @type {string[]} */ before
) {
  /** @type {string[]} */
  const out = [];
  walk(parse(src), n => {
    if (!ts.isVariableDeclaration(n) || !ts.isIdentifier(n.name) || n.name.text !== name) return;
    const statement = n.parent.parent;
    const holder = statement.parent;
    if (
      !(ts.isBlock(holder) || ts.isSourceFile(holder) || ts.isModuleBlock(holder) || ts.isCaseOrDefaultClause(holder))
    )
      return;
    const list = holder.statements;
    const at = list.indexOf(statement);
    const prior = list.slice(Math.max(0, at - before.length), at).map(p => p.getText());
    if (at >= before.length && prior.every((t, i) => t === before[i])) out.push(n.getText());
  });
  return out;
}

/** Each declaration of `name` under the nearest `if` whose condition holds `condition`. */
export function declarationsUnder(
  /** @type {string} */ src,
  /** @type {string} */ name,
  /** @type {string} */ condition
) {
  /** @type {string[]} */
  const out = [];
  walk(parse(src), n => {
    if (!ts.isVariableDeclaration(n) || !ts.isIdentifier(n.name) || n.name.text !== name) return;
    /** @type {ts.Node | undefined} */
    let p = n.parent;
    while (p && !ts.isIfStatement(p)) p = p.parent;
    if (p && p.expression.getText().includes(condition)) out.push(n.getText());
  });
  return out;
}

/** Code text on one line: every run of spaces and line breaks one space, none just inside brackets. */
export const flat = (/** @type {string} */ code) =>
  code
    .replace(/\s+/g, " ")
    .replace(/([([{]) /g, "$1")
    .replace(/ ([)\]}])/g, "$1");

/** The JSDoc comments written on this node itself. @param {ts.Node} n */
const docsOn = n =>
  ts
    .getJSDocCommentsAndTags(n)
    .filter(ts.isJSDoc)
    .filter(d => d.parent === n);

/**
 * The type casts of a file, and the start of each `any` (or JSDoc `*`) that stands as a type.
 * A const cast (`as const`, or its JSDoc form) only narrows a literal, so it is no cast here.
 * @param {string} src
 * @param {string} file its name, whose ending says TypeScript or JavaScript
 */
export function typeEscapesOf(src, file) {
  let casts = 0;
  /** @type {number[]} */
  const anys = [];
  /** @param {ts.Node} n */
  const visit = n => {
    if (n.kind === ts.SyntaxKind.AnyKeyword || n.kind === ts.SyntaxKind.JSDocAllType) anys.push(n.getStart());
    if (ts.isAssertionExpression(n) && !ts.isConstTypeReference(n.type)) casts += 1;
    for (const doc of docsOn(n)) {
      if (ts.isParenthesizedExpression(n))
        casts += (doc.tags ?? []).filter(
          t => ts.isJSDocTypeTag(t) && !ts.isConstTypeReference(t.typeExpression.type)
        ).length;
      visit(doc);
    }
    ts.forEachChild(n, visit);
  };
  visit(ts.createSourceFile(file, src, ts.ScriptTarget.Latest, true));
  return { casts, anys };
}

/** The lines of a file that hold code: comments and blank lines left out.
    @param {string} src @param {string} file its name, whose ending says TypeScript or JavaScript */
export function codeLinesOf(src, file) {
  const s = ts.createSourceFile(file, src, ts.ScriptTarget.Latest, true);
  const lines = new Set();
  /** @param {import("typescript").Node} n */
  const walk = n => {
    if (n.kind >= ts.SyntaxKind.FirstJSDocNode && n.kind <= ts.SyntaxKind.LastJSDocNode) return;
    if (ts.isTypeNode(n) || ts.isTypeAliasDeclaration(n) || ts.isInterfaceDeclaration(n)) return;
    if (ts.isImportDeclaration(n) && n.importClause?.isTypeOnly) return;
    const parts = n.getChildren(s);
    if (parts.length) return parts.forEach(walk);
    if (n.getEnd() === n.getStart(s)) return;
    const last = s.getLineAndCharacterOfPosition(n.getEnd()).line;
    for (let l = s.getLineAndCharacterOfPosition(n.getStart(s)).line; l <= last; l++) lines.add(l);
  };
  walk(s);
  return lines.size;
}
