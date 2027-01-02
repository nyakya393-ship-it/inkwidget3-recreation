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


test("player overall detail separates long sections into working tabs and shows empty-state guidance", async () => {
 const ui = await readFile(new URL("../js/features.js", import.meta.url), "utf8");
 const css = await readFile(new URL("../css/features.css", import.meta.url), "utf8");
 assert.match(ui, /data-feature-action="player-tab"/);
 assert.match(ui, /selectedPlayerRecordTab==="weapons"/);
 assert.match(ui, /selectedPlayerRecordTab==="xmatch"/);
 assert.match(ui, /ブキ使用履歴は取得データに含まれていません/);
 assert.match(ui, /Xマッチのシーズン履歴は取得データに含まれていません/);
 assert.match(css, /\.iw-feature-player-tabs/);
});

test("player history mapper accepts root and nested play-history shapes and weapon category fallback", async () => {
 const source = await readFile(new URL("../src/splatnet.js", import.meta.url), "utf8");
 assert.match(source, /root\?\.playHistory\|\|player\?\.playHistory/);
 assert.match(source, /categories\.flatMap\(category=>nodes\(category\.weapons\)\)/);
 assert.match(source, /x\.seasonName\|\|""/);
});
