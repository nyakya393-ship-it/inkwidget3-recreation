import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

test("v1.3 detail pages use visual cards and data-backed charts", async () => {
  const ui = await readFile(new URL("../js/features.js", import.meta.url), "utf8");
  const css = await readFile(new URL("../css/features.css", import.meta.url), "utf8");
  assert.match(ui, /function featureMetricCards/);
  assert.match(ui, /function featureDonutMarkup/);
  assert.match(ui, /function featureBarMarkup/);
  assert.match(ui, /function featureXRuleMarkup/);
  assert.match(ui, /バンカラマッチ（オープン）/);
  assert.match(ui, /if\(!\["playerRecords","savedOutfits","eventRanking"\]\.includes\(feature\)\)/);
  assert.match(ui, /function featureJourneyTitle/);
  assert.match(ui, /replace\(\/\^\\s\*#\{1,6\}\\s\*\//);
  assert.match(ui, /チームランキングのパワー/);
  assert.match(ui, /featureOutfitControlCard\(mode,option\)/);
  assert.match(css, /\.iw-feature-rule-grid/);
  assert.match(css, /\.iw-feature-control-card/);
  assert.match(css, /\.iw-feature-bar-row/);
});
