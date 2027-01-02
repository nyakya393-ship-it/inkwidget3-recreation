import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

test("challenge rewards and saved outfit controls use reusable mode cards", async () => {
  const source = await readFile(new URL("../src/splatnet.js", import.meta.url), "utf8");
  const ui = await readFile(new URL("../js/features.js", import.meta.url), "utf8");
  assert.match(source, /reward:reward\?\{type:reward\.__typename/);
  assert.match(source, /reward\?\.downloadImages/);
  assert.match(source, /reward\?\.downloadIcons/);
  assert.match(ui, /c\.reward\.byname\|\|c\.reward\.name/);
  assert.match(ui, /\["携帯モード",item\.controlOptionHandheld\]/);
  assert.match(ui, /function featureOutfitControlCard/);
  assert.match(ui, /featureOutfitControlCard\(mode,option\)/);
});
