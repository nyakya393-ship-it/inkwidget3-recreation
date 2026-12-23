import test from "node:test";
import assert from "node:assert/strict";
import {convertBattleDetailId,isSalmonWaveCleared} from "../src/sync-utils.js";
const b64=value=>Buffer.from(value,"utf8").toString("base64");
test("battle detail IDs are converted using mode global IDs",()=>{
 const cases=[["VsMode-1","REGULAR"],["VsMode-6","REGULAR"],["VsMode-7","REGULAR"],["VsMode-8","REGULAR"],["VsMode-2","BANKARA"],["VsMode-51","BANKARA"],["VsMode-3","XMATCH"],["VsMode-4","LEAGUE"],["VsMode-5","PRIVATE"]];
 for(const [mode,expected] of cases){
  const actual=convertBattleDetailId(b64("VsHistoryDetail-RECENT:example"),b64(mode));
  assert.equal(Buffer.from(actual,"base64").toString("utf8"),"VsHistoryDetail-"+expected+":example");
 }
});
test("unknown modes and malformed IDs are rejected",()=>{
 assert.throws(()=>convertBattleDetailId(b64("RECENT:test"),b64("VsMode-99")),/unsupported_battle_mode/);
 assert.throws(()=>convertBattleDetailId("not base64!",b64("VsMode-1")));
});
test("Salmon Run wave clear state follows resultWave",()=>{
 assert.equal(isSalmonWaveCleared(0,1),true);assert.equal(isSalmonWaveCleared(0,3),true);
 assert.equal(isSalmonWaveCleared(2,1),true);assert.equal(isSalmonWaveCleared(2,2),false);
 assert.equal(isSalmonWaveCleared(2,3),false);
});
test("missing or invalid Salmon Run wave values remain unknown",()=>{
 assert.equal(isSalmonWaveCleared(null,1),null);
 assert.equal(isSalmonWaveCleared(undefined,1),null);
 assert.equal(isSalmonWaveCleared("",1),null);
 assert.equal(isSalmonWaveCleared("not-a-number",1),null);
 assert.equal(isSalmonWaveCleared(2,null),null);
});
