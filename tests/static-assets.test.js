import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const read = (path) => readFileSync(resolve(root, path), "utf8");

test("browser-imported src modules are explicitly included in Cloudflare assets", () => {
  const ignoreRules = read(".assetsignore").split(/\r?\n/).map((line) => line.trim());
  const app = read("js/app.js");
  const imports = [...app.matchAll(/from\s+["'](\.\.?\/[^"']+)["']/g)]
    .map((match) => resolve(root, "js", match[1]))
    .filter((path) => path.split(sep).includes("src"))
    .map((path) => path.slice(root.length + 1).split(sep).join("/"));

  assert.ok(imports.length > 0, "expected browser imports from src/");
  for (const path of imports) {
    assert.ok(
      ignoreRules.includes("!" + path),
      path + " is imported by js/app.js but is not whitelisted in .assetsignore"
    );
    assert.doesNotThrow(() => readFileSync(resolve(root, path)), path + " must exist");
  }
});

test("Service Worker precaches every browser-imported src module", () => {
  const app = read("js/app.js");
  const sw = read("sw.js");
  const imports = [...app.matchAll(/from\s+["'](\.\.?\/[^"']+)["']/g)]
    .map((match) => resolve(root, "js", match[1]))
    .filter((path) => path.split(sep).includes("src"))
    .map((path) => "./" + path.slice(root.length + 1).split(sep).join("/"));

  for (const path of imports) {
    assert.ok(sw.includes(JSON.stringify(path)), path + " must be in the Service Worker shell cache");
  }
});
