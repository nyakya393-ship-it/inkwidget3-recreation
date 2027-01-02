import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

test("X ranking and event ranking emphasize podium positions", async () => {
  const ui = await readFile(new URL("../js/features.js", import.meta.url), "utf8");
  const css = await readFile(new URL("../css/features.css", import.meta.url), "utf8");
  assert.match(ui, /iw-feature-xrank-hero/);
  assert.match(ui, /rankClass=rank===1\?"gold"/);
  assert.match(ui, /iw-feature-team-rank--podium/);
  assert.match(css, /\.iw-feature-xrank-hero\.gold/);
  assert.match(css, /\.iw-feature-team-rank--podium\.rank-1/);
});
