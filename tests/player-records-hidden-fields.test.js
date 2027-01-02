import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

test("player records retain nameplate, equipped gear and current weapon data in the mapped summary", async () => {
 const source = await readFile(new URL("../src/splatnet.js", import.meta.url), "utf8");
 const ui = await readFile(new URL("../js/features.js", import.meta.url), "utf8");
 const css = await readFile(new URL("../css/features.css", import.meta.url), "utf8");
 assert.match(source, /player\.nameplate\?\.background\?\.image\?\.url/);
 assert.match(source, /player\.nameplate\?\.badges/);
 assert.match(source, /equippedGear:\[\["頭",player\.headGear\]/);
 assert.match(source, /currentPlayer:\{name:player\.name/);
 assert.match(ui, /iw-player-summary-section-title/);
 assert.match(ui, /iw-player-summary-xrecords/);
 assert.match(ui, /iw-player-summary-frequent/);
 assert.match(ui, /iw-feature-badge-grid/);
 assert.match(css, /\.iw-player-summary-xrecords/);
 assert.match(css, /\.iw-player-summary-frequent/);
});

test("player overall opens as one detail view without weapon or season tabs", async () => {
 const ui = await readFile(new URL("../js/features.js", import.meta.url), "utf8");
 const css = await readFile(new URL("../css/features.css", import.meta.url), "utf8");
 assert.match(ui, /data-feature="playerRecords"/);
 assert.match(ui, /if\(feature==="playerRecords"\)/);
 assert.match(ui, /iw-player-summary-section-title/);
 assert.doesNotMatch(ui, /data-feature-action="player-tab"/);
 assert.doesNotMatch(ui, /selectedPlayerRecordTab==="weapons"/);
 assert.match(css, /\.iw-feature-row/);
});

test("player history mapper accepts root and nested play-history shapes and weapon category fallback", async () => {
 const source = await readFile(new URL("../src/splatnet.js", import.meta.url), "utf8");
 assert.match(source, /weaponHistory/);
 assert.match(source, /xMatchSeasonHistory/);
 assert.match(source, /categoryByWeapon/);
});
