import {convertBattleDetailId,isSalmonWaveCleared} from "./sync-utils.js";
const API="https://api.lp1.av5ja.srv.nintendo.net/api/graphql";
const UA="Mozilla/5.0 (Linux; Android 11; sdk_gphone_arm64 Build/RSR1.210722.013.A6; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/91.0.4472.114 Mobile Safari/537.36";
const Q={
 home:"51fc56bbf006caf37728914aa8bc0e2c86a80cf195b4d4027d6822a3623098a8",
 battles:"b24d22fd6cb251c515c2b90044039698aa27bc1fab15801d83014d919cd45780",
 battleDetail:"f893e1ddcfb8a4fd645fd75ced173f18b2750e5cfba41d2669b9814f6ceaec46",
 coop:"0f8c33970a425683bb1bdecca50a0ca4fb3c3641c0b2a1237aedfde9c0cb2b8f",
 coopDetail:"824a1e22c4ad4eece7ad94a9a0343ecd76784be4f77d8f6f563c165afc8cf602"
};
const nodes=v=>Array.isArray(v?.nodes)?v.nodes:Array.isArray(v?.edges)?v.edges.map(x=>x.node).filter(Boolean):[];
const date=v=>{if(!v)return "";const d=new Date(v);return Number.isNaN(d.getTime())?String(v):d.toISOString();};
const color=v=>v&&Number.isFinite(v.r)?"rgba("+[v.r,v.g,v.b].join(",")+",1)":"";
const isKnockout=v=>!!v&&String(v).toUpperCase()!=="NEITHER"&&String(v).toUpperCase()!=="NONE"&&v!==false;
const battleTypeName=v=>({REGULAR:"レギュラーマッチ",BANKARA:"バンカラマッチ",X_MATCH:"Xマッチ",FEST:"フェスマッチ",LEAGUE:"イベントマッチ",PRIVATE:"プライベートマッチ"}[String(v||"").toUpperCase()]||String(v||"バトル"));
async function query(id,variables,ctx){
 if(!ctx?.webServiceToken||!ctx?.bulletToken)throw Error("splatnet_tokens_missing");
 const language=ctx.language||"ja-JP",country=ctx.country||"JP";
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
  const bodyClass=!raw.trim()?"EMPTY":/^</.test(trimmed)&&/<html[\\s>]/i.test(trimmed.slice(0,300))?"HTML":d?"JSON_OTHER":/^[\\[{]/.test(trimmed)?"JSON_INVALID":"TEXT_OR_BINARY";
  const detail=typeof apiCode==="string"&&/^[A-Z0-9_]{1,40}$/.test(apiCode)?apiCode:typeof apiMessage==="string"&&/^[A-Za-z0-9 _.-]{1,60}$/.test(apiMessage)?apiMessage.trim().replace(/[ .-]+/g,"_").toUpperCase():bodyClass;
  console.error("[splatnet] GraphQL request rejected",{httpStatus:r.status,queryId:id,contentType:r.headers.get("Content-Type")||"unknown",bodyLength:raw.length,bodyClass,server:r.headers.get("Server")||"unknown",cfRayPresent:!!r.headers.get("CF-Ray")});
  throw Error("splatnet_query_http_"+r.status+"_"+detail);
 }
 if(!d||d.errors?.length||!d.data)throw Error("splatnet_query_rejected");
 return d.data;
}
async function mapLimit(items,limit,fn){
 const out=new Array(items.length);let next=0;
 await Promise.all(Array.from({length:Math.min(limit,items.length)},async()=>{
  while(true){const i=next++;if(i>=items.length)return;out[i]=await fn(items[i],i);}
 }));
 return out;
}
function battleSummary(group,item){
 const mode=item.vsMode?.mode||item.vsMode?.name||"",rule=item.vsRule?.name||item.vsRule?.rule||"",stage=item.vsStage?.name||"";
 const judgement=String(item.judgement||"").toUpperCase();
 return{id:item.id,modeId:item.vsMode?.id||"",date:date(group.startTime||item.playedTime),mode,battleType:battleTypeName(mode),rule,stage,result:judgement==="WIN"?"WIN":judgement==="LOSE"?"LOSE":judgement||"—",knockout:isKnockout(item.knockout),myCount:item.myTeam?.result?.score??null,opponentCount:null,myPercent:item.myTeam?.result?.paintRatio??null,opponentPercent:null,myInkColor:color(item.myTeam?.color),players:[],detailStatus:"pending"};
}
function salmonSummary(group,item){
 return{id:item.id,date:date(group.startTime||item.playedTime),type:group.rule||group.mode||"REGULAR",jobType:group.rule||group.mode||"REGULAR",mode:group.mode||"",rule:group.rule||"",stage:item.coopStage?.name||"",result:"",resultWave:null,danger:null,dangerLevel:null,score:null,waves:[],players:[],detailStatus:"pending"};
}
function mapBattleDetail(summary,d){
 const x=d?.vsHistoryDetail;if(!x)return{...summary,detailStatus:"pending"};
 const my=x.myTeam||{},others=Array.isArray(x.otherTeams)?x.otherTeams:(x.otherTeam?[x.otherTeam]:[]);
 const gearItem=g=>g?{name:g.name||"",image:g.thumbnailImage?.url||g.originalImage?.url||"",powers:[g.primaryGearPower?.name,...(g.additionalGearPowers||[]).map(v=>v?.name)].filter(Boolean)}:null;
 const mapPlayer=(p,team,teamIndex)=>({
  name:p.name||"",title:p.byname||"",isMyself:!!p.isMyself,team,teamIndex,
  weapon:p.weapon?{name:p.weapon.name||"",image:p.weapon.image?.url||"",subWeapon:p.weapon.subWeapon?{name:p.weapon.subWeapon.name||"",image:p.weapon.subWeapon.image?.url||""}:null,specialWeapon:p.weapon.specialWeapon?{name:p.weapon.specialWeapon.name||"",image:p.weapon.specialWeapon.image?.url||""}:null}:null,
  icon:p.nameplate?.background?.image?.url||"",plate:p.nameplate?.background?{name:p.nameplate.background.id||"",image:p.nameplate.background.image?.url||""}:null,
  badges:(p.nameplate?.badges||[]).map(b=>({name:b.id||"",image:b.image?.url||""})),
  gear:{head:gearItem(p.headGear),clothes:gearItem(p.clothingGear),shoes:gearItem(p.shoesGear)},
  kill:p.result?.kill??null,assist:p.result?.assist??null,death:p.result?.death??null,specials:p.result?.special??null,
  ultraSignal:p.result?.noroshiTry??null,paint:p.paint??null
 });
 const myPlayers=Array.isArray(my.players)?my.players.map(p=>mapPlayer(p,"my",0)):[];
 const mappedOthers=others.map((team,index)=>({result:{score:team.result?.score??null,paintRatio:team.result?.paintRatio??null},color:color(team.color),players:(team.players||[]).map(p=>mapPlayer(p,"opponent",index+1))}));
 const players=[...myPlayers,...mappedOthers.flatMap(team=>team.players)],own=players.find(p=>p.isMyself)||null;
 const teamPaint=[my.result?.paintRatio,...others.map(t=>t.result?.paintRatio)].filter(v=>v!==null&&v!==undefined).map(Number);
 const teamColors=[color(my.color),...others.map(t=>color(t.color))];
 const scores=others.map(t=>t.result?.score).filter(v=>v!==null&&v!==undefined).map(Number);
 const ratios=others.map(t=>t.result?.paintRatio).filter(v=>v!==null&&v!==undefined).map(Number);
 return{...summary,date:date(x.playedTime||summary.date),mode:x.vsMode?.mode||summary.mode,battleType:battleTypeName(x.vsMode?.mode||summary.mode),rule:x.vsRule?.name||summary.rule,stage:x.vsStage?.name||summary.stage,result:String(x.judgement||summary.result).toUpperCase(),knockout:isKnockout(x.knockout),myCount:my.result?.score??summary.myCount,opponentCount:scores.length?scores.reduce((a,b)=>a+b,0):null,myPercent:my.result?.paintRatio??summary.myPercent,opponentPercent:ratios.length?ratios.reduce((a,b)=>a+b,0):null,teamPaint,teamColors,tricolor:others.length>1,myTeam:myPlayers,otherTeams:mappedOthers,myInkColor:color(my.color)||summary.myInkColor,opponentInkColor:teamColors[1]||"",players,kill:own?.kill??null,death:own?.death??null,specials:own?.specials??null,paint:own?.paint??null,awards:Array.isArray(x.awards)?x.awards:[],duration:x.duration??null,detailStatus:"complete"};
}
function mapSalmonDetail(summary,d){
 const x=d?.coopHistoryDetail;if(!x)return{...summary,detailStatus:"pending"};
 const mapPlayer=(entry,self)=>{const p=entry?.player||{};return{name:p.name||"",title:p.byname||"",isMyself:!!self||!!p.isMyself,icon:p.nameplate?.background?.image?.url||"",plate:p.nameplate?.background?{name:p.nameplate.background.id||"",image:p.nameplate.background.image?.url||""}:null,badges:(p.nameplate?.badges||[]).map(b=>({name:b.id||"",image:b.image?.url||""})),weapons:(entry.weapons||[]).map(w=>w.name),special:entry.specialWeapon?.name||"",gold:entry.goldenDeliverCount??null,red:entry.deliverCount??null,goldenAssist:entry.goldenAssistCount??null,rescue:entry.rescueCount??null,revives:entry.rescuedCount??null,defeatEnemyCount:entry.defeatEnemyCount??null,bossCount:entry.defeatEnemyCount??null};};
 const mine=x.myResult?[mapPlayer(x.myResult,true)]:[];
 const members=(Array.isArray(x.memberResults)?x.memberResults:[]).filter(p=>!p?.player?.isMyself).map(p=>mapPlayer(p,false));
 const resultWave=x.resultWave===null||x.resultWave===undefined||x.resultWave===""?null:(Number.isFinite(Number(x.resultWave))?Number(x.resultWave):null);
 const waves=(Array.isArray(x.waveResults)?x.waveResults:[]).map(w=>({waveNumber:w.waveNumber,clear:resultWave===null?null:isSalmonWaveCleared(resultWave,Number(w.waveNumber)),quota:w.deliverNorm??null,delivered:w.teamDeliverCount??null,tide:w.waterLevel===0?"干潮":w.waterLevel===1?"通常":w.waterLevel===2?"満潮":"",eventWave:w.eventWave?.name||"",special:w.eventWave?.name||"",gold:w.goldenPopCount??null,specialWeapons:(w.specialWeapons||[]).map(s=>s.name)}));
 const bossStats=(x.enemyResults||[]).map(e=>({id:e.enemy?.id||"",name:e.enemy?.name||"",popCount:e.popCount??null,defeatCount:e.defeatCount??null,teamDefeatCount:e.teamDefeatCount??null}));
 const bosses={};for(const e of bossStats)if(e.name)bosses[e.name]=e.defeatCount;
 return{...summary,date:date(x.playedTime||summary.date),stage:x.coopStage?.name||summary.stage,result:resultWave===null?"":resultWave===0?"成功":"失敗",resultWave,danger:x.dangerRate??null,dangerLevel:x.dangerRate??null,score:x.jobScore??x.jobPoint??null,evaluation:x.afterGrade?.name||"",gold:x.myResult?.goldenDeliverCount??null,red:x.myResult?.deliverCount??null,rescue:x.myResult?.rescueCount??null,players:[...mine,...members],waves,bossResult:x.bossResult?.boss?.name||"",bossDefeated:!!x.bossResult?.hasDefeatBoss,bossStats,bosses,detailStatus:"complete"};
}
export async function fetchSplatnetSummaries(ctx){
 const [home,battles,coop]=await Promise.all([query(Q.home,{naCountry:ctx.country||"JP"},ctx),query(Q.battles,{},ctx),query(Q.coop,{},ctx)]);
 if(!battles.latestBattleHistories||!coop.coopResult)throw Error("splatnet_data_unavailable");
 const battleItems=nodes(battles.latestBattleHistories.historyGroups).flatMap(g=>nodes(g.historyDetails).map(item=>({group:g,item}))).slice(0,40);
 const coopItems=nodes(coop.coopResult.historyGroups).flatMap(g=>nodes(g.historyDetails).map(item=>({group:g,item}))).slice(0,40);
 const player=home.currentPlayer||{},battleRecords=battleItems.map(v=>battleSummary(v.group,v.item)),jobs=coopItems.map(v=>salmonSummary(v.group,v.item));
 return{profile:{name:ctx.nickname||player.name||"",title:player.byname||"",plate:"",icon:ctx.icon||player.userIcon?.url||"",updatedAt:new Date().toLocaleString("ja-JP")},friends:[],battles:battleRecords,jobs,counts:{battles:battleRecords.length,jobs:jobs.length},partial:{battleDetails:battleRecords.length,salmonDetails:jobs.length}};
}
export async function fetchSplatnetDetails(ctx,kind,items){
 if(!Array.isArray(items)||items.length<1||items.length>10)throw Error("splatnet_sync_batch_invalid");
 if(kind==="battle")return mapLimit(items,2,async item=>{
  const summary={id:String(item.id||""),modeId:String(item.modeId||""),detailStatus:"pending"};
  try{return mapBattleDetail(summary,await query(Q.battleDetail,{vsResultId:convertBattleDetailId(summary.id,summary.modeId)},ctx));}catch(error){if(error?.message==="splatnet_token_invalid"||error?.message==="splatnet_rate_limited")throw error;return summary;}
 });
 if(kind==="coop")return mapLimit(items,2,async item=>{
  const summary={id:String(item.id||""),detailStatus:"pending"};
  try{return mapSalmonDetail(summary,await query(Q.coopDetail,{coopHistoryDetailId:summary.id},ctx));}catch(error){if(error?.message==="splatnet_token_invalid"||error?.message==="splatnet_rate_limited")throw error;return summary;}
 });
 throw Error("splatnet_sync_kind_invalid");
}
