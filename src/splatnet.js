import {convertBattleDetailId,isSalmonWaveCleared,isBattleDetailIncomplete,isCoopDetailIncomplete,normalizePaintPercent} from "./sync-utils.js";
const API="https://api.lp1.av5ja.srv.nintendo.net/api/graphql";
const UA="Mozilla/5.0 (Linux; Android 14; Pixel 7a) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.6099.230 Mobile Safari/537.36";
export const SPLATNET_QUERY_IDS={
 home:"51fc56bbf006caf37728914aa8bc0e2c86a80cf195b4d4027d6822a3623098a8",
 friends:"ea1297e9bb8e52404f52d89ac821e1d73b726ceef2fd9cc8d6b38ab253428fb3",
 battles:"b24d22fd6cb251c515c2b90044039698aa27bc1fab15801d83014d919cd45780",
 regular:"2fe6ea7a2de1d6a888b7bd3dbeb6acc8e3246f055ca39b80c4531bbcd0727bba",
 bankara:"9863ea4744730743268e2940396e21b891104ed40e2286789f05100b45a0b0fd",
 xmatch:"eb5996a12705c2e94813a62e05c0dc419aad2811b8d49d53e5732290105559cb",
 event:"e47f9aac5599f75c842335ef0ab8f4c640e8bf2afe588a3b1d4b480ee79198ac",
 private:"fef94f39b9eeac6b2fac4de43bc0442c16a9f2df95f4d367dd8a79d7c5ed5ce7",
 battleDetail:"94faa2ff992222d11ced55e0f349920a82ac50f414ae33c83d1d1c9d8161c5dd",
 battlePager:"973ca7012d8e94da97506cd39dfbb2a45eaae6e382607b650533d4f5077d840d",
 coop:"e11a8cf2c3de7348495dea5cdcaa25e0c153541c4ed63f044b6c174bc5b703df",
 coopDetail:"f2d55873a9281213ae27edc171e2b19131b3021a2ae263757543cdd3bf015cc8",
 coopPager:"4bf516ccfd9a3f4efc32b215c59ae42c2a06dd2d8f73de95c2676dea6db74446",
 weaponRecords:"a329d22727dbec795dcfa1fa93804756a62542dc0a96dfb94c0f710068a2eb38",
 stageRecords:"c8b31c491355b4d889306a22bd9003ac68f8ce31b2d5345017cdd30a2c8056f3",
 ownedGear:"45a4c343d973864f7bb9e9efac404182be1d48cf2181619505e9b7cd3b56a6e8",
 catalog:"40b62e4734f22a6009f1951fc1d03366b14a70833cb96a9a46c0e9b7043c67ef",
 festRecords:"2e2faf16315ace9e4bc83cf11d5a2598292d36c9192a7ab1bf758d2f8fee2870",
 festDetail:"a9ed80479a684972bf491ae328ea7f2f50c7064bdbe2f5b8255f3ae116f476d2",
 albumPhotos:"903bd1344473a7221867315d0d897ac36604f52064b62a9510a394f2e62fa9c8",
 heroRecord:"71019ce4389463d9e2a71632e111eb453ca528f4f794aefd861dff23d9c18147",
 historyRecord:"a654ecc80161a7ca5c38761c1d9e502d405eae764e2d343618b9c74b1dc0a80f",
 challengeJourney:"4bab7a084fc42a2fe22d78498ce7e429dc9b0c994db87985bdf64a1566612b03",
 journeyDetail:"ed634e52cd478ebc9d77d84831665aabfac14ac74bb343aa73c310539894169a",
 savedOutfits:"5b32bb88c47222522d2bc3643b92759644f890a70189a0884ea2d456a8989342",
 salmonEvents:"56f989a59643642e0799c90d3f6d0457f5f5f72d4444dfae87043c4a23d13043",
 salmonEventsPagination:"4e357d607d98fa3b0f919f3aa0061af717c55c16017e31040647159bdb14601b",
 xRanking:"b5b2b330269dc29181fc55e297cd759a36fc02270c879fab6362c3084fff78b2",
 xRankingRefetch:"5a469004feb402a1d44a10820b647def2d4eb320436f6add4431194a34d0b497",
 xRankingArRefetch:"0dc7b908c6d7ad925157a7fa60915523dab4613e6902f8b3359ae96be1ba175f",
 xRankingClRefetch:"485e5decc718feeccf6dffddfe572455198fdd373c639d68744ee81507df1a48",
 xRankingGlRefetch:"6ab0299d827378d2cae1e608d349168cd4db21dd11164c542d405ed689c9f622",
 xRankingLfRefetch:"ca55206629f2c9fab38d74e49dda3c5452a83dd02a5a7612a2520a1fc77ae228",
 eventRanking:"bf5cefda9fb6a7511fe4620a0be0c7492ca56ae10f41790cf490bbe8904fefea",
 eventRankingSeasonRefetch:"5b563e5fb86ff7e537cc1ed86485049a41a710ca79af9c38113d41dda1d54643",
 eventRankingPeriod:"ad4097d5fb900b01f12dffcb02228ef6c20ddbfba41f0158bb91e845335c708e"
};
const Q=SPLATNET_QUERY_IDS;
const nodes=v=>Array.isArray(v)?v:Array.isArray(v?.nodes)?v.nodes:Array.isArray(v?.edges)?v.edges.map(x=>x?.node||x).filter(Boolean):[];
export function mapJourneyDetailResponse(data){return data?.journey||data?.node||null;}
export function mapEventRankingPeriodResponse(data){return data?.rankingPeriod||data?.node||null;}
export function mapSalmonBigRunRecord(item){
 const startTime=item?.startTime||"",endTime=item?.endTime||"";
 return{id:"bigrun:"+String(item?.id||startTime||endTime||""),type:"ビッグラン",name:item?.coopStage?.name||"ビッグラン",image:{url:item?.coopStage?.image?.url||""},startTime,endTime,highestGrade:item?.highestGrade?.name||"",highestGradePoint:item?.highestGradePoint??null,highestJobScore:item?.highestJobScore??null,trophy:item?.trophy??null};
}
const date=(...values)=>{for(const v of values){if(v===undefined||v===null||v==="")continue;let d;if(typeof v==="number"||/^\d{10,13}$/.test(String(v))){let n=Number(v);if(n<1e12)n*=1000;d=new Date(n);}else d=new Date(v);if(!Number.isNaN(d.getTime()))return d.toISOString();}return "";};
const color=v=>{if(!v||![v.r,v.g,v.b].every(n=>Number.isFinite(Number(n))))return "";const raw=[v.r,v.g,v.b].map(Number),normalized=raw.every(n=>n>=0&&n<=1),channels=raw.map(n=>Math.round(Math.max(0,Math.min(normalized?1:255,n))*(normalized?255:1))),alpha=v.a===undefined||v.a===null?1:Math.max(0,Math.min(1,Number(v.a)));return alpha<1?"rgba("+channels.join(",")+","+alpha+")":"rgb("+channels.join(",")+")";};
const isKnockout=v=>!!v&&String(v).toUpperCase()!=="NEITHER"&&String(v).toUpperCase()!=="NONE"&&v!==false;
export function mapSplatnetFriend(friend){
 const rawState=friend?.onlineState;
 const hasState=typeof rawState==="string"&&rawState.length>0;
 const state=hasState?rawState.toUpperCase():"UNKNOWN";
 const status=({
  OFFLINE:"オフライン",ONLINE:"オンライン",
  VS_MODE_MATCHING:"バトルマッチング中",VS_MODE_FIGHTING:"バトル中",
  COOP_MODE_MATCHING:"バイトマッチング中",COOP_MODE_FIGHTING:"バイト中",
  MINI_GAME_PLAYING:"ミニゲーム中"
 })[state]||"状態不明";
 const online=state==="OFFLINE"?false:["ONLINE","VS_MODE_MATCHING","COOP_MODE_MATCHING","MINI_GAME_PLAYING","VS_MODE_FIGHTING","COOP_MODE_FIGHTING"].includes(state)?true:null;
 return{
  id:String(friend?.id||friend?.playerName||friend?.nickname||""),
  name:friend?.playerName||friend?.nickname||"",
  nickname:friend?.nickname||"",
  playerName:friend?.playerName||"",
  icon:friend?.userIcon?.url||"",
  online,status,onlineState:state,
  mode:friend?.vsMode?.name||"",
  rule:friend?.coopRule||"",
  voiceChat:friend?.isVcEnabled===true
 };
}
const battleTypeName=v=>({REGULAR:"レギュラーマッチ",BANKARA:"バンカラマッチ",X_MATCH:"Xマッチ",XMATCH:"Xマッチ",FEST:"フェスマッチ",FEST_TRICOLOR:"トリカラマッチ",LEAGUE:"イベントマッチ",PRIVATE:"プライベートマッチ"}[String(v||"").toUpperCase()]||"バトル");
function battleModeNumber(item){const raw=String(item?.vsMode?.id||item?.modeId||"");let decoded=raw;try{decoded=atob(raw);}catch{}const match=/VsMode-(\d+)/.exec(decoded);return match?Number(match[1]):NaN;}
const battleModeCode=item=>{const raw=String(item?.vsMode?.mode||item?.vsMode?.name||"").toUpperCase();if(["REGULAR","BANKARA","X_MATCH","XMATCH","LEAGUE","FEST","PRIVATE"].includes(raw))return raw;let id=String(item?.vsMode?.id||"");try{id=atob(id);}catch{}const m=/VsMode-(\d+)/.exec(id);const n=m?Number(m[1]):NaN;return ({1:"REGULAR",6:"FEST",7:"FEST",8:"FEST",2:"BANKARA",51:"BANKARA",3:"X_MATCH",4:"LEAGUE",5:"PRIVATE"})[n]||"";};
const normalizeBattleMode=(value,fallback="REGULAR")=>{const raw=String(value||"").toUpperCase();return ["REGULAR","BANKARA","X_MATCH","XMATCH","LEAGUE","FEST","PRIVATE"].includes(raw)?(raw==="XMATCH"?"X_MATCH":raw):fallback;};
function canonicalBattleHistoryId(id,modeId){
 try{
  const decoded=atob(String(id));if(!decoded.includes("RECENT"))return id;
  const mode=({REGULAR:"REGULAR",BANKARA:"BANKARA",X_MATCH:"XMATCH",XMATCH:"XMATCH",LEAGUE:"LEAGUE",FEST:"FEST",PRIVATE:"PRIVATE"})[battleModeCode({vsMode:{id:modeId}})];
  return mode?btoa(decoded.replace("RECENT",mode)):id;
 }catch{return id;}
}
export function normalizeSalmonJobType(value){
 const raw=typeof value==='object'&&value!==null?String(value.name||value.id||value.mode||value.label||''):String(value??'');
 const code=raw.toUpperCase().replace(/[\s_-]/g,'');
 if(/REGULAR/.test(code)||/レギュラー|通常/.test(raw))return '通常バイト';
 if(/BIGRUN/.test(code)||/ビッグラン/.test(raw))return 'ビッグラン';
 if(/TEAMCONTEST/.test(code)||/バイトチームコンテスト|バチコン/.test(raw))return 'バイトチームコンテスト';
 return raw||'サーモンラン';
}
const salmonTypeName=normalizeSalmonJobType;
async function query(id,variables,ctx,languageOverride=null){
 if(!ctx?.webServiceToken||!ctx?.bulletToken)throw Error("splatnet_tokens_missing");
 const language=languageOverride||ctx.language||"ja-JP",country=languageOverride?String(languageOverride).slice(-2):(ctx.country||"JP");
 const origin="https://api.lp1.av5ja.srv.nintendo.net";
 const referer=origin+"/?"+new URLSearchParams({lang:language,na_country:country,na_lang:language}).toString();
 const headers={
  "Accept":"*/*","Content-Type":"application/json","User-Agent":UA,
  "X-Requested-With":"com.nintendo.znca","X-Web-View-Ver":ctx.version,
  "X-NACOUNTRY":country,"Accept-Language":language,
  "Authorization":"Bearer "+ctx.bulletToken,
  "Cookie":"_gtoken="+ctx.webServiceToken+"; _dnt=1",
  "Origin":origin,"Referer":referer,
  "Sec-Fetch-Dest":"empty","Sec-Fetch-Mode":"cors","Sec-Fetch-Site":"same-origin"
 };
 const body={variables:variables||{},extensions:{persistedQuery:{version:1,sha256Hash:id}}};
 const r=await fetch(API,{method:"POST",headers,body:JSON.stringify(body),signal:AbortSignal.timeout(18000)});
 const raw=await r.text();
 const d=(()=>{try{return JSON.parse(raw);}catch{return null;}})();
 if(r.status===401)throw Error("splatnet_token_invalid");
 if(r.status===429)throw Error("splatnet_rate_limited");
 if(!r.ok){
  const apiCode=d?.errors?.[0]?.extensions?.code;
  const apiMessage=d?.errors?.[0]?.message;
  const trimmed=raw.trimStart();
  const bodyClass=!raw.trim()?"EMPTY":/^</.test(trimmed)&&/<html[\s>]/i.test(trimmed.slice(0,300))?"HTML":d?"JSON_OTHER":/^[\[{]/.test(trimmed)?"JSON_INVALID":"TEXT_OR_BINARY";
  const detail=typeof apiCode==="string"&&/^[A-Z0-9_]{1,40}$/.test(apiCode)?apiCode:typeof apiMessage==="string"&&/^[A-Za-z0-9 _.-]{1,60}$/.test(apiMessage)?apiMessage.trim().replace(/[ .-]+/g,"_").toUpperCase():bodyClass;
  const diagnosticHeaders=["x-bullettoken-remaining","x-be-version","x-request-id","x-amz-cf-pop","x-cache","via","date"]; const responseHeaderValues=Object.fromEntries(diagnosticHeaders.map(name=>[name,r.headers.get(name)]).filter(([,value])=>value!==null)); console.error("[splatnet] GraphQL request rejected",{httpStatus:r.status,queryId:id,webViewVersion:ctx.version||"missing",requestBodyLength:JSON.stringify(body).length,requestVariableKeys:Object.keys(variables||{}).sort(),contentType:r.headers.get("Content-Type")||"unknown",bodyLength:raw.length,bodyClass,server:r.headers.get("Server")||"unknown",cfRayPresent:!!r.headers.get("CF-Ray"),responseHeaderNames:Array.from(r.headers.keys()).sort(),responseHeaderValues});
  throw Error("splatnet_query_http_"+r.status+"_"+detail);
 }
 if(!d||!d.data){
  const errors=(Array.isArray(d?.errors)?d.errors:[]).slice(0,3).map(error=>({
   code:typeof error?.extensions?.code==="string"?error.extensions.code:"",
   path:Array.isArray(error?.path)?error.path.slice(0,4):[]
  }));
  const firstCode=String(d?.errors?.[0]?.extensions?.code||"").toUpperCase();
  console.error("[splatnet] GraphQL response rejected",{queryId:id,httpStatus:r.status,hasData:!!d?.data,errorCount:d?.errors?.length||0,errors,topLevelKeys:d&&typeof d==="object"?Object.keys(d).slice(0,12):[]});
  if(firstCode.includes("RATE_LIMIT")||firstCode==="TOO_MANY_REQUESTS")throw Error("splatnet_rate_limited");
  if(["UNAUTHENTICATED","UNAUTHORIZED","INVALID_TOKEN","TOKEN_EXPIRED"].includes(firstCode))throw Error("splatnet_token_invalid");
  throw Error("splatnet_query_rejected");
 }
 if(Array.isArray(d.errors)&&d.errors.length){
  const errors=d.errors.slice(0,3).map(error=>({
   code:typeof error?.extensions?.code==="string"?error.extensions.code:"",
   path:Array.isArray(error?.path)?error.path.slice(0,4):[]
  }));
  const firstCode=String(d.errors[0]?.extensions?.code||"").toUpperCase();
  console.warn("[splatnet] GraphQL returned partial data",{queryId:id,errorCount:d.errors.length,errors});
  if(firstCode.includes("RATE_LIMIT")||firstCode==="TOO_MANY_REQUESTS")throw Error("splatnet_rate_limited");
  if(["UNAUTHENTICATED","UNAUTHORIZED","INVALID_TOKEN","TOKEN_EXPIRED"].includes(firstCode))throw Error("splatnet_token_invalid");
 }
 return d.data;
}
async function mapLimit(items,limit,fn){
 const out=new Array(items.length);let next=0;
 await Promise.all(Array.from({length:Math.min(limit,items.length)},async()=>{
  while(true){const i=next++;if(i>=items.length)return;out[i]=await fn(items[i],i);}
 }));
 return out;
}
const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));
function isTransientSplatnetError(error){
 const message=String(error?.message||"");
 return message==="splatnet_rate_limited"||/^splatnet_query_http_(408|425|429|500|502|503|504)_/.test(message)||["TimeoutError","AbortError"].includes(error?.name)||error instanceof TypeError;
}
async function withRateLimitRetry(run){
 for(let attempt=0;attempt<3;attempt++){
  try{return await run();}catch(error){
   if(!isTransientSplatnetError(error)||attempt===2)throw error;
   await wait([900,1800][attempt]);
  }
 }
 throw Error("splatnet_query_failed");
}

export async function fetchSplatnetFeature(ctx,feature){
 const run=(id,variables={})=>withRateLimitRetry(()=>query(id,variables,ctx));

 if(feature==="playerRecords"){
  const data=await run(Q.historyRecord),root=data?.data||data||{},player=root?.currentPlayer||root?.player||{},p=root?.playHistory||player?.playHistory||{};
  const max={ar:p.xMatchMaxAr||null,cl:p.xMatchMaxCl||null,gl:p.xMatchMaxGl||null,lf:p.xMatchMaxLf||null};
  const weaponHistory=nodes(p.weaponHistory).flatMap(history=>{const categoryByWeapon=new Map(),categories=nodes(history.weaponCategories);for(const category of categories){for(const entry of nodes(category.weapons)){const id=String(entry.weapon?.id||"");if(id)categoryByWeapon.set(id,{categoryId:String(category.weaponCategory?.id||""),categoryName:category.weaponCategory?.name||"",categoryUtilRatio:category.utilRatio??null});}}const entries=nodes(history.weapons).length?nodes(history.weapons):categories.flatMap(category=>nodes(category.weapons));return entries.map(entry=>{const weapon=entry.weapon||entry,id=String(weapon.id||""),category=categoryByWeapon.get(id)||{};return{id,name:weapon.name||"",image:{url:weapon.image?.url||""},utilRatio:entry.utilRatio??null,seasonName:history.seasonName||"",isMonthly:history.isMonthly===true,categoryId:category.categoryId||"",categoryName:category.categoryName||"",categoryUtilRatio:category.categoryUtilRatio??null,startTime:history.startTime||"",endTime:history.endTime||""};});});
  return{items:[{id:"player-overall",name:player.name||"プレイヤー総合記録",image:{url:player.userIcon?.url||""},currentPlayer:{name:player.name||"",byname:player.byname||"",nameId:player.nameId??null,weapon:player.weapon?.name||"",weaponImage:{url:player.weapon?.image?.url||player.weapon?.image2d?.url||""},equippedGear:[["頭",player.headGear],["服",player.clothingGear],["靴",player.shoesGear]].map(([part,gear])=>gear?{part,name:gear.name||"",image:{url:gear.image?.url||""},brand:{name:gear.brand?.name||"",image:{url:gear.brand?.image?.url||""}},primaryGearPower:gear.primaryGearPower?{name:gear.primaryGearPower.name||"",image:{url:gear.primaryGearPower.image?.url||""}}:null,additionalGearPowers:nodes(gear.additionalGearPowers).map(power=>({name:power.name||"",image:{url:power.image?.url||""}}))}:null).filter(Boolean),nameplate:{background:{image:{url:player.nameplate?.background?.image?.url||""}},badges:nodes(player.nameplate?.badges).map(badge=>({id:String(badge.id||""),image:{url:badge.image?.url||""}}))}},playHistory:{winCountTotal:p.winCountTotal??null,battleNumTotal:p.battleNumTotal??null,paintPointTotal:p.paintPointTotal??null,gameStartTime:p.gameStartTime||"",currentTime:p.currentTime||"",rank:p.rank??null,udemae:p.udemae??null,udemaeMax:p.udemaeMax??null,bankaraMatchOpenPlayHistory:p.bankaraMatchOpenPlayHistory||null,leagueMatchPlayHistory:p.leagueMatchPlayHistory||null},xMatchMax:max,xMatchRanks:{ar:p.xMatchRankAr??null,cl:p.xMatchRankCl??null,gl:p.xMatchRankGl??null,lf:p.xMatchRankLf??null},xMatchSeasonHistory:nodes(p.xMatchSeasonHistory).map(x=>({season:x.xRankingSeason?.name||x.seasonName||"",powerAr:x.powerAr??null,powerCl:x.powerCl??null,powerGl:x.powerGl??null,powerLf:x.powerLf??null,rankAr:x.rankAr??null,rankCl:x.rankCl??null,rankGl:x.rankGl??null,rankLf:x.rankLf??null})),weaponHistory,frequentlyUsedWeapons:nodes(p.frequentlyUsedWeapons).map(x=>({id:String(x.id||""),name:x.name||"",image:{url:x.image?.url||""}})),badges:nodes(p.allBadges).map(x=>({id:String(x.id||""),name:x.description||"",image:{url:x.image?.url||""}}))}]};
 }
 if(feature==="challengeJourney"){
  const data=await run(Q.challengeJourney),connection=data?.challenge?.challengeJourneys,journeys=nodes(connection);
  let partial=connection?.pageInfo?.hasNextPage===true,detailFailures=0;
  const items=await mapLimit(journeys,2,async journey=>{
   let detail=null;
   try{const result=await run(Q.journeyDetail,{journeyId:journey.id});detail=mapJourneyDetailResponse(result);if(!detail)detailFailures++;}
   catch(error){detailFailures++;console.warn("[splatnet] challenge journey detail unavailable",String(error?.message||"journey_detail_failed"));}
   const source=detail||journey;
   return{id:String(source.id||journey.id||""),name:source.name||journey.name||"",subName:source.subName||journey.subName||"",image:{url:source.image?.url||journey.image?.url||""},state:source.state||journey.state||"",desc:source.desc||"",gratitude:source.gratitude??null,challengeCount:source.challengeCount??journey.challengeCount??null,supportedCount:source.supportedCount??journey.supportedCount??null,currentPaintPoint:data?.challenge?.currentPaintPoint??null,reward:source.reward?.gear?{name:source.reward.gear.name||"",image:{url:source.reward.gear.image?.url||""}}:null,challenges:nodes(source.challenges).map(challenge=>{const reward=challenge.reward||null,assets=[...(Array.isArray(reward?.downloadImages)?reward.downloadImages:[]).map(asset=>({url:asset?.url||"",variant:asset?.variant||"",bgColor:""})),...(Array.isArray(reward?.downloadIcons)?reward.downloadIcons:[]).map(asset=>({url:asset?.url||"",variant:"",bgColor:asset?.bgColor||""}))].filter(asset=>asset.url);return{id:String(challenge.id||""),name:challenge.name||"",challengeNumber:challenge.challengeNumber??null,goalPoint:challenge.goalPoint??null,isSupported:challenge.isSupported===true,image:{url:challenge.image?.url||""},reward:reward?{type:reward.__typename||"",id:String(reward.id||""),name:reward.name||"",byname:reward.byname||"",image:{url:reward.sampleImage?.url||reward.image?.url||assets[0]?.url||""},assets}:null};})};
  });
  partial=partial||detailFailures>0;
  return{items:items.filter(item=>item.id),partial,detailFailures,pageInfo:connection?.pageInfo||null};
 }
 if(feature==="savedOutfits"){
  const data=await run(Q.savedOutfits),connection=data?.myOutfits,items=nodes(connection);
  return{items:items.map((outfit,index)=>({id:String(outfit.id||outfit.index||index),name:"コーディネート "+String(outfit.index??index+1),index:outfit.index??index+1,controlOptionConsole:outfit.controlOptionConsole||null,controlOptionHandheld:outfit.controlOptionHandheld||null,headGear:outfit.headGear||outfit.currentHeadGear||null,clothingGear:outfit.clothingGear||outfit.currentClothingGear||null,shoesGear:outfit.shoesGear||outfit.currentShoesGear||null,weapon:outfit.weapon||outfit.currentWeapon||null})),partial:connection?.pageInfo?.hasNextPage===true,pageInfo:connection?.pageInfo||null};
 }
 if(feature==="salmonEvents"){
  const data=await run(Q.salmonEvents),record=data?.coopRecord||{},connection=record.bigRunRecord?.records;
  const bigRuns=nodes(connection).map(mapSalmonBigRunRecord);
  const pageInfo=connection?.pageInfo||null;
  // The persisted query's generated variable type is unknown. Do not guess cursor/first arguments.
  const partial=pageInfo?.hasNextPage===true;
  const contest=record.teamContestRecord||{};
  const hasContest=["attend","bronze","silver","gold"].some(key=>contest[key]!==null&&contest[key]!==undefined);
  if(hasContest)bigRuns.push({id:"team-contest:summary",type:"バイトチームコンテスト",name:"バイトチームコンテスト",attend:contest.attend??null,bronze:contest.bronze??null,silver:contest.silver??null,gold:contest.gold??null});
  return{items:bigRuns,partial,pageInfo};
 }
if(feature==="xRanking"){
  const data=await run(Q.xRanking),ranking=data?.xRanking||{};
  let seasonData=ranking,partial=false;
  try{const refetched=await run(Q.xRankingRefetch);if(refetched?.xRanking)seasonData=refetched.xRanking;}
  catch(error){partial=true;console.warn("[splatnet] X ranking season history unavailable",String(error?.message||"x_ranking_seasons_failed"));}
  const currentSeason=ranking.currentSeason||seasonData.currentSeason||{};
  const seasons=[currentSeason,...nodes(seasonData.pastSeasons)].filter(season=>season?.id);
  const uniqueSeasons=[...new Map(seasons.map(season=>[String(season.id),season])).values()];
  const snapshotAt=new Date().toISOString(),items=[];
  const rules=[["ar","ガチエリア","xRankingAr","xRankingArRefetch"],["gl","ガチホコバトル","xRankingGl","xRankingGlRefetch"],["lf","ガチヤグラ","xRankingLf","xRankingLfRefetch"],["cl","ガチアサリ","xRankingCl","xRankingClRefetch"]];
  for(const season of uniqueSeasons){
   for(const [code,label,key,queryKey] of rules){
    let cursor=null,pages=0,fetched=0,hasMore=false;const seenHolders=new Set();
    try{
     while(pages<10){
      const page=await run(Q[queryKey],{cursor,count:100,first:100,id:String(season.id)}),connection=page?.node?.[key]||page?.[key];
      if(!connection){partial=true;break;}
      const holders=nodes(connection);
      for(const holder of holders){
       const holderId=String(holder.id||holder.rank||items.length),holderKey=String(holder.rank??holderId);
       if(seenHolders.has(holderKey))continue;seenHolders.add(holderKey);
       items.push({id:snapshotAt+":"+String(season.id)+":"+code+":"+holderId,snapshotAt,seasonId:String(season.id),seasonName:season.name||season.seasonName||"",seasonStart:season.startTime||"",seasonEnd:season.endTime||"",rule:label,ruleCode:code,rank:holder.rank??null,rankDiff:holder.rankDiff??null,name:holder.name||"",nameId:holder.nameId||"",byname:holder.byname||"",xPower:holder.xPower??holder.power??null,image:{url:holder.nameplate?.background?.image?.url||""},nameplate:{background:{image:{url:holder.nameplate?.background?.image?.url||""}},badges:nodes(holder.nameplate?.badges).map(badge=>({id:String(badge.id||""),image:{url:badge.image?.url||""}}))},weapon:holder.weapon?.name||"",weaponImage:holder.weapon?.image?.url||holder.weapon?.image2d?.url||"",subWeapon:{name:holder.weapon?.subWeapon?.name||"",image:{url:holder.weapon?.subWeapon?.image?.url||""}},specialWeapon:{name:holder.weapon?.specialWeapon?.name||"",image:{url:holder.weapon?.specialWeapon?.image?.url||""}},weaponTop:holder.weaponTop??null,isMyself:false});
      }
      fetched+=holders.length;
      const info=connection.pageInfo||{};pages++;
      hasMore=!!(info.hasNextPage&&info.endCursor&&info.endCursor!==cursor);
      if(!hasMore)break;
      cursor=info.endCursor;
     }
     if(hasMore)partial=true;
    }catch(error){partial=true;console.warn("[splatnet] X ranking rule page unavailable",code,season.name||season.id,String(error?.message||"x_ranking_page_failed"));}
    if(fetched===0&&String(season.id)===String(currentSeason.id)){
     for(const holder of nodes(season[key])){
      const holderId=String(holder.id||holder.rank||items.length),holderKey=String(holder.rank??holderId);
      if(seenHolders.has(holderKey))continue;seenHolders.add(holderKey);
      items.push({id:snapshotAt+":"+String(season.id)+":"+code+":"+holderId,snapshotAt,seasonId:String(season.id),seasonName:season.name||season.seasonName||"",seasonStart:season.startTime||"",seasonEnd:season.endTime||"",rule:label,ruleCode:code,rank:holder.rank??null,rankDiff:holder.rankDiff??null,name:holder.name||"",nameId:holder.nameId||"",byname:holder.byname||"",xPower:holder.xPower??holder.power??null,image:{url:holder.nameplate?.background?.image?.url||""},nameplate:{background:{image:{url:holder.nameplate?.background?.image?.url||""}},badges:nodes(holder.nameplate?.badges).map(badge=>({id:String(badge.id||""),image:{url:badge.image?.url||""}}))},weapon:holder.weapon?.name||"",weaponImage:holder.weapon?.image?.url||holder.weapon?.image2d?.url||"",subWeapon:{name:holder.weapon?.subWeapon?.name||"",image:{url:holder.weapon?.subWeapon?.image?.url||""}},specialWeapon:{name:holder.weapon?.specialWeapon?.name||"",image:{url:holder.weapon?.specialWeapon?.image?.url||""}},weaponTop:holder.weaponTop??null,isMyself:false});
     }
    }
   }
  }
  const own=ranking.player||seasonData.player||{};
  items.unshift({id:"self:summary:"+String(currentSeason.id||"current")+":"+snapshotAt,snapshotAt,seasonId:String(currentSeason.id||""),seasonName:currentSeason.name||"",seasonStart:currentSeason.startTime||"",seasonEnd:currentSeason.endTime||"",name:own.name||"自分のX記録",isSummary:true,image:{url:own.userIcon?.url||""},stats:{ar:own.statsAr||null,cl:own.statsCl||null,gl:own.statsGl||null,lf:own.statsLf||null},lastUpdateTime:currentSeason.lastUpdateTime||"",region:ranking.region||seasonData.region||""});
  return{items,partial};
 }
 if(feature==="eventRanking"){
  const data=await run(Q.eventRanking),seasons=nodes(data?.leagueMatchRankingSeasons),periods=[];
  let partial=false,groupPageFailures=0,periodDetailFailures=0;
  for(const season of seasons){
   const groups=nodes(season.leagueMatchRankingTimePeriodGroups),seenGroups=new Set(groups.map(group=>String((group?.node||group)?.id||"")).filter(Boolean));
   let pageInfo=season.leagueMatchRankingTimePeriodGroups?.pageInfo||null,pages=0,lastCursor=null;
   while(pageInfo?.hasNextPage&&pageInfo.endCursor&&season.id&&pages<20){
    const nextCursor=String(pageInfo.endCursor);
    if(nextCursor===lastCursor){partial=true;groupPageFailures++;break;}
    try{
     const page=await run(Q.eventRankingSeasonRefetch,{cursor:nextCursor,first:5,id:String(season.id)}),refetched=page?.node||null;
     if(!refetched){partial=true;groupPageFailures++;break;}
     for(const group of nodes(refetched.leagueMatchRankingTimePeriodGroups)){
      const node=group?.node||group,key=String(node?.id||"");
      if(!key||!seenGroups.has(key)){groups.push(group);if(key)seenGroups.add(key);}
     }
     lastCursor=nextCursor;
     pageInfo=refetched.leagueMatchRankingTimePeriodGroups?.pageInfo||null;
     pages++;
    }catch(error){
     partial=true;groupPageFailures++;
     console.warn("[splatnet] event ranking group pagination stopped",String(error?.message||"event_ranking_pagination_failed"));
     break;
    }
   }
   if(pageInfo?.hasNextPage)partial=true;
   for(const edge of groups){
    const group=edge?.node||edge,setting=group?.leagueMatchSetting||{};
    for(const period of nodes(group?.timePeriods))periods.push({id:String(period.id||""),seasonId:String(season.id||""),seasonName:season.seasonName||season.name||"",eventName:setting.leagueMatchEvent?.name||"",ruleName:setting.vsRule?.name||"",startTime:period.startTime||"",endTime:period.endTime||""});
   }
  }
  const uniquePeriods=[...new Map(periods.filter(period=>period.id).map(period=>[period.id,period])).values()];
  const detailed=await mapLimit(uniquePeriods,2,async period=>{
   try{
    const result=await run(Q.eventRankingPeriod,{eventMatchRankingPeriodId:period.id}),node=mapEventRankingPeriodResponse(result);
    if(!node){periodDetailFailures++;return period;}
    return{...period,eventDescription:node.leagueMatchSetting?.leagueMatchEvent?.desc||"",regulation:node.leagueMatchSetting?.leagueMatchEvent?.regulation||"",regulationUrl:node.leagueMatchSetting?.leagueMatchEvent?.regulationUrl||"",stages:nodes(node.leagueMatchSetting?.vsStages).map(stage=>({name:stage.name||"",image:{url:stage.image?.url||""}})),teams:nodes(node.teams).map(team=>({id:String(team.id||""),composition:team.teamComposition??null,rankings:nodes(team.details).map(entry=>({rank:entry.rank??null,power:entry.power??null,players:nodes(entry.players).map(player=>({name:player.name||"",nameId:player.nameId||"",byname:player.byname||"",nameplate:{background:{image:{url:player.nameplate?.background?.image?.url||""}},badges:nodes(player.nameplate?.badges).map(badge=>({id:String(badge.id||""),image:{url:badge.image?.url||""}}))},weapon:player.weapon?.name||"",weaponImage:player.weapon?.image?.url||player.weapon?.image2d?.url||player.weapon?.image2dThumbnail?.url||"",subWeapon:{name:player.weapon?.subWeapon?.name||"",image:{url:player.weapon?.subWeapon?.image?.url||""}},specialWeapon:{name:player.weapon?.specialWeapon?.name||"",image:{url:player.weapon?.specialWeapon?.image?.url||""}}}))}))}))};
   }catch(error){periodDetailFailures++;console.warn("[splatnet] event ranking period unavailable",String(error?.message||"event_period_failed"));return period;}
  });
  partial=partial||periodDetailFailures>0;
  return{items:detailed,partial,groupPageFailures,periodDetailFailures};
 }
 if(feature==="weaponRecords"){
  const data=await run(Q.weaponRecords),rows=nodes(data?.weaponRecords),categories=new Map(nodes(data?.weaponCategories).flatMap(category=>[[String(category.id),category.name],[String(category.weaponCategoryId),category.name]]));
  return{items:rows.filter(item=>item?.stats).map(item=>({id:String(item.id||item.weaponId||""),weaponId:item.weaponId??null,name:item.name||"",image:{url:item.image2d?.url||item.image3d?.url||""},categoryId:item.weaponCategory?.weaponCategoryId??item.weaponCategory?.id??null,categoryName:categories.get(String(item.weaponCategory?.id||""))||categories.get(String(item.weaponCategory?.weaponCategoryId||""))||"",subWeapon:item.subWeapon?{name:item.subWeapon.name||"",image:item.subWeapon.image?.url||item.subWeapon.imageUrl||""}:null,specialWeapon:item.specialWeapon?{name:item.specialWeapon.name||"",image:item.specialWeapon.image?.url||item.specialWeapon.imageUrl||""}:null,stats:item.stats?{lastUsedTime:item.stats.lastUsedTime??null,paint:item.stats.paint??null,level:item.stats.level??null,expToLevelUp:item.stats.expToLevelUp??null,win:item.stats.win??null,vibes:item.stats.vibes??null}:null}))};
 }
 if(feature==="stageRecords"){
  const data=await run(Q.stageRecords),rows=nodes(data?.stageRecords);
  return{items:rows.map(item=>({id:String(item.id||item.vsStageId||item.stageId||""),stageId:item.vsStageId??item.stageId??null,name:item.name||"",image:{url:item.image?.url||item.originalImage?.url||""},stats:item.stats?{lastPlayedTime:item.stats.lastPlayedTime??null,winRateTw:item.stats.winRateTw??null,winRateAr:item.stats.winRateAr??null,winRateCl:item.stats.winRateCl??null,winRateGl:item.stats.winRateGl??null,winRateLf:item.stats.winRateLf??null}:null}))};
 }
 if(feature==="ownedGear"){
  const data=await run(Q.ownedGear),items=[];
  for(const [category,key,idKey] of [["head","headGears","headGearId"],["clothing","clothingGears","clothingGearId"],["shoes","shoesGears","shoesGearId"]]){
   for(const item of nodes(data?.[key]))items.push({id:String(item.id||item[idKey]||""),gearId:item[idKey]??null,category,name:item.name||"",image:{url:item.image?.url||""},brand:item.brand?{id:item.brand.id||"",name:item.brand.name||"",image:item.brand.image?.url||""}:null,rarity:item.rarity??null,primaryGearPower:item.primaryGearPower?{name:item.primaryGearPower.name||"",image:item.primaryGearPower.image?.url||""}:null,additionalGearPowers:nodes(item.additionalGearPowers).map(power=>({id:power.gearPowerId||"",name:power.name||"",image:power.image?.url||""})),exp:item.stats?.exp??null});
  }
  return{items};
 }
 if(feature==="catalog"){
  const data=await run(Q.catalog);
  return{catalog:data?.catalog||null};
 }
 if(feature==="festRecords"){
  const data=await run(Q.festRecords),records=nodes(data?.festRecords);
  const detailed=await mapLimit(records,2,async fest=>{
   let detail=null;
   try{const result=await run(Q.festDetail,{festId:fest.id});detail=result?.fest||result?.node||null;}catch(error){console.warn("[splatnet] fest detail unavailable",String(error?.message||"fest_detail_failed"));}
   const source=detail||fest;
   return{id:String(fest.id||source.id||""),title:source.title||fest.title||"",image:{url:source.image?.url||fest.image?.url||""},startTime:source.startTime||fest.startTime||"",endTime:source.endTime||fest.endTime||"",state:source.state||fest.state||"",myTeam:source.myTeam||fest.myTeam||null,playerResult:source.playerResult||fest.playerResult||null,teams:nodes(source.teams||fest.teams).map(team=>({id:String(team.id||""),teamName:team.teamName||"",role:team.role||"",color:team.color||null,image:{url:team.image?.url||""},result:team.result||null}))};
  });
  return{items:detailed.filter(item=>item.id)};
 }
 if(feature==="albumPhotos"){
  const data=await run(Q.albumPhotos),items=nodes(data?.photoAlbum?.items);
  return{items:items.map(item=>({id:String(item.id||""),photoUrl:item.photo?.url||"",thumbnailUrl:item.thumbnail?.url||item.photo?.url||"",uploadedTime:item.uploadedTime||""})).filter(item=>item.id)};
 }
 if(feature==="heroRecord"){
  const data=await run(Q.heroRecord);
  return{heroRecord:data?.heroRecord||null};
 }
 throw Error("splatnet_feature_invalid");
}

function battleSummary(group,item,fallbackMode=""){
 const mode=battleModeCode(item)||fallbackMode,modeNumber=battleModeNumber(item),ruleCode=String(item.vsRule?.rule||"").toUpperCase(),rule=item.vsRule?.name||item.vsRule?.rule||"",stage=item.vsStage?.name||"",tricolor=mode==="FEST"&&(modeNumber===8||ruleCode==="TRI_COLOR"||/TRI[_ -]?COLOR|トリカラ/i.test(rule)),festMode=mode==="FEST"?({6:"オープン",7:"チャレンジ",8:"トリカラ"}[modeNumber]||""):"",bankaraMode=mode==="BANKARA"?String(item.bankaraMatch?.mode||item.bankaraMode||({2:"CHALLENGE",51:"OPEN"}[modeNumber])||"").toUpperCase():"",bankaraLabel=bankaraMode==="OPEN"?"バンカラマッチ（オープン）":bankaraMode==="CHALLENGE"?"バンカラマッチ（チャレンジ）":"バンカラマッチ";
 const eventTitle=[item.leagueMatchEvent?.name,item.event?.name,group.leagueMatchEvent?.name,group.event?.name,item.vsMode?.event?.name,group.leagueMatchEventName,item.eventName,group.eventName].find(v=>typeof v==="string"&&v.trim())||"";
 const judgement=String(item.judgement||"").toUpperCase();
 const sourceId=String(item.id||"");const normalizedId=canonicalBattleHistoryId(sourceId,String(item.vsMode?.id||""));
 return{id:normalizedId,sourceId,modeId:item.vsMode?.id||"",date:date(item.playedTime,group.startTime,group.endTime),mode:tricolor?"FEST_TRICOLOR":mode,bankaraMode,battleType:tricolor?"トリカラマッチ":mode==="BANKARA"?bankaraLabel:mode==="FEST"&&festMode?"フェスマッチ（"+festMode+"）":battleTypeName(mode),festMode,eventTitle,rule,ruleCode,stage,stageImage:item.vsStage?.image?.url||item.vsStage?.originalImage?.url||item.vsStage?.thumbnailImage?.url||"",result:judgement==="WIN"?"WIN":["LOSE","DEEMED_LOSE","EXEMPTED_LOSE"].includes(judgement)?"LOSE":judgement==="DRAW"?"DRAW":judgement||"—",knockout:isKnockout(item.knockout),myCount:item.myTeam?.result?.score??null,opponentCount:null,myPercent:item.myTeam?.result?.paintRatio??null,opponentPercent:null,myInkColor:color(item.myTeam?.color),players:[],detailStatus:"pending"};
}
function salmonSummary(group,item){
 const type=salmonTypeName(group.rule||group.mode||item.rule||"REGULAR");
 return{id:item.id,date:date(item.playedTime,group.startTime,group.endTime),type,jobType:type,mode:group.mode||"",rule:type,stage:item.coopStage?.name||"",result:"",resultWave:null,danger:null,dangerLevel:null,score:null,waves:[],players:[],detailStatus:"pending"};
}
function mapBattleDetail(summary,d){
 const x=d?.vsHistoryDetail;if(!x)return{...summary,detailStatus:"pending"};
 const asList=value=>Array.isArray(value)?value:nodes(value);
 const listedOther=asList(x.otherTeams);
 const teamCollection=asList(x.teams||x.teamResults||x.teamsResults);
 const isMineTeam=team=>team?.isMyTeam===true||team?.isMyself===true||String(team?.teamType||team?.side||"").toUpperCase()==="MY"||asList(team?.players||team?.members).some(player=>player?.isMyself===true);
 const my=x.myTeam||teamCollection.find(isMineTeam)||{};
 const others=listedOther.length?listedOther:teamCollection.filter(team=>team!==my&&!isMineTeam(team));
 const gearPower=v=>v?{name:v.name||v.id||v.power?.name||"",image:v.image?.url||v.image2d?.url||v.icon?.url||v.imageUrl||v.image_url||v.iconUrl||v.icon_url||""}:null; const gearItem=g=>g?{name:g.name||"",image:g.thumbnailImage?.url||g.originalImage?.url||"",powers:[gearPower(g.primaryGearPower),...asList(g.additionalGearPowers).map(gearPower)].filter(Boolean)}:null;
 const playerStat=(p,keys)=>{for(const source of [p?.result,p?.stats,p?.battleResult,p?.playerResult,p])for(const key of keys){const value=source?.[key];if(value!==undefined&&value!==null&&value!==""&&Number.isFinite(Number(value)))return Number(value);}return null;};
 const mapPlayer=(p,team,teamIndex,faction="",tricolorRole="")=>({
  name:p?.name||"",title:p?.byname||"",number:p?.nameId??p?.number??p?.playerNumber??p?.player_number??p?.profile?.nameId??p?.profile?.number??p?.player?.nameId??p?.player?.number??p?.playerInfo?.nameId??p?.playerInfo?.number??null,festGrade:p?.festGrade||"",festDragonCert:p?.festDragonCert||"",crown:p?.crown===true,isMyself:!!p?.isMyself,team,teamIndex,faction:faction||"",tricolorRole:tricolorRole||"",
  weapon:p?.weapon?{id:p.weapon.id||"",weaponId:p.weapon.weaponId??null,name:p.weapon.name||"",image:p.weapon.image2d?.url||p.weapon.image?.url||"",subWeapon:p.weapon.subWeapon?{name:p.weapon.subWeapon.name||"",image:p.weapon.subWeapon.image?.url||""}:null,specialWeapon:p.weapon.specialWeapon?{name:p.weapon.specialWeapon.name||"",image:p.weapon.specialWeapon.image?.url||""}:null}:null,
  icon:p?.userIcon?.url||p?.icon?.url||"",plate:p?.nameplate?.background?{name:p.nameplate.background.id||"",image:p.nameplate.background.image?.url||""}:null,
  badges:asList(p?.nameplate?.badges).map(b=>({name:b?.id||"",image:b?.image?.url||""})),
  gear:{head:gearItem(p?.headGear),clothes:gearItem(p?.clothingGear),shoes:gearItem(p?.shoesGear)},
  kill:playerStat(p,["kill","kills","killCount","splatCount"]),assist:playerStat(p,["assist","assists","assistCount"]),death:playerStat(p,["death","deaths","deathCount"]),specials:playerStat(p,["special","specials","specialCount","specialCountUsed","specialsUsed"]),
  ultraSignal:p?.result?.noroshiTry??p?.noroshiTry??p?.stats?.noroshiTry??p?.battleResult?.noroshiTry??p?.playerResult?.noroshiTry??null,paint:playerStat(p,["paint","paintPoint","paintPoints","paintPointCount"]),isDisconnected:p?.isDisconnected===true||p?.disconnected===true||String(p?.connectionState||p?.status||"").toUpperCase()==="DISCONNECTED"
 });
 const myPlayers=asList(my.players||my.members).map(p=>mapPlayer(p,"my",0,my.festTeamName||"",my.tricolorRole||""));
 const mappedOthers=others.map((team,index)=>({result:{score:team.result?.score??null,paintRatio:team.result?.paintRatio??null},color:color(team.color),faction:team.festTeamName||"",tricolorRole:team.tricolorRole||"",players:asList(team.players||team.members).map(p=>mapPlayer(p,"opponent",index+1,team.festTeamName||"",team.tricolorRole||""))}));
 let players=[...myPlayers,...mappedOthers.flatMap(team=>team.players)];
 if(!players.length&&teamCollection.length){
  players=teamCollection.flatMap((team,index)=>asList(team?.players||team?.members).map(p=>mapPlayer(p,isMineTeam(team)?"my":"opponent",index,team?.festTeamName||"",team?.tricolorRole||"")));
 }
 if(!players.length)players=asList(x.players||x.members).map((p,index)=>mapPlayer(p,String(p?.team||p?.teamType||"").toUpperCase()==="MY"?"my":"opponent",index,p?.festTeamName||"",p?.tricolorRole||""));
 const own=players.find(p=>p.isMyself)||null;
 const asPercent=normalizePaintPercent;
 const teamPaint=[my.result?.paintRatio,...others.map(t=>t.result?.paintRatio)].map(asPercent);
 const teamColors=[color(my.color),...others.map(t=>color(t.color))];
 const scores=others.map(t=>t.result?.score).filter(v=>v!==null&&v!==undefined).map(Number);
 const ratios=others.map(t=>t.result?.paintRatio).filter(v=>v!==null&&v!==undefined).map(Number);
 const ruleCode=String(x.vsRule?.rule||summary.ruleCode||"").toUpperCase(),modeId=x.vsMode?.id||summary.modeId||"",modeNumber=battleModeNumber({modeId}),isTricolor=modeNumber===8||ruleCode==="TRI_COLOR"||/TRI[_ -]?COLOR|トリカラ/i.test(String(x.vsRule?.name||summary.rule||"")),normalizedMode=normalizeBattleMode(x.vsMode?.mode,summary.mode==="FEST_TRICOLOR"?"FEST":summary.mode),festMode=normalizedMode==="FEST"?({6:"オープン",7:"チャレンジ",8:"トリカラ"}[modeNumber]||summary.festMode||""):"",bankaraMode=normalizedMode==="BANKARA"?String(x.bankaraMatch?.mode||summary.bankaraMode||({2:"CHALLENGE",51:"OPEN"}[modeNumber])||"").toUpperCase():"",bankaraLabel=bankaraMode==="OPEN"?"バンカラマッチ（オープン）":bankaraMode==="CHALLENGE"?"バンカラマッチ（チャレンジ）":"バンカラマッチ";
 const record={...summary,detailPayload:d,modeId,date:date(x.playedTime,summary.date),mode:isTricolor?"FEST_TRICOLOR":normalizedMode,bankaraMode,battleType:isTricolor?"トリカラマッチ":normalizedMode==="BANKARA"?bankaraLabel:normalizedMode==="FEST"&&festMode?"フェスマッチ（"+festMode+"）":battleTypeName(normalizedMode),festMode,eventTitle:[x.leagueMatch?.leagueMatchEvent?.name,x.leagueMatchEvent?.name,x.eventMatch?.event?.name,x.eventMatch?.name,x.leagueMatch?.event?.name,summary.eventTitle].find(v=>typeof v==="string"&&v.trim())||"",festMatch:x.festMatch?{dragonMatchType:x.festMatch.dragonMatchType||"",contribution:x.festMatch.contribution??null,jewel:x.festMatch.jewel??null,myFestPower:x.festMatch.myFestPower??null}:null,bankaraMatch:x.bankaraMatch?{mode:x.bankaraMatch.mode||"",earnedUdemaePoint:x.bankaraMatch.earnedUdemaePoint??null}:null,leagueMatch:x.leagueMatch?{teamId:x.leagueMatch.teamId||"",event:x.leagueMatch.leagueMatchEvent?{id:x.leagueMatch.leagueMatchEvent.id||"",name:x.leagueMatch.leagueMatchEvent.name||"",description:x.leagueMatch.leagueMatchEvent.desc||""}:null}:null,xMatch:x.xMatch?{entireXPower:x.xMatch.entireXPower??null,lastXPower:x.xMatch.lastXPower??null}:null,previousHistoryDetailId:x.previousHistoryDetail?.id||null,nextHistoryDetailId:x.nextHistoryDetail?.id||null,rule:x.vsRule?.name||summary.rule,ruleCode,stage:x.vsStage?.name||summary.stage,stageImage:x.vsStage?.image?.url||x.vsStage?.originalImage?.url||x.vsStage?.thumbnailImage?.url||summary.stageImage||"",result:(()=>{const judgement=String(x.judgement||summary.result).toUpperCase();return judgement==="WIN"?"WIN":["LOSE","DEEMED_LOSE","EXEMPTED_LOSE"].includes(judgement)?"LOSE":judgement==="DRAW"?"DRAW":judgement;})(),knockout:isKnockout(x.knockout),myCount:my.result?.score??summary.myCount,opponentCount:scores.length?scores.reduce((a,b)=>a+b,0):null,myPercent:asPercent(my.result?.paintRatio)??asPercent(summary.myPercent),opponentPercent:ratios.length?ratios.map(asPercent).reduce((a,b)=>a+(b??0),0):asPercent(summary.opponentPercent),teamPaint,teamColors,tricolor:isTricolor||others.length>1,myTeam:myPlayers,otherTeams:mappedOthers,myInkColor:color(my.color)||summary.myInkColor,opponentInkColor:teamColors[1]||"",players,kill:own?.kill??null,assist:own?.assist??null,death:own?.death??null,specials:own?.specials??null,paint:own?.paint??null,awards:asList(x.awards),duration:x.duration??x.matchDuration??x.playTime??null,powerStats:(()=>{const numeric=(...values)=>{for(const value of values)if(value!==undefined&&value!==null&&value!==""&&Number.isFinite(Number(value)))return Number(value);return null;};return{weaponChallenge:numeric(x.bankaraMatch?.weaponPower,x.bankaraMatch?.weaponChallengePower,x.weaponChallenge?.power,x.weaponChallenge?.weaponPower,x.weaponChallengePower,x.weaponChallengeMatch?.power,x.challengeMatch?.weaponChallengePower),xMatch:numeric(x.xMatch?.lastXPower,x.xMatch?.entireXPower,x.xMatch?.power,x.xMatchPower),bankara:numeric(x.bankaraMatch?.bankaraPower?.power,x.bankaraMatch?.bankaraPowerPower,x.bankaraPower,x.bankaraMatchPower),event:numeric(x.leagueMatch?.myLeaguePower,x.eventMatch?.eventPower,x.eventMatch?.power,x.leagueMatch?.eventPower,x.leagueMatch?.power,x.eventPower),fest:numeric(x.festMatch?.myFestPower,x.festMatch?.festPower,x.festPower)};})(),weaponChallengePower:x.bankaraMatch?.weaponPower??x.bankaraMatch?.weaponChallengePower??x.weaponChallenge?.power??x.weaponChallengePower??x.weaponChallengeMatch?.power??null,bankaraPower:x.bankaraMatch?.bankaraPower?.power??x.bankaraMatch?.bankaraPowerPower??x.bankaraPower??null,eventPower:x.leagueMatch?.myLeaguePower??x.eventMatch?.eventPower??x.eventMatch?.power??x.leagueMatch?.eventPower??x.leagueMatch?.power??x.eventPower??null,festPower:x.festMatch?.myFestPower??x.festMatch?.festPower??x.festPower??null,detailStatus:"complete"};
 record.detailStatus=isBattleDetailIncomplete(record)?"partial":"complete";
 return record;
}
export function mapHoragaiBattleDetail(payload){
 const item=payload?.vsHistoryDetail;
 if(!item||typeof item!=="object")return null;
 return mapBattleDetail(battleSummary({},item),payload);
}
function mapSalmonDetail(summary,d){
 const x=d?.coopHistoryDetail;if(!x)return{...summary,detailStatus:"pending"};
 const asList=value=>Array.isArray(value)?value:nodes(value);
 const mapWeapon=w=>typeof w==="string"?w:(w?{id:w.id||"",name:w.name||w.weaponName||"",image:w.image?.url||w.image2d?.url||""}:null);
 const mapPlayer=(entry,self)=>{
  const p=entry?.player||{},uniform=p.uniform||entry?.uniform||null;
  return{name:p.name||"",title:p.byname||"",number:p.nameId??p.number??p.playerNumber??p.player_number??p.profile?.nameId??p.profile?.number??p.player?.nameId??p.player?.number??p.playerInfo?.nameId??p.playerInfo?.number??null,isMyself:!!self||!!p.isMyself,icon:p.userIcon?.url||p.icon?.url||p.nameplate?.background?.image?.url||"",plate:p.nameplate?.background?{name:p.nameplate.background.id||"",image:p.nameplate.background.image?.url||""}:null,badges:asList(p.nameplate?.badges).map(b=>({name:b?.id||"",image:b?.image?.url||""})),suit:uniform?{name:uniform.name||"",image:uniform.image?.url||""}:null,weapons:asList(entry?.weapons).map(mapWeapon).filter(Boolean),special:mapWeapon(entry?.specialWeapon),gold:entry?.goldenDeliverCount??null,red:entry?.deliverCount??null,goldenAssist:entry?.goldenAssistCount??null,rescue:entry?.rescueCount??null,death:entry?.rescuedCount??null,revives:entry?.rescuedCount??null,defeatEnemyCount:entry?.defeatEnemyCount??null};
 };
 const mine=x.myResult?[mapPlayer(x.myResult,true)]:[];
 const members=asList(x.memberResults).filter(p=>!p?.player?.isMyself).map(p=>mapPlayer(p,false));
 const resultWave=x.resultWave===null||x.resultWave===undefined||x.resultWave===""?null:(Number.isFinite(Number(x.resultWave))?Number(x.resultWave):null);
 const rawBossResult=x.bossResult??x.exWave?.bossResult??x.exWaveResult??x.boss??null;
 const bossResultName=String(rawBossResult?.boss?.name||rawBossResult?.name||(typeof rawBossResult==="string"?rawBossResult:"")||summary.bossResult||summary.bossName||"").trim();
 const bossResultImage=rawBossResult?.boss?.image?.url||rawBossResult?.image?.url||summary.bossResultImage||"";
 const hasBossResult=!!rawBossResult?.boss||!!bossResultName;
 const isTeamContest=/TEAM_CONTEST|TEAM[_ -]*CONTEST|バイトチームコンテスト|バチコン/i.test(String(x.rule||summary.rule||summary.type||summary.jobType||""));
  const waves=asList(x.waveResults).map(w=>{
  const isExWave=!isTeamContest&&(w.isExWave===true||/EX[_ -]?WAVE/i.test(String(w.eventWave?.name||w.eventWave?.id||""))||(Number(w.waveNumber)===4&&hasBossResult));
  const wavePlayers=[...(w.myResult?[mapPlayer(w.myResult,true)]:[]),...asList(w.memberResults).filter(p=>!p?.player?.isMyself).map(p=>mapPlayer(p,false))];
  return{waveNumber:w.waveNumber,isExWave,clear:isExWave?(typeof x.bossResult?.hasDefeatBoss==="boolean"?x.bossResult.hasDefeatBoss:null):(resultWave===null?null:isSalmonWaveCleared(resultWave,Number(w.waveNumber))),quota:w.deliverNorm??null,delivered:w.teamDeliverCount??null,tide:w.waterLevel===0?"干潮":w.waterLevel===1?"通常":w.waterLevel===2?"満潮":"",eventWave:w.eventWave?.name||"",special:w.eventWave?.name||"",gold:w.goldenPopCount??null,specialWeapons:asList(w.specialWeapons).map(mapWeapon).filter(Boolean),players:wavePlayers};
 });
 const bossStats=asList(x.enemyResults).map(e=>({id:e.enemy?.id||"",name:e.enemy?.name||"",image:e.enemy?.image?.url||"",popCount:e.popCount??null,defeatCount:e.defeatCount??null,teamDefeatCount:e.teamDefeatCount??null}));
 const bosses={};for(const e of bossStats)if(e.name)bosses[e.name]=e.defeatCount;
 const linksAvailable=Object.prototype.hasOwnProperty.call(x,"previousHistoryDetail")&&Object.prototype.hasOwnProperty.call(x,"nextHistoryDetail");
 const playerResults=[x.myResult,...asList(x.memberResults)].filter(Boolean);
 const teamGold=playerResults.reduce((sum,p)=>sum+(Number(p.goldenDeliverCount)||0),0);
 const teamRed=playerResults.reduce((sum,p)=>sum+(Number(p.deliverCount)||0),0);
 const record={...summary,detailPayload:d,date:date(x.playedTime,summary.date),stage:x.coopStage?.name||summary.stage,stageImage:x.coopStage?.image?.url||"",result:resultWave===null?"":resultWave===0?"成功":"失敗",resultWave,danger:x.dangerRate??null,dangerLevel:x.dangerRate??null,score:x.jobScore??x.jobPoint??null,jobScore:x.jobScore??null,jobPoint:x.jobPoint??null,jobRate:x.jobRate??null,rule:x.rule||summary.rule||"",supplyWeapons:asList(x.weapons).map(mapWeapon).filter(Boolean),afterGradePoint:x.afterGradePoint??null,jobBonus:x.jobBonus??null,smellMeter:x.smellMeter??null,scenarioCode:x.scenarioCode||"",scale:x.scale?{gold:x.scale.gold??null,silver:x.scale.silver??null,bronze:x.scale.bronze??null}:null,evaluation:x.afterGrade?.name||"",gold:x.myResult?.goldenDeliverCount??null,red:x.myResult?.deliverCount??null,teamGold,teamRed,rescue:x.myResult?.rescueCount??null,players:[...mine,...members],waves,hasExWave:waves.some(w=>w.isExWave===true),bossResult:bossResultName,bossResultImage,bossDefeated:typeof rawBossResult?.hasDefeatBoss==="boolean"?rawBossResult.hasDefeatBoss:!!x.bossResult?.hasDefeatBoss,bossStats,bosses,previousHistoryDetailId:x.previousHistoryDetail?.id||null,nextHistoryDetailId:x.nextHistoryDetail?.id||null,historyLinksAvailable:linksAvailable,historyLinkVersion:linksAvailable?2:1,detailStatus:"complete"};
 record.detailStatus=isCoopDetailIncomplete(record)?"partial":"complete";
 return record;
}
export function mapHoragaiCoopDetail(payload){
 const item=payload?.coopHistoryDetail;
 if(!item||typeof item!=="object")return null;
 return mapSalmonDetail(salmonSummary({},item),payload);
}
export function salmonSpecialNames(summary,detailPayload=null){
 let record=summary||{};
 if(detailPayload){try{record=mapSalmonDetail(record,detailPayload);}catch{record=summary||{};}}
 const names=new Set(),add=value=>{
  const raw=typeof value==='string'?value:value&&typeof value==='object'?(value.name||value.weaponName||value.label||value.id||''):'';
  const name=String(raw||'').trim();if(name)names.add(name);
 };
 for(const player of Array.isArray(record.players)?record.players:[])add(player?.special??player?.specialWeapon??player?.assignedSpecial);
 add(record.special);add(record.specialWeapon);
 return [...names];
}
export {mapSalmonDetail};
export function mapCoopPager(pagerData){
 const pager=pagerData?.node||pagerData?.coopHistoryDetail;
 if(!pager||typeof pager!=="object"||
    !Object.prototype.hasOwnProperty.call(pager,"previousHistoryDetail")||
    !Object.prototype.hasOwnProperty.call(pager,"nextHistoryDetail")){
  throw Error("coop_pager_missing");
 }
 return pager;
}
export async function fetchSplatnetSummaries(ctx){
 const requests=[
  ["home",()=>query(Q.home,{naCountry:ctx.country||"JP"},ctx)],
  ["friends",()=>query(Q.friends,{},ctx)],
  ["latest",()=>query(Q.battles,{},ctx)],
  ["regular",()=>query(Q.regular,{},ctx)],
  ["bankara",()=>query(Q.bankara,{},ctx)],
  ["xmatch",()=>query(Q.xmatch,{},ctx)],
  ["event",()=>query(Q.event,{},ctx)],
  ["private",()=>query(Q.private,{},ctx)],
  ["coop",()=>query(Q.coop,{},ctx)]
 ];
 // Keep a small number of requests in flight and retry transient failures with backoff.
 const settled=await mapLimit(requests,2,async([key,run])=>{try{return{key,status:"fulfilled",value:await withRateLimitRetry(run)};}catch(error){return{key,status:"rejected",error};}});
 const results={};const failedQueryNames=[];
 for(const result of settled){if(result.status==="fulfilled")results[result.key]=result.value;else failedQueryNames.push(result.key);}
 const failures=failedQueryNames.length;
 const battleFields=[["latest","latestBattleHistories","REGULAR"],["regular","regularBattleHistories","REGULAR"],["bankara","bankaraBattleHistories","BANKARA"],["xmatch","xBattleHistories","X_MATCH"],["event","eventBattleHistories","LEAGUE"],["private","privateBattleHistories","PRIVATE"]];
 const battleMap=new Map();
 for(const [key,field,fallback] of battleFields){
  const root=results[key]?.[field];
  for(const group of nodes(root?.historyGroups))for(const item of nodes(group.historyDetails)){
   if(!item?.id)continue;
   const record=battleSummary(group,item,fallback),canonicalId=String(record.id||item.id),previous=battleMap.get(canonicalId);
   if(!previous||(!previous.date&&record.date))battleMap.set(canonicalId,record);
  }
 }
 const coopRoot=results.coop?.coopResult,coopMap=new Map();
 for(const group of nodes(coopRoot?.historyGroups))for(const item of nodes(group.historyDetails))if(item?.id)coopMap.set(String(item.id),salmonSummary(group,item));
 const battleRecords=[...battleMap.values()].sort((a,b)=>(Date.parse(b.date||"")||0)-(Date.parse(a.date||"")||0));
 const jobs=[...coopMap.values()].sort((a,b)=>(Date.parse(b.date||"")||0)-(Date.parse(a.date||"")||0));
 const battleQueries=["latest","regular","bankara","xmatch","event","private"];
 const failedBattleQueries=failedQueryNames.filter(name=>battleQueries.includes(name));
 if(failures===requests.length)throw Error("splatnet_data_unavailable");
 const player=results.home?.currentPlayer||{};
 const friendNodes=nodes(results.friends?.friends);
 const homeFriendNodes=nodes(results.home?.friends);
 const friendSource=results.friends?.friends?friendNodes:homeFriendNodes;
 const friends=friendSource.map(mapSplatnetFriend).filter(friend=>friend.name);
 const background=player.nameplate?.background;
 const badges=(player.nameplate?.badges||[]).filter(Boolean).map(b=>({name:b.id||"",image:b.image?.url||"",description:b.description||""}));
 const profileLevel=player.level??player.playerLevel??player.levelNumber??player.rankLevel??player.playerRank?.level??null;
 const profileRank=player.rank?.name??player.rank?.grade??player.rankName??player.udemae?.name??player.bankaraRank?.name??player.playerRank?.name??null;
 const profileXPower=player.xPower??player.xMatch?.xPower??player.xMatch?.lastXPower??null;
 return{profile:{name:ctx.nickname||player.name||"",title:player.byname||"",plate:background?{name:background.id||"",image:background.image?.url||""}:"",badges,icon:ctx.icon||player.userIcon?.url||"",level:profileLevel,rank:profileRank,xPower:profileXPower,updatedAt:new Date().toLocaleString("ja-JP")},friends,battles:battleRecords,jobs,counts:{friends:friends.length,battles:battleRecords.length,jobs:jobs.length},partial:{failedQueries:failures,failedQueryNames,successfulQueryNames:settled.filter(result=>result.status==="fulfilled").map(result=>result.key),queryStatus:Object.fromEntries(settled.map(result=>[result.key,result.status])),battleQueries:6,failedBattleQueries:failedBattleQueries.length,battleSourceCounts:Object.fromEntries(battleFields.map(([key,field])=>[key,nodes(results[key]?.[field]?.historyGroups).reduce((sum,group)=>sum+nodes(group?.historyDetails).length,0)])),friendQueryAvailable:!!results.friends?.friends,friendCount:friends.length,homeFriendFallback:!results.friends?.friends&&homeFriendNodes.length>0,coopAvailable:!!coopRoot,coopCount:jobs.length}};
}
export function mapBattlePager(pagerData){
 const pager=pagerData?.vsHistoryDetail||pagerData?.node;
 if(!pager||typeof pager!=="object"||
    !Object.prototype.hasOwnProperty.call(pager,"previousHistoryDetail")||
    !Object.prototype.hasOwnProperty.call(pager,"nextHistoryDetail")){
  throw Error("battle_pager_missing");
 }
 return pager;
}
export {mapBattleDetail};
export async function fetchSplatnetDetails(ctx,kind,items){
 if(!Array.isArray(items)||items.length<1||items.length>10)throw Error("splatnet_sync_batch_invalid");
 if(kind==="battle"){
  let nextRequestAt=0;
  const pacedQuery=(id,variables,languageOverride=null)=>withRateLimitRetry(async()=>{
   const startAt=Math.max(Date.now(),nextRequestAt);
   nextRequestAt=startAt+350;
   const delay=startAt-Date.now();
   if(delay>0)await wait(delay);
   return query(id,variables,ctx,languageOverride);
  });
  return mapLimit(items,2,async(item)=>{
  const summary={id:String(item.recordId||item.id||""),sourceId:String(item.id||""),modeId:String(item.modeId||""),detailStatus:"pending"};
  try{
   const vsResultId=convertBattleDetailId(summary.sourceId||summary.id,summary.modeId);
   const detailData=await pacedQuery(Q.battleDetail,{vsResultId});
   if(!detailData?.vsHistoryDetail)throw Error("battle_detail_missing");
   let fullDetail=detailData,linksAvailable=false,linkError="";
   const detailNode=detailData.vsHistoryDetail;
   const hasEmbeddedLinks=Object.prototype.hasOwnProperty.call(detailNode,"previousHistoryDetail")&&Object.prototype.hasOwnProperty.call(detailNode,"nextHistoryDetail");
   if(hasEmbeddedLinks)linksAvailable=true;
   else{
    try{
     const pagerData=await pacedQuery(Q.battlePager,{id:vsResultId});
     const pagerDetail=mapBattlePager(pagerData);
     fullDetail={...detailData,vsHistoryDetail:{...detailNode,...pagerDetail}};
     linksAvailable=true;
    }catch(error){
     if(error?.message==="splatnet_token_invalid")throw error;
     linkError=String(error?.message||"battle_pager_failed");
    }
   }
   const mapped=mapBattleDetail(summary,fullDetail);
   return{...mapped,historyLinkVersion:linksAvailable?2:1,historyLinksAvailable:linksAvailable,...(linkError?{historyLinkError:/^[A-Za-z0-9_.-]{1,80}$/.test(linkError)?linkError:"battle_pager_failed"}:{})};
  }catch(error){
   if(error?.message==="splatnet_token_invalid")throw error;
   const message=String(error?.message||"detail_fetch_failed");
   const safeError=/^[A-Za-z0-9_.-]{1,80}$/.test(message)?message:"detail_fetch_failed";
   console.warn("[splatnet] battle detail unavailable",{error:safeError});
   return{...summary,detailStatus:"failed",detailError:safeError,historyLinkVersion:1,historyLinksAvailable:false};
  }
  });
 }
 if(kind==="coop"){
  let nextRequestAt=0;
  const pacedQuery=(id,variables,languageOverride=null)=>withRateLimitRetry(async()=>{
   const startAt=Math.max(Date.now(),nextRequestAt);
   nextRequestAt=startAt+350;
   const delay=startAt-Date.now();
   if(delay>0)await wait(delay);
   return query(id,variables,ctx,languageOverride);
  });
  return mapLimit(items,2,async(item)=>{
   const summary={id:String(item.id||""),detailStatus:"pending"};
   try{
    const detailData=await pacedQuery(Q.coopDetail,{coopHistoryDetailId:summary.id});
    const detailNode=detailData?.coopHistoryDetail;
    if(!detailNode)throw Error("coop_detail_missing");
    const hasEmbeddedLinks=Object.prototype.hasOwnProperty.call(detailNode,"previousHistoryDetail")&&Object.prototype.hasOwnProperty.call(detailNode,"nextHistoryDetail");
    let fullDetail=detailData,linkError="";
    if(!hasEmbeddedLinks){
     try{
      const pagerData=await pacedQuery(Q.coopPager,{id:summary.id});
      const pager=mapCoopPager(pagerData);
      fullDetail={...detailData,coopHistoryDetail:{...detailNode,...pager}};
     }catch(error){
      if(error?.message==="splatnet_token_invalid")throw error;
      linkError=String(error?.message||"coop_pager_failed");
     }
    }
    const mapped=mapSalmonDetail(summary,fullDetail);
    return{...mapped,historyLinkVersion:mapped.historyLinksAvailable?2:1,...(linkError?{historyLinkError:/^[A-Za-z0-9_.-]{1,80}$/.test(linkError)?linkError:"coop_pager_failed"}:{})};
   }catch(error){
    if(error?.message==="splatnet_token_invalid")throw error;
    const message=String(error?.message||"detail_fetch_failed");
    const safeError=/^[A-Za-z0-9_.-]{1,80}$/.test(message)?message:"detail_fetch_failed";
    console.warn("[splatnet] Salmon Run detail unavailable",{error:safeError});
    return{...summary,detailStatus:"failed",detailError:safeError,historyLinkVersion:1,historyLinksAvailable:false};
   }
  });
 }
 throw Error("splatnet_sync_kind_invalid");
}
