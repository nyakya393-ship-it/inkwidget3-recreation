const API="https://api.lp1.av5ja.srv.nintendo.net/api/graphql";
const UA="Mozilla/5.0 (Linux; Android 8.0.0) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/58.0.3029.125 Mobile Safari/537.36";
const Q={
 home:"51fc56bbf006caf37728914aa8bc0e2c86a80cf195b4d4027d6822a3623098a8",
 battles:"b24d22fd6cb251c515c2b90044039698aa27bc1fab15801d83014d919cd45780",
 battleDetail:"f893e1ddcfb8a4fd645fd75ced173f18b2750e5cfba41d2669b9814f6ceaec46",
 coop:"0f8c33970a425683bb1bdecca50a0ca4fb3c3641c0b2a1237aedfde9c0cb2b8f",
 coopDetail:"824a1e22c4ad4eece7ad94a9a0343ecd76784be4f77d8f6f563c165afc8cf602"
};
const nodes=v=>Array.isArray(v?.nodes)?v.nodes:Array.isArray(v?.edges)?v.edges.map(x=>x.node).filter(Boolean):[];
const text=v=>typeof v==="string"?v:"";
const date=v=>{if(!v)return "";const d=new Date(v);return Number.isNaN(d.getTime())?String(v):d.toISOString();};
const color=v=>v&&Number.isFinite(v.r)?("rgba("+[v.r,v.g,v.b].join(",")+",1)"):"";
const isKnockout=v=>!!v&&String(v).toUpperCase()!=="NEITHER"&&String(v).toUpperCase()!=="NONE"&&v!==false;
const battleTypeName=v=>({REGULAR:"レギュラーマッチ",BANKARA:"バンカラマッチ",X_MATCH:"Xマッチ",FEST:"フェスマッチ",LEAGUE:"イベントマッチ",PRIVATE:"プライベートマッチ"}[String(v||"").toUpperCase()]||String(v||"バトル"));
async function query(id,variables,ctx){
 const headers={"Accept":"application/json","Content-Type":"application/json","User-Agent":UA,"X-Requested-With":"com.nintendo.znca","X-Web-View-Ver":ctx.version,"X-NACOUNTRY":ctx.country,"Accept-Language":ctx.language,"Authorization":"Bearer "+ctx.bulletToken,"Referer":"https://api.lp1.av5ja.srv.nintendo.net/"};
 if(ctx.cookies)headers.Cookie=ctx.cookies;
 const r=await fetch(API,{method:"POST",headers,body:JSON.stringify({variables,extensions:{persistedQuery:{version:1,sha256Hash:id}}}),signal:AbortSignal.timeout(18000)});
 if(r.status===401)throw Error("splatnet_token_invalid");
 if(r.status===429)throw Error("splatnet_rate_limited");
 if(!r.ok)throw Error("splatnet_query_failed");
 const d=await r.json().catch(()=>null);
 if(!d||d.errors?.length||!d.data)throw Error("splatnet_query_rejected");
 return d.data;
}
async function mapLimit(items,limit,fn){
 const out=new Array(items.length);let next=0;
 await Promise.all(Array.from({length:Math.min(limit,items.length)},async()=>{while(true){const i=next++;if(i>=items.length)return;out[i]=await fn(items[i],i);}}));
 return out;
}
function battleSummary(group,item){
 const mode=item.vsMode?.mode||item.vsMode?.name||"",rule=item.vsRule?.name||item.vsRule?.rule||"",stage=item.vsStage?.name||"";
 const judgement=String(item.judgement||"").toUpperCase();
 return{id:item.id,date:date(group.startTime||item.playedTime),mode,battleType:battleTypeName(mode),rule,stage,result:judgement==="WIN"?"WIN":judgement==="LOSE"?"LOSE":judgement||"—",knockout:isKnockout(item.knockout),myCount:item.myTeam?.result?.score??null,opponentCount:null,myPercent:item.myTeam?.result?.paintRatio??null,opponentPercent:null,myInkColor:color(item.myTeam?.color),players:[]};
}
function mapBattleDetail(summary,d){
 const x=d?.vsHistoryDetail;if(!x)return summary;
 const my=x.myTeam||{},others=Array.isArray(x.otherTeams)?x.otherTeams:(x.otherTeam?[x.otherTeam]:[]);
 const gearItem=g=>g?{name:g.name||"",image:g.thumbnailImage?.url||g.originalImage?.url||"",powers:[g.primaryGearPower?.name,...(g.additionalGearPowers||[]).map(v=>v?.name)].filter(Boolean)}:null;
 const mapPlayer=(p,team)=>({
  name:p.name||"",title:p.byname||"",isMyself:!!p.isMyself,team,
  weapon:p.weapon?{name:p.weapon.name||"",image:p.weapon.image?.url||"",subWeapon:p.weapon.subWeapon?{name:p.weapon.subWeapon.name||"",image:p.weapon.subWeapon.image?.url||""}:null,specialWeapon:p.weapon.specialWeapon?{name:p.weapon.specialWeapon.name||"",image:p.weapon.specialWeapon.image?.url||""}:null}:null,
  icon:p.nameplate?.background?.image?.url||"",plate:p.nameplate?.background?{name:p.nameplate.background.id||"",image:p.nameplate.background.image?.url||""}:null,
  badges:(p.nameplate?.badges||[]).map(b=>({name:b.id||"",image:b.image?.url||""})),
  gear:{head:gearItem(p.headGear),clothes:gearItem(p.clothingGear),shoes:gearItem(p.shoesGear)},
  kill:p.result?.kill??null,assist:p.result?.assist??null,death:p.result?.death??null,specials:p.result?.special??null,paint:p.paint??null
 });
 const players=[...(Array.isArray(my.players)?my.players.map(p=>mapPlayer(p,"my")):[]),...others.flatMap(t=>(t.players||[]).map(p=>mapPlayer(p,"opponent")))];
 const own=players.find(p=>p.isMyself)||null;
 const teamPaint=[my.result?.paintRatio,...others.map(t=>t.result?.paintRatio)].filter(v=>v!==null&&v!==undefined).map(Number);
 const teamColors=[color(my.color),...others.map(t=>color(t.color))];
 const opponentScores=others.map(t=>t.result?.score).filter(v=>v!==null&&v!==undefined).map(Number);
 const opponentRatios=others.map(t=>t.result?.paintRatio).filter(v=>v!==null&&v!==undefined).map(Number);
 const opponentScore=opponentScores.length?opponentScores.reduce((a,b)=>a+b,0):null;
 const opponentPercent=opponentRatios.length?opponentRatios.reduce((a,b)=>a+b,0):null;
 return{...summary,date:date(x.playedTime||summary.date),mode:x.vsMode?.mode||summary.mode,battleType:battleTypeName(x.vsMode?.mode||summary.mode),rule:x.vsRule?.name||summary.rule,stage:x.vsStage?.name||summary.stage,result:String(x.judgement||summary.result).toUpperCase(),knockout:isKnockout(x.knockout),myCount:my.result?.score??summary.myCount,opponentCount:opponentScore,myPercent:my.result?.paintRatio??summary.myPercent,opponentPercent,teamPaint,teamColors,tricolor:others.length>1,myInkColor:color(my.color)||summary.myInkColor,opponentInkColor:teamColors[1]||"",players,kill:own?.kill??null,death:own?.death??null,specials:own?.specials??null,paint:own?.paint??null,awards:Array.isArray(x.awards)?x.awards:[],duration:x.duration??null};
}
function salmonSummary(group,item){
 return{id:item.id,date:date(group.startTime||item.playedTime),type:group.rule||group.mode||"REGULAR",jobType:group.rule||group.mode||"REGULAR",mode:group.mode||"",rule:group.rule||"",stage:item.coopStage?.name||"",result:"",danger:null,dangerLevel:null,score:null,waves:[],players:[]};
}
function mapSalmonDetail(summary,d){
 const x=d?.coopHistoryDetail;if(!x)return summary;
 const players=(Array.isArray(x.memberResults)?x.memberResults:[]).map(p=>({name:p.player?.name||"",title:p.player?.byname||"",isMyself:!!p.player?.isMyself,icon:p.player?.nameplate?.background?.image?.url||"",plate:p.player?.nameplate?.background?{name:"",image:p.player.nameplate.background.image?.url||""}:null,badges:(p.player?.nameplate?.badges||[]).map(b=>({name:"",image:b.image?.url||""})),weapons:(p.weapons||[]).map(w=>w.name),special:p.specialWeapon?.name||"",gold:p.goldenDeliverCount??null,red:p.deliverCount??null,goldenAssist:p.goldenAssistCount??null,rescue:p.rescueCount??null,revives:p.rescuedCount??null,defeatEnemyCount:p.defeatEnemyCount??null,bossCount:p.defeatEnemyCount??null}));
 const waves=(Array.isArray(x.waveResults)?x.waveResults:[]).map(w=>({waveNumber:w.waveNumber,quota:w.deliverNorm??null,delivered:w.teamDeliverCount??null,tide:w.waterLevel===0?"干潮":w.waterLevel===1?"通常":w.waterLevel===2?"満潮":w.waterLevel,eventWave:w.eventWave?.name||"",special:w.eventWave?.name||"",gold:w.goldenPopCount??null,specialWeapons:(w.specialWeapons||[]).map(s=>s.name)}));
 const resultWave=Number(x.resultWave||0);
 return{...summary,date:date(x.playedTime||summary.date),stage:x.coopStage?.name||summary.stage,result:resultWave>=3?"成功":"失敗",resultWave,danger:x.dangerRate??null,dangerLevel:x.dangerRate??null,score:x.jobScore??x.jobPoint??null,evaluation:x.afterGrade?.name||"",gold:x.myResult?.goldenDeliverCount??null,red:x.myResult?.deliverCount??null,rescue:x.myResult?.rescueCount??null,players,waves,bossResult:x.bossResult?.boss?.name||"",bossDefeated:!!x.bossResult?.hasDefeatBoss,bosses:(x.enemyResults||[]).reduce((out,e)=>{const name=e.enemy?.name;if(name)out[name]=e.defeatCount;return out;},{})};
}
export async function fetchSplatnetData(ctx){
 const [home,battles,coop]=await Promise.all([
  query(Q.home,{naCountry:ctx.country},ctx),
  query(Q.battles,{},ctx),
  query(Q.coop,{},ctx)
 ]);
 if(!battles.latestBattleHistories||!coop.coopResult)throw Error("splatnet_data_unavailable");
 const battleGroups=nodes(battles.latestBattleHistories?.historyGroups),battleItems=battleGroups.flatMap(g=>nodes(g.historyDetails).map(item=>({group:g,item}))).slice(0,40);
 const coopGroups=nodes(coop.coopResult?.historyGroups),coopItems=coopGroups.flatMap(g=>nodes(g.historyDetails).map(item=>({group:g,item}))).slice(0,40);
 const [battleDetails,coopDetails]=await Promise.all([
  mapLimit(battleItems,2,async v=>{const summary=battleSummary(v.group,v.item);try{return mapBattleDetail(summary,await query(Q.battleDetail,{vsResultId:v.item.id},ctx));}catch{return summary;}}),
  mapLimit(coopItems,2,async v=>{const summary=salmonSummary(v.group,v.item);try{return mapSalmonDetail(summary,await query(Q.coopDetail,{coopHistoryDetailId:v.item.id},ctx));}catch{return summary;}})
 ]);
 const player=home.currentPlayer||{};
 const battlesOut=battleDetails.filter(x=>x&&x.id),jobsOut=coopDetails.filter(x=>x&&x.id);
 return{profile:{name:ctx.nickname||"",title:"",plate:"",icon:ctx.icon||player.userIcon?.url||"",updatedAt:new Date().toLocaleString("ja-JP")},friends:[],battles:battlesOut,jobs:jobsOut,counts:{battles:battlesOut.length,jobs:jobsOut.length},partial:{battleDetails:battleDetails.filter(x=>!x.players?.length).length,salmonDetails:coopDetails.filter(x=>!x.players?.length||!x.waves?.length).length}};
}
