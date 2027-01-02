import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

test("v1.3 feature lists summarize records and search nested gear and history fields", async () => {
  const source = await readFile(new URL("../js/features.js", import.meta.url), "utf8");
  assert.match(source, /if\(feature==="playerRecords"\)\{const p=item\.playHistory/);
  assert.match(source, /if\(feature==="challengeJourney"\)detail=/);
  assert.match(source, /if\(feature==="salmonEvents"\)detail=/);
  assert.match(source, /item\.headGear\?\.image\?\.url/);
  assert.match(source, /item\.weaponHistory\|\|\[\]/);
  assert.match(source, /gear\?\.primaryGearPower\?\.name/);
  assert.match(source, /if\(feature==="salmonEvents"\)filtered\.sort/);
});
