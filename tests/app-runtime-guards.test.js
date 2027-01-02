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

test("history weapon and special filters only include the current user's equipment", async () => {
  const app = await readFile(new URL("../js/app.js", import.meta.url), "utf8");
  assert.match(app, /function battleWeaponNames\(r\)\{\s*const name=battleWeaponInfo\(r\)\.name;\s*return name\?\[name\]:\[\];\s*\}/);
  assert.match(app, /const own=players\.find\(player=>player\?\.isMyself===true/);
  assert.match(app, /const special=own\?\.special\?\?own\?\.specialWeapon\?\?own\?\.assignedSpecial/);
  assert.match(app, /if\(key==='weapon'\)values=battleWeaponNames\(r\)/);
  assert.match(app, /if\(dimension==='weapon'\)return battleWeaponNames\(row\)\.map\(String\)/);
  assert.match(app, /if\(dimension==='special'\)return salmonSpecials\(row\)\.map\(String\)/);
  assert.match(app, /if\(mode==='battle'\|\|mode==='salmon'\)ensureFilterHistory\(mode\)/);
  assert.match(app, /if\(\(mode==='battle'&&key==='weapon'\)\|\|\(mode==='salmon'&&key==='special'\)\)ensureFilterDetails\(mode\)/);
  assert.doesNotMatch(app, /if\(hasActiveFilter&&!fullHistory\[k\]\)ensureFullHistory\(k\)/);
  assert.match(app, /if\(kind==='battle'\)data\.battleDetails=\{\.\.\.data\.battleDetails,\.\.\.details\};else data\.coopDetails=\{\.\.\.data\.coopDetails,\.\.\.details\};/);
});

test("standalone other-feature detail screens use the app theme tokens", async () => {
  const css = await readFile(new URL("../css/features.css", import.meta.url), "utf8");
  assert.match(css, /\.iw-feature-home,\.iw-feature-page,\.iw-feature-detail,\.iw-feature-settings\{/);
  assert.match(css, /\.iw-feature-detail-row>span/);
  const base = await readFile(new URL("../css/base.css", import.meta.url), "utf8");
  assert.match(base, /body\.dark #main-content \.iw-feature-detail/);
});


test("feature percentage ratios are displayed as 0–100 percentages", async () => {
  const features = await readFile(new URL("../js/features.js", import.meta.url), "utf8");
  assert.match(features, /const featurePercent = value =>[\s\S]*number >= 0 && number <= 1 \? number \* 100 : number/);
  assert.match(features, /const featurePercentText = value =>[\s\S]*percent\.toFixed\(1\)/);
  assert.match(features, /map\(value=>featurePercent\(value\)\)/);
  assert.match(features, /featurePercentText\(team\.result\.voteRatio\)/);
  assert.match(features, /featurePercentText\(item\.progressRate\)/);
  assert.match(features, /featurePercent\(record\.progressRate\)/);
});


test("feature views archive catalog snapshots and render ability icons", async () => {
  const features = await readFile(new URL("../js/features.js", import.meta.url), "utf8");
  assert.match(features, /isArchived:String\(item\.id\)!==currentId/);
  assert.match(features, /featurePercentText\(record\.progressRate\)/);
  assert.match(features, /featurePercentText\(item\.progressRate\)/);
  assert.match(features, /gearPowerMarkup\(item\)/);
  assert.match(features, /wikiWeaponImage\(subName,"sub"\)/);
  assert.match(features, /rewardImage/);
  const css = await readFile(new URL("../css/features.css", import.meta.url), "utf8");
  assert.match(css, /\.iw-feature-row--hero>img\{width:112px;height:88px;object-fit:cover/);
  assert.match(css, /\.iw-feature-ability--main\{width:32px;height:32px/);
});


test("feature presentation uses the requested hero, fest, stage and toolbar formatting", async () => {
  const features = await readFile(new URL("../js/features.js", import.meta.url), "utf8");
  assert.match(features, /featureTruncateOneDecimal\(item\.playerResult\?\.maxFestPower\)/);
  assert.match(features, /\["winRateTw","ナワバリバトル"\],\["winRateAr","ガチエリア"\],\["winRateGl","ガチホコバトル"\],\["winRateLf","ガチヤグラ"\],\["winRateCl","ガチアサリ"\]/);
  assert.doesNotMatch(features, /ルール別勝率（APIの取得順）/);
  const css = await readFile(new URL("../css/features.css", import.meta.url), "utf8");
  assert.match(css, /\.iw-feature-row--hero>img\{width:112px;height:88px;object-fit:cover/);
  assert.match(css, /\.iw-feature-toolbar>\.secondary-button,\.iw-feature-toolbar>\.wide-button\{box-sizing:border-box;min-height:44px;height:44px/);
});


test("Splatoon Wiki main-weapon ID order is used in analysis, battle filters, and weapon-record name sorting", async () => {
  const app = await readFile(new URL("../js/app.js", import.meta.url), "utf8");
  const features = await readFile(new URL("../js/features.js", import.meta.url), "utf8");
  const splatnet = await readFile(new URL("../src/splatnet.js", import.meta.url), "utf8");
  assert.match(app, /function weaponWikiOrderId\(value\)/);
  assert.match(app, /ids\.set\(info\.name,info\.weaponId\)/);
  assert.match(app, /if\(dimension==='weapon'\)[\s\S]*const weaponId=group=>/);
  assert.match(features, /const wikiId=item=>[\s\S]*item\.weaponId\?\?item\.weapon_id/);
  assert.match(splatnet, /weaponId:p\.weapon\.weaponId\?\?null/);
});
