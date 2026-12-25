import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { isBattleDetailIncomplete as browserBattle, isCoopDetailIncomplete as browserCoop } from "../js/sync-utils.js";
import { isBattleDetailIncomplete as workerBattle, isCoopDetailIncomplete as workerCoop } from "../src/sync-utils.js";

test("browser and Worker share the same history completeness rules", () => {
  assert.equal(browserBattle, workerBattle);
  assert.equal(browserCoop, workerCoop);
});

test("the app uses the collection helper for multi-element queries", async () => {
  const app = await readFile(new URL("../js/app.js", import.meta.url), "utf8");
  assert.match(app, /\$\$\('\.tab-button'\)\.forEach\(/);
  assert.doesNotMatch(app, /(?<!\$)\$\([^;\n]*?\)\.(?:forEach|map|filter|reduce)\s*\(/);
});
