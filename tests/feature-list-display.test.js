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

test("player records open directly as their single detailed summary", async () => {
 const ui=await readFile(new URL("../js/features.js",import.meta.url),"utf8");
 assert.match(ui,/const selected=feature==="playerRecords"\?\(rows\[0\]\|\|null\)/);
 assert.match(ui,/activeFeature!=="playerRecords"/);
});
test("event ranking list groups records into collapsible season and event-type sections", async () => {
 const ui=await readFile(new URL("../js/features.js",import.meta.url),"utf8");
 const css=await readFile(new URL("../css/features.css",import.meta.url),"utf8");
 assert.match(ui,/toggle-event-group/);
 assert.match(ui,/iw-feature-event-season-toggle/);
 assert.match(ui,/iw-feature-event-group-toggle/);
 assert.match(ui,/eventRankingGroupOpen\[eventKey\]!==false/);
 assert.doesNotMatch(ui,/toggle-event-filters|data-feature-filter="eventType"/);
 assert.match(css,/\.iw-feature-event-season-toggle/);
 assert.match(css,/\.iw-feature-event-group-toggle/);
});
test("saved outfit brand appears below its own gear image", async () => {
 const ui=await readFile(new URL("../js/features.js",import.meta.url),"utf8");
 assert.match(ui,/iw-feature-outfit-gear-name/);
 assert.match(ui,/class="iw-feature-outfit-brand"/);
});
