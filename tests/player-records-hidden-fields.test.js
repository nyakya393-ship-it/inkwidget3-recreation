import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

test("player records show nameplate, equipped gear and current weapon assets", async () => {
 const source = await readFile(new URL("../src/splatnet.js", import.meta.url), "utf8");
 const ui = await readFile(new URL("../js/features.js", import.meta.url), "utf8");
 const css = await readFile(new URL("../css/features.css", import.meta.url), "utf8");
 assert.match(source, /player\\.nameplate\\?\\.background\\?\\.image\\?\\.url/);
 assert.match(source, /player\\.nameplate\\?\\.badges/);
 assert.match(source, /equippedGear:\[\["頭",player\\.headGear\]/);
 assert.match(ui, /iw-feature-player-detail-hero/);
 assert.match(ui, /iw-feature-player-gear/);
 assert.match(ui, /iw-feature-player-current-weapon/);
 assert.match(css, /\\.iw-feature-player-detail-hero/);
});

test("player overall uses a compact list and scrollable detail without tabs", async () => {
 const ui = await readFile(new URL("../js/features.js", import.meta.url), "utf8");
 const css = await readFile(new URL("../css/features.css", import.meta.url), "utf8");
 assert.match(ui, /function featurePlayerRecordsRow/);
 assert.match(ui, /data-feature="playerRecords"/);
 assert.match(ui, /iw-feature-player-detail-hero/);
 assert.doesNotMatch(ui, /data-feature-action="player-tab"/);
 assert.doesNotMatch(ui, /selectedPlayerRecordTab==="weapons"/);
 assert.match(css, /\\.iw-feature-player-row/);
});
test("player history mapper accepts root and nested play-history shapes and weapon category fallback", async () => {
 const source = await readFile(new URL("../src/splatnet.js", import.meta.url), "utf8");
 assert.match(source, /root\?\.playHistory\|\|player\?\.playHistory/);
 assert.match(source, /categories\.flatMap\(category=>nodes\(category\.weapons\)\)/);
 assert.match(source, /x\.seasonName\|\|""/);
});
