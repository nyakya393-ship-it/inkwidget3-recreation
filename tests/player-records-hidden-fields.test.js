import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

test("player records retain nameplate badges and weapon history periods and categories", async () => {
  const source = await readFile(new URL("../src/splatnet.js", import.meta.url), "utf8");
  const ui = await readFile(new URL("../js/features.js", import.meta.url), "utf8");
  const css = await readFile(new URL("../css/features.css", import.meta.url), "utf8");
  assert.match(source, /player\.nameplate\?\.background\?\.image\?\.url/);
  assert.match(source, /player\.nameplate\?\.badges/);
  assert.match(source, /history\.isMonthly===true/);
  assert.match(source, /categoryUtilRatio:category\.utilRatio/);
  assert.match(ui, /装備中のバッジ/);
  assert.match(ui, /w\.isMonthly\?"月間":"シーズン"/);
  assert.match(ui, /カテゴリ使用率/);
  assert.match(css, /\.iw-feature-player-nameplate/);
});
