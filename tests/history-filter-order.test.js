import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

test("battle and Salmon Run filters render immediately while full history is loading", async () => {
  const app = await readFile(new URL("../js/app.js", import.meta.url), "utf8");
  const filterBar = app.slice(app.indexOf("function filterBar(kind){"), app.indexOf("function salmonJobModeAsset", app.indexOf("function filterBar(kind){")));
  assert.match(filterBar, /defs\.map\(\(\[key,label\]\)=>/);
  assert.doesNotMatch(filterBar, /filterPanelOpen&&filterHistoryLoading\[kind\]/);
  assert.match(filterBar, /filterHistoryLoading\[kind\].*追加読み込み中/s);
  assert.doesNotMatch(app, /if\(hasActiveFilter&&!filterHistory\[k\]&&filterHistoryLoading\[k\]\)\s*\{\s*return/);
});

test("filter candidate extraction is cached and uses sets instead of repeated linear includes", async () => {
  const app = await readFile(new URL("../js/app.js", import.meta.url), "utf8");
  assert.match(app, /const filterValuesCache=new WeakMap\(\)/);
  assert.match(app, /const values=\[\],seen=new Set\(\),ids=new Map\(\)/);
  assert.match(app, /filterDetailsRevision\+\+/);
});

test("filter details are loaded in one account-indexed read rather than serial batches", async () => {
  const app = await readFile(new URL("../js/app.js", import.meta.url), "utf8");
  const db = await readFile(new URL("../src/local-db.js", import.meta.url), "utf8");
  const loader = app.slice(app.indexOf("async function ensureFilterDetails(kind){"), app.indexOf("async function ensureVisibleDetails", app.indexOf("async function ensureFilterDetails(kind){")));
  assert.match(loader, /readAllAccountDetails\(db,ACCOUNT,kind\)/);
  assert.match(db, /export async function readAllAccountDetails/);
  assert.match(db, /index\("by_account"\)\.getAll/);
  assert.doesNotMatch(loader, /for\(let offset=0;offset<rows\.length;offset\+=100\)/);
});

test("analysis and weapon filter use numeric main-weapon IDs in Inkipedia order", async () => {
  const app = await readFile(new URL("../js/app.js", import.meta.url), "utf8");
  assert.match(app, /if\(ai!==undefined&&bi!==undefined&&ai!==bi\)return ai-bi/);
  assert.match(app, /if\(ai!==undefined\)return -1/);
  assert.match(app, /if\(bi!==undefined\)return 1/);
  assert.match(app, /weaponId:weaponWikiOrderId\(weapon\).*weaponWikiOrderId\(record\).*weaponWikiOrderId\(r\)/);
  const start = app.indexOf("function analysisGameOrderGroups");
  const end = app.indexOf("function buildAnalysisPage", start);
  const sort = app.slice(start, end);
  assert.match(sort, /dimension==='weapon'/);
  assert.match(sort, /return ai-bi/);
});
