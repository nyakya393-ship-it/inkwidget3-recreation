import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

test("X ranking details display equipped nameplate badges and weapon sub/special icons", async () => {
  const source = await readFile(new URL("../src/splatnet.js", import.meta.url), "utf8");
  const ui = await readFile(new URL("../js/features.js", import.meta.url), "utf8");
  assert.equal((source.match(/nameplate:\{background:\{image:\{url:holder\.nameplate/g)||[]).length, 2);
  assert.equal((source.match(/subWeapon:\{name:holder\.weapon\?\.subWeapon/g)||[]).length, 2);
  assert.equal((source.match(/specialWeapon:\{name:holder\.weapon\?\.specialWeapon/g)||[]).length, 2);
  assert.match(ui, /ネームプレートのバッジ/);
  assert.match(ui, /サブ・スペシャル/);
  assert.match(ui, /item\.specialWeapon\?\.image\?\.url/);
});
