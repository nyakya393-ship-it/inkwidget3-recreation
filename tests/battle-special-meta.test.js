import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

test("battle detail displays earned Bankara points and Festival contribution when available", async () => {
  const app = await readFile(new URL("../js/app.js", import.meta.url), "utf8");
  assert.match(app, /signedPoint\(r\.bankaraMatch\?\.earnedUdemaePoint\)/);
  assert.match(app, /バンカラパワー/);
  assert.match(app, /r\.festMatch\?\.contribution/);
  assert.match(app, /フェス貢献度/);
  assert.match(app, /specialMetaHtml/);
});

test("battle extra metadata keeps match duration and hides absent special values", async () => {
  const app = await readFile(new URL("../js/app.js", import.meta.url), "utf8");
  assert.match(app, /試合時間：/);
  assert.match(app, /bankaraPoint!==null/);
  assert.match(app, /contributionValue!==null/);
});
