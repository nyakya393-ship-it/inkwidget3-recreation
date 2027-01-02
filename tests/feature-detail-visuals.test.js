import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

test("v1.3 detail pages render data-backed metric cards and donut charts", async () => {
  const source = await readFile(new URL("../js/features.js", import.meta.url), "utf8");
  const styles = await readFile(new URL("../css/features.css", import.meta.url), "utf8");
  assert.match(source, /function featureMetricCards\(items\)/);
  assert.match(source, /function featureDonutMarkup\(title,segments\)/);
  assert.match(source, /featureDonutMarkup\("チャレンジ対応状況"/);
  assert.match(source, /featureDonutMarkup\("獲得トロフィーの割合"/);
  assert.match(source, /<small>X POWER<\/small>/);\n  assert.match(source, /iw-feature-xrank-hero/);
  assert.match(styles, /\.iw-feature-metrics/);
  assert.match(styles, /\.iw-feature-donut/);
});
