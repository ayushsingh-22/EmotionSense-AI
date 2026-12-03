import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import postcss from "postcss";
import ts from "typescript";

const tokenSource = readFileSync(new URL("../styles/tokens.css", import.meta.url), "utf8");
const tokens = postcss.parse(tokenSource);
const themed = {};
tokens.walkRules(rule => {
  if (rule.selector === ":root" || rule.selector === ".dark") {
    const map = themed[rule.selector] = {};
    rule.walkDecls(/^--/, decl => { map[decl.prop.slice(2)] = decl.value; });
  }
});

function rgb(palette, token) {
  const value = palette[token];
  assert.ok(value, "Missing palette token " + token);
  const alias = /^var\(--([\w-]+)\)$/.exec(value);
  if (alias) return rgb(palette, alias[1]);
  assert.match(value, /^\d+ \d+ \d+$/);
  return value.split(" ").map(Number);
}

function luminance(channels) {
  return channels.map(c => c / 255).map(c => c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)
    .reduce((sum, c, i) => sum + c * [0.2126, 0.7152, 0.0722][i], 0);
}

const surfaces = [
  "background", "surface", "surface-bright", "surface-dim", "surface-container-lowest",
  "surface-container-low", "surface-container", "surface-container-high", "surface-container-highest",
];
const namedPairs = [
  ["foreground", "background"], ["card-foreground", "card"], ["popover-foreground", "popover"],
  ["muted-foreground", "muted"], ["destructive-foreground", "destructive"],
  ["primary-foreground", "primary"], ["secondary-foreground", "secondary"],
  ["on-primary", "primary"], ["on-primary-container", "primary-container"],
  ["on-secondary", "secondary"], ["on-secondary-container", "secondary-container"],
  ["secondary", "surface-container-lowest"],
  ["on-tertiary", "tertiary"], ["on-tertiary-container", "tertiary-container"],
  ["on-error", "error"], ["on-error-container", "error-container"],
  ["on-sunshine-container", "sunshine-container"], ["on-surface-variant", "surface-variant"],
  ["inverse-on-surface", "inverse-surface"], ["inverse-primary", "inverse-surface"],
];
const textPairs = [
  ...namedPairs,
  ...surfaces.flatMap(surface => ["on-surface", "on-surface-variant", "primary", "error"].map(text => [text, surface])),
];
const shapes = [
  ...surfaces.flatMap(surface => [["outline", surface], ["ring", surface]]),
  ["on-surface-variant", "surface-container-high"], ["on-primary", "primary"],
];

for (const [theme, palette] of [["light", themed[":root"]], ["dark", { ...themed[":root"], ...themed[".dark"] }]]) {
  test(theme + " foundation text and UI roles meet WCAG AA contrast", () => {
    const minimum = { body: Infinity, ui: Infinity };
    for (const [pairs, threshold, role] of [[textPairs, 4.5, "body"], [shapes, 3, "ui"]]) {
      for (const [foreground, background] of pairs) {
        const values = [rgb(palette, foreground), rgb(palette, background)].map(luminance).sort((a, b) => a - b);
        const ratio = (values[1] + 0.05) / (values[0] + 0.05);
        minimum[role] = Math.min(minimum[role], ratio);
        assert.ok(ratio >= threshold, foreground + " on " + background + " is " + ratio.toFixed(2) + ":1 (needs " + threshold + ":1)");
      }
    }
    console.log(theme + " " + textPairs.length + " body pairs min " + minimum.body.toFixed(2) +
      ":1, " + shapes.length + " UI pairs min " + minimum.ui.toFixed(2) + ":1");
  });
}

const decoration = /#(?:f4c95d|ff8a70)\b|rgba?\(\s*(?:244[\s,_]+201[\s,_]+93|255[\s,_]+138[\s,_]+112)\b|--(?:accent|peach-glow)\b/i;
const outline = /--outline(?:-variant)?\b|#(?:8a726c|a58b85|ddc0ba|57423d)\b/i;
const unsafeUtility = /(?:^|[\s:])(?:text|fill|stroke|caret|decoration|ring|outline|accent)-(?:accent|peach-glow|outline(?:-variant)?)(?=$|[\s/!:])/;
const outlineOutsideBorder = /(?:^|[\s:])(?:bg|from|via|to|shadow|divide)-(?:outline|outline-variant)(?=$|[\s/!:])/;
const paint = /^(?:color|fill|stroke|caret-color|text-decoration-color|stop-color|flood-color|-webkit-text-fill-color)$/;
const inlinePaint = /^(?:color|fill|stroke|caretColor|textDecorationColor|stopColor|floodColor|WebkitTextFillColor)$/;

function checkClasses(value, report) {
  if (unsafeUtility.test(value) || outlineOutsideBorder.test(value)) report(value);
  for (const utility of value.split(/\s+/)) {
    if (/(?:^|:)(?:text|fill|stroke|caret|decoration|accent|ring|outline)-\[/.test(utility) &&
      (decoration.test(utility) || outline.test(utility))) report(utility);
  }
  if (/(?:^|[\s:])bg-clip-text\b/.test(value) &&
    (/(?:^|[\s:])(?:bg|from|via|to)-(?:accent|peach-glow)\b/.test(value) || decoration.test(value))) report(value);
}

function files(dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap(entry =>
    entry.isDirectory() ? files(join(dir, entry.name)) : [join(dir, entry.name)]);
}

test("decorative colours stay off text and icons and outline is reserved for borders", () => {
  const base = new URL("../", import.meta.url);
  const locations = ["app", "components", "styles"].flatMap(dir => files(fileURLToPath(new URL(dir, base))));
  const failures = [];
  for (const location of locations) {
    const report = value => failures.push(location + " " + value.trim().slice(0, 120));
    if (location.endsWith(".css")) {
      const ast = postcss.parse(readFileSync(location, "utf8"));
      ast.walkAtRules("apply", rule => checkClasses(rule.params, report));
      ast.walkDecls(decl => {
        if (paint.test(decl.prop) && decoration.test(decl.value)) report(decl.toString());
        if (!decl.prop.startsWith("--") && !decl.prop.startsWith("border") && outline.test(decl.value)) report(decl.toString());
        if (decl.prop.startsWith("--") && /var\(/.test(decl.value) && decoration.test(decl.value)) report(decl.toString());
      });
    }
    if (!/\.[jt]sx?$/.test(location)) continue;
    const ast = ts.createSourceFile(location, readFileSync(location, "utf8"), ts.ScriptTarget.Latest, true);
    const inspect = node => {
      if (ts.isStringLiteralLike(node) || ts.isTemplateLiteralToken(node)) checkClasses(node.text, report);
      if (ts.isJsxAttribute(node) || ts.isPropertyAssignment(node)) {
        const key = node.name.getText(ast).replace(/^['"]|['"]$/g, "");
        const value = (ts.isJsxAttribute(node) ? node.initializer : node.initializer)?.getText(ast);
        if (value && ((inlinePaint.test(key) && decoration.test(value)) || (!key.startsWith("border") && outline.test(value)))) report(key + " " + value);
      }
      ts.forEachChild(node, inspect);
    };
    inspect(ast);
  }
  assert.deepEqual(failures, []);
});
