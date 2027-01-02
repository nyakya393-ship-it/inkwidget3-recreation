import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

test("v1.3 detail pages use visual cards and data-backed charts", async () => {
 const ui=await readFile(new URL("../js/features.js",import.meta.url),"utf8");
 const css=await readFile(new URL("../css/features.css",import.meta.url),"utf8");
 for(const helper of ["featureMetricCards","featureDonutMarkup","featureBarMarkup","featureXRuleMarkup","featureJourneyTitle","featureOutfitControlCard"])assert.match(ui,new RegExp("function "+helper));
 assert.match(ui,/const featureTruncateOneDecimal = value =>/);
 assert.match(ui,/featurePercentText\(item\.progressRate\)/);
 assert.match(css,/\.iw-feature-rule-grid/);
 assert.match(css,/\.iw-feature-control-card/);
 assert.match(css,/\.iw-feature-bar-row/);
});

test("event ranking detail uses Solo, Pair and Team tabs and removes summary metrics and power chart", async () => {
 const ui=await readFile(new URL("../js/features.js",import.meta.url),"utf8");
 const start=ui.indexOf('if(feature==="eventRanking"){',ui.indexOf("function featureDetail"));
 const end=ui.indexOf('if(feature==="heroRecord")',start);
 const detail=ui.slice(start,end);
 assert.match(detail,/data-feature-action="event-ranking-tab"/);
 assert.match(detail,/\["SOLO","ソロ"\]/);
 assert.match(detail,/\["PAIR","ペア"\]/);
 assert.match(detail,/\["TEAM","チーム"\]/);
 assert.doesNotMatch(detail,/チーム数|順位データ|イベントパワー（チーム順位）|featureBarMarkup/);
 assert.doesNotMatch(detail,/X POWER|Xパワー/);
 assert.match(detail,/activeTeams/);
});

test("X ranking retrieves all five 100-player pages and merges first-page records", async () => {
 const source=await readFile(new URL("../src/splatnet.js",import.meta.url),"utf8");
 const ui=await readFile(new URL("../js/features.js",import.meta.url),"utf8");
 assert.match(source,/while\(pages<5\)/);
 assert.match(source,/count:100,first:100,id:String\(season\.id\)/);
 assert.match(source,/if\(String\(season\.id\)===String\(currentSeason\.id\)\)/);
 assert.match(ui,/Number\(a\.rank\|\|Infinity\)-Number\(b\.rank\|\|Infinity\)/);
});

test("player summary places current and best X records before match trophy history", async () => {
 const ui=await readFile(new URL("../js/features.js",import.meta.url),"utf8");
 const start=ui.indexOf('if(feature==="playerRecords"){',ui.indexOf("function featureDetail"));
 const end=ui.indexOf('if(feature==="challengeJourney")',start);
 const detail=ui.slice(start,end);
 assert.ok(detail.indexOf("現在のXマッチ")<detail.indexOf("Xマッチ 最高記録"));
 assert.ok(detail.indexOf("Xマッチ 最高記録")<detail.indexOf("マッチの記録"));
});

test("player summary renders max records, match history, frequently used weapons and badges without tabs", async () => {
 const ui=await readFile(new URL("../js/features.js",import.meta.url),"utf8");
 const css=await readFile(new URL("../css/features.css",import.meta.url),"utf8");
 for(const cls of ["iw-player-summary-section-title","iw-player-summary-xrecords","iw-player-summary-trophies","iw-player-summary-frequent","iw-feature-badge-grid"])assert.ok(ui.includes(cls),cls);
 assert.match(css,/\.iw-player-summary-xrecords/);
 assert.match(css,/\.iw-player-summary-trophies/);
 assert.match(css,/\.iw-player-summary-frequent/);
 assert.doesNotMatch(ui,/data-feature-action="player-tab"/);
});

test("event ranking tabs update the selected ranking category", async () => {
 const ui=await readFile(new URL("../js/features.js",import.meta.url),"utf8");
 assert.match(ui,/if\(action==="event-ranking-tab"\)/);
 assert.match(ui,/selectedEventRankingTab=button\.dataset\.eventRankingTab/);
});

test("X ranking rows omit nameplate art and align player identity on two lines", async () => {
 const ui=await readFile(new URL("../js/features.js",import.meta.url),"utf8");
 const css=await readFile(new URL("../css/features.css",import.meta.url),"utf8");
 const start=ui.indexOf("function featureXRankingRow("),end=ui.indexOf("function featureEventRankingRow(",start);
 const row=ui.slice(start,end);
 assert.doesNotMatch(row,/iw-feature-xrank-plate|nameplate/);
 assert.match(row,/iw-feature-xrank-player/);
 assert.match(row,/item\.byname/);
 assert.match(css,/\.iw-feature-xrank-row\{grid-template-columns:40px minmax\(0,1fr\) 42px 78px 16px/);
});

test("X ranking sort is deterministic by season, rule, numeric rank and power", async () => {
 const ui=await readFile(new URL("../js/features.js",import.meta.url),"utf8");
 assert.match(ui,/seasonB\.localeCompare\(seasonA,"ja",\{numeric:true/);
 assert.match(ui,/const rules=\["ar","gl","lf","cl"\]/);
 assert.match(ui,/const rankA=Number\(a\.rank\),rankB=Number\(b\.rank\)/);
 assert.match(ui,/const power=\(Number\(b\.xPower\)\|\|0\)-\(Number\(a\.xPower\)\|\|0\)/);
});

test("event ranking groups start collapsed and unavailable stages/ranking types are omitted", async () => {
 const ui=await readFile(new URL("../js/features.js",import.meta.url),"utf8");
 assert.match(ui,/eventRankingGroupOpen\[seasonGroupKey\]===true/);
 assert.match(ui,/eventRankingGroupOpen\[eventKey\]===true/);
 assert.match(ui,/filter\(stage=>stage\?\.name&&stage\?\.image\?\.url\)/);
 assert.match(ui,/availableKinds=rankingTabs\.filter/);
 assert.doesNotMatch(ui,/iw-feature-ranking-nameplate/);
});
