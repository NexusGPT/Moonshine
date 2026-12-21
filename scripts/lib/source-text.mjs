/* For the tests that still read screen code instead of importing it (the screens are not modules yet): finds a
   declaration or an assignment by its name in the syntax tree, so line breaks and spaces never matter. */
import ts from "typescript";

const parse = src => ts.createSourceFile("screen.js", src, ts.ScriptTarget.Latest, true, ts.ScriptKind.JS);

function walk(node, visit) {
  visit(node);
  ts.forEachChild(node, child => walk(child, visit));
}

/** Each `name = ...` declared with const, let or var in src, as a statement of its own: "const name = ...;". */
export function declarationsOf(src, name) {
  const out = [];
  walk(parse(src), n => {
    if (ts.isVariableDeclaration(n) && ts.isIdentifier(n.name) && n.name.text === name)
      out.push(`const ${n.getText()};`);
  });
  return out;
}

/** Each statement that assigns `target` (written as in the code, e.g. "X.keepFound"), whole. */
export function assignmentsOf(src, target) {
  const out = [];
  walk(parse(src), n => {
    if (ts.isExpressionStatement(n) && ts.isBinaryExpression(n.expression) && n.expression.left.getText() === target)
      out.push(n.getText());
  });
  return out;
}

/** Each declaration of `name` whose statement comes right after `before`, statement by statement, in its block. */
export function declarationsAfter(src, name, before) {
  const out = [];
  walk(parse(src), n => {
    if (!ts.isVariableDeclaration(n) || !ts.isIdentifier(n.name) || n.name.text !== name) return;
    const statement = n.parent.parent;
    const list = statement.parent && statement.parent.statements;
    if (!list) return;
    const at = list.indexOf(statement);
    const prior = list.slice(Math.max(0, at - before.length), at).map(p => p.getText());
    if (at >= before.length && prior.every((t, i) => t === before[i])) out.push(n.getText());
  });
  return out;
}

/** Each declaration of `name` under the nearest `if` whose condition holds `condition`. */
export function declarationsUnder(src, name, condition) {
  const out = [];
  walk(parse(src), n => {
    if (!ts.isVariableDeclaration(n) || !ts.isIdentifier(n.name) || n.name.text !== name) return;
    let p = n.parent;
    while (p && !ts.isIfStatement(p)) p = p.parent;
    if (p && p.expression.getText().includes(condition)) out.push(n.getText());
  });
  return out;
}

/** Code text on one line: every run of spaces and line breaks one space, none just inside brackets. */
export const flat = code =>
  code
    .replace(/\s+/g, " ")
    .replace(/([([{]) /g, "$1")
    .replace(/ ([)\]}])/g, "$1");
