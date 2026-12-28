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

test("battle and Salmon Run history rows map their stored detail payload before rendering", async () => {
  const app = await readFile(new URL("../js/app.js", import.meta.url), "utf8");
  assert.match(app, /function recordRow\(r,k\)\{\s*if\(k==='battle'\|\|k==='salmon'\)r=resolveStoredDetail\(k,r\);/);
});

test("visible history rows load stored details even without an active filter", async () => {
  const app = await readFile(new URL("../js/app.js", import.meta.url), "utf8");
  assert.match(app, /const visibleRows=rows\.slice\(0,visibleLimit\);\s*ensureVisibleDetails\(k,visibleRows\);/);
});

test("initial and normal sync only request details for newly fetched records", async () => {
  const app = await readFile(new URL("../js/app.js", import.meta.url), "utf8");
  assert.match(app, /data\.jobs\.filter\(item=>needsCoopDetail\(item\)&&item\?\.id&&\(repairMode\|\|newJobIds\.has\(String\(item\.id\)\)\)\)/);
  assert.doesNotMatch(app, /data\.jobs\.filter\(item=>!initialMode&&needsCoopDetail/);
});

test("new-only sync compares against all locally stored history IDs, not just the visible page", async () => {
  const app = await readFile(new URL("../js/app.js", import.meta.url), "utf8");
  assert.match(app, /readAllAccountRecords\(db,ACCOUNT,'battle'\)/);
  assert.match(app, /readAllAccountRecords\(db,ACCOUNT,'salmon'\)/);
  assert.match(app, /!knownBattleIdsBeforeSync\.has\(String\(item\.id\)\)/);
  assert.match(app, /!knownJobIdsBeforeSync\.has\(String\(item\.id\)\)/);
});

test("initial and normal sync follow older battle and Salmon Run links until known records", async () => {
  const app = await readFile(new URL("../js/app.js", import.meta.url), "utf8");
  assert.equal((app.match(/for\(const linkedId of \[detail\?\.previousHistoryDetailId\]\)\{/g) || []).length, 2);
  assert.doesNotMatch(app, /for\(const linkedId of \[detail\?\.nextHistoryDetailId/);
  assert.equal((app.match(/if\(detail\?\.historyLinksAvailable!==true\)continue;/g) || []).length, 2);
  assert.doesNotMatch(app, /if\(!repairMode\|\|detail\?\.historyLinksAvailable!==true\)continue;/);
  assert.match(app, /if\(!id\|\|knownBattleIds\.has\(id\)\|\|queuedBattleIds\.has\(id\)\)continue;/);
  assert.match(app, /if\(!id\|\|knownCoopIds\.has\(id\)\|\|queuedCoopIds\.has\(id\)\)continue;/);
  assert.match(app, /new Set\(\[\.\.\.knownBattleIdsBeforeSync,\.\.\.data\.battles\.map/);
  assert.match(app, /new Set\(\[\.\.\.knownJobIdsBeforeSync,\.\.\.data\.jobs\.map/);
});
