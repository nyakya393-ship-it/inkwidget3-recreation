import test from "node:test";
import assert from "node:assert/strict";
import {convertBattleDetailId,isSalmonWaveCleared} from "../src/sync-utils.js";
import {mapSplatnetFriend} from "../src/splatnet.js";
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

test("SplatNet friends are normalized with online and battle states",()=>{
 const friend=mapSplatnetFriend({id:"friend-1",nickname:"SwitchName",playerName:"イカネーム",onlineState:"VS_MODE_FIGHTING",userIcon:{url:"https://example.test/icon.png"},vsMode:{name:"バンカラマッチ"},coopRule:null,isVcEnabled:true});
 assert.equal(friend.id,"friend-1");
 assert.equal(friend.name,"イカネーム");
 assert.equal(friend.nickname,"SwitchName");
 assert.equal(friend.online,true);
 assert.equal(friend.status,"バトル中");
 assert.equal(friend.mode,"バンカラマッチ");
 assert.equal(friend.icon,"https://example.test/icon.png");
 assert.equal(friend.voiceChat,true);
});
test("SplatNet offline friends remain visible as offline",()=>{
 const friend=mapSplatnetFriend({id:"friend-2",nickname:"OfflineFriend",onlineState:"OFFLINE"});
 assert.equal(friend.name,"OfflineFriend");
 assert.equal(friend.online,false);
 assert.equal(friend.status,"オフライン");
});
test("SplatNet friends without a player name fall back to their Switch nickname",()=>{
 const friend=mapSplatnetFriend({nickname:"SwitchOnly",onlineState:"ONLINE"});
 assert.equal(friend.name,"SwitchOnly");
 assert.equal(friend.status,"オンライン");
});

test("SplatNet fallback friend records do not invent online presence",()=>{
 const friend=mapSplatnetFriend({nickname:"HomeFallback"});
 assert.equal(friend.name,"HomeFallback");
 assert.equal(friend.online,null);
 assert.equal(friend.status,"状態不明");
});
