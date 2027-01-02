import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

test("battle detail labels earned Udemae points accurately and shows Festival contribution", async () => {
  const app = await readFile(new URL("../js/app.js", import.meta.url), "utf8");
  assert.match(app, /signedPoint\(r\.bankaraMatch\?\.earnedUdemaePoint\)/);
  assert.match(app, /ウデマエポイント/);
  assert.doesNotMatch(app, /バンカラパワー<\/b><strong>'\+bankaraPoint/);
  assert.match(app, /r\.festMatch\?\.contribution/);
  assert.match(app, /フェス貢献度/);
  assert.match(app, /fmt\(Number\(contributionRaw\)\)\+'p'/);
});

test("battle extra metadata keeps duration and only displays available special values", async () => {
  const app = await readFile(new URL("../js/app.js", import.meta.url), "utf8");
  assert.match(app, /試合時間：/);
  assert.match(app, /bankaraPoint!==null/);
  assert.match(app, /contributionValue!==null/);
});
