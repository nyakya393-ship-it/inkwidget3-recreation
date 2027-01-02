import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

test("event match ranking displays the additional player and event fields selected by its query", async () => {
  const source = await readFile(new URL("../src/splatnet.js", import.meta.url), "utf8");
  const ui = await readFile(new URL("../js/features.js", import.meta.url), "utf8");
  assert.match(source, /nameId:player\.nameId\|\|""/);
  assert.match(source, /player\.nameplate\?\.background\?\.image\?\.url/);
  assert.match(source, /player\.nameplate\?\.badges/);
  assert.match(source, /player\.weapon\?\.subWeapon\?\.name/);
  assert.match(source, /player\.weapon\?\.specialWeapon\?\.name/);
  assert.match(source, /regulation:node\.leagueMatchSetting/);
  assert.match(ui, /iw-feature-ranking-badges/);
  assert.match(ui, /iw-feature-ranking-sub-special/);
});
