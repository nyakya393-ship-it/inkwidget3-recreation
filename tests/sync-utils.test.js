import test from "node:test";
import assert from "node:assert/strict";
import {convertBattleDetailId,isSalmonWaveCleared,isBattleDetailIncomplete,isCoopDetailIncomplete,normalizePaintPercent} from "../src/sync-utils.js";
import {mapSplatnetFriend,mapBattleDetail,mapBattlePager,mapCoopPager,mapSalmonDetail,salmonSpecialNames,normalizeSalmonJobType,fetchSplatnetDetails,fetchSplatnetSummaries,SPLATNET_QUERY_IDS,mapJourneyDetailResponse,mapEventRankingPeriodResponse} from "../src/splatnet.js";
const b64=value=>Buffer.from(value,"utf8").toString("base64");
test("battle detail IDs are passed through unchanged as opaque Relay IDs",()=>{
 const ids=[b64("VsHistoryDetail-RECENT:example"),b64("VsHistoryDetail-REGULAR:example"),b64("VsHistoryDetail-BANKARA:example"),"opaque-relay-id-from-history"];
 for(const id of ids)assert.equal(convertBattleDetailId(id,b64("VsMode-99")),id);
});
test("battle detail IDs reject only empty or oversized values",()=>{
 assert.throws(()=>convertBattleDetailId("",b64("VsMode-1")),/invalid_battle_id/);
 assert.throws(()=>convertBattleDetailId("x".repeat(513),b64("VsMode-1")),/invalid_battle_id/);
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

test("SplatNet persisted query IDs match the current SplatNet type definitions",()=>{
 assert.equal(SPLATNET_QUERY_IDS.home,"51fc56bbf006caf37728914aa8bc0e2c86a80cf195b4d4027d6822a3623098a8");
 assert.equal(SPLATNET_QUERY_IDS.friends,"ea1297e9bb8e52404f52d89ac821e1d73b726ceef2fd9cc8d6b38ab253428fb3");
 assert.equal(SPLATNET_QUERY_IDS.battles,"b24d22fd6cb251c515c2b90044039698aa27bc1fab15801d83014d919cd45780");
 assert.equal(SPLATNET_QUERY_IDS.regular,"2fe6ea7a2de1d6a888b7bd3dbeb6acc8e3246f055ca39b80c4531bbcd0727bba");
 assert.equal(SPLATNET_QUERY_IDS.bankara,"9863ea4744730743268e2940396e21b891104ed40e2286789f05100b45a0b0fd");
 assert.equal(SPLATNET_QUERY_IDS.xmatch,"eb5996a12705c2e94813a62e05c0dc419aad2811b8d49d53e5732290105559cb");
 assert.equal(SPLATNET_QUERY_IDS.event,"e47f9aac5599f75c842335ef0ab8f4c640e8bf2afe588a3b1d4b480ee79198ac");
 assert.equal(SPLATNET_QUERY_IDS.private,"fef94f39b9eeac6b2fac4de43bc0442c16a9f2df95f4d367dd8a79d7c5ed5ce7");
 assert.equal(SPLATNET_QUERY_IDS.battleDetail,"94faa2ff992222d11ced55e0f349920a82ac50f414ae33c83d1d1c9d8161c5dd");
 assert.equal(SPLATNET_QUERY_IDS.battlePager,"973ca7012d8e94da97506cd39dfbb2a45eaae6e382607b650533d4f5077d840d");
 assert.equal(SPLATNET_QUERY_IDS.coop,"e11a8cf2c3de7348495dea5cdcaa25e0c153541c4ed63f044b6c174bc5b703df");
 assert.equal(SPLATNET_QUERY_IDS.coopDetail,"f2d55873a9281213ae27edc171e2b19131b3021a2ae263757543cdd3bf015cc8");
 assert.equal(SPLATNET_QUERY_IDS.coopPager,"4bf516ccfd9a3f4efc32b215c59ae42c2a06dd2d8f73de95c2676dea6db74446");
 assert.equal(SPLATNET_QUERY_IDS.weaponRecords,"a329d22727dbec795dcfa1fa93804756a62542dc0a96dfb94c0f710068a2eb38");
 assert.equal(SPLATNET_QUERY_IDS.festRecords,"2e2faf16315ace9e4bc83cf11d5a2598292d36c9192a7ab1bf758d2f8fee2870");
 assert.equal(SPLATNET_QUERY_IDS.festDetail,"a9ed80479a684972bf491ae328ea7f2f50c7064bdbe2f5b8255f3ae116f476d2");
 assert.equal(SPLATNET_QUERY_IDS.albumPhotos,"903bd1344473a7221867315d0d897ac36604f52064b62a9510a394f2e62fa9c8");
 assert.equal(SPLATNET_QUERY_IDS.historyRecord,"a654ecc80161a7ca5c38761c1d9e502d405eae764e2d343618b9c74b1dc0a80f");
 assert.equal(SPLATNET_QUERY_IDS.challengeJourney,"4bab7a084fc42a2fe22d78498ce7e429dc9b0c994db87985bdf64a1566612b03");
 assert.equal(SPLATNET_QUERY_IDS.salmonEvents,"56f989a59643642e0799c90d3f6d0457f5f5f72d4444dfae87043c4a23d13043");
 assert.equal(SPLATNET_QUERY_IDS.xRanking,"b5b2b330269dc29181fc55e297cd759a36fc02270c879fab6362c3084fff78b2");
 assert.equal(SPLATNET_QUERY_IDS.eventRanking,"bf5cefda9fb6a7511fe4620a0be0c7492ca56ae10f41790cf490bbe8904fefea");
 for(const id of [SPLATNET_QUERY_IDS.battleDetail,SPLATNET_QUERY_IDS.coop,SPLATNET_QUERY_IDS.coopDetail])assert.equal(id.length,64);
});
test("battle detail mapper preserves stage art, team ink, players and weapon icons",()=>{
 const result=mapBattleDetail({id:"battle-1",date:"2026-12-24T00:00:00.000Z",detailStatus:"pending"},{
  vsHistoryDetail:{
   playedTime:"2026-12-24T00:00:00.000Z",vsMode:{mode:"REGULAR"},vsRule:{name:"ナワバリバトル"},
   vsStage:{name:"ユノハナ大渓谷",image:{url:"https://example.test/stage.png"}},
   judgement:"DEEMED_LOSE",bankaraMatch:{mode:"CHALLENGE",earnedUdemaePoint:3},leagueMatch:{teamId:"team-1",leagueMatchEvent:{id:"event-1",name:"イベント名",desc:"イベント説明"}},xMatch:{entireXPower:2200,lastXPower:2100},myTeam:{
    color:{r:0.2,g:0.4,b:0.6,a:1},result:{score:100,paintRatio:0.52},
    players:[{name:"自分",byname:"テストプレイヤー",isMyself:true,paint:1200,
     weapon:{name:"スプラシューター",image2d:{url:"https://example.test/main.png"},subWeapon:{name:"キューバンボム",image:{url:"https://example.test/sub.png"}},specialWeapon:{name:"ウルトラショット",image:{url:"https://example.test/special.png"}}},
     nameplate:{background:{id:"plate-1",image:{url:"https://example.test/plate.png"}},badges:[{id:"badge-1",image:{url:"https://example.test/badge.png"}}]},
     result:{kill:5,assist:2,death:1,special:3}}]
   },
   otherTeams:[{color:{r:0.8,g:0.3,b:0.1,a:1},result:{score:100,paintRatio:0.48},players:[{name:"相手",paint:900,weapon:{name:"わかばシューター",image2d:{url:"https://example.test/opponent.png"},subWeapon:{image:{url:"https://example.test/opponent-sub.png"}},specialWeapon:{image:{url:"https://example.test/opponent-special.png"}}},result:{kill:2,death:4,special:1}}]}],
   awards:[]
  }
 });
 assert.equal(result.detailStatus,"partial");
 assert.equal(result.detailPayload.vsHistoryDetail.vsStage.name,"ユノハナ大渓谷");
 assert.equal(isBattleDetailIncomplete(result),true);
 assert.equal(result.stageImage,"https://example.test/stage.png");
 assert.equal(result.players.length,2);
 assert.equal(result.players[0].weapon.image,"https://example.test/main.png");
 assert.equal(result.players[0].weapon.subWeapon.image,"https://example.test/sub.png");
 assert.equal(result.players[0].weapon.specialWeapon.image,"https://example.test/special.png");
 assert.equal(result.players[0].plate.image,"https://example.test/plate.png");
 assert.equal(result.players[0].badges[0].image,"https://example.test/badge.png");
 assert.equal(result.myPercent,52);
 assert.equal(result.opponentPercent,48);
 assert.deepEqual(result.teamPaint,[52,48]);
 assert.equal(result.myInkColor,"rgb(51,102,153)");
 assert.equal(result.opponentInkColor,"rgb(204,77,26)");
});

test("Festival battle detail preserves three teams, faction names and Tricolor role",()=>{
 const result=mapBattleDetail({id:"fest-1",mode:"FEST",modeId:b64("VsMode-8"),detailStatus:"pending"},{vsHistoryDetail:{playedTime:"2026-12-24T00:00:00.000Z",vsMode:{mode:"FEST",id:b64("VsMode-8")},vsRule:{name:"トリカラバトル",rule:"TRI_COLOR"},vsStage:{name:"ユノハナ大渓谷",image:{url:"https://example.test/stage.png"}},judgement:"DEEMED_LOSE",bankaraMatch:{mode:"CHALLENGE",earnedUdemaePoint:3},leagueMatch:{teamId:"team-1",leagueMatchEvent:{id:"event-1",name:"イベント名",desc:"イベント説明"}},xMatch:{entireXPower:2200,lastXPower:2100},myTeam:{festTeamName:"フウカ派",tricolorRole:"ATTACKING",color:{r:1,g:0,b:0,a:1},result:{paintRatio:0.3,score:30},players:[{name:"自分",isMyself:true,paint:100,weapon:{name:"スプラシューター"},result:{kill:3,assist:1,death:2,special:2}}]},otherTeams:[{festTeamName:"ウツホ派",tricolorRole:"ATTACKING",color:{r:0,g:1,b:0,a:1},result:{paintRatio:0.4,score:40},players:[{name:"相手1",weapon:{name:"わかばシューター"}}]},{festTeamName:"マンタロー派",tricolorRole:"DEFENDING",color:{r:0,g:0,b:1,a:1},result:{paintRatio:0.3,score:30},players:[{name:"相手2",weapon:{name:"N-ZAP85"}}]}],festMatch:{dragonMatchType:"NORMAL",contribution:100,jewel:0,myFestPower:null}}});
 assert.equal(result.mode,"FEST_TRICOLOR");assert.equal(result.battleType,"トリカラマッチ");assert.equal(result.tricolor,true);assert.equal(result.players.length,3);assert.equal(result.players[0].faction,"フウカ派");assert.equal(result.players[1].faction,"ウツホ派");assert.equal(result.players[2].faction,"マンタロー派");assert.equal(result.players[2].tricolorRole,"DEFENDING");assert.deepEqual(result.teamPaint,[30,40,30]);
});

test("Old battle records with missing player stats or stage information are retried",()=>{
 const completePlayer=(name,isMyself=false)=>({name,isMyself,weapon:{name:"スプラシューター"},kill:2,assist:1,death:1,specials:1,paint:900});
 const base={date:"2024-01-01T00:00:00.000Z",detailStatus:"complete",stage:"ユノハナ大渓谷",rule:"ガチエリア",players:[completePlayer("自分",true),...Array.from({length:7},(_,i)=>completePlayer("相手"+i))]};
 assert.equal(isBattleDetailIncomplete(base),false);
 assert.equal(isBattleDetailIncomplete({...base,players:[{...base.players[0],kill:null},...base.players.slice(1)]}),true);
 assert.equal(isBattleDetailIncomplete({...base,stage:""}),true);
});
test("Old Festival battle records with missing faction labels are retried",()=>{
 const players=Array.from({length:8},(_,i)=>({name:"プレイヤー"+i,isMyself:i===0,faction:i===0?"フウカ派":"ウツホ派",weapon:{name:"スプラシューター"},kill:2,assist:1,death:1,specials:1,paint:900}));
 const base={date:"2024-01-01T00:00:00.000Z",detailStatus:"complete",stage:"ステージ",rule:"ナワバリバトル",mode:"FEST",players};
 assert.equal(isBattleDetailIncomplete(base),false);
 assert.equal(isBattleDetailIncomplete({...base,players:players.map((p,i)=>i===2?{...p,faction:""}:p)}),true);
});
test("Old Salmon Run records with missing waves or players are retried",()=>{
 const players=Array.from({length:4},(_,i)=>({name:"プレイヤー"+i,weapons:["スプラシューター"],gold:5,red:10,goldenAssist:1,rescue:2,revives:1,defeatEnemyCount:20}));
 const waves=Array.from({length:3},()=>({quota:20,delivered:25,tide:"通常"}));
 const base={date:"2024-01-01T00:00:00.000Z",detailStatus:"complete",stage:"アラマキ砦",resultWave:0,danger:200,score:1200,players,waves};
 assert.equal(isCoopDetailIncomplete(base),false);
 assert.equal(isCoopDetailIncomplete({...base,waves:[]}),true);
 assert.equal(isCoopDetailIncomplete({...base,players:players.slice(0,3)}),true);
});

test("Festival open and challenge modes are recognized from their SplatNet mode IDs",()=>{
 const make=id=>mapBattleDetail({id:"fest-"+id,modeId:b64("VsMode-"+id),detailStatus:"pending"},{vsHistoryDetail:{playedTime:"2026-12-24T00:00:00.000Z",vsMode:{mode:"FEST",id:b64("VsMode-"+id)},vsRule:{name:"ナワバリバトル",rule:"TURF_WAR"},vsStage:{name:"ステージ"},judgement:"WIN",myTeam:{festTeamName:"フウカ派",players:[{name:"自分",isMyself:true,weapon:{name:"スプラシューター"},result:{kill:3,death:1,special:2}}]},otherTeams:[{festTeamName:"ウツホ派",players:[{name:"相手",weapon:{name:"わかばシューター"}}]}],previousHistoryDetail:{id:b64("VsHistoryDetail-FEST:older-"+id)}}});
 const open=make(6),challenge=make(7);
 assert.equal(open.mode,"FEST");assert.equal(open.festMode,"オープン");assert.equal(open.battleType,"フェスマッチ（オープン）");
 assert.equal(challenge.mode,"FEST");assert.equal(challenge.festMode,"チャレンジ");assert.equal(challenge.battleType,"フェスマッチ（チャレンジ）");
 assert.equal(open.previousHistoryDetailId,b64("VsHistoryDetail-FEST:older-6"));
 assert.equal(open.modeId,b64("VsMode-6"));
 assert.equal(open.festMatch,null);
});
test("Tricolor battles are recognized from FEST mode ID 8 even without a rule label",()=>{
 const result=mapBattleDetail({id:"fest-tricolor",modeId:b64("VsMode-8"),detailStatus:"pending"},{vsHistoryDetail:{vsMode:{mode:"FEST",id:b64("VsMode-8")},vsRule:{name:"ナワバリバトル"},myTeam:{players:[]},otherTeams:[{players:[]},{players:[]}]}});
 assert.equal(result.mode,"FEST_TRICOLOR");assert.equal(result.festMode,"トリカラ");assert.equal(result.battleType,"トリカラマッチ");assert.equal(result.tricolor,true);
});

test("Historical battle IDs are treated as opaque SplatNet IDs",()=>{
 const older=b64("VsHistoryDetail-user:REGULAR:20261224T120000_older");
 assert.equal(convertBattleDetailId(older,""),older);
 // A stale or incomplete mode label must not block the exact history ID.
 assert.equal(convertBattleDetailId(older,b64("VsMode-6")),older);
 const fest=b64("VsHistoryDetail-user:FEST:20261224T120000_fest");
 assert.equal(convertBattleDetailId(fest,""),fest);
 const opaque=b64("VsHistoryDetail-user:UNKNOWN_FORMAT:legacy_record");
 assert.equal(convertBattleDetailId(opaque,""),opaque);
});

test("Battle detail mapper preserves both previous and next history links",()=>{
 const previous=b64("VsHistoryDetail-user:REGULAR:20261223T120000_previous");
 const next=b64("VsHistoryDetail-user:REGULAR:20261224T010000_next");
 const result=mapBattleDetail({id:"middle-battle",modeId:b64("VsMode-1"),detailStatus:"pending"},{vsHistoryDetail:{
  id:"middle-battle",playedTime:"2026-12-24T00:00:00.000Z",vsMode:{mode:"REGULAR",id:b64("VsMode-1")},
  vsRule:{name:"ナワバリバトル",rule:"TURF_WAR"},vsStage:{name:"ステージ"},
  previousHistoryDetail:{id:previous},nextHistoryDetail:{id:next},myTeam:{players:[]},otherTeams:[]
 }});
 assert.equal(result.previousHistoryDetailId,previous);
 assert.equal(result.nextHistoryDetailId,next);
});

test("battle pager must return both navigation fields before it is marked checked",()=>{
 const previous={id:b64("VsHistoryDetail-user:REGULAR:20261223T120000_previous")};
 const next={id:b64("VsHistoryDetail-user:REGULAR:20261224T010000_next")};
 assert.deepEqual(mapBattlePager({vsHistoryDetail:{previousHistoryDetail:previous,nextHistoryDetail:next}}),{previousHistoryDetail:previous,nextHistoryDetail:next});
 assert.deepEqual(mapBattlePager({node:{previousHistoryDetail:null,nextHistoryDetail:null}}),{previousHistoryDetail:null,nextHistoryDetail:null});
 assert.throws(()=>mapBattlePager({}),/battle_pager_missing/);
 assert.throws(()=>mapBattlePager({vsHistoryDetail:{previousHistoryDetail:previous}}),/battle_pager_missing/);
});


test("Salmon Run pager requires both navigation fields",()=>{
 const previous={id:"coop-older"},next={id:"coop-newer"};
 assert.deepEqual(mapCoopPager({node:{previousHistoryDetail:previous,nextHistoryDetail:next}}),{previousHistoryDetail:previous,nextHistoryDetail:next});
 assert.deepEqual(mapCoopPager({node:{previousHistoryDetail:null,nextHistoryDetail:null}}),{previousHistoryDetail:null,nextHistoryDetail:null});
 assert.throws(()=>mapCoopPager({}),/coop_pager_missing/);
 assert.throws(()=>mapCoopPager({node:{previousHistoryDetail:previous}}),/coop_pager_missing/);
});

test("Salmon Run detail uses the refetch pager when embedded history links are omitted",async()=>{
 const id="coop-middle";
 const previous={id:"coop-older"},next={id:"coop-newer"};
 const player=(name,self=false)=>({player:{name,isMyself:self},weapons:[{name:"スプラシューター"}],goldenDeliverCount:3,deliverCount:8,goldenAssistCount:1,rescueCount:2,rescuedCount:1,defeatEnemyCount:12});
 const detail={coopHistoryDetail:{
  id,playedTime:"2026-12-24T00:00:00.000Z",resultWave:0,dangerRate:200,jobScore:1000,
  coopStage:{name:"アラマキ砦"},myResult:player("自分",true),memberResults:[player("仲間1"),player("仲間2"),player("仲間3")],
  waveResults:[1,2,3].map(waveNumber=>({waveNumber,waterLevel:1,deliverNorm:20,teamDeliverCount:25}))
 }};
 const originalFetch=global.fetch,calls=[];
 global.fetch=async(_url,init)=>{
  const body=JSON.parse(init.body),hash=body.extensions.persistedQuery.sha256Hash;calls.push({body,headers:new Headers(init.headers)});
  if(hash===SPLATNET_QUERY_IDS.coopDetail)return new Response(JSON.stringify({data:detail}),{status:200,headers:{"Content-Type":"application/json"}});
  if(hash===SPLATNET_QUERY_IDS.coopPager)return new Response(JSON.stringify({data:{node:{previousHistoryDetail:previous,nextHistoryDetail:next}}}),{status:200,headers:{"Content-Type":"application/json"}});
  return new Response(JSON.stringify({errors:[{message:"unexpected query"}]}),{status:400,headers:{"Content-Type":"application/json"}});
 };
 try{
  const result=await fetchSplatnetDetails({webServiceToken:"web",bulletToken:"bullet",version:"1.0.0",language:"ja-JP",country:"JP"},"coop",[{id}]);
  assert.equal(result.length,1);
  assert.equal(result[0].historyLinksAvailable,true);
  assert.equal(result[0].historyLinkVersion,2);
  assert.equal(result[0].previousHistoryDetailId,previous.id);
  assert.equal(result[0].nextHistoryDetailId,next.id);
  assert.equal(calls.length,2);
  assert.equal(calls[0].body.variables.coopHistoryDetailId,id);
  assert.equal(calls[1].body.variables.id,id);
  assert.equal(calls[0].headers.get("Accept-Language"),"ja-JP");
  assert.equal(calls[1].headers.get("Accept-Language"),"ja-JP");
  assert.match(calls[0].headers.get("Referer"),/lang=ja-JP.*na_country=JP.*na_lang=ja-JP/);
 }finally{global.fetch=originalFetch;}
});

test("Salmon Run detail preserves all four players, weapons, uniforms, wave data and history links",()=>{
 const result=mapSalmonDetail({id:"coop-1",type:"通常",detailStatus:"pending"},{coopHistoryDetail:{
  playedTime:"2026-12-24T00:00:00.000Z",resultWave:0,dangerRate:200,jobScore:1200,jobRate:40,jobBonus:100,smellMeter:0.5,scenarioCode:"scenario-1",scale:{gold:1,silver:2,bronze:3},weapons:[{name:"クマサン印のブキ",image:{url:"https://example.test/supply.png"}}],
  coopStage:{name:"アラマキ砦",image:{url:"https://example.test/coop-stage.png"}},
  myResult:{player:{name:"自分",byname:"テスト",isMyself:true,uniform:{name:"クマサン商会",image:{url:"https://example.test/suit.png"}},nameplate:{background:{id:"plate",image:{url:"https://example.test/plate.png"}}}},weapons:[{name:"スプラシューター",image:{url:"https://example.test/coop-weapon.png"}}],specialWeapon:{name:"ジェットパック",image:{url:"https://example.test/coop-special.png"}},goldenDeliverCount:8,deliverCount:20,goldenAssistCount:2,rescueCount:3,rescuedCount:1,defeatEnemyCount:30},
  memberResults:Array.from({length:3},(_,i)=>({player:{name:"仲間"+i,isMyself:false,uniform:{name:"つなぎ",image:{url:"https://example.test/suit.png"}}},weapons:[{name:"わかばシューター",image:{url:"https://example.test/weapon.png"}}],specialWeapon:{name:"ナイスダマ",image:{url:"https://example.test/special.png"}},goldenDeliverCount:4,deliverCount:12,goldenAssistCount:1,rescueCount:2,rescuedCount:1,defeatEnemyCount:18})),
  waveResults:[0,1,2].map((waterLevel,i)=>({waveNumber:i+1,waterLevel,deliverNorm:20,teamDeliverCount:25,goldenPopCount:3,eventWave:null,specialWeapons:[{name:"ジェットパック",image:{url:"https://example.test/wave-special.png"}}]})),
  enemyResults:[{enemy:{id:"SakelienBomber",name:"バクダン",image:{url:"https://example.test/boss.png"}},popCount:5,defeatCount:4,teamDefeatCount:4}],
  previousHistoryDetail:{id:"coop-older"},nextHistoryDetail:{id:"coop-newer"}
 }});
 assert.equal(result.detailStatus,"complete");
 assert.equal(result.detailPayload.coopHistoryDetail.resultWave,0);
 assert.equal(result.players.length,4);
 assert.equal(result.players[0].suit.image,"https://example.test/suit.png");
 assert.equal(result.players[0].weapons[0].image,"https://example.test/coop-weapon.png");
 assert.equal(result.players[0].special.image,"https://example.test/coop-special.png");
 assert.equal(result.waves.length,3);
 assert.equal(result.waves[0].tide,"干潮");
 assert.equal(result.waves[0].specialWeapons[0].image,"https://example.test/wave-special.png");
 assert.equal(result.bossStats[0].image,"https://example.test/boss.png");
 assert.equal(result.previousHistoryDetailId,"coop-older");
 assert.equal(result.nextHistoryDetailId,"coop-newer");
 assert.equal(result.historyLinksAvailable,true);
 assert.deepEqual(result.scale,{gold:1,silver:2,bronze:3});
 assert.equal(result.jobBonus,100);
 assert.equal(result.smellMeter,0.5);
 assert.equal(result.scenarioCode,"scenario-1");
 assert.equal(result.supplyWeapons[0].image,"https://example.test/supply.png");
 assert.equal(isCoopDetailIncomplete(result),false);
});

test("Battle detail uses the exact source Relay ID and is retained when the pager query fails",async()=>{
 const sourceId=b64("VsHistoryDetail-user:RECENT:20261224T120000_battle");
 const id=b64("VsHistoryDetail-user:REGULAR:20261224T120000_battle");
 const modeId=b64("VsMode-1");
 const makePlayer=(name,isMyself=false)=>({name,isMyself,paint:900,weapon:{name:"スプラシューター",image2d:{url:"https://example.test/weapon.png"}},result:{kill:3,assist:1,death:2,special:2}});
 const detail={vsHistoryDetail:{
  playedTime:"2026-12-24T00:00:00.000Z",vsMode:{mode:"REGULAR",id:modeId},vsRule:{name:"ガチエリア",rule:"AREA"},vsStage:{name:"ユノハナ大渓谷"},
  judgement:"DEEMED_LOSE",bankaraMatch:{mode:"CHALLENGE",earnedUdemaePoint:3},leagueMatch:{teamId:"team-1",leagueMatchEvent:{id:"event-1",name:"イベント名",desc:"イベント説明"}},xMatch:{entireXPower:2200,lastXPower:2100},myTeam:{color:{r:0.2,g:0.4,b:0.6,a:1},result:{score:100,paintRatio:0.52},players:[makePlayer("自分",true),...Array.from({length:3},(_,i)=>makePlayer("味方"+i))]},
  otherTeams:[{color:{r:0.8,g:0.3,b:0.1,a:1},result:{score:80,paintRatio:0.48},players:Array.from({length:4},(_,i)=>makePlayer("相手"+i))}]
 }};
 const originalFetch=global.fetch;const calls=[];
 global.fetch=async(_url,init)=>{
  const body=JSON.parse(init.body);calls.push(body);
  if(body.extensions.persistedQuery.sha256Hash===SPLATNET_QUERY_IDS.battleDetail)return new Response(JSON.stringify({data:detail}),{status:200,headers:{"Content-Type":"application/json"}});
  return new Response(JSON.stringify({errors:[{message:"pager unavailable"}]}),{status:400,headers:{"Content-Type":"application/json"}});
 };
 try{
  const result=await fetchSplatnetDetails({webServiceToken:"web",bulletToken:"bullet",version:"1.0.0",language:"ja-JP",country:"JP"},"battle",[{id:sourceId,recordId:id,modeId}]);
  assert.equal(result.length,1);
  assert.equal(result[0].detailStatus,"complete");
  assert.equal(result[0].players.length,8);
  assert.equal(result[0].result,"LOSE");
  assert.deepEqual(result[0].detailPayload,detail);
  assert.equal(result[0].bankaraMatch.earnedUdemaePoint,3);
  assert.equal(result[0].leagueMatch.event.name,"イベント名");
  assert.equal(result[0].xMatch.entireXPower,2200);
  assert.equal(result[0].historyLinksAvailable,false);
  assert.equal(calls.length,2);
  assert.equal(calls[0].variables.vsResultId,sourceId);
  assert.equal(calls[1].variables.id,sourceId);
  assert.equal(calls[1].variables.vsResultId,undefined);
 }finally{global.fetch=originalFetch;}
});


test("Battle summaries from latest and mode feeds deduplicate by normalized history ID",async()=>{
 const modeId=b64("VsMode-1");
 const recentId=b64("VsHistoryDetail-user:RECENT:20261224T120000_battle");
 const regularId=b64("VsHistoryDetail-user:REGULAR:20261224T120000_battle");
 const makeSummary=id=>({id,playedTime:"2026-12-24T00:00:00.000Z",vsMode:{id:modeId,mode:"REGULAR"},vsRule:{name:"ナワバリバトル",rule:"TURF_WAR"},vsStage:{name:"ユノハナ大渓谷"},judgement:"WIN"});
 const responses={
  [SPLATNET_QUERY_IDS.home]:{currentPlayer:{name:"プレイヤー"}},
  [SPLATNET_QUERY_IDS.friends]:{friends:[]},
  [SPLATNET_QUERY_IDS.battles]:{latestBattleHistories:{historyGroups:[{historyDetails:[makeSummary(recentId)]}]}},
  [SPLATNET_QUERY_IDS.regular]:{regularBattleHistories:{historyGroups:[{historyDetails:[makeSummary(regularId)]}]}},
  [SPLATNET_QUERY_IDS.bankara]:{bankaraBattleHistories:{historyGroups:[]}},
  [SPLATNET_QUERY_IDS.xmatch]:{xBattleHistories:{historyGroups:[]}},
  [SPLATNET_QUERY_IDS.event]:{eventBattleHistories:{historyGroups:[]}},
  [SPLATNET_QUERY_IDS.private]:{privateBattleHistories:{historyGroups:[]}},
  [SPLATNET_QUERY_IDS.coop]:{coopResult:{historyGroups:[]}}
 };
 const originalFetch=global.fetch;let coopLanguage="";
 global.fetch=async(_url,init)=>{
  const body=JSON.parse(init.body),hash=body.extensions.persistedQuery.sha256Hash;
  if(hash===SPLATNET_QUERY_IDS.coop)coopLanguage=new Headers(init.headers).get("Accept-Language");
  return new Response(JSON.stringify({data:responses[hash]||{}}),{status:200,headers:{"Content-Type":"application/json"}});
 };
 try{
  const result=await fetchSplatnetSummaries({webServiceToken:"web",bulletToken:"bullet",version:"1.0.0",language:"ja-JP",country:"JP"});
  assert.equal(result.battles.length,1);
  assert.equal(result.battles[0].id,regularId);
  assert.equal(result.battles[0].sourceId,recentId);
  assert.equal(result.profile.name,"プレイヤー");
  assert.equal(result.partial.failedQueries,0);
  assert.equal(coopLanguage,"ja-JP");
 }finally{global.fetch=originalFetch;}
});


test("Battle records remain complete when opponent result stats are null",()=>{
 const player=(name,isMyself=false)=>({name,isMyself,weapon:{name:"スプラシューター"},paint:900,kill:isMyself?3:null,assist:isMyself?1:null,death:isMyself?2:null,specials:isMyself?2:null});
 const base={date:"2026-12-24T00:00:00.000Z",detailStatus:"complete",stage:"ステージ",rule:"ナワバリバトル",players:[player("自分",true),...Array.from({length:7},(_,i)=>player("相手"+i))]};
 assert.equal(isBattleDetailIncomplete(base),false);
});

test("Early-failure Salmon Run details are complete with the waves actually played",()=>{
 const players=Array.from({length:4},(_,i)=>({name:"プレイヤー"+i,weapons:["スプラシューター"],gold:2,red:5,goldenAssist:0,rescue:1,revives:0,defeatEnemyCount:8}));
 const waves=[{waveNumber:1,quota:null,delivered:null,tide:"通常"},{waveNumber:2,quota:null,delivered:null,tide:"満潮"}];
 const record={date:"2026-12-24T00:00:00.000Z",detailStatus:"complete",stage:"アラマキ砦",resultWave:2,danger:180,score:null,players,waves};
 assert.equal(isCoopDetailIncomplete(record),false);
});

test("Private Salmon Run records may omit the score",()=>{
 const players=Array.from({length:4},(_,i)=>({name:"プレイヤー"+i,weapons:["スプラシューター"],gold:5,red:10,goldenAssist:1,rescue:2,revives:1,defeatEnemyCount:20}));
 const waves=Array.from({length:3},()=>({quota:null,delivered:null,tide:"通常"}));
 const record={date:"2026-12-24T00:00:00.000Z",detailStatus:"complete",stage:"アラマキ砦",resultWave:0,danger:200,score:null,mode:"PRIVATE",players,waves};
 assert.equal(isCoopDetailIncomplete(record),false);
});

test("Team contest Salmon Run completion expects five waves when all waves were cleared",()=>{
 const players=Array.from({length:4},(_,i)=>({name:"プレイヤー"+i,weapons:["スプラシューター"],gold:5,red:10,goldenAssist:1,rescue:2,revives:1,defeatEnemyCount:20}));
 const waves=Array.from({length:5},()=>({quota:null,delivered:null,tide:"通常"}));
 const record={date:"2026-12-24T00:00:00.000Z",detailStatus:"complete",stage:"スメーシーワールド",resultWave:0,danger:200,score:1000,mode:"TEAM_CONTEST",players,waves};
 assert.equal(isCoopDetailIncomplete(record),false);
});


test("Battle detail uses GraphQL partial data when optional fields report errors",async()=>{
 const id=b64("VsHistoryDetail-user:REGULAR:20261224T120000_partial");
 const modeId=b64("VsMode-1");
 const makePlayer=(name,isMyself=false)=>({name,isMyself,paint:900,weapon:{name:"スプラシューター"},result:{kill:3,assist:1,death:2,special:2}});
 const detail={vsHistoryDetail:{
  playedTime:"2026-12-24T00:00:00.000Z",vsMode:{mode:"REGULAR",id:modeId},
  vsRule:{name:"ナワバリバトル",rule:"TURF_WAR"},vsStage:{name:"ユノハナ大渓谷"},
  judgement:"WIN",myTeam:{players:[makePlayer("自分",true),...Array.from({length:3},(_,i)=>makePlayer("味方"+i))]},
  otherTeams:[{players:Array.from({length:4},(_,i)=>makePlayer("相手"+i))}],
  previousHistoryDetail:null,nextHistoryDetail:null
 }};
 const originalFetch=global.fetch;
 global.fetch=async()=>new Response(JSON.stringify({data:detail,errors:[{message:"optional field unavailable",path:["vsHistoryDetail","xMatch"]}]}),{status:200,headers:{"Content-Type":"application/json"}});
 try{
  const result=await fetchSplatnetDetails({webServiceToken:"web",bulletToken:"bullet",version:"1.0.0",language:"ja-JP",country:"JP"},"battle",[{id,modeId}]);
  assert.equal(result[0].detailStatus,"complete");
  assert.equal(result[0].players.length,8);
  assert.equal(result[0].result,"WIN");
 }finally{global.fetch=originalFetch;}
});


test("paint ratios accept both fractional ratios and percentage values without multiplying percentages twice",()=>{
 assert.equal(normalizePaintPercent(0.421),42.1);
 assert.equal(normalizePaintPercent(42.1),42.1);
 assert.equal(normalizePaintPercent(1),100);
 assert.equal(normalizePaintPercent(null),null);
 assert.equal(normalizePaintPercent("not-a-number"),null);
 assert.equal(normalizePaintPercent(125),100);
});


test("Salmon Run special filter names are read from separately persisted detail payloads",()=>{
 const summary={id:"coop-special-filter",type:"レギュラー",players:[],detailStatus:"pending"};
 const payload={coopHistoryDetail:{playedTime:"2026-12-24T00:00:00.000Z",resultWave:0,dangerRate:180,coopStage:{name:"アラマキ砦"},myResult:{player:{name:"自分",isMyself:true},weapons:[{name:"スプラシューター"}],specialWeapon:{name:"ジェットパック"}},memberResults:[{player:{name:"仲間1"},weapons:[{name:"わかばシューター"}],specialWeapon:{name:"ナイスダマ"}},{player:{name:"仲間2"},specialWeapon:{name:"メガホンレーザー5.1ch"} }]}};
 assert.deepEqual(salmonSpecialNames(summary,payload),["ジェットパック","ナイスダマ","メガホンレーザー5.1ch"]);
 assert.deepEqual(salmonSpecialNames({...summary,players:[{special:{name:"サメライド"}}]}),["サメライド"]);
});
test("Salmon Run legacy and API job types are normalized for filter labels",()=>{
 assert.equal(normalizeSalmonJobType("レギュラー"),"通常バイト");
 assert.equal(normalizeSalmonJobType("REGULAR"),"通常バイト");
 assert.equal(normalizeSalmonJobType({name:"レギュラー"}),"通常バイト");
 assert.equal(normalizeSalmonJobType("BIG_RUN"),"ビッグラン");
 assert.equal(normalizeSalmonJobType("TEAM_CONTEST"),"バイトチームコンテスト");
});

test("battle list displays both Turf War teams and hyphen-separated Tricolor percentages",async()=>{
 const app=await import("node:fs/promises").then(fs=>fs.readFile(new URL("../js/app.js",import.meta.url),"utf8"));
 assert.ok(app.includes(":isTurf?(myPaint!==null?myPaint.toFixed(1)+'%':'ー%')+' - '+(opponentPaint!==null?opponentPaint.toFixed(1)+'%':'ー%')"));
 assert.ok(app.includes("iw3-battle-score-bar-percent"));
 assert.ok(app.includes("tricolorPaint.map(v=>v.toFixed(1)+'%').join(' - ')"));
 assert.ok(app.includes("tricolorScore||'ー - ー - ー'"));
});

test("analysis uses the reference red accent and filter apply action is forced visible",async()=>{
 const fs=await import("node:fs/promises");
 const css=await fs.readFile(new URL("../css/base.css",import.meta.url),"utf8");
 assert.match(css,/#main-content \.iw-analysis-overview \.iw-overview-label b:first-child[\s\S]*?color:#ed4937!important/);
 assert.match(css,/#main-content \.filter-sheet-actions button\.filter-apply[\s\S]*?background:#ed3989!important/);
 assert.match(css,/#main-content \.filter-sheet-actions\{[^}]*flex-shrink:0!important/);
});


test("Salmon Run player detail includes full nameplate identity and work suit in player equipment row",async()=>{
 const fs=await import("node:fs/promises");
 const app=await fs.readFile(new URL("../js/app.js",import.meta.url),"utf8");
 assert.match(app,/const profile=.*player-nameplate-title/);
 assert.match(app,/player-nameplate-number/);
 assert.match(app,/player-nameplate-badges/);
 assert.match(app,/const nameWidth=.*nameScale=/);
 assert.match(app,/player-nameplate-name[^\\n]*--iw3-player-name-scale/);
 assert.match(app,/const suitSection=isSalmon&&suit\?/);
 assert.match(app,/player-equipment-weapon/);
 assert.match(app,/そうびしていたつなぎ/);
});

test("player nameplate font size scales with name length on both battle and Salmon Run",async()=>{
 const fs=await import("node:fs/promises");
 const css=await fs.readFile(new URL("../css/base.css",import.meta.url),"utf8");
 assert.match(css,/font-size:calc\(clamp\(36px,5vw,58px\) \* var\(--iw3-player-name-scale,1\)\)!important/);
 assert.match(css,/font-size:calc\(clamp\(30px,7\.2vw,50px\) \* var\(--iw3-player-name-scale,1\)\)!important/);
});


test("Legend Salmon Run evaluation keeps raw points while the bar is capped at 100 percent",async()=>{
 const fs=await import("node:fs/promises");
 const app=await fs.readFile(new URL("../js/app.js",import.meta.url),"utf8");
 assert.match(app,/evaluationProgress=evaluationPoint===null\?0:Math\.max\(0,Math\.min\(100,evaluationPoint\)\)/);
 assert.match(app,/evaluationPointDisplay=evaluationPoint===null\?'—':String\(evaluationPoint\)/);
 assert.match(app,/evaluationPointSuffix=isLegend\?' \/ 100%':' \/ 100p'/);
});

test("Salmon Run detail uses four job-type icons and keeps uniforms out of player rows",async()=>{
 const fs=await import("node:fs/promises");
 const app=await fs.readFile(new URL("../js/app.js",import.meta.url),"utf8");
 for(const asset of ["regular.png","big-run.png","team-contest.png","private.png"])assert.ok(app.includes("salmon-run/"+asset));
 const detail=app.slice(app.indexOf("function salmonDetail(r){"),app.indexOf("function avg(rows,k)"));
 assert.match(detail,/jobModeIcon/);
 assert.doesNotMatch(detail,/const suitTag=/);
});

test("Salmon Run player detail presents the uniform in the battle weapon layout",async()=>{
 const fs=await import("node:fs/promises");
 const app=await fs.readFile(new URL("../js/app.js",import.meta.url),"utf8");
 assert.match(app,/そうびしていたつなぎ[\s\S]*?player-equipment-weapon[\s\S]*?player-equipment-main/);
});


test("battle player mapping preserves Festival victory crowns and X Match top-500 crown flags",()=>{
 const result=mapBattleDetail({id:"crowns-1",mode:"FEST",modeId:b64("VsMode-6"),detailStatus:"pending"},{vsHistoryDetail:{
  playedTime:"2026-12-24T00:00:00.000Z",vsMode:{mode:"FEST",id:b64("VsMode-6")},vsRule:{name:"ナワバリバトル",rule:"TURF_WAR"},judgement:"WIN",
  myTeam:{players:[
   {name:"100倍勝利",isMyself:true,festDragonCert:"DRAGON",weapon:{name:"スプラシューター"}},
   {name:"333倍勝利",festDragonCert:"DOUBLE_DRAGON",weapon:{name:"わかばシューター"}}
  ]},
  otherTeams:[{players:[{name:"X上位500",crown:true,weapon:{name:"N-ZAP85"}}]}],
  festMatch:{dragonMatchType:"DRAGON",contribution:100,myFestPower:null}
 }});
 assert.equal(result.players[0].festDragonCert,"DRAGON");
 assert.equal(result.players[1].festDragonCert,"DOUBLE_DRAGON");
 assert.equal(result.players[2].crown,true);
});
test("battle player row renders distinct Festival and X Match crowns above the weapon image",async()=>{
 const fs=await import("node:fs/promises");
 const app=await fs.readFile(new URL("../js/app.js",import.meta.url),"utf8");
 assert.match(app,/fest-333/);
 assert.match(app,/fest-100/);
 assert.match(app,/x-top500/);
 assert.match(app,/crownMarkup/);
 const css=await fs.readFile(new URL("../css/base.css",import.meta.url),"utf8");
 assert.match(css,/\.iw3-battle-player-weapon\{position:relative;overflow:visible!important;clip-path:none!important;contain:none!important\}/);
 assert.match(css,/\.iw3-battle-player\{overflow:visible!important\}/);
 assert.match(css,/\.iw3-battle-weapon-crown\{[^}]*top:-15px/);
 assert.match(css,/\.iw3-battle-weapon-crown\{[^}]*width:70px;height:54px/);
});

import {readFileSync} from "node:fs";
test("Salmon Run history uses neutral list rows and shares battle row height",()=>{
 const app=readFileSync(new URL("../js/app.js",import.meta.url),"utf8");
 const css=readFileSync(new URL("../css/base.css",import.meta.url),"utf8");
 assert.match(app,/salmon-history-record/);
 assert.match(app,/Clear!!/);
 assert.match(app,/Failure/);
 assert.match(app,/golden-egg\.png/);
 assert.match(app,/power-egg\.png/);
 assert.match(app,/バトル・サーモンラン一覧の縦幅/);
 assert.doesNotMatch(app,/バトル一覧の横幅|battle-record-width/);
 assert.match(app,/html\+=recordRow\(r,k\)/);
 assert.match(css,/\.battle-record-list \.salmon-history-record\{[^}]*height:var\(--battle-record-height,55px\)/);
 assert.match(css,/\.battle-record-list \.salmon-history-record\.is-clear,[^}]*background:var\(--paper\)/);
});

test("challenge journey detail supports the aliased journey response field",()=>{
 const journey={id:"journey-1",challenges:[]};
 assert.equal(mapJourneyDetailResponse({journey}),journey);
 assert.equal(mapJourneyDetailResponse({node:{id:"fallback"}}).id,"fallback");
 assert.equal(mapJourneyDetailResponse({}),null);
});
test("event ranking period detail supports the aliased rankingPeriod response field",()=>{
 const period={id:"period-1",teams:[]};
 assert.equal(mapEventRankingPeriodResponse({rankingPeriod:period}),period);
 assert.equal(mapEventRankingPeriodResponse({node:{id:"fallback"}}).id,"fallback");
 assert.equal(mapEventRankingPeriodResponse({}),null);
});

test("feature sync keeps historical journey, Salmon Run event, and ranking records",async()=>{
 const fs=await import("node:fs/promises");
 const source=await fs.readFile(new URL("../js/features.js",import.meta.url),"utf8");
 assert.match(source,/const replace=items\.length>0&&\["weaponRecords","stageRecords","ownedGear","heroRecord","playerRecords","savedOutfits"\]\.includes\(feature\)/);
 assert.doesNotMatch(source,/const replace=items\.length>0&&\[[^\]]*"challengeJourney"[^\]]*"salmonEvents"[^\]]*"xRanking"[^\]]*"eventRanking"/);
});
test("X ranking records use a distinct retrieval snapshot identity",async()=>{
 const fs=await import("node:fs/promises");
 const source=await fs.readFile(new URL("../src/splatnet.js",import.meta.url),"utf8");
 assert.match(source,/snapshotAt=new Date\(\)\.toISOString\(\)/);
 assert.match(source,/id:snapshotAt\+":"\+String\(season\.id\)\+":"\+code\+":"\+holderId/);
 assert.match(source,/id:"self:summary:"\+String\(currentSeason\.id\|\|"current"\)\+":"\+snapshotAt/);
});

test("X ranking entries are sorted deterministically by season, rule, rank and power",async()=>{
 const fs=await import("node:fs/promises");
 const source=await fs.readFile(new URL("../js/features.js",import.meta.url),"utf8");
 const start=source.indexOf('if(feature==="xRanking")filtered.sort((a,b)=>{');
 const end=source.indexOf('if(feature==="eventRanking")filtered.sort',start);
 const sort=source.slice(start,end);
 assert.match(sort,/seasonB\.localeCompare\(seasonA/);
 assert.match(sort,/const rules=\["ar","gl","lf","cl"\]/);
 assert.match(sort,/const rankA=Number\(a\.rank\),rankB=Number\(b\.rank\)/);
 assert.match(sort,/const power=\(Number\(b\.xPower\)\|\|0\)-\(Number\(a\.xPower\)\|\|0\)/);
});

test("saved outfit detail renders head, clothing, and shoes gear images",async()=>{
 const fs=await import("node:fs/promises");
 const source=await fs.readFile(new URL("../js/features.js",import.meta.url),"utf8");
 const styles=await fs.readFile(new URL("../css/features.css",import.meta.url),"utf8");
 assert.ok(source.includes('class="iw-feature-outfit-grid"'));
 assert.ok(source.includes('g?.image?.url'));
 assert.ok(styles.includes(".iw-feature-outfit-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr))"));
 assert.ok(styles.includes(".iw-feature-outfit-placeholder"));
});

test("event ranking pagination uses the documented season refetch query and cursor variables",async()=>{
 const fs=await import("node:fs/promises");
 const source=await fs.readFile(new URL("../src/splatnet.js",import.meta.url),"utf8");
 assert.ok(source.includes('eventRankingSeasonRefetch:"5b563e5fb86ff7e537cc1ed86485049a41a710ca79af9c38113d41dda1d54643"'));
 assert.ok(source.includes('Q.eventRankingSeasonRefetch,{cursor:nextCursor,first:5,id:String(season.id)}'));
 assert.ok(source.includes('const uniquePeriods=[...new Map(periods.filter(period=>period.id).map(period=>[period.id,period])).values()]'));
});
test("event ranking pagination stops safely after a bounded number of pages",async()=>{
 const fs=await import("node:fs/promises");
 const source=await fs.readFile(new URL("../src/splatnet.js",import.meta.url),"utf8");
 assert.ok(source.includes('pageInfo?.hasNextPage&&pageInfo.endCursor&&season.id&&pages<20'));
 assert.ok(source.includes('event ranking group pagination stopped'));
});

test("X ranking uses known season and per-rule cursor queries",async()=>{
 const fs=await import("node:fs/promises");
 const source=await fs.readFile(new URL("../src/splatnet.js",import.meta.url),"utf8");
 for(const [key,id] of [
  ["xRankingRefetch","5a469004feb402a1d44a10820b647def2d4eb320436f6add4431194a34d0b497"],
  ["xRankingArRefetch","0dc7b908c6d7ad925157a7fa60915523dab4613e6902f8b3359ae96be1ba175f"],
  ["xRankingClRefetch","485e5decc718feeccf6dffddfe572455198fdd373c639d68744ee81507df1a48"],
  ["xRankingGlRefetch","6ab0299d827378d2cae1e608d349168cd4db21dd11164c542d405ed689c9f622"],
  ["xRankingLfRefetch","ca55206629f2c9fab38d74e49dda3c5452a83dd02a5a7612a2520a1fc77ae228"]
 ])assert.ok(source.includes(key+':"'+id+'"'));
 assert.match(source,/nodes\(seasonData\.pastSeasons\)/);
 assert.match(source,/Q\[queryKey\],\{cursor,count:100,first:100,id:String\(season\.id\)\}/);
 assert.match(source,/while\(pages<5\)/);
 assert.match(source,/const seenHolders=new Set\(\)/);
 assert.match(source,/seasonId:String\(season\.id\)/);
});
test("X ranking partial retrieval preserves available records and marks the feature partial",async()=>{
 const fs=await import("node:fs/promises");
 const source=await fs.readFile(new URL("../src/splatnet.js",import.meta.url),"utf8");
 const features=await fs.readFile(new URL("../js/features.js",import.meta.url),"utf8");
 assert.match(source,/X ranking rule page unavailable/);
 assert.match(source,/return\{items,partial\}/);
 assert.match(features,/result\.data\?\.partial===true\|\|photoResult/);
 assert.match(features,/data-feature-filter="season"/);
});

test("Salmon Run Big Run history does not guess undocumented pagination variables",async()=>{
 const fs=await import("node:fs/promises");
 const source=await fs.readFile(new URL("../src/splatnet.js",import.meta.url),"utf8");
 assert.ok(source.includes('pageInfo?.hasNextPage===true'));
 assert.ok(source.includes('The persisted query\'s generated variable type is unknown'));
 assert.ok(source.includes('return{items:bigRuns,partial,pageInfo}'));
 assert.ok(!source.includes('Q.salmonEventsPagination,{cursor:nextCursor,first:10}'));
});
test("Big Run history mapper preserves API-provided record values and stable period identity",async()=>{
 const {mapSalmonBigRunRecord}=await import("../src/splatnet.js");
 const mapped=mapSalmonBigRunRecord({startTime:"2024-01-01T00:00:00Z",endTime:"2024-01-02T00:00:00Z",coopStage:{name:"テストステージ",image:{url:"https://example.com/stage.png"}},highestGrade:{name:"でんせつ"},highestGradePoint:999,highestJobScore:222,trophy:"GOLD"});
 assert.equal(mapped.id,"bigrun:2024-01-01T00:00:00Z");
 assert.equal(mapped.name,"テストステージ");
 assert.equal(mapped.highestGrade,"でんせつ");
 assert.equal(mapped.highestGradePoint,999);
 assert.equal(mapped.highestJobScore,222);
 assert.equal(mapped.trophy,"GOLD");
});
test("Salmon Run event history keeps available records and marks unknown pagination partial",async()=>{
 const fs=await import("node:fs/promises");
 const source=await fs.readFile(new URL("../src/splatnet.js",import.meta.url),"utf8");
 const features=await fs.readFile(new URL("../js/features.js",import.meta.url),"utf8");
 assert.match(source,/pageInfo\?\.hasNextPage===true/);
 assert.match(source,/The persisted query's generated variable type is unknown/);
 assert.match(features,/result\.data\?\.partial===true/);
});

test("Saved outfit sync reports a partial result when its query exposes more pages",async()=>{
 const fs=await import("node:fs/promises");
 const source=await fs.readFile(new URL("../src/splatnet.js",import.meta.url),"utf8");
 assert.match(source,/partial:connection\?\.pageInfo\?\.hasNextPage===true/);
 assert.match(source,/pageInfo:connection\?\.pageInfo\|\|null/);
});

test("challenge journey detail failures and unpaged list results are marked partial",async()=>{
 const fs=await import("node:fs/promises");
 const source=await fs.readFile(new URL("../src/splatnet.js",import.meta.url),"utf8");
 assert.match(source,/let partial=connection\?\.pageInfo\?\.hasNextPage===true,detailFailures=0/);
 assert.match(source,/if\(!detail\)detailFailures\+\+/);
 assert.match(source,/partial=partial\|\|detailFailures>0/);
 assert.match(source,/return\{items:items\.filter\(item=>item\.id\),partial,detailFailures,pageInfo:connection\?\.pageInfo\|\|null\}/);
});
test("event ranking pagination and period detail failures are marked partial",async()=>{
 const fs=await import("node:fs/promises");
 const source=await fs.readFile(new URL("../src/splatnet.js",import.meta.url),"utf8");
 assert.match(source,/let partial=false,groupPageFailures=0,periodDetailFailures=0/);
 assert.match(source,/if\(nextCursor===lastCursor\)\{partial=true;groupPageFailures\+\+;break;\}/);
 assert.match(source,/if\(pageInfo\?\.hasNextPage\)partial=true/);
 assert.match(source,/periodDetailFailures\+\+/);
 assert.match(source,/return\{items:detailed,partial,groupPageFailures,periodDetailFailures\}/);
});
