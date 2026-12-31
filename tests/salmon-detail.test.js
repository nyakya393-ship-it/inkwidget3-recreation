import test from "node:test";
import assert from "node:assert/strict";
import { mapSalmonDetail, mapHoragaiCoopDetail } from "../src/splatnet.js";


test("Horagai Bay imported Salmon Run records retain the EX-WAVE boss name", () => {
  const mapped = mapHoragaiCoopDetail({
    coopHistoryDetail: {
      id: "horagai-coop-ex",
      rule: "REGULAR",
      playedTime: "2026-12-30T10:00:00Z",
      coopStage: { name: "難破船ドン・ブラコ" },
      resultWave: 0,
      bossResult: { hasDefeatBoss: true, boss: { name: "ヨコヅナ", image: { url: "https://example.com/yokozuna.png" } } },
      waveResults: [
        { waveNumber: 1 },
        { waveNumber: 2 },
        { waveNumber: 3 },
        { waveNumber: 4 }
      ]
    }
  });
  assert.equal(mapped.bossResult, "ヨコヅナ");
  assert.equal(mapped.bossResultImage, "https://example.com/yokozuna.png");
  assert.equal(mapped.waves[3].isExWave, true);
});

test("Horagai Bay mapped boss names are not erased when the detail payload lacks bossResult", () => {
  const mapped = mapSalmonDetail({ id: "horagai-summary", bossResult: "タツ" }, {
    coopHistoryDetail: { rule: "REGULAR", resultWave: 0, waveResults: [{ waveNumber: 1 }, { waveNumber: 2 }, { waveNumber: 3 }, { waveNumber: 4 }] }
  });
  assert.equal(mapped.bossResult, "タツ");
  assert.equal(mapped.waves[3].isExWave, true);
});

test("an EX-WAVE uses the boss defeat result, not the overall Salmon Run clear result", () => {
  const mapped = mapSalmonDetail({ id: "coop-ex" }, {
    coopHistoryDetail: {
      rule: "REGULAR",
      resultWave: 0,
      bossResult: { hasDefeatBoss: false, boss: { name: "オカシラシャケ" } },
      waveResults: [
        { waveNumber: 1, deliverNorm: 10, teamDeliverCount: 12 },
        { waveNumber: 2, deliverNorm: 15, teamDeliverCount: 18 },
        { waveNumber: 3, deliverNorm: 20, teamDeliverCount: 25 },
        { waveNumber: 4, isExWave: true, eventWave: { name: "EX-WAVE" } }
      ]
    }
  });
  assert.equal(mapped.result, "成功");
  assert.equal(mapped.waves[2].clear, true);
  assert.equal(mapped.waves[3].isExWave, true);
  assert.equal(mapped.waves[3].clear, false);
});

test("wave player results retain each wave's weapons and special image data", () => {
  const mapped = mapSalmonDetail({ id: "coop-wave-gear" }, {
    coopHistoryDetail: {
      rule: "TEAM_CONTEST",
      resultWave: 0,
      myResult: { player: { name: "Player" }, weapons: [{ name: "Aggregate", image: { url: "https://example.com/aggregate.png" } }] },
      memberResults: [],
      waveResults: [
        { waveNumber: 1, myResult: { player: { name: "Player" }, weapons: [{ name: "Weapon 1", image: { url: "https://example.com/w1.png" } }], specialWeapon: { name: "Special 1", image: { url: "https://example.com/s1.png" } } } },
        { waveNumber: 2, myResult: { player: { name: "Player" }, weapons: [{ name: "Weapon 2", image: { url: "https://example.com/w2.png" } }], specialWeapon: { name: "Special 2", image: { url: "https://example.com/s2.png" } } } },
        { waveNumber: 3, myResult: { player: { name: "Player" }, weapons: [{ name: "Weapon 3", image: { url: "https://example.com/w3.png" } }], specialWeapon: { name: "Special 3", image: { url: "https://example.com/s3.png" } } } },
        { waveNumber: 4, myResult: { player: { name: "Player" }, weapons: [{ name: "Weapon 4", image: { url: "https://example.com/w4.png" } }], specialWeapon: { name: "Special 4", image: { url: "https://example.com/s4.png" } } } },
        { waveNumber: 5, myResult: { player: { name: "Player" }, weapons: [{ name: "Weapon 5", image: { url: "https://example.com/w5.png" } }], specialWeapon: { name: "Special 5", image: { url: "https://example.com/s5.png" } } } }
      ]
    }
  });
  assert.equal(mapped.waves.length, 5);
  assert.deepEqual(mapped.waves.map(w => w.players[0].weapons[0].name), ["Weapon 1", "Weapon 2", "Weapon 3", "Weapon 4", "Weapon 5"]);
  assert.deepEqual(mapped.waves.map(w => w.players[0].special.name), ["Special 1", "Special 2", "Special 3", "Special 4", "Special 5"]);
});

test("player rows collect all wave equipment without truncating at four icons", async () => {
  const { readFile } = await import("node:fs/promises");
  const app = await readFile(new URL("../js/app.js", import.meta.url), "utf8");
  assert.match(app, /waves\.flatMap\(w=>Array\.isArray\(w\.players\)\?w\.players:\[\]\)/);
  assert.match(app, /const tags=equipment\.map\(/);
});

test("Salmon Run wave content boxes share the same fixed height for aligned dividers", async () => {
  const { readFile } = await import("node:fs/promises");
  const css = await readFile(new URL("../css/base.css", import.meta.url), "utf8");
  assert.match(css, /\.iw3-salmon-wave-delivery,[\s\S]*?\.iw3-salmon-wave-boss\{[\s\S]*?height:58px!important/);
});
