import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

test("challenge rewards and both saved outfit control modes are displayed", async () => {
  const source = await readFile(new URL("../src/splatnet.js", import.meta.url), "utf8");
  const ui = await readFile(new URL("../js/features.js", import.meta.url), "utf8");
  assert.match(source, /reward:reward\?\{type:reward\.__typename/);
    assert.match(source, /reward\?\.downloadImages/);
    assert.match(source, /reward\?\.downloadIcons/);
  assert.match(ui, /c\.reward\.byname\|\|c\.reward\.name/);
  assert.match(ui, /\["携帯モード",item\.controlOptionHandheld\]/);
  assert.match(ui, /mode\+" ジャイロ感度"/);
  assert.match(ui, /mode\+" 上下反転"/);
});
