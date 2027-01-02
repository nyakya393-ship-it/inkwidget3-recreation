import {HERO_STAGE_CATALOG,HERO_BOSS_NAMES} from './hero-stage-catalog.js?v=hero-catalog-v1';
const FEATURE_IDS = ["weaponRecords","stageRecords","ownedGear","catalog","festRecords","albumPhotos","heroRecord","playerRecords","challengeJourney","savedOutfits","salmonEvents","xRanking","eventRanking"];
const FEATURE_DEFS = [
 {id:"weaponRecords",title:"ブキ別累計成績",icon:"sports_esports",description:"ブキごとの勝利数・塗りポイント・熟練度"},
 {id:"stageRecords",title:"ステージ別累計成績",icon:"map",description:"ステージごとのルール別勝率"},
 {id:"ownedGear",title:"所持ギア一覧",icon:"checkroom",description:"所持している頭・服・靴のギア"},
 {id:"catalog",title:"カタログ進行状況",icon:"library_books",description:"現在と保存済み過去シーズン"},
 {id:"festRecords",title:"フェス過去記録",icon:"celebration",description:"自分の参加記録とフェス全体の結果"},
 {id:"albumPhotos",title:"アルバム写真",icon:"photo_library",description:"写真の保存・閲覧・容量管理"},
 {id:"heroRecord",title:"ヒーローモード記録",icon:"explore",description:"サイト・ステージ別の進行状況"},
 {id:"playerRecords",title:"プレイヤー総合記録",icon:"person",description:"プレイ履歴・累計記録・Xパワー最高値"},
 {id:"challengeJourney",title:"チャレンジ・ジャーニー",icon:"route",description:"チャレンジ一覧・進行状況・報酬"},
 {id:"savedOutfits",title:"保存済みコーディネート",icon:"checkroom",description:"保存済みブキ・ギアの組み合わせ"},
 {id:"salmonEvents",title:"サーモンランイベント",icon:"trophy",description:"ビッグラン・バイトチームコンテストの記録"},
 {id:"xRanking",title:"Xランキング",icon:"leaderboard",description:"4ルールのランキング・自分の記録"},
 {id:"eventRanking",title:"イベントマッチランキング",icon:"groups",description:"イベント別・チーム別ランキング"}
];
const FEATURE_DB_NAME = "inkwidget3-feature-data";
const FEATURE_DB_VERSION = 1;
const PHOTO_LIMITS = [536870912,1073741824,2147483648,4294967296];
let featureDbPromise = null;
let featureCache = Object.create(null);
let featureSyncs = new Map();
let activeFeature = null;
let selectedFeatureItem = null;
let selectedPlayerRecordTab = 'overview';
let featureSearch = "";
let featureSort = Object.create(null);
let featureFilter = Object.create(null);
let featureListScrollTop = 0;
let eventRankingGroupOpen = Object.create(null);
let featureAuthStatus = null;
const featureEsc = value => String(value ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
function featureJourneyTitle(value){
 const source=String(value??"").replace(/<br\s*\/?\s*>/gi,"\n").split("\n").map(part=>part.replace(/^\s*#{1,6}\s*/,"").replace(/^\s*~+|~+\s*$/g,"").replace(/\*\*(.*?)\*\*/g,"$1").replace(/__(.*?)__/g,"$1").replace(/~~(.*?)~~/g,"$1").trim()).filter(Boolean);
 return source.map(featureEsc).join("<br>");
}
const featureDate = value => { if(!value)return "—"; const date = new Date(value); return Number.isNaN(date.getTime()) ? "—" : date.toLocaleString("ja-JP"); };
const featureNumber = value => value === null || value === undefined || value === "" || !Number.isFinite(Number(value)) ? "—" : Number(value).toLocaleString("ja-JP");
const featureXStatText = stat => {
 if(stat===null||stat===undefined||stat==="")return "";
 if(typeof stat!=="object")return "Xパワー "+featureNumber(stat);
 const power=stat.xPower??stat.power??stat.currentPower??stat.value??null;
 const rank=stat.rank??stat.position??null;
 return [power!==null&&power!==undefined?"Xパワー "+featureNumber(power):"",rank!==null&&rank!==undefined?"順位 "+featureNumber(rank):""].filter(Boolean).join(" ・ ");
};

const featurePercent = value => { if (value === null || value === undefined || value === "" || !Number.isFinite(Number(value))) return null; const number = Number(value); return number >= 0 && number <= 1 ? number * 100 : number; };
const featurePercentText = value => { const percent = featurePercent(value); return percent === null ? "—" : percent.toFixed(1); };
const featureTruncateOneDecimal = value => { if(value===null||value===undefined||value===""||!Number.isFinite(Number(value)))return "—";return (Math.trunc(Number(value)*10)/10).toFixed(1); };
function featureSettings(){
 let saved = {};
 try { saved = JSON.parse(localStorage.getItem("iw3-feature-settings") || "{}"); } catch {}
 const autoSync = {};
 for (const id of FEATURE_IDS) autoSync[id] = saved.autoSync?.[id] !== false;
 const limit = PHOTO_LIMITS.includes(Number(saved.photoLimit)) ? Number(saved.photoLimit) : 1073741824;
 return {autoSync,photoLimit:limit};
}
function saveFeatureSettings(settings){ localStorage.setItem("iw3-feature-settings",JSON.stringify(settings)); }
function featureNotify(message){ window.dispatchEvent(new CustomEvent("iw3-feature-toast",{detail:String(message)})); }
function featureChanged(){ window.dispatchEvent(new Event("iw3-feature-change")); }
function featureOpenDB(){
 if(featureDbPromise)return featureDbPromise;
 featureDbPromise = new Promise((resolve,reject)=>{
  if(!("indexedDB" in window)){reject(new Error("indexeddb_unavailable"));return;}
  const request = indexedDB.open(FEATURE_DB_NAME,FEATURE_DB_VERSION);
  request.onupgradeneeded = ()=>{
   const db = request.result;
   if(!db.objectStoreNames.contains("records")){
    const store = db.createObjectStore("records",{keyPath:["accountId","feature","id"]});
    store.createIndex("by_account_feature",["accountId","feature"],{unique:false});
    store.createIndex("by_account","accountId",{unique:false});
   }
   if(!db.objectStoreNames.contains("sync")){
    const store = db.createObjectStore("sync",{keyPath:["accountId","feature"]});
    store.createIndex("by_account","accountId",{unique:false});
   }
   if(!db.objectStoreNames.contains("photos")){
    const store = db.createObjectStore("photos",{keyPath:["accountId","id"]});
    store.createIndex("by_account","accountId",{unique:false});
   }
  };
  request.onsuccess = ()=>{request.result.onversionchange=()=>request.result.close();resolve(request.result);};
  request.onerror = ()=>reject(request.error || new Error("feature_db_open_failed"));
  request.onblocked = ()=>reject(new Error("feature_db_blocked"));
 });
 return featureDbPromise;
}
function featureRequest(request){return new Promise((resolve,reject)=>{request.onsuccess=()=>resolve(request.result);request.onerror=()=>reject(request.error||new Error("feature_db_request_failed"));});}
function featureTransaction(tx){return new Promise((resolve,reject)=>{tx.oncomplete=resolve;tx.onerror=()=>reject(tx.error||new Error("feature_db_transaction_failed"));tx.onabort=()=>reject(tx.error||new Error("feature_db_transaction_aborted"));});}
async function featureReadRecords(accountId,feature){
 const db=await featureOpenDB(),tx=db.transaction("records","readonly");
 const rows=await featureRequest(tx.objectStore("records").index("by_account_feature").getAll(IDBKeyRange.only([accountId,feature])));
 await featureTransaction(tx);
 return rows.map(row=>row.value).filter(Boolean);
}
async function featureWriteRecords(accountId,feature,items,replace=false){
 const existing=replace?[]:await featureReadRecords(accountId,feature),byId=new Map(existing.map(item=>[String(item.id),item]));
 const merged=(Array.isArray(items)?items:[]).filter(item=>item&&item.id!==undefined&&item.id!==null).map(item=>({...byId.get(String(item.id)),...item}));
 const db=await featureOpenDB(),tx=db.transaction("records","readwrite"),store=tx.objectStore("records");
 if(replace){
  const request=store.index("by_account_feature").openCursor(IDBKeyRange.only([accountId,feature]));
  request.onsuccess=()=>{
   const cursor=request.result;
   if(cursor){cursor.delete();cursor.continue();return;}
   for(const item of merged)store.put({accountId,feature,id:String(item.id),value:item});
  };
 }else{
  for(const item of merged)store.put({accountId,feature,id:String(item.id),value:item});
 }
 await featureTransaction(tx);
}
async function featureDeleteRecords(accountId,feature){
 const db=await featureOpenDB(),tx=db.transaction("records","readwrite"),store=tx.objectStore("records");
 const request=store.index("by_account_feature").openCursor(IDBKeyRange.only([accountId,feature]));
 request.onsuccess=()=>{const cursor=request.result;if(cursor){cursor.delete();cursor.continue();}};
 await featureTransaction(tx);
}
async function featureReadSync(accountId,feature){
 const db=await featureOpenDB(),tx=db.transaction("sync","readonly");
 const value=await featureRequest(tx.objectStore("sync").get([accountId,feature]));
 await featureTransaction(tx);
 return value||{accountId,feature,status:"未同期",lastSyncedAt:null,retryCount:0,retryAt:null};
}
async function featureWriteSync(accountId,feature,state){
 const db=await featureOpenDB(),tx=db.transaction("sync","readwrite");
 tx.objectStore("sync").put({...state,accountId,feature});
 await featureTransaction(tx);
}
async function featureReadPhotos(accountId){
 const db=await featureOpenDB(),tx=db.transaction("photos","readonly");
 const rows=await featureRequest(tx.objectStore("photos").index("by_account").getAll(IDBKeyRange.only(accountId)));
 await featureTransaction(tx);
 return rows||[];
}
async function featureGetPhoto(accountId,id){
 const db=await featureOpenDB(),tx=db.transaction("photos","readonly");
 const row=await featureRequest(tx.objectStore("photos").get([accountId,String(id)]));
 await featureTransaction(tx);
 return row||null;
}
async function featurePutPhoto(accountId,id,blob){
 const db=await featureOpenDB(),tx=db.transaction("photos","readwrite");
 tx.objectStore("photos").put({accountId,id:String(id),blob,size:blob.size||0,mime:blob.type||"image/jpeg",savedAt:Date.now()});
 await featureTransaction(tx);
}
async function featureDeletePhotoBlob(accountId,id){
 const db=await featureOpenDB(),tx=db.transaction("photos","readwrite");
 tx.objectStore("photos").put({accountId,id:String(id),blob:null,size:0,deleted:true,deletedAt:Date.now()});
 await featureTransaction(tx);
}
async function featurePhotoUsage(){
 const db=await featureOpenDB(),tx=db.transaction("photos","readonly");
 const rows=await featureRequest(tx.objectStore("photos").getAll());
 await featureTransaction(tx);
 return rows.reduce((sum,row)=>sum+(Number(row.size)||Number(row.blob?.size)||0),0);
}
async function featurePhotoObjectUrls(accountId){
 const photos=await featureReadPhotos(accountId),urls={};
 for(const photo of photos)if(photo.blob instanceof Blob)urls[String(photo.id)]=URL.createObjectURL(photo.blob);
 return urls;
}
export async function initFeatureStore(){
 await featureOpenDB();
 if(!window.__iw3FeatureHandlers){
  window.__iw3FeatureHandlers=true;
  document.addEventListener("click",async event=>{
   const button=event.target.closest("[data-feature-action]");
   if(!button)return;
   const action=button.dataset.featureAction,accountId=button.dataset.accountId||localStorage.getItem("iw3-active-account")||"demo-local";
   if(action==="open"){activeFeature=button.dataset.feature;selectedFeatureItem=null;selectedPlayerRecordTab="overview";featureSearch="";featureFilter={};featureListScrollTop=0;eventRankingGroupOpen=Object.create(null);featureChanged();window.scrollTo({top:0,behavior:"auto"});return;}
   if(action==="back"){if(selectedFeatureItem!==null&&activeFeature!=="playerRecords"){selectedFeatureItem=null;selectedPlayerRecordTab="overview";featureChanged();requestAnimationFrame(()=>window.scrollTo({top:featureListScrollTop,behavior:"auto"}));}else{activeFeature=null;selectedFeatureItem=null;featureChanged();window.scrollTo({top:0,behavior:"auto"});}return;}
   if(action==="toggle-event-group"){const key=button.dataset.groupKey||"";eventRankingGroupOpen[key]=eventRankingGroupOpen[key]===false;featureChanged();return;}
   if(action==="select"){featureListScrollTop=window.scrollY;selectedFeatureItem=button.dataset.id||null;selectedPlayerRecordTab="overview";featureChanged();window.scrollTo({top:0,behavior:"auto"});return;}
   if(action==="player-tab"){selectedPlayerRecordTab=button.dataset.playerRecordTab||"overview";featureChanged();return;}
   if(action==="clear-filters"){const scrollTop=window.scrollY;for(const key of Object.keys(featureFilter))if(key.startsWith(activeFeature+":"))delete featureFilter[key];featureChanged();requestAnimationFrame(()=>window.scrollTo({top:scrollTop,behavior:"auto"}));return;}
   if(action==="sync"){const feature=button.dataset.feature,scrollTop=selectedFeatureItem===null?window.scrollY:0;await syncFeature(accountId,feature,featureAuthStatus,true);await loadFeatureAccount(accountId);featureChanged();if(selectedFeatureItem===null)requestAnimationFrame(()=>window.scrollTo({top:scrollTop,behavior:"auto"}));return;}
   if(action==="save-photo"){await saveAlbumPhoto(accountId,button.dataset.id);return;}
   if(action==="delete-photo"){
    if(!confirm("この端末に保存した写真を削除しますか？SplatNet 3上の写真は削除されません。"))return;
    await featureDeletePhotoBlob(accountId,button.dataset.id);
    await loadFeatureAccount(accountId);featureNotify("端末内の写真を削除しました");featureChanged();return;
   }
  });
  document.addEventListener("input",event=>{
   if(!event.target.matches("[data-feature-search]"))return;
   const scrollTop=window.scrollY;featureSearch=event.target.value;featureChanged();
   const input=document.querySelector("[data-feature-search]");
   if(input){input.focus();input.setSelectionRange(featureSearch.length,featureSearch.length);}
   requestAnimationFrame(()=>window.scrollTo({top:scrollTop,behavior:"auto"}));
  });
  document.addEventListener("error",event=>{
   const image=event.target;
   if(!(image instanceof HTMLImageElement)||!image.closest(".iw-feature-page,.iw-feature-detail"))return;
   image.classList.add("is-unavailable");image.removeAttribute("src");image.alt="画像を表示できません";
  },true);
  document.addEventListener("change",event=>{
   const target=event.target;
   if(target.matches("[data-feature-sort]")){const scrollTop=window.scrollY;featureSort[activeFeature]=target.value;localStorage.setItem("iw3-feature-sort-"+activeFeature,target.value);featureChanged();requestAnimationFrame(()=>window.scrollTo({top:scrollTop,behavior:"auto"}));}
   if(target.matches("[data-feature-filter]")){const scrollTop=window.scrollY;featureFilter[activeFeature+":"+target.dataset.featureFilter]=target.value;featureChanged();requestAnimationFrame(()=>window.scrollTo({top:scrollTop,behavior:"auto"}));}
   if(target.matches("[data-feature-auto]")){const settings=featureSettings();settings.autoSync[target.dataset.featureAuto]=target.checked;saveFeatureSettings(settings);}
   if(target.matches("[data-feature-photo-limit]")){const settings=featureSettings();settings.photoLimit=Number(target.value);saveFeatureSettings(settings);featureNotify("アルバムの保存容量上限を変更しました");}
  });
 }
 return true;
}
async function featureDeleteRecord(accountId,feature,id){
 const db=await featureOpenDB(),tx=db.transaction("records","readwrite");
 tx.objectStore("records").delete([accountId,feature,String(id)]);
 await featureTransaction(tx);
}
export function getActiveFeature(){return activeFeature;}
export function getFeatureTitle(id){return FEATURE_DEFS.find(item=>item.id===id)?.title||"その他";}
export async function loadFeatureAccount(accountId){
 const previous=featureCache[accountId];
 if(previous?.photoUrls)for(const url of Object.values(previous.photoUrls))URL.revokeObjectURL(url);
 const result={data:{},sync:{},photoUrls:{}};
 for(const id of FEATURE_IDS){result.data[id]=await featureReadRecords(accountId,id);result.sync[id]=await featureReadSync(accountId,id);}
 result.photoUrls=await featurePhotoObjectUrls(accountId);
 result.photoUsage=await featurePhotoUsage();
 const photos=await featureReadPhotos(accountId),savedIds=new Set(photos.filter(item=>item.blob instanceof Blob).map(item=>String(item.id))),deletedIds=new Set(photos.filter(item=>item.deleted===true).map(item=>String(item.id)));
 result.data.albumPhotos=result.data.albumPhotos.map(item=>({...item,photoSaved:savedIds.has(String(item.id)),locallyDeleted:deletedIds.has(String(item.id)),photoObjectUrl:result.photoUrls[String(item.id)]||""}));
 featureCache[accountId]=result;
 return result;
}
function featureData(accountId){return featureCache[accountId]||{data:{},sync:{},photoUrls:{}};}
function featureStatusText(state){
 if(state?.status==="syncing")return "同期中";
 if(state?.status==="error")return "エラー";
 if(state?.status==="partial")return "一部未保存";
 if(state?.lastSyncedAt)return "同期済み";
 return "未同期";
}
export function renderOtherPage(accountId){
 const cache=featureData(accountId);
 return '<div class="iw-feature-home"><div class="section-heading"><h2>その他の機能</h2><span>13の機能</span></div><div class="iw-feature-grid">'+FEATURE_DEFS.map(item=>{
  const state=cache.sync[item.id]||{};
  return '<button class="iw-feature-tile" data-feature-action="open" data-feature="'+item.id+'"><span class="material-symbols-rounded">'+item.icon+'</span><b>'+item.title+'</b><small>'+item.description+'</small><span class="iw-feature-status">'+featureStatusText(state)+' ・ '+(state.lastSyncedAt?featureDate(state.lastSyncedAt):"—")+'</span></button>';
 }).join("")+'</div><p class="iw-feature-note">同期設定は設定画面で機能ごとに変更できます。</p></div>';
}
function featureRow(feature,item){
 const id=featureEsc(item.id),name=feature==="challengeJourney"?featureJourneyTitle(item.name||item.title||"名称不明"):featureEsc(item.name||item.title||item.seasonName||item.eventName||item.type||item.rule||"名称不明");
 const fontKeys={weaponRecords:["weaponRecordName","weaponRecordStats"],stageRecords:["stageRecordName","stageRecordStats"],ownedGear:["ownedGearName","ownedGearInfo"],catalog:["catalogName","catalogProgress"],festRecords:["festName","festInfo"],albumPhotos:["albumInfo","albumInfo"],heroRecord:["heroSiteName","heroStageInfo"],playerRecords:["playerRecordName","playerRecordStats"],challengeJourney:["challengeName","challengeInfo"],savedOutfits:["outfitName","outfitInfo"],salmonEvents:["salmonEventName","salmonEventInfo"],xRanking:["xRankingName","xRankingInfo"],eventRanking:["eventRankingName","eventRankingInfo"]};
 const font=fontKeys[feature]||["commonHeading","commonControls"];
 let detail="";
 if(feature==="weaponRecords")detail="勝利 "+featureNumber(item.stats?.win)+" ・ 塗り "+featureNumber(item.stats?.paint)+"p ・ 熟練度 "+featureNumber(item.stats?.level);
 if(feature==="playerRecords"){const p=item.playHistory||{};detail="バトル "+featureNumber(p.battleNumTotal)+"回 ・ 勝利 "+featureNumber(p.winCountTotal)+"回 ・ 塗り "+featureNumber(p.paintPointTotal)+"p";}
 if(feature==="challengeJourney")detail=(item.state||"状態情報なし")+" ・ "+featureNumber(item.supportedCount)+"/"+featureNumber(item.challengeCount)+" チャレンジ対応 ・ "+featureNumber(item.currentPaintPoint)+"p";
 if(feature==="savedOutfits")detail=[item.headGear?.name,item.clothingGear?.name,item.shoesGear?.name].filter(Boolean).join(" / ")+" ・ "+(item.weapon?.name||"ブキ未設定");
 if(feature==="salmonEvents")detail=item.type==="ビッグラン"?featureDate(item.startTime)+" ～ "+featureDate(item.endTime)+" ・ 最高 "+featureNumber(item.highestJobScore)+"個 ・ "+(item.name||""):"参加 "+featureNumber(item.attend)+"回 ・ 銅 "+featureNumber(item.bronze)+" / 銀 "+featureNumber(item.silver)+" / 金 "+featureNumber(item.gold);
 if(feature==="stageRecords")detail="最終プレイ "+featureDate(item.stats?.lastPlayedTime);
 if(feature==="ownedGear")detail=(item.brand?.name||"ブランド不明")+" ・ "+(item.primaryGearPower?.name||"メインギアパワー不明");
 if(feature==="catalog")detail="レベル "+featureNumber(item.progress?.level)+" ・ "+featureNumber(item.progress?.totalPoint)+"p";
 if(feature==="festRecords")detail=featureDate(item.startTime)+" ・ "+(item.myTeam?.teamName||"参加陣営情報なし");
 if(feature==="albumPhotos")detail=featureDate(item.uploadedTime);
 if(feature==="heroRecord")detail="進行状況 "+featurePercentText(item.progressRate)+"%";
 if(feature==="xRanking")detail=(item.isSummary?"シーズン "+(item.seasonName||"—")+" ・ "+[["エリア",item.stats?.ar],["ホコ",item.stats?.gl],["ヤグラ",item.stats?.lf],["アサリ",item.stats?.cl]].map(([name,stat])=>{const value=featureXStatText(stat);return value?name+" "+value:"";}).filter(Boolean).join(" / "):"シーズン "+(item.seasonName||"—")+" ・ "+item.rule+" ・ 順位 "+featureNumber(item.rank)+"位 ・ Xパワー "+featureNumber(item.xPower))+" ・ 取得 "+featureDate(item.snapshotAt);
 if(feature==="eventRanking")detail=featureDate(item.startTime)+" ～ "+featureDate(item.endTime)+" ・ "+(item.ruleName||"ルール情報なし")+" ・ "+(item.teams?.length||0)+"チーム";
 const image=item.image?.url||item.imageUrl||item.photoObjectUrl||item.thumbnailUrl||item.headGear?.image?.url||item.clothingGear?.image?.url||item.shoesGear?.image?.url||"";
 const powers=feature==="ownedGear"?gearPowerMarkup(item):"";
 const imageMarkup=image?'<img src="'+featureEsc(image)+'" alt="" loading="lazy">':'<span class="material-symbols-rounded iw-feature-row-icon">'+(feature==="albumPhotos"?"image":"image_not_supported")+'</span>';
 const rankingWeapon=(feature==="xRanking"&&item.weaponImage)?'<img class="iw-feature-row-weapon" src="'+featureEsc(item.weaponImage)+'" alt="'+featureEsc(item.weapon||"ブキ")+'" loading="lazy" title="'+featureEsc(item.weapon||"ブキ")+'">':(feature==="savedOutfits"&&item.weapon?.image?.url?'<img class="iw-feature-row-weapon" src="'+featureEsc(item.weapon.image.url)+'" alt="'+featureEsc(item.weapon.name||"ブキ")+'" loading="lazy" title="'+featureEsc(item.weapon.name||"ブキ")+'">':"");
 const copy='<span class="iw-feature-row-copy"><b style="font-family:var(--iw3-component-font-list-'+font[0]+',var(--iw3-font-family))">'+name+'</b><small style="font-family:var(--iw3-component-font-list-'+font[1]+',var(--iw3-font-family))">'+featureEsc(detail)+'</small></span>';
 return '<button class="iw-feature-row '+(feature==="heroRecord"?"iw-feature-row--hero":"")+'" data-feature-action="select" data-id="'+id+'" data-feature="'+feature+'">'+(feature==="heroRecord"?copy+(image?imageMarkup:""):imageMarkup+copy)+rankingWeapon+powers+'<span class="material-symbols-rounded">chevron_right</span></button>';
}
function featureXRankingRow(item){
 const rank=Number(item.rank),podium=rank>=1&&rank<=3?" rank-"+rank:"",plate=item.nameplate?.background?.image?.url||"",weapon=item.weaponImage||"";
 return '<button class="iw-feature-row iw-feature-xrank-row'+podium+'" data-feature-action="select" data-id="'+featureEsc(item.id)+'" data-feature="xRanking"><strong class="iw-feature-xrank-position">'+featureEsc(item.rank??"—")+'<small>位</small></strong><span class="iw-feature-xrank-player">'+(plate?'<img class="iw-feature-xrank-plate" src="'+featureEsc(plate)+'" alt="" loading="lazy">':"")+'<b>'+featureEsc(item.name||"プレイヤー")+'</b><small>'+featureEsc(item.byname||"")+(item.nameId?" #"+featureEsc(item.nameId):"")+'</small></span>'+(weapon?'<img class="iw-feature-xrank-weapon" src="'+featureEsc(weapon)+'" alt="'+featureEsc(item.weapon||"ブキ")+'" loading="lazy">':"")+'<strong class="iw-feature-xrank-power">'+featureNumber(item.xPower)+'<small>XP</small></strong><span class="material-symbols-rounded">chevron_right</span></button>';
}
function featureEventRankingRow(item){
 const stages=(item.stages||[]).slice(0,2),players=(item.teams||[]).reduce((sum,team)=>sum+(team.rankings||[]).reduce((n,entry)=>n+(entry.players||[]).length,0),0);
 return '<button class="iw-feature-event-row" data-feature-action="select" data-id="'+featureEsc(item.id)+'" data-feature="eventRanking"><span class="iw-feature-event-row-stages">'+(stages.length?stages.map(stage=>stage.image?.url?'<img src="'+featureEsc(stage.image.url)+'" alt="'+featureEsc(stage.name)+'" loading="lazy">':'<span>'+featureEsc(stage.name)+'</span>').join(""):'<span class="iw-feature-event-row-placeholder">EVENT</span>')+'</span><span class="iw-feature-event-row-copy"><b>'+featureEsc(item.eventName||"イベント名不明")+'</b><small>'+featureEsc(item.seasonName||"")+' ・ '+featureEsc(item.ruleName||"ルール情報なし")+'</small><small>'+featureEsc(featureDate(item.startTime))+' ～ '+featureEsc(featureDate(item.endTime))+'</small><small>'+featureEsc(item.teams?.length||0)+'部門 ・ '+featureEsc(players)+'人のプレイヤー情報</small></span><span class="material-symbols-rounded">chevron_right</span></button>';
}
function featureSalmonEventRow(item){
 if(item.type==="ビッグラン")return '<button class="iw-feature-salmon-row iw-feature-salmon-row--bigrun" data-feature-action="select" data-id="'+featureEsc(item.id)+'" data-feature="salmonEvents">'+(item.image?.url?'<img class="iw-feature-salmon-stage" src="'+featureEsc(item.image.url)+'" alt="" loading="lazy">':'<span class="iw-feature-salmon-stage-placeholder">BIG RUN</span>')+'<span class="iw-feature-salmon-copy"><small>BIG RUN ・ '+featureEsc(featureDate(item.startTime))+'</small><b>'+featureEsc(item.name||"ビッグラン")+'</b><span>最高納品数 <strong>'+featureNumber(item.highestJobScore)+'</strong> 個</span><small>最高評価 '+featureEsc(item.highestGrade||"—")+' ・ '+featureEsc(item.trophy||"トロフィー記録なし")+'</small></span><span class="material-symbols-rounded">chevron_right</span></button>';
 return '<button class="iw-feature-salmon-row iw-feature-salmon-row--contest" data-feature-action="select" data-id="'+featureEsc(item.id)+'" data-feature="salmonEvents"><span class="iw-feature-salmon-contest-mark">BTC</span><span class="iw-feature-salmon-copy"><small>EGGSTRA WORK / BIG RUN TEAM CONTEST</small><b>バイトチームコンテスト</b><span>参加 '+featureNumber(item.attend)+' 回</span><small>金 '+featureNumber(item.gold)+' ・ 銀 '+featureNumber(item.silver)+' ・ 銅 '+featureNumber(item.bronze)+'</small></span><span class="material-symbols-rounded">chevron_right</span></button>';
}
function featurePlayerRecordsRow(item){
 const p=item.playHistory||{},plate=item.currentPlayer?.nameplate?.background?.image?.url||"",weapons=(item.frequentlyUsedWeapons||[]).slice(0,3);
 return '<button class="iw-feature-player-row" data-feature-action="select" data-id="'+featureEsc(item.id)+'" data-feature="playerRecords"><span class="iw-feature-player-row-head">'+(item.image?.url?'<img class="iw-feature-player-avatar" src="'+featureEsc(item.image.url)+'" alt="" loading="lazy">':"")+'<span>'+(plate?'<img class="iw-feature-player-row-plate" src="'+featureEsc(plate)+'" alt="" loading="lazy">':"")+'<b>'+featureEsc(item.currentPlayer?.name||item.name||"プレイヤー")+'</b><small>'+featureEsc(item.currentPlayer?.byname||"")+'</small></span></span><span class="iw-feature-player-row-stats"><span><b>'+featureNumber(p.battleNumTotal)+'</b><small>バトル</small></span><span><b>'+featureNumber(p.winCountTotal)+'</b><small>勝利</small></span><span><b>'+featureNumber(p.paintPointTotal)+'</b><small>塗りpt</small></span></span><span class="iw-feature-player-row-weapons">'+weapons.map(w=>w.image?.url?'<img src="'+featureEsc(w.image.url)+'" alt="'+featureEsc(w.name)+'" loading="lazy">':"").join("")+'</span><span class="material-symbols-rounded">chevron_right</span></button>';
}
function featureSavedOutfitRow(item){
 const pieces=[["頭",item.headGear],["服",item.clothingGear],["靴",item.shoesGear]];
 return '<button class="iw-feature-outfit-row" data-feature-action="select" data-id="'+featureEsc(item.id)+'" data-feature="savedOutfits"><span class="iw-feature-outfit-row-head"><b>MY COORDINATIONS <strong>'+featureEsc(item.index??"")+'</strong></b>'+(item.weapon?.image?.url?'<img class="iw-feature-outfit-row-weapon" src="'+featureEsc(item.weapon.image.url)+'" alt="'+featureEsc(item.weapon.name||"ブキ")+'" loading="lazy">':"")+'</span><span class="iw-feature-outfit-row-gear">'+pieces.map(([part,gear])=>'<span>'+(gear?.image?.url?'<img src="'+featureEsc(gear.image.url)+'" alt="'+featureEsc(gear.name||part)+'" loading="lazy">':'<i>'+part+'</i>')+'<small>'+featureEsc(part)+'</small>'+(gear?.primaryGearPower?.image?.url?'<img class="iw-feature-outfit-row-power" src="'+featureEsc(gear.primaryGearPower.image.url)+'" alt="" loading="lazy">':"")+'</span>').join("")+'</span><span class="iw-feature-outfit-row-names">'+pieces.map(([part,gear])=>'<span>'+featureEsc(gear?.name||part+"未設定")+'</span>').join("")+'</span><span class="material-symbols-rounded">chevron_right</span></button>';
}
function featureList(feature,rows){
 const filtered=rows.filter(item=>{
  const q=featureSearch.trim().toLocaleLowerCase();
  const text=[item.name,item.title,item.seasonName,item.eventName,item.rule,item.ruleName,item.type,item.state,item.byname,item.currentPlayer?.name,item.currentPlayer?.byname,item.brand?.name,item.siteName,item.weapon?.name,item.headGear?.name,item.clothingGear?.name,item.shoesGear?.name,item.eventDescription,item.reward?.name,...(item.badges||[]).map(badge=>badge.name),...(item.frequentlyUsedWeapons||[]).map(weapon=>weapon.name),...(item.weaponHistory||[]).flatMap(weapon=>[weapon.name,weapon.seasonName,weapon.categoryName,weapon.isMonthly?"月間":"シーズン"]),...(item.challenges||[]).flatMap(challenge=>[challenge.name,challenge.challengeNumber,challenge.reward?.name,challenge.reward?.byname,challenge.reward?.type]),...["headGear","clothingGear","shoesGear"].flatMap(key=>{const gear=item[key];return [gear?.brand?.name,gear?.primaryGearPower?.name,...(gear?.additionalGearPowers||[]).map(power=>power.name)]}),...(item.teams||[]).flatMap(team=>[team.composition,...(team.rankings||[]).flatMap(entry=>(entry.players||[]).flatMap(player=>[player.name,player.byname,player.weapon]))])].filter(Boolean).join(" ").toLocaleLowerCase();
  if(q&&!text.includes(q))return false;
  if(feature==="weaponRecords"&&featureFilter[feature+":category"]&&String(item.categoryId)!==String(featureFilter[feature+":category"]))return false;
  if(feature==="xRanking"&&featureFilter[feature+":rule"]&&item.ruleCode!==featureFilter[feature+":rule"])return false;
  if(feature==="xRanking"&&featureFilter[feature+":season"]&&String(item.seasonId||"")!==String(featureFilter[feature+":season"]))return false;
  if(feature==="ownedGear"&&featureFilter[feature+":category"]&&item.category!==featureFilter[feature+":category"])return false;
  if(feature==="ownedGear"&&featureFilter[feature+":brand"]&&item.brand?.name!==featureFilter[feature+":brand"])return false;
  if(feature==="challengeJourney"&&featureFilter[feature+":state"]&&String(item.state||"")!==String(featureFilter[feature+":state"]))return false;
  if(feature==="savedOutfits"&&featureFilter[feature+":weapon"]&&String(item.weapon?.name||"")!==String(featureFilter[feature+":weapon"]))return false;
  if(feature==="salmonEvents"&&featureFilter[feature+":type"]&&String(item.type||"")!==String(featureFilter[feature+":type"]))return false;
  const ruleFilter=feature==="stageRecords"?featureFilter[feature+":rule"]:"";
  if(ruleFilter&&(item.stats?.[ruleFilter]===null||item.stats?.[ruleFilter]===undefined))return false;
  return true;
 });
 const sort=featureSort[feature]||localStorage.getItem("iw3-feature-sort-"+feature)||"default";
 if(feature==="weaponRecords")filtered.sort((a,b)=>{
  if(sort==="wins")return Number(b.stats?.win||0)-Number(a.stats?.win||0);
  if(sort==="level")return Number(b.stats?.level||0)-Number(a.stats?.level||0);
  if(sort==="name"){
   const wikiId=item=>{const raw=item.weaponId??item.weapon_id??item.weaponID;const id=typeof raw==="number"?raw:(typeof raw==="string"&&/^\d+$/.test(raw)?Number(raw):NaN);return Number.isInteger(id)&&id>=0&&id<10000?id:null;};
   const ai=wikiId(a),bi=wikiId(b);
   if(ai!==null&&bi!==null&&ai!==bi)return ai-bi;
   return String(a.name||"").localeCompare(String(b.name||""),"ja",{numeric:true,sensitivity:"base"});
  }
  return (Date.parse(b.stats?.lastUsedTime||"")||0)-(Date.parse(a.stats?.lastUsedTime||"")||0);
 });
 if(feature==="stageRecords")filtered.sort((a,b)=>{
  if(sort==="name")return String(a.name||"").localeCompare(String(b.name||""),"ja");
  if(sort==="rate")return averageStageRate(b.stats)-averageStageRate(a.stats);
  return (Date.parse(b.stats?.lastPlayedTime||"")||0)-(Date.parse(a.stats?.lastPlayedTime||"")||0);
 });
 if(feature==="ownedGear"){
  if(sort==="brand")filtered.sort((a,b)=>String(a.brand?.name||"").localeCompare(String(b.brand?.name||""),"ja"));
  else if(sort==="rarity")filtered.sort((a,b)=>Number(b.rarity||0)-Number(a.rarity||0));
  else if(sort==="ability")filtered.sort((a,b)=>String(a.primaryGearPower?.name||"").localeCompare(String(b.primaryGearPower?.name||""),"ja"));
  else filtered.sort((a,b)=>String(a.name||"").localeCompare(String(b.name||""),"ja"));
 }
 if(feature==="xRanking")filtered.sort((a,b)=>(Date.parse(b.snapshotAt||"")||0)-(Date.parse(a.snapshotAt||"")||0));
 if(feature==="eventRanking")filtered.sort((a,b)=>(Date.parse(b.startTime||"")||0)-(Date.parse(a.startTime||"")||0));
 if(feature==="xRanking")filtered.sort((a,b)=>{const season=String(b.seasonId||"").localeCompare(String(a.seasonId||""));if(season)return season;const rules=["ar","gl","lf","cl"],rule=rules.indexOf(a.ruleCode)-rules.indexOf(b.ruleCode);return rule||Number(a.rank||Infinity)-Number(b.rank||Infinity);});
 if(feature==="salmonEvents")filtered.sort((a,b)=>(Date.parse(b.startTime||"")||0)-(Date.parse(a.startTime||"")||0));
 if(feature==="savedOutfits")filtered.sort((a,b)=>Number(a.index||0)-Number(b.index||0));
 if(feature==="eventRanking")filtered.sort((a,b)=>(Date.parse(b.startTime||"")||0)-(Date.parse(a.startTime||"")||0));
 if(feature==="salmonEvents")filtered.sort((a,b)=>(Date.parse(b.startTime||"")||0)-(Date.parse(a.startTime||"")||0));
 if(feature==="savedOutfits")filtered.sort((a,b)=>Number(a.index||0)-Number(b.index||0));
 if(feature==="catalog")filtered.sort((a,b)=>(Date.parse(b.seasonEndTime||"")||0)-(Date.parse(a.seasonEndTime||"")||0));
 if(feature==="festRecords")filtered.sort((a,b)=>(Date.parse(b.startTime||"")||0)-(Date.parse(a.startTime||"")||0));
 if(feature==="albumPhotos")filtered.sort((a,b)=>(Date.parse(b.uploadedTime||"")||0)-(Date.parse(a.uploadedTime||"")||0));
 if(feature==="heroRecord")filtered.sort((a,b)=>Number(a.siteNumber||0)-Number(b.siteNumber||0));
 return filtered;
}
function averageStageRate(stats){
 const values=["winRateTw","winRateAr","winRateCl","winRateGl","winRateLf"].map(key=>stats?.[key]).filter(value=>value!==null&&value!==undefined&&Number.isFinite(Number(value))).map(value=>featurePercent(value));
 return values.length?values.reduce((a,b)=>a+b,0)/values.length:-1;
}
function gearPowerMarkup(item){
 const main=item.primaryGearPower,subs=Array.isArray(item.additionalGearPowers)?item.additionalGearPowers:[];
 const icon=(power,kind)=>power?.image?'<img class="iw-feature-ability iw-feature-ability--'+kind+'" src="'+featureEsc(power.image)+'" alt="'+featureEsc(power.name||"ギアパワー")+'" title="'+featureEsc(power.name||"")+'" loading="lazy">':power?.name?'<span class="iw-feature-ability-fallback iw-feature-ability--'+kind+'" title="'+featureEsc(power.name)+'">'+featureEsc(power.name.slice(0,1))+'</span>':"";
 return '<span class="iw-feature-gear-powers" aria-label="ギアパワー">'+icon(main,"main")+'<span class="iw-feature-sub-powers">'+subs.map(power=>icon(power,"sub")).join("")+'</span></span>';
}
const WIKI_WEAPON_FILES={
 sub:{"カーリングボム":"Curling Bomb","スプラッシュボム":"Splat Bomb","キューバンボム":"Suction Bomb","クイックボム":"Burst Bomb","ロボットボム":"Autobomb","タンサンボム":"Fizzy Bomb","トーピード":"Torpedo","ポイズンミスト":"Toxic Mist","ポイントセンサー":"Point Sensor","トラップ":"Ink Mine","スプリンクラー":"Sprinkler","ジャンプビーコン":"Squid Beakon","ラインマーカー":"Angle Shooter","スプラッシュシールド":"Splash Wall"},
 special:{"ウルトラショット":"Trizooka","グレートバリア":"Big Bubbler","ショクワンダー":"Zipcaster","マルチミサイル":"Tenta Missiles","アメフラシ":"Ink Storm","ナイスダマ":"Booyah Bomb","ホップソナー":"Wave Breaker","キューインキ":"Ink Vac","ジェットパック":"Inkjet","カニタンク":"Crab Tank","サメライド":"Reefslider","エナジースタンド":"Tacticooler","メガホンレーザー5.1ch":"Killer Wail 5.1","メガホンレーザー5.1":"Killer Wail 5.1","トリプルトルネード":"Triple Inkstrike","デコイチラシ":"Super Chump","テイオウイカ":"Kraken Royale","スミナガシート":"Splattercolor Screen","ウルトラハンコ":"Ultra Stamp","ウルトラチャクチ":"Triple Splashdown"}
};
function wikiWeaponImage(name,kind){
 const english=WIKI_WEAPON_FILES[kind]?.[String(name||"").trim()];
 return english?"https://splatoonwiki.org/wiki/Special:FilePath/"+encodeURIComponent("S3 Weapon "+(kind==="sub"?"Sub ":"Special ")+english+".png"):"";
}

function featureMetricCards(items){
 const cards=items.filter(item=>item&&item.value!==null&&item.value!==undefined&&item.value!=="");
 if(!cards.length)return "";
 return '<div class="iw-feature-metrics">'+cards.map(item=>'<div class="iw-feature-metric"><small>'+featureEsc(item.label)+'</small><b>'+featureEsc(item.value)+'</b>'+(item.note?'<span>'+featureEsc(item.note)+'</span>':"")+'</div>').join("")+'</div>';
}
function featureDonutMarkup(title,segments){
 const valid=(segments||[]).filter(item=>item&&Number.isFinite(Number(item.value))&&Number(item.value)>=0);
 const total=valid.reduce((sum,item)=>sum+Number(item.value),0);
 if(valid.length<2||total<=0)return "";
 const palette=["#e8b83e","#4aa9a1","#e56d58","#8b78c8","#65a66f"];
 let angle=0;
 const stops=valid.map((item,index)=>{const start=angle;angle+=Number(item.value)/total*360;return palette[index%palette.length]+" "+start.toFixed(2)+"deg "+angle.toFixed(2)+"deg";}).join(",");
 return '<section class="iw-feature-chart-card"><b>'+featureEsc(title)+'</b><div class="iw-feature-donut-layout"><div class="iw-feature-donut" style="background:conic-gradient('+stops+')"><span><strong>'+featureNumber(total)+'</strong><small>合計</small></span></div><div class="iw-feature-donut-legend">'+valid.map((item,index)=>'<div><i style="background:'+palette[index%palette.length]+'"></i><span>'+featureEsc(item.label)+'</span><b>'+((Number(item.value)/total)*100).toFixed(1)+'%</b></div>').join("")+'</div></div></section>';
}


function featureBarMarkup(title,items,unit=""){
 const valid=(items||[]).filter(item=>item&&Number.isFinite(Number(item.value))&&Number(item.value)>=0);
 if(!valid.length||!valid.some(item=>Number(item.value)>0))return "";
 const max=Math.max(...valid.map(item=>Number(item.value)));
 return '<section class="iw-feature-chart-card iw-feature-bar-card"><b>'+featureEsc(title)+'</b><div class="iw-feature-bars">'+valid.map(item=>'<div class="iw-feature-bar-row"><span>'+featureEsc(item.label)+'</span><div><i style="width:'+Math.max(0,Math.min(100,Number(item.value)/max*100)).toFixed(1)+'%"></i></div><b>'+featureNumber(item.value)+featureEsc(unit)+'</b></div>').join("")+'</div></section>';
}
function featureXRuleMarkup(stats){
 const rules=[["ar","ガチエリア"],["gl","ガチホコ"],["lf","ガチヤグラ"],["cl","ガチアサリ"]].map(([code,name])=>{
  const stat=stats?.[code];
  if(stat===null||stat===undefined||stat==="")return null;
  const power=typeof stat==="object"?(stat.xPower??stat.power??stat.currentPower??stat.value??null):stat;
  const rank=typeof stat==="object"?(stat.rank??stat.position??null):null;
  return {name,power,rank};
 }).filter(item=>item&&(item.power!==null&&item.power!==undefined||item.rank!==null&&item.rank!==undefined));
 if(!rules.length)return "";
 const numeric=rules.map(item=>Number(item.power)).filter(Number.isFinite),max=numeric.length?Math.max(...numeric):0;
 return '<div class="iw-feature-rule-grid">'+rules.map(item=>'<section><small>'+featureEsc(item.name)+'</small><strong>'+featureEsc(item.power===null||item.power===undefined?"—":featureNumber(item.power))+'</strong><span>'+(item.rank===null||item.rank===undefined?"順位 —":"順位 "+featureNumber(item.rank)+"位")+'</span>'+(max>0&&Number.isFinite(Number(item.power))?'<i><b style="width:'+Math.max(0,Math.min(100,Number(item.power)/max*100)).toFixed(1)+'%"></b></i>':"")+'</section>').join("")+'</div>';
}
function featureOutfitControlCard(title,option){
 if(!option)return "";
 const setting=(label,value)=>'<div><small>'+label+'</small><b>'+value+'</b></div>';
 return '<section class="iw-feature-control-card"><b>'+title+'</b><div>'+setting("ジャイロ",option.isEnableGyro===true?"ON":option.isEnableGyro===false?"OFF":"—")+setting("ジャイロ感度",option.cameraSpeedGyro??"—")+setting("スティック感度",option.cameraSpeedStick??"—")+setting("左右反転",option.isReverseLr===true?"ON":option.isReverseLr===false?"OFF":"—")+setting("上下反転",option.isReverseUd===true?"ON":option.isReverseUd===false?"OFF":"—")+'</div></section>';
}

function featureDetail(accountId,feature,item){
 if(!item)return "";
 const fontKeys={weaponRecords:["weaponRecordName","weaponRecordStats"],stageRecords:["stageRecordName","stageRecordStats"],ownedGear:["ownedGearName","ownedGearInfo"],catalog:["catalogName","catalogProgress"],festRecords:["festName","festInfo"],albumPhotos:["albumInfo","albumInfo"],heroRecord:["heroSiteName","heroStageInfo"],playerRecords:["playerRecordName","playerRecordStats"],challengeJourney:["challengeName","challengeInfo"],savedOutfits:["outfitName","outfitInfo"],salmonEvents:["salmonEventName","salmonEventInfo"],xRanking:["xRankingName","xRankingInfo"],eventRanking:["eventRankingName","eventRankingInfo"]};
 const font=fontKeys[feature]||["commonHeading","commonControls"];
 const label=(name,value)=>'<div class="iw-feature-detail-row"><span>'+name+'</span><b style="font-family:var(--iw3-component-font-'+font[1]+',var(--iw3-font-family))">'+featureEsc(value===null||value===undefined||value===""?"—":value)+'</b></div>';
 const image=item.photoObjectUrl||item.image?.url||item.imageUrl||item.photoUrl||item.thumbnailUrl||"";
 let html="";
 if(feature==="playerRecords"){
  const playerName=item.currentPlayer?.name||item.name||"プレイヤー";
  const plate=item.currentPlayer?.nameplate?.background?.image?.url||"";
  html+='<section class="iw-feature-player-detail-hero">'+(plate?'<img class="iw-feature-player-detail-plate" src="'+featureEsc(plate)+'" alt="" loading="lazy">':"")+(image?'<img class="iw-feature-player-detail-avatar" src="'+featureEsc(image)+'" alt="" loading="lazy">':"")+'<div><small>PLAYER SUMMARY</small><b>'+featureEsc(playerName)+'</b><span>'+featureEsc(item.currentPlayer?.byname||"")+'</span></div></section>';
  if(item.currentPlayer?.weaponImage?.url)html+='<div class="iw-feature-player-current-weapon"><img src="'+featureEsc(item.currentPlayer.weaponImage.url)+'" alt="" loading="lazy"><span><small>LAST USED WEAPON</small><b>'+featureEsc(item.currentPlayer.weapon||"")+'</b></span></div>';
  if(item.currentPlayer?.equippedGear?.length)html+='<h3>現在のギア</h3><div class="iw-feature-player-gear">'+item.currentPlayer.equippedGear.map(gear=>'<div>'+(gear.image?.url?'<img src="'+featureEsc(gear.image.url)+'" alt="" loading="lazy">':"")+'<span><small>'+featureEsc(gear.part)+'</small><b>'+featureEsc(gear.name)+'</b>'+(gear.primaryGearPower?.image?.url?'<img class="iw-feature-player-gear-power" src="'+featureEsc(gear.primaryGearPower.image.url)+'" alt="" loading="lazy">':"")+'</span></div>').join("")+'</div>';
 }
 if(feature==="savedOutfits")html+='<div class="iw-feature-outfit-detail-heading"><small>MY COORDINATIONS</small><b>コーディネート '+featureEsc(item.index??"")+'</b></div>';
 if(feature==="eventRanking")html+='<section class="iw-feature-event-detail-hero"><small>EVENT MATCH RANKING</small><h3>'+featureEsc(item.eventName||"イベントマッチ")+'</h3><b>'+featureEsc(item.seasonName||"")+'</b><span>'+featureEsc(item.ruleName||"")+' ・ '+featureEsc(featureDate(item.startTime))+' ～ '+featureEsc(featureDate(item.endTime))+'</span></section>';
 if(feature==="weaponRecords"){
  const sub=item.subWeapon||{},special=item.specialWeapon||{},subName=typeof sub==="string"?sub:sub.name||"",specialName=typeof special==="string"?special:special.name||"";
  const subImage=(typeof sub==="object"&&sub.image)||wikiWeaponImage(subName,"sub"),specialImage=(typeof special==="object"&&special.image)||wikiWeaponImage(specialName,"special");
  html+='<div class="iw-feature-weapon-art"><img class="iw-feature-detail-image" src="'+featureEsc(image)+'" alt="">'+((subImage||specialImage)?'<span class="iw-feature-weapon-extras">'+(subImage?'<img src="'+featureEsc(subImage)+'" alt="'+featureEsc(subName)+'" title="'+featureEsc(subName)+'">':"")+(specialImage?'<img src="'+featureEsc(specialImage)+'" alt="'+featureEsc(specialName)+'" title="'+featureEsc(specialName)+'">':"")+'</span>':"")+'</div>';
 }else if(image&&feature!=="playerRecords"&&feature!=="xRanking"&&!(feature==="salmonEvents"&&item.type==="ビッグラン"))html+='<img class="iw-feature-detail-image" src="'+featureEsc(image)+'" alt="">';
 if(!["playerRecords","savedOutfits","eventRanking"].includes(feature))html+='<h2 style="font-family:var(--iw3-component-font-'+font[0]+',var(--iw3-font-family))">'+(feature==="challengeJourney"?featureJourneyTitle(item.name||item.title||"詳細"):featureEsc(item.name||item.title||item.seasonName||item.siteName||"詳細"))+'</h2>';
 if(feature==="weaponRecords")html+=label("勝利数",featureNumber(item.stats?.win))+label("塗りポイント",featureNumber(item.stats?.paint))+label("熟練度",featureNumber(item.stats?.level))+label("次の熟練度まで",featureNumber(item.stats?.expToLevelUp))+label("vibes（API値）",item.stats?.vibes)+label("最終使用日時",featureDate(item.stats?.lastUsedTime));
 if(feature==="stageRecords"){
  html+=label("最終プレイ日時",featureDate(item.stats?.lastPlayedTime));
  html+='<div class="iw-feature-rates"><b>ルール別勝率</b>';
  [["winRateTw","ナワバリバトル"],["winRateAr","ガチエリア"],["winRateGl","ガチホコバトル"],["winRateLf","ガチヤグラ"],["winRateCl","ガチアサリ"]].forEach(([key,name])=>{const value=item.stats?.[key];if(value!==null&&value!==undefined)html+=label(name,featurePercentText(value)+"%");});
  html+='</div>';
 }
 if(feature==="ownedGear"){
  html+=label("ブランド",item.brand?.name)+label("レア度",item.rarity)+'<h3>ギアパワー</h3>'+gearPowerMarkup(item);
  html+=label("メインギアパワー",item.primaryGearPower?.name);
  for(const power of item.additionalGearPowers||[])html+=label("追加ギアパワー",power.name);
 }
 if(feature==="catalog"){
  const progress=item.progress||{};
  html+=label("シーズン",item.seasonName)+label("レベル",progress.level)+label("現在のポイント",progress.currentPoint)+label("累計ポイント",progress.totalPoint)+label("次のレベルまで",progress.levelUpPoint)+label("終了日時",featureDate(item.seasonEndTime));
  if(progress.extraReward?.item)html+=label("追加報酬",progress.extraReward.item.name);
  html+='<h3>報酬一覧</h3>'+(progress.rewards||[]).map(reward=>{const rewardItem=reward.item||{},rewardImage=rewardItem.image?.url||rewardItem.thumbnailImage?.url||rewardItem.imageUrl||rewardItem.thumbnailUrl||rewardItem.backgroundImage?.url||"";return '<div class="iw-feature-reward" style="font-family:var(--iw3-component-font-catalogReward,var(--iw3-font-family))">'+(rewardImage?'<img src="'+featureEsc(rewardImage)+'" alt="" loading="lazy">':"")+'<span>'+featureEsc("Lv. "+reward.level+" ・ "+(rewardItem.name||"報酬"))+' <small>'+featureEsc(reward.state||"")+'</small></span></div>';}).join("");
 }
 if(feature==="festRecords"){
  html+=label("開催期間",featureDate(item.startTime)+" ～ "+featureDate(item.endTime))+label("参加陣営",item.myTeam?.teamName)+label("称号",item.playerResult?.grade)+label("ホラガイ",item.playerResult?.horagai)+label("オープン貢献度",item.playerResult?.regularContributionTotal)+label("チャレンジ貢献度",item.playerResult?.challengeContributionTotal)+label("トリカラ貢献度",item.playerResult?.tricolorContributionTotal)+label("最高フェスパワー",featureTruncateOneDecimal(item.playerResult?.maxFestPower));
  const festTeams=item.teams||[];
  const festRatio=(key,title)=>{const values=festTeams.filter(team=>team.result?.[key]!==null&&team.result?.[key]!==undefined).map(team=>({label:team.teamName||"陣営",value:featurePercent(team.result[key])}));return values.length>1?featureDonutMarkup(title,values):"";};
  const festRatioText=team=>team.result?.voteRatio===null||team.result?.voteRatio===undefined?"":featurePercentText(team.result.voteRatio);
  html+='<h3>フェス全体の結果</h3><div class="iw-feature-fest-team-grid">'+festTeams.map(team=>'<section class="iw-feature-fest-team '+(team.result?.isWinner?"is-winner":"")+'"><b>'+featureEsc(team.teamName||"陣営")+'</b><strong>'+(team.result?.isWinner?"WINNER":team.result?"RESULT":"—")+'</strong><div>'+["voteRatio","regularContributionRatio","challengeContributionRatio","tricolorContributionRatio"].map((key,index)=>{const value=team.result?.[key];return value===null||value===undefined?"":'<span><small>'+["得票率","オープン","チャレンジ","トリカラ"][index]+'</small><b>'+(key==="voteRatio"?festRatioText(team):featurePercentText(value))+'%</b></span>';}).join("")+'</div></section>').join("")+'</div>';
  html+=festRatio("voteRatio","得票率の内訳")+festRatio("regularContributionRatio","オープン貢献度")+festRatio("challengeContributionRatio","チャレンジ貢献度")+festRatio("tricolorContributionRatio","トリカラ貢献度");
 }
 if(feature==="albumPhotos"){
  html+=label("アップロード日時",featureDate(item.uploadedTime))+label("端末保存",item.photoSaved?"保存済み":item.locallyDeleted?"端末から削除済み":"未保存");
  html+='<div class="iw-feature-detail-actions"><button class="wide-button" data-feature-action="save-photo" data-account-id="'+featureEsc(accountId)+'" data-id="'+featureEsc(item.id)+'">端末に保存</button><button class="wide-button danger-text" data-feature-action="delete-photo" data-account-id="'+featureEsc(accountId)+'" data-id="'+featureEsc(item.id)+'">この端末から削除</button></div>';
 }

 if(feature==="playerRecords"){
  const p=item.playHistory||{},max=item.xMatchMax||{};

  {
   const currentRanks=item.xMatchRanks||{};
   if(["ar","gl","lf","cl"].some(code=>currentRanks[code]!==null&&currentRanks[code]!==undefined&&currentRanks[code]!==""))html+='<h3>現在のXマッチ</h3>'+featureXRuleMarkup(currentRanks);
   html+='<h3>ルール別の最高記録</h3>';for(const [code,name] of [["ar","ガチエリア"],["gl","ガチホコバトル"],["lf","ガチヤグラ"],["cl","ガチアサリ"]]){const v=max[code];if(v)html+=label(name+" 最高Xパワー",v.power)+label(name+" 最高順位",v.rank)+label(name+" 記録シーズン",v.rankUpdateSeasonName)+label(name+" 更新日時",featureDate(v.powerUpdateTime));}
  }

  {
   html+=featureMetricCards([{label:"累計バトル",value:p.battleNumTotal===null||p.battleNumTotal===undefined?null:featureNumber(p.battleNumTotal)+"回"},{label:"累計勝利",value:p.winCountTotal===null||p.winCountTotal===undefined?null:featureNumber(p.winCountTotal)+"回"},{label:"累計塗りポイント",value:p.paintPointTotal===null||p.paintPointTotal===undefined?null:featureNumber(p.paintPointTotal)+"p"}]);

   if(item.currentPlayer?.nameplate?.badges?.length)html+='<h3>装備中のバッジ</h3><div class="iw-feature-player-equipped-badges">'+item.currentPlayer.nameplate.badges.map(b=>'<span>'+(b.image?.url?'<img src="'+featureEsc(b.image.url)+'" alt="" loading="lazy">':"")+'<small>'+featureEsc(b.id)+'</small></span>').join("")+"</div>";
   html+=label("プレイヤー番号",item.currentPlayer?.nameId)+label("ランク",p.rank)+label("ウデマエ",p.udemae)+label("最高ウデマエ",p.udemaeMax)+label("プレイ開始",featureDate(p.gameStartTime))+label("最終プレイ",featureDate(p.currentTime));
   const bankara=p.bankaraMatchOpenPlayHistory||{},event=p.leagueMatchPlayHistory||{};
   if(Object.values(bankara).some(value=>value!==null&&value!==undefined))html+='<h3>バンカラマッチ（オープン）</h3>'+label("参加回数",bankara.attend)+label("銅トロフィー",bankara.bronze)+label("銀トロフィー",bankara.silver)+label("金トロフィー",bankara.gold);
   if(Object.values(event).some(value=>value!==null&&value!==undefined))html+='<h3>イベントマッチ</h3>'+label("参加回数",event.attend)+label("銅トロフィー",event.bronze)+label("銀トロフィー",event.silver)+label("金トロフィー",event.gold);
   for(const [code,name] of [["ar","ガチエリア"],["gl","ガチホコバトル"],["lf","ガチヤグラ"],["cl","ガチアサリ"]]){const v=max[code];if(v)html+=label(name+" 最高Xパワー",v.power)+label(name+" 最高順位",v.rank);}
   html+='<h3>よく使うブキ</h3>'+(item.frequentlyUsedWeapons||[]).map(w=>'<div class="iw-feature-stage iw-feature-weapon-history">'+(w.image?.url?'<img src="'+featureEsc(w.image.url)+'" alt="" loading="lazy">':"")+'<span>'+featureEsc(w.name)+'</span></div>').join("");
   html+='<h3>バッジ</h3><div class="iw-feature-badge-grid">'+(item.badges||[]).map(b=>'<div class="iw-feature-badge">'+(b.image?.url?'<img src="'+featureEsc(b.image.url)+'" alt="" loading="lazy">':"")+'<small>'+featureEsc(b.name||"バッジ")+'</small></div>').join("")+'</div>';
  }
 }
 if(feature==="challengeJourney"){
  const challengeTotal=Number(item.challengeCount),supported=Number(item.supportedCount);
  html+=featureMetricCards([{label:"ペイントポイント",value:item.currentPaintPoint===null||item.currentPaintPoint===undefined?null:featureNumber(item.currentPaintPoint)+"p"},{label:"対応チャレンジ",value:item.supportedCount===null||item.supportedCount===undefined?null:featureNumber(item.supportedCount)+" / "+featureNumber(item.challengeCount)}]);
  if(Number.isFinite(challengeTotal)&&challengeTotal>0&&Number.isFinite(supported)&&supported>=0&&supported<=challengeTotal)html+=featureDonutMarkup("チャレンジ対応状況",[{label:"対応済み",value:supported},{label:"未対応",value:challengeTotal-supported}]);
  html+=label("状態",item.state)+label("説明",item.desc)+label("感謝ポイント",item.gratitude);
  if(item.reward?.image?.url)html+='<div class="iw-feature-journey-reward"><img src="'+featureEsc(item.reward.image.url)+'" alt="" loading="lazy"><div><small>報酬</small><b>'+featureEsc(item.reward.name||"")+'</b></div></div>';
  else if(item.reward?.name)html+=label("報酬",item.reward.name);
  html+='<h3>チャレンジ一覧</h3><div class="iw-feature-challenge-list">'+(item.challenges||[]).map(c=>'<div class="iw-feature-challenge">'+(c.image?.url?'<img src="'+featureEsc(c.image.url)+'" alt="" loading="lazy">':"")+'<div><b>'+featureEsc(c.challengeNumber??"")+" "+featureEsc(c.name)+'</b><small>'+(c.isSupported?"対応済み":"未対応")+(c.goalPoint!==null&&c.goalPoint!==undefined?" ・ 目標 "+featureNumber(c.goalPoint)+"p":"")+(c.reward?" ・ 報酬 "+(c.reward.byname||c.reward.name||({BynameReward:"称号",CardSleeveReward:"カードスリーブ",WallpaperReward:"壁紙",IconReward:"アイコン",GraffitiReward:"グラフィティ"}[c.reward.type]||"あり")):"")+(c.reward?.image?.url?'<img class="iw-feature-challenge-reward-image" src="'+featureEsc(c.reward.image.url)+'" alt="" loading="lazy">':"")+'</small></div></div>').join("")+'</div>';
 }
 if(feature==="savedOutfits"){
  const gear=[["頭",item.headGear],["服",item.clothingGear],["靴",item.shoesGear]];
  html+='<div class="iw-feature-outfit-grid">'+gear.map(([part,g])=>'<div class="iw-feature-outfit-piece">'+(g?.image?.url?'<img src="'+featureEsc(g.image.url)+'" alt="'+featureEsc(g.name||part)+'" loading="lazy">':'<div class="iw-feature-outfit-placeholder">画像なし</div>')+'<small>'+featureEsc(part)+'</small><b class="iw-feature-outfit-gear-name">'+featureEsc(g?.name||"未設定")+'</b>'+(g?.brand?'<span class="iw-feature-outfit-brand">'+(g.brand.image?.url?'<img src="'+featureEsc(g.brand.image.url)+'" alt="" loading="lazy">':"")+'<small>'+featureEsc(g.brand.name||"ブランド不明")+'</small></span>':"")+'</div>').join("")+'</div>';
  html+=label("コーディネート番号",item.index);
  if(item.weapon)html+='<div class="iw-feature-outfit-weapon">'+(item.weapon.image?.url?'<img src="'+featureEsc(item.weapon.image.url)+'" alt="" loading="lazy">':"") + '<span>ブキ：'+featureEsc(item.weapon.name||"—")+"</span></div>";
  for(const [name,g] of gear){if(g){html+=label(name+" レア度",g.rarity);const powers=[g.primaryGearPower,...(Array.isArray(g.additionalGearPowers)?g.additionalGearPowers:[])].filter(Boolean);html+='<div class="iw-feature-outfit-powers">'+powers.map((power,index)=>'<span>'+(power.image?.url?'<img src="'+featureEsc(power.image.url)+'" alt="" loading="lazy">':"") + '<small>'+(index===0?"メイン：":"追加：")+featureEsc(power.name||"")+"</small></span>").join("")+"</div>";}}
  html+='<h3>操作設定</h3><div class="iw-feature-control-grid">';
  for(const [mode,option] of [["TVモード",item.controlOptionConsole],["携帯モード",item.controlOptionHandheld]]){html+=featureOutfitControlCard(mode,option);}
  html+='</div>';
 }
 if(feature==="salmonEvents"){
  if(item.type==="ビッグラン"){
   html+='<div class="iw-feature-bigrun-hero">'+(image?'<img src="'+featureEsc(image)+'" alt="" loading="lazy">':"")+'<div><small>BIG RUN RECORD</small><strong>'+featureNumber(item.highestJobScore)+'</strong><b>最高納品数</b><span>個</span></div></div>';
   html+=featureMetricCards([{label:"最高評価",value:item.highestGrade},{label:"評価ポイント",value:item.highestGradePoint===null||item.highestGradePoint===undefined?null:featureNumber(item.highestGradePoint)+"p"},{label:"トロフィー",value:item.trophy}]);
  }
  else {const medals=[{label:"金",value:item.gold},{label:"銀",value:item.silver},{label:"銅",value:item.bronze}];html+='<div class="iw-feature-btc-heading"><small>EGGSTRA WORK / BIG RUN TEAM CONTEST</small><strong>'+featureNumber(item.attend)+'<span>回参加</span></strong></div>'+featureMetricCards([{label:"金トロフィー",value:item.gold},{label:"銀トロフィー",value:item.silver},{label:"銅トロフィー",value:item.bronze}])+featureDonutMarkup("獲得トロフィーの割合",medals);}
  html+=label("イベント種別",item.type||"サーモンランイベント");
  if(item.type==="ビッグラン")html+=label("開催期間",featureDate(item.startTime)+" ～ "+featureDate(item.endTime))+label("ステージ",item.name);
  else html+=label("記録対象","バイトチームコンテストの累計参加・獲得トロフィー");
 }
 if(feature==="xRanking"){
  if(!item.isSummary){
   const rank=Number(item.rank),rankClass=rank===1?"gold":rank===2?"silver":rank===3?"bronze":"";
   html+='<div class="iw-feature-xrank-hero '+rankClass+'"><small>X RANKING</small><div><strong>'+(Number.isFinite(rank)?featureNumber(rank):"—")+'</strong><span>位</span></div><b>'+featureNumber(item.xPower)+' <small>X POWER</small></b></div>';
   html+=featureMetricCards([{label:"シーズン",value:item.seasonName},{label:"ルール",value:item.rule},{label:"順位変動",value:item.rankDiff}]);
   if(item.nameplate?.background?.image?.url)html+='<div class="iw-feature-player-nameplate"><img src="'+featureEsc(item.nameplate.background.image.url)+'" alt="" loading="lazy"><span><b>'+featureEsc(item.name||"")+'</b><small>'+featureEsc(item.byname||"")+(item.nameId?" #"+featureEsc(item.nameId):"")+'</small></span></div>';
  }
  if(item.isSummary){html+=label("シーズン",item.seasonName)+label("開催期間",featureDate(item.seasonStart)+" ～ "+featureDate(item.seasonEnd))+label("地域",item.region)+label("最終更新",featureDate(item.lastUpdateTime))+label("取得日時",featureDate(item.snapshotAt));if(item.stats)html+='<h3>自分のシーズン成績</h3>'+featureXRuleMarkup(item.stats);}
  else html+=label("開催期間",featureDate(item.seasonStart)+" ～ "+featureDate(item.seasonEnd))+label("取得日時",featureDate(item.snapshotAt))+label("プレイヤー番号",item.nameId)+label("ブキ",item.weapon)+(item.weaponTop!==null&&item.weaponTop!==undefined?label("ブキ使用順位",item.weaponTop):"")+(item.weaponImage?'<div class="iw-feature-ranking-weapon"><img src="'+featureEsc(item.weaponImage)+'" alt="'+featureEsc(item.weapon||"ブキ")+'"><span>'+featureEsc(item.weapon||"")+'</span></div>':"") + ((item.nameplate?.badges||[]).length?'<h3>ネームプレートのバッジ</h3><div class="iw-feature-ranking-badges">'+item.nameplate.badges.map(badge=>badge.image?.url?'<img src="'+featureEsc(badge.image.url)+'" alt="" loading="lazy">':"").join("")+"</div>":"") + ((item.subWeapon?.image?.url||item.specialWeapon?.image?.url)?'<h3>サブ・スペシャル</h3><div class="iw-feature-ranking-sub-special">'+(item.subWeapon?.image?.url?'<img src="'+featureEsc(item.subWeapon.image.url)+'" alt="'+featureEsc(item.subWeapon.name||"サブウェポン")+'" title="'+featureEsc(item.subWeapon.name||"サブウェポン")+'">':"")+(item.specialWeapon?.image?.url?'<img src="'+featureEsc(item.specialWeapon.image.url)+'" alt="'+featureEsc(item.specialWeapon.name||"スペシャル")+'" title="'+featureEsc(item.specialWeapon.name||"スペシャル")+'">':"")+"</div>":"");
 }
 if(feature==="eventRanking"){
  const teamCount=(item.teams||[]).length,rankCount=(item.teams||[]).reduce((sum,team)=>sum+(team.rankings||[]).length,0),playerCount=(item.teams||[]).reduce((sum,team)=>sum+(team.rankings||[]).reduce((count,entry)=>count+(entry.players||[]).length,0),0);
  html+=featureMetricCards([{label:"チーム数",value:teamCount},{label:"順位データ",value:rankCount},{label:"プレイヤー",value:playerCount}]);
  const rankingBars=(item.teams||[]).flatMap(team=>(team.rankings||[]).map(entry=>({label:(team.composition||"チーム")+" ・ "+featureNumber(entry.rank)+"位",value:entry.power}))).filter(entry=>entry.value!==null&&entry.value!==undefined).sort((a,b)=>Number(b.value)-Number(a.value)).slice(0,6);
  if(rankingBars.length)html+=featureBarMarkup("イベントパワー（チーム順位）",rankingBars,"p");
  html+=label("シーズン",item.seasonName)+label("イベント",item.eventName)+label("ルール",item.ruleName)+label("開催期間",featureDate(item.startTime)+" ～ "+featureDate(item.endTime))+label("イベント説明",item.eventDescription)+label("イベント規定",item.regulation);
  if(item.stages?.length)html+='<h3>ステージ</h3><div class="iw-feature-event-stages">'+item.stages.map(stage=>'<div>'+(stage.image?.url?'<img src="'+featureEsc(stage.image.url)+'" alt="" loading="lazy">':"")+'<span>'+featureEsc(stage.name)+'</span></div>').join("")+'</div>';
  html+='<h3>チームランキング</h3><div class="iw-feature-team-rankings">'+(item.teams||[]).map(team=>'<section><b>'+featureEsc(team.composition??"チーム")+'</b><small class="iw-feature-team-count">'+(team.rankings||[]).length+'件の順位データ</small>'+(team.rankings||[]).map(entry=>'<div class="iw-feature-team-rank iw-feature-team-rank--podium rank-'+(Number(entry.rank)>=1&&Number(entry.rank)<=3?Number(entry.rank):"other")+'"><strong>'+featureEsc(entry.rank??"順位不明")+'位</strong><b>'+featureNumber(entry.power)+'p</b></div>'+(entry.players||[]).map(p=>'<div class="iw-feature-ranking-player">'+(p.nameplate?.background?.image?.url?'<img class="iw-feature-ranking-nameplate" src="'+featureEsc(p.nameplate.background.image.url)+'" alt="" loading="lazy">':"")+(p.weaponImage?'<img class="iw-feature-ranking-player-weapon" src="'+featureEsc(p.weaponImage)+'" alt="" loading="lazy">':"")+'<span>'+featureEsc(p.name)+'<small>'+featureEsc(p.byname)+(p.nameId?" #"+featureEsc(p.nameId):"") +'</small>'+((p.nameplate?.badges||[]).length?'<span class="iw-feature-ranking-badges">'+p.nameplate.badges.map(badge=>badge.image?.url?'<img src="'+featureEsc(badge.image.url)+'" alt="" loading="lazy">':"").join("")+'</span>':"") +'</span><small>'+featureEsc(p.weapon)+((p.subWeapon?.name||p.specialWeapon?.name)?'<span class="iw-feature-ranking-sub-special">'+(p.subWeapon?.image?.url?'<img src="'+featureEsc(p.subWeapon.image.url)+'" alt="" title="'+featureEsc(p.subWeapon.name)+'">':"")+(p.specialWeapon?.image?.url?'<img src="'+featureEsc(p.specialWeapon.image.url)+'" alt="" title="'+featureEsc(p.specialWeapon.name)+'">':"") +'</span>':"") +'</small></div>').join("")).join("")+'</section>').join("")+'</div>';
 }
 if(feature==="heroRecord"){
  html+=label("サイト番号",item.siteNumber)+label("進行状況",featurePercentText(item.progressRate)+"%")+label("進行コメント",item.progressComment);
  const siteNumber=Number(item.siteNumber),stageNames=HERO_STAGE_CATALOG[siteNumber]||[],cleared=item.clearedStages||[];
  const stageRows=stageNames.map((stageName,index)=>{
   const number=index+1,record=cleared.find(stage=>!stage.isBoss&&(String(stage.stageNumber)===String(number)||String(stage.stageNumber).endsWith(String(number).padStart(2,"0"))||stage.stageName===stageName));
   const time=record&&record.bestClearTimeSec!==null&&record.bestClearTimeSec!==undefined?Math.floor(record.bestClearTimeSec/60)+":"+String(Math.floor(record.bestClearTimeSec%60)).padStart(2,"0"):"";
   const weapon=record?.bestClearWeapon||{},special=record?.bestClearSpecial||record?.bestClearSpecialWeapon||weapon.specialWeapon||{};
   const weaponImage=weapon.image?.url||weapon.image2d?.url||weapon.imageUrl||"",specialImage=special.image?.url||special.imageUrl||wikiWeaponImage(special.name,"special");
   return '<div class="iw-feature-stage" style="font-family:var(--iw3-component-font-heroStageName,var(--iw3-font-family))"><span>'+String(number).padStart(2,"0")+' '+featureEsc(record?.stageName||stageName)+'</span><b>'+(record?"クリア済み":"未クリア")+'</b>'+(record?'<small>'+featureEsc(time)+' ・ '+featureEsc(weapon.name||"")+'</small>'+((weaponImage||specialImage)?'<span class="iw-feature-hero-weapons">'+(weaponImage?'<img src="'+featureEsc(weaponImage)+'" alt="'+featureEsc(weapon.name||"ブキ")+'" title="'+featureEsc(weapon.name||"")+'">':"")+(specialImage?'<img src="'+featureEsc(specialImage)+'" alt="'+featureEsc(special.name||"スペシャル")+'" title="'+featureEsc(special.name||"")+'">':"")+'</span>':""):"")+'</div>';
  }).join("");
  const boss=cleared.find(stage=>stage.isBoss),bossWeapon=boss?.bestClearWeapon||{},bossWeaponImage=bossWeapon.image?.url||bossWeapon.image2d?.url||"";
  const bossRow=HERO_BOSS_NAMES[siteNumber]?'<div class="iw-feature-stage"><span>ボス '+featureEsc(boss?.stageName||HERO_BOSS_NAMES[siteNumber])+'</span><b>'+(boss?"クリア済み":"未クリア")+'</b>'+(boss?'<small>'+featureEsc(bossWeapon.name||"")+'</small>'+(bossWeaponImage?'<span class="iw-feature-hero-weapons"><img src="'+featureEsc(bossWeaponImage)+'" alt="'+featureEsc(bossWeapon.name||"ブキ")+'"></span>':""):"")+'</div>':"";
  const secret=siteNumber===1?cleared.find(stage=>String(stage.stageNumber)==="0"||String(stage.stageNumber)==="0000"||stage.stageName==="オルタナの、その先へ"):null;
  const secretWeapon=secret?.bestClearWeapon||{},secretWeaponImage=secretWeapon.image?.url||secretWeapon.image2d?.url||"";
  const secretRow=siteNumber===1?'<div class="iw-feature-stage"><span>隠しステージ オルタナの、その先へ</span><b>'+(secret?"クリア済み":"未クリア")+'</b>'+(secret?'<small>'+featureEsc(secretWeapon.name||"")+'</small>'+(secretWeaponImage?'<span class="iw-feature-hero-weapons"><img src="'+featureEsc(secretWeaponImage)+'" alt="'+featureEsc(secretWeapon.name||"ブキ")+'"></span>':""):"")+'</div>':"";
  html+='<h3>ステージ一覧</h3>'+stageRows+bossRow+secretRow;
 }
 return '<div class="iw-feature-detail">'+html+'</div>';
}
export function renderFeaturePage(accountId){
 const feature=activeFeature,definition=FEATURE_DEFS.find(item=>item.id===feature);
 if(!definition)return renderOtherPage(accountId);
 const cache=featureData(accountId),rows=cache.data[feature]||[],state=cache.sync[feature]||{};
 const selected=feature==="playerRecords"?(rows[0]||null):(selectedFeatureItem===null?null:(feature==="heroRecord"?(rows[0]?.sites||[]).find(item=>String(item.id)===String(selectedFeatureItem)):rows.find(item=>String(item.id)===String(selectedFeatureItem))));
 const top='<div class="iw-feature-toolbar"><button class="secondary-button" data-feature-action="back"><span class="material-symbols-rounded">arrow_back</span> 戻る</button><button class="wide-button" data-feature-action="sync" data-feature="'+feature+'" data-account-id="'+featureEsc(accountId)+'"><span class="material-symbols-rounded">sync</span> 今すぐ同期</button></div>';
 if(selected)return top+featureDetail(accountId,feature,selected);
 let controls='<div class="iw-feature-controls"><input class="filter-select" type="search" data-feature-search placeholder="検索" value="'+featureEsc(featureSearch)+'">';
 const savedSort=featureSort[feature]||localStorage.getItem("iw3-feature-sort-"+feature)||"default";
 if(feature==="weaponRecords")controls+='<select class="filter-select" data-feature-sort><option value="default" '+(savedSort==="default"?"selected":"")+'>最終使用順</option><option value="wins" '+(savedSort==="wins"?"selected":"")+'>勝利数順</option><option value="level" '+(savedSort==="level"?"selected":"")+'>熟練度順</option><option value="name" '+(savedSort==="name"?"selected":"")+'>ブキ名順</option></select>';
 if(feature==="stageRecords")controls+='<select class="filter-select" data-feature-sort><option value="default" '+(savedSort==="default"?"selected":"")+'>最終プレイ順</option><option value="rate" '+(savedSort==="rate"?"selected":"")+'>平均勝率順</option><option value="name" '+(savedSort==="name"?"selected":"")+'>ステージ名順</option></select>';
 if(feature==="weaponRecords"){
  const selectedCategory=featureFilter[feature+":category"]||"",categories=[...new Set(rows.map(item=>item.categoryId).filter(value=>value!==null&&value!==undefined))].sort((a,b)=>Number(a)-Number(b));
  controls+='<select class="filter-select" data-feature-filter="category"><option value="" '+(!selectedCategory?"selected":"")+'>すべてのブキ種</option>'+categories.map(value=>'<option value="'+featureEsc(value)+'" '+(String(selectedCategory)===String(value)?"selected":"")+'>ブキ種ID '+featureEsc(value)+'</option>').join("")+'</select>';
 }
 if(feature==="ownedGear"){
  const selectedCategory=featureFilter[feature+":category"]||"",selectedBrand=featureFilter[feature+":brand"]||"",savedGearSort=featureSort[feature]||localStorage.getItem("iw3-feature-sort-"+feature)||"default";
  const brands=[...new Set(rows.map(item=>item.brand?.name).filter(Boolean))].sort((a,b)=>a.localeCompare(b,"ja"));
  controls+='<select class="filter-select" data-feature-sort><option value="default" '+(savedGearSort==="default"?"selected":"")+'>名前順</option><option value="brand" '+(savedGearSort==="brand"?"selected":"")+'>ブランド順</option><option value="rarity" '+(savedGearSort==="rarity"?"selected":"")+'>レア度順</option><option value="ability" '+(savedGearSort==="ability"?"selected":"")+'>メインギアパワー順</option></select><select class="filter-select" data-feature-filter="category"><option value="" '+(!selectedCategory?"selected":"")+'>すべてのギア</option><option value="head" '+(selectedCategory==="head"?"selected":"")+'>頭</option><option value="clothing" '+(selectedCategory==="clothing"?"selected":"")+'>服</option><option value="shoes" '+(selectedCategory==="shoes"?"selected":"")+'>靴</option></select><select class="filter-select" data-feature-filter="brand"><option value="" '+(!selectedBrand?"selected":"")+'>すべてのブランド</option>'+brands.map(brand=>'<option value="'+featureEsc(brand)+'" '+(selectedBrand===brand?"selected":"")+'>'+featureEsc(brand)+'</option>').join("")+'</select>';
 }
 if(feature==="stageRecords"){
  const selectedRule=featureFilter[feature+":rule"]||"";
  controls+='<select class="filter-select" data-feature-filter="rule"><option value="" '+(!selectedRule?"selected":"")+'>すべてのルール</option>'+[["winRateTw","ナワバリバトル"],["winRateAr","ガチエリア"],["winRateGl","ガチホコバトル"],["winRateLf","ガチヤグラ"],["winRateCl","ガチアサリ"]].map(([key,name])=>'<option value="'+key+'" '+(selectedRule===key?"selected":"")+'>'+name+'</option>').join("")+'</select>';
 }
 if(feature==="challengeJourney"){
  const selectedState=featureFilter[feature+":state"]||"",states=[...new Set(rows.map(item=>item.state).filter(Boolean))].sort((a,b)=>String(a).localeCompare(String(b),"ja"));
  controls+='<select class="filter-select" data-feature-filter="state"><option value="" '+(!selectedState?"selected":"")+'>すべての状態</option>'+states.map(value=>'<option value="'+featureEsc(value)+'" '+(selectedState===value?"selected":"")+'>'+featureEsc(value)+'</option>').join("")+'</select>';
 }
 if(feature==="savedOutfits"){
  const selectedWeapon=featureFilter[feature+":weapon"]||"",weapons=[...new Set(rows.map(item=>item.weapon?.name).filter(Boolean))].sort((a,b)=>a.localeCompare(b,"ja"));
  controls+='<select class="filter-select" data-feature-filter="weapon"><option value="" '+(!selectedWeapon?"selected":"")+'>すべてのブキ</option>'+weapons.map(value=>'<option value="'+featureEsc(value)+'" '+(selectedWeapon===value?"selected":"")+'>'+featureEsc(value)+'</option>').join("")+'</select>';
 }
 if(feature==="salmonEvents"){
  const selectedType=featureFilter[feature+":type"]||"",types=[...new Set(rows.map(item=>item.type).filter(Boolean))];
  controls+='<select class="filter-select" data-feature-filter="type"><option value="" '+(!selectedType?"selected":"")+'>すべてのイベント</option>'+types.map(value=>'<option value="'+featureEsc(value)+'" '+(selectedType===value?"selected":"")+'>'+featureEsc(value)+'</option>').join("")+'</select>';
 }

 if(feature==="xRanking"){
   const selectedRule=featureFilter[feature+":rule"]||"",selectedSeason=featureFilter[feature+":season"]||"";
   const seasons=[...new Map(rows.filter(item=>item.seasonId).map(item=>[String(item.seasonId),item])).values()].sort((a,b)=>(Date.parse(b.seasonStart||"")||0)-(Date.parse(a.seasonStart||"")||0));
   controls+='<select class="filter-select" data-feature-filter="rule"><option value="" '+(!selectedRule?"selected":"")+'>すべてのルール</option>'+[["ar","ガチエリア"],["gl","ガチホコバトル"],["lf","ガチヤグラ"],["cl","ガチアサリ"]].map(([value,label])=>'<option value="'+value+'" '+(selectedRule===value?"selected":"")+'>'+label+'</option>').join("")+'</select>';
   controls+='<select class="filter-select" data-feature-filter="season"><option value="" '+(!selectedSeason?"selected":"")+'>すべてのシーズン</option>'+seasons.map(item=>'<option value="'+featureEsc(item.seasonId)+'" '+(String(selectedSeason)===String(item.seasonId)?"selected":"")+'>'+featureEsc(item.seasonName||"シーズン不明")+'</option>').join("")+'</select>';
  }
 const hasActiveFilters=Object.keys(featureFilter).some(key=>key.startsWith(feature+":")&&featureFilter[key]);
 if(hasActiveFilters)controls+='<button type="button" class="filter-clear" data-feature-action="clear-filters">絞り込みを解除</button>';
 controls+='</div>';
 const filtered=featureList(feature,rows);
 let body="";
 if(feature==="xRanking"){
  const selectedSeason=featureFilter[feature+":season"]||"";
  const summary=rows.filter(item=>item.isSummary&&(!selectedSeason||String(item.seasonId||"")===String(selectedSeason))).sort((a,b)=>(Date.parse(b.snapshotAt||"")||0)-(Date.parse(a.snapshotAt||"")||0))[0];
  const rankingRows=filtered.filter(item=>!item.isSummary);
  body=(summary?'<section class="iw-feature-xrank-summary"><div class="iw-feature-xrank-summary-heading"><div><small>MY X RANKING</small><b>'+featureEsc(summary.seasonName||"現在のシーズン")+'</b></div><button type="button" data-feature-action="select" data-feature="'+feature+'" data-id="'+featureEsc(summary.id)+'">自分の記録 <span class="material-symbols-rounded">chevron_right</span></button></div>'+featureXRuleMarkup(summary.stats)+'<small class="iw-feature-xrank-summary-meta">'+featureEsc(summary.region||"地域情報なし")+' ・ 取得 '+featureEsc(featureDate(summary.snapshotAt))+'</small></section>':"");
  const ruleGroups=[["ar","ガチエリア"],["gl","ガチホコバトル"],["lf","ガチヤグラ"],["cl","ガチアサリ"]];
  body+=rankingRows.length?ruleGroups.map(([code,label])=>{const groupRows=rankingRows.filter(item=>item.ruleCode===code).sort((a,b)=>Number(a.rank||Infinity)-Number(b.rank||Infinity));return groupRows.length?'<section class="iw-feature-xrank-group"><div class="iw-feature-xrank-list-heading"><h3>'+label+'</h3><span>'+featureNumber(groupRows.length)+'件</span></div>'+groupRows.map(featureXRankingRow).join("")+'</section>':"";}).join(""):'<div class="empty">条件に一致するランキングデータがありません。ルールやシーズンの絞り込みを変更してください。</div>';
 }else if(feature==="eventRanking"){
   if(!filtered.length)body='<div class="empty">イベントマッチランキングがありません。同期してください。</div>';
   else{
    const seasons=new Map();
    for(const item of filtered){
     const seasonKey=String(item.seasonId||item.seasonName||"unknown");
     if(!seasons.has(seasonKey))seasons.set(seasonKey,{name:item.seasonName||"シーズン不明",startTime:item.startTime||"",events:new Map()});
     const season=seasons.get(seasonKey),eventName=item.eventName||"イベント名不明";
     if(!season.events.has(eventName))season.events.set(eventName,[]);
     season.events.get(eventName).push(item);
    }
    body=[...seasons.entries()].sort((a,b)=>(Date.parse(b[1].startTime)||0)-(Date.parse(a[1].startTime)||0)).map(([seasonKey,season])=>{
     const seasonGroupKey="season:"+seasonKey,seasonOpen=eventRankingGroupOpen[seasonGroupKey]!==false;
     const events=[...season.events.entries()].sort((a,b)=>a[0].localeCompare(b[0],"ja"));
     const eventMarkup=events.map(([eventName,eventRows])=>{
      const eventKey=seasonGroupKey+":event:"+eventName,eventOpen=eventRankingGroupOpen[eventKey]!==false;
      return '<section class="iw-feature-event-group"><button type="button" class="iw-feature-event-group-toggle" data-feature-action="toggle-event-group" data-group-key="'+featureEsc(eventKey)+'" aria-expanded="'+String(eventOpen)+'"><span>'+featureEsc(eventName)+'</span><b>'+featureNumber(eventRows.length)+'件</b><i class="material-symbols-rounded">'+(eventOpen?"expand_less":"expand_more")+'</i></button>'+(eventOpen?'<div class="iw-feature-event-group-rows">'+eventRows.map(featureEventRankingRow).join("")+'</div>':"")+'</section>';
     }).join("");
     return '<section class="iw-feature-event-season"><button type="button" class="iw-feature-event-season-toggle" data-feature-action="toggle-event-group" data-group-key="'+featureEsc(seasonGroupKey)+'" aria-expanded="'+String(seasonOpen)+'"><span>'+featureEsc(season.name)+'</span><b>'+featureNumber([...season.events.values()].reduce((n,items)=>n+items.length,0))+'件</b><i class="material-symbols-rounded">'+(seasonOpen?"expand_less":"expand_more")+'</i></button>'+(seasonOpen?'<div class="iw-feature-event-season-content">'+eventMarkup+'</div>':"")+'</section>';
    }).join("");
   }
  }else if(feature==="salmonEvents")body=filtered.length?filtered.map(featureSalmonEventRow).join(""):'<div class="empty">サーモンランイベントの記録がありません。同期してください。</div>';else if(feature==="playerRecords")body=filtered.length?filtered.map(featurePlayerRecordsRow).join(""):'<div class="empty">プレイヤー記録がありません。同期してください。</div>';else if(feature==="savedOutfits")body=filtered.length?filtered.map(featureSavedOutfitRow).join(""):'<div class="empty">保存済みコーディネートがありません。</div>';else if(feature==="albumPhotos")body='<div class="iw-feature-photo-grid">'+filtered.map(item=>'<button data-feature-action="select" data-id="'+featureEsc(item.id)+'"><img src="'+featureEsc(item.photoObjectUrl||item.thumbnailUrl||item.photoUrl||"")+'" alt="" loading="lazy"><small>'+featureEsc(featureDate(item.uploadedTime))+'</small></button>').join("")+'</div>';
 else if(feature==="catalog"){
  const current=filtered.find(item=>item.isArchived!==true)||filtered[0],past=filtered.filter(item=>item!==current);
  body=current?'<section class="iw-feature-current-catalog"><b>現在のカタログ</b><h2>'+featureEsc(current.seasonName)+'</h2><strong>Lv. '+featureNumber(current.progress?.level)+'</strong><p>'+featureNumber(current.progress?.currentPoint)+' / '+featureNumber(current.progress?.levelUpPoint)+'p</p><div class="iw-feature-progress"><i style="width:'+Math.max(0,Math.min(100,Number(current.progress?.levelUpPoint)?Number(current.progress.currentPoint)/Number(current.progress.levelUpPoint)*100:0))+'%"></i></div><small>累計 '+featureNumber(current.progress?.totalPoint)+'p ・ 終了 '+featureDate(current.seasonEndTime)+'</small><button class="wide-button" data-feature-action="select" data-id="'+featureEsc(current.id)+'">報酬一覧・詳細</button></section>'+(past.length?'<h3>過去のカタログ</h3>'+past.map(item=>featureRow(feature,item)).join(""):""):'<div class="empty">取得済みのカタログデータがありません。同期すると現在のカタログを保存します。</div>';
 }else if(feature==="heroRecord"){
  const record=filtered[0];
  body=record?'<section class="iw-feature-current-catalog"><b>全体の進行状況</b><strong>'+featurePercentText(record.progressRate)+'%</strong><div class="iw-feature-progress"><i style="width:'+Math.max(0,Math.min(100,featurePercent(record.progressRate)||0))+'%"></i></div></section>'+((record.sites||[]).map(site=>featureRow(feature,{...site,id:site.id,name:site.siteName})).join("")):'<div class="empty">ヒーローモードの記録がありません。同期してください。</div>';
 }else body=filtered.length?filtered.map(item=>featureRow(feature,item)).join(""):'<div class="empty">データがありません。同期してください。</div>';
 const visibleCount=feature==="xRanking"?filtered.filter(item=>!item.isSummary).length:filtered.length;
 return top+'<div class="iw-feature-page"><div class="iw-feature-page-heading"><h2>'+definition.title+'</h2><span>'+featureStatusText(state)+' ・ '+(state.lastSyncedAt?featureDate(state.lastSyncedAt):"未同期")+'</span></div>'+controls+'<div class="iw-feature-list-meta"><span>表示中のデータ</span><b>'+featureNumber(visibleCount)+'件</b></div><div class="iw-feature-list">'+body+'</div></div>';
}
export function renderFeatureSettings(accountId){
 const settings=featureSettings(),cache=featureData(accountId),usage=Number(cache.photoUsage||0);
 const size=value=>value>=1073741824?(value/1073741824).toFixed(2)+"GB":(value/1048576).toFixed(0)+"MB";
 return '<section class="iw-feature-settings"><h3>その他の機能の同期設定</h3><p>設定は端末全体で共通です。取得データは保存領域ごとに分かれます。</p>'+FEATURE_DEFS.map(item=>{const state=cache.sync[item.id]||{};return '<label class="settings-row settings-toggle"><span><b>'+item.title+'</b><small>自動同期 ・ '+featureStatusText(state)+' ・ 最終成功 '+(state.lastSyncedAt?featureDate(state.lastSyncedAt):"なし")+(state.lastError?'<br>エラー：'+featureEsc(state.lastError):"")+'</small></span><input type="checkbox" data-feature-auto="'+item.id+'" '+(settings.autoSync[item.id]?"checked":"")+'></label>';}).join("")+'<label class="settings-row"><span><b>アルバム写真の保存容量</b><small>端末全体で共通。使用中 '+size(usage)+' / '+size(settings.photoLimit)+'。上限に達したら新しい写真の保存を停止します。</small></span><select class="filter-select" data-feature-photo-limit><option value="536870912" '+(settings.photoLimit===PHOTO_LIMITS[0]?"selected":"")+'>500MB</option><option value="1073741824" '+(settings.photoLimit===PHOTO_LIMITS[1]?"selected":"")+'>1GB</option><option value="2147483648" '+(settings.photoLimit===PHOTO_LIMITS[2]?"selected":"")+'>2GB</option><option value="4294967296" '+(settings.photoLimit===PHOTO_LIMITS[3]?"selected":"")+'>4GB</option></select></label></section>';
}
async function featureNormalizeItems(feature,data){
 if(feature==="catalog"){const catalog=data.catalog||data;return catalog?.seasonName?[{...catalog,id:String(catalog.seasonName)}]:[];}
 if(feature==="heroRecord"){const hero=data.heroRecord||data;return hero&&typeof hero==="object"?[{...hero,id:"hero"}]:[];}
 if(["playerRecords","challengeJourney","savedOutfits","salmonEvents","xRanking","eventRanking"].includes(feature))return(Array.isArray(data.items)?data.items:[]).map((item,index)=>({...item,id:String(item.id??index)}));
 return (Array.isArray(data.items)?data.items:[]).map((item,index)=>({...item,id:String(item.id??item.weaponId??item.stageId??item.seasonName??index)}));
}
function featureIsPermanentError(message){return /token_invalid|nintendo_session|auth_required|unauthorized|401|consent|nxapi_client_credentials_not_configured/i.test(String(message||""));}
function featureIsTransientError(message){return /rate_limit|429|408|425|500|502|503|504|timeout|network|fetch_failed|unavailable/i.test(String(message||""));}
function scheduleFeatureRetry(accountId,feature,state,authStatus){
 if(!state.retryAt)return;
 const delay=Math.max(1000,state.retryAt-Date.now());
 setTimeout(()=>syncFeature(accountId,feature,authStatus,false).catch(()=>{}),delay);
}
async function downloadAlbumPhotos(accountId,items,force=false){
 const settings=featureSettings(),limit=settings.photoLimit;
 let used=await featurePhotoUsage(),saved=0,full=false,failed=0;
 for(const item of items){
  if(!item?.id||!item.photoUrl){failed++;continue;}
  const existing=await featureGetPhoto(accountId,item.id);
  if(existing?.blob||(existing?.deleted===true&&!force))continue;
  if(used>=limit){full=true;break;}
  try{
   let response;
   try{response=await fetch(item.photoUrl,{mode:"cors",cache:"no-store"});if(!response.ok)throw new Error("photo_cors_fetch_failed");}
   catch{response=await fetch("./api/auth/sync",{method:"POST",credentials:"same-origin",cache:"no-store",headers:{"Content-Type":"application/json",Accept:"application/octet-stream"},body:JSON.stringify({phase:"photo",url:item.photoUrl})});}
   if(!response.ok)throw new Error("photo_fetch_"+response.status);
   const blob=await response.blob();
   if(!blob.type.startsWith("image/"))throw new Error("photo_not_image");
   if(used+blob.size>limit){full=true;break;}
   await featurePutPhoto(accountId,item.id,blob);used+=blob.size;saved++;
  }catch(error){failed++;console.warn("[feature] album photo could not be saved",String(error?.message||"photo_save_failed"));}
 }
 return {saved,used,limit,full,failed};
}
export async function syncFeature(accountId,feature,authStatus,manual=false){
 if(!FEATURE_IDS.includes(feature))throw new Error("feature_invalid");
 if(featureSyncs.has(accountId+":"+feature))return featureSyncs.get(accountId+":"+feature);
 if(!authStatus?.splatnetAuthenticated)throw new Error("splatnet_auth_required");
 featureAuthStatus=authStatus;
 const promise=(async()=>{
  let state=await featureReadSync(accountId,feature);
  state={...state,status:"syncing",lastAttemptAt:Date.now(),lastError:null};
  if(manual){state.retryCount=0;state.retryAt=null;}
  await featureWriteSync(accountId,feature,state);featureChanged();
  try{
   const response=await fetch("./api/auth/sync",{method:"POST",credentials:"same-origin",cache:"no-store",headers:{"Content-Type":"application/json",Accept:"application/json"},body:JSON.stringify({phase:"feature",feature})});
   const result=await response.json().catch(()=>null);
   if(!response.ok||!result?.ok){
    const error=new Error(result?.error||("feature_sync_http_"+response.status));
    const retryAfter=response.headers.get("Retry-After");
    if(retryAfter){const seconds=Number(retryAfter);error.retryAfterMs=Number.isFinite(seconds)?seconds*1000:Math.max(0,Date.parse(retryAfter)-Date.now());}
    throw error;
   }
   let items=await featureNormalizeItems(feature,result.data||{});
   if(feature==="catalog"&&items.length){
    const existing=await featureReadRecords(accountId,"catalog"),currentId=String(items[0].id);
    const previous=existing.map(item=>({...item,isArchived:String(item.id)!==currentId,savedAt:item.savedAt||Date.now()}));
    items=items.map(item=>({...item,isArchived:false,savedAt:Date.now()}));
    await featureWriteRecords(accountId,"catalog",previous,false);
   }
   const replace=items.length>0&&["weaponRecords","stageRecords","ownedGear","heroRecord","playerRecords","savedOutfits"].includes(feature);
   await featureWriteRecords(accountId,feature,items,replace);
   let photoResult=null;
   if(feature==="albumPhotos")photoResult=await downloadAlbumPhotos(accountId,items);
   state={...state,status:result.data?.partial===true||photoResult?.full||photoResult?.failed?"partial":"success",lastSyncedAt:result.syncedAt||new Date().toISOString(),lastAttemptAt:Date.now(),lastError:null,retryCount:0,retryAt:null,photoSaveIncomplete:!!(photoResult?.full||photoResult?.failed),photoSaveFailed:Number(photoResult?.failed||0)};
   await featureWriteSync(accountId,feature,state);
   await loadFeatureAccount(accountId);
   if(photoResult?.full)featureNotify("写真の保存容量上限に達しました。古い写真を削除すると保存を再開できます。");
   else if(photoResult?.failed)featureNotify("アルバム情報は同期しましたが、写真本体を保存できない項目があります。");
   else if(result.data?.partial===true)featureNotify(FEATURE_DEFS.find(item=>item.id===feature).title+"を一部取得しました。取得できた記録は保存しています。");
   else featureNotify(FEATURE_DEFS.find(item=>item.id===feature).title+"を同期しました");
   return true;
  }catch(error){
   const message=String(error?.message||"feature_sync_failed");
   state={...state,status:"error",lastError:message,lastAttemptAt:Date.now()};
   if(!featureIsPermanentError(message)&&featureIsTransientError(message)&&Number(state.retryCount||0)<3){
    const delays=[30000,120000,300000],index=Number(state.retryCount||0);
    state.retryCount=index+1;state.retryAt=Date.now()+Math.max(delays[index],Number(error.retryAfterMs)||0);
   }else state.retryAt=null;
   await featureWriteSync(accountId,feature,state);
   if(state.retryAt)scheduleFeatureRetry(accountId,feature,state,authStatus);
   featureNotify(FEATURE_DEFS.find(item=>item.id===feature).title+"の同期に失敗しました。設定画面で状態を確認できます。");
   console.warn("[feature] sync failed",feature,message);
   return false;
  }finally{featureSyncs.delete(accountId+":"+feature);featureChanged();}
 })();
 featureSyncs.set(accountId+":"+feature,promise);
 return promise;
}
export async function syncEnabledFeatures(accountId,authStatus,reason="startup"){
 if(!authStatus?.splatnetAuthenticated)return;
 featureAuthStatus=authStatus;
 for(const feature of FEATURE_IDS){
  const state=await featureReadSync(accountId,feature),settings=featureSettings();
  if(state.retryAt){if(state.retryAt<=Date.now())await syncFeature(accountId,feature,authStatus,false);else scheduleFeatureRetry(accountId,feature,state,authStatus);continue;}
  if(!settings.autoSync[feature])continue;
  if(reason==="resume"&&state.lastSyncedAt&&Date.now()-Date.parse(state.lastSyncedAt)<300000)continue;
  if(reason==="resume"&&!state.lastSyncedAt)continue;
  await syncFeature(accountId,feature,authStatus,false);
 }
}
export async function exportFeatureRecords(accountId){
 const records={};
 for(const feature of FEATURE_IDS)records[feature]=await featureReadRecords(accountId,feature);
 return {version:1,records};
}
function toBase64(bytes){
 let binary="";const chunk=0x8000;
 for(let i=0;i<bytes.length;i+=chunk)binary+=String.fromCharCode(...bytes.subarray(i,Math.min(i+chunk,bytes.length)));
 return btoa(binary);
}
export async function exportFeatureImages(accountId){
 const photos=await featureReadPhotos(accountId),out=[];
 for(const photo of photos){if(!(photo.blob instanceof Blob))continue;const bytes=new Uint8Array(await photo.blob.arrayBuffer());out.push({id:String(photo.id),mime:photo.blob.type||"image/jpeg",base64:toBase64(bytes)});}
 return out;
}
function fromBase64(value){
 const binary=atob(value),bytes=new Uint8Array(binary.length);
 for(let i=0;i<binary.length;i++)bytes[i]=binary.charCodeAt(i);
 return bytes;
}
export async function importFeatureBackup(accountId,bundle,images=[]){
 if(bundle?.version===1&&bundle.records&&typeof bundle.records==="object"){
  for(const feature of FEATURE_IDS)if(Array.isArray(bundle.records[feature]))await featureWriteRecords(accountId,feature,bundle.records[feature]);
 }
 for(const item of Array.isArray(images)?images:[]){
  if(!item?.id||typeof item.base64!=="string")continue;
  const bytes=fromBase64(item.base64),blob=new Blob([bytes],{type:item.mime||"image/jpeg"});
  const settings=featureSettings(),used=await featurePhotoUsage();
  if(used+blob.size>settings.photoLimit)continue;
  await featurePutPhoto(accountId,item.id,blob);
 }
 await loadFeatureAccount(accountId);
}
export async function clearFeatureRecords(accountId){
 const db=await featureOpenDB(),tx=db.transaction(["records","sync"],"readwrite");
 for(const name of ["records","sync"]){
  const store=tx.objectStore(name),index=store.index("by_account"),request=index.openCursor(IDBKeyRange.only(accountId));
  request.onsuccess=()=>{const cursor=request.result;if(cursor){cursor.delete();cursor.continue();}};
 }
 await featureTransaction(tx);
 await loadFeatureAccount(accountId);
}
export async function clearFeatureImages(accountId){
 const records=await featureReadRecords(accountId,"albumPhotos");
 const db=await featureOpenDB(),tx=db.transaction("photos","readwrite"),store=tx.objectStore("photos");
 const request=store.index("by_account").openCursor(IDBKeyRange.only(accountId));
 request.onsuccess=()=>{
  const cursor=request.result;
  if(cursor){cursor.delete();cursor.continue();return;}
  for(const item of records)store.put({accountId,id:String(item.id),blob:null,size:0,deleted:true,deletedAt:Date.now()});
 };
 await featureTransaction(tx);
 await loadFeatureAccount(accountId);
}
async function saveAlbumPhoto(accountId,id){
 let photo=await featureGetPhoto(accountId,id);
 if(!photo?.blob){
  const item=(featureData(accountId).data.albumPhotos||[]).find(value=>String(value.id)===String(id));
  if(!item?.photoUrl){featureNotify("写真本体を取得できませんでした。アルバムを同期してください。");return;}
  const result=await downloadAlbumPhotos(accountId,[item],true);
  await loadFeatureAccount(accountId);
  photo=await featureGetPhoto(accountId,id);
  if(!photo?.blob){featureNotify(result.full?"写真の保存容量上限に達しています。":"写真を端末に保存できませんでした。");return;}
 }
 const url=URL.createObjectURL(photo.blob),anchor=document.createElement("a");
 anchor.href=url;anchor.download="InkWidget3_album_"+id;anchor.click();
 setTimeout(()=>URL.revokeObjectURL(url),2000);
}
export function setFeatureAuthStatus(status){featureAuthStatus=status;}
export function resetFeatureSelection(){activeFeature=null;selectedFeatureItem=null;featureSearch="";featureFilter={};}
