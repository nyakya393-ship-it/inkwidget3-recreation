import {isBattleDetailIncomplete,isCoopDetailIncomplete} from './sync-utils.js';
import {renderSchedulePage,renderScheduleList,renderGearCatalog,renderGearDetail,renderProfileSchedulePage,renderProfileScheduleList,renderProfileGearCatalog,loadScheduleData,handleScheduleClick} from './schedule.js?v=gesotown-shop-cards-v2';
import {readHoragaiBayBackup} from '../src/horagai-import.js';
import {mapBattleDetail,mapSalmonDetail,salmonSpecialNames,normalizeSalmonJobType} from '../src/splatnet.js';
import {upgradeLocalDatabase,readAccountData as readStoredAccountData,readAccountDataPage as readStoredAccountDataPage,writeAccountData as writeStoredAccountData,writeAccountsAtomically,writeImportedBatch,cleanupStaleImportStages,readAllAccountRecords,readAccountDetailsByIds} from '../src/local-db.js';
const $=(s,r=document)=>r.querySelector(s),$$=(s,r=document)=>[...r.querySelectorAll(s)];
const DB='inkwidget3-local',STORE='records';
const ACCOUNT_KEY='iw3-active-account';
let ACCOUNT=localStorage.getItem(ACCOUNT_KEY)||'demo-local';let accountList=[];
let deleteDialogOpen=false,backupDialogOpen=false,listScrollTop=0;
let syncProgress={visible:false,percent:0,title:'同期を準備しています',detail:'通信を開始しています'};
let syncBusy=false,syncRequested=false,authDialogOpen=false,authConsentChecked=false,authStatusLoading=true,authStatus={available:false,authenticated:false,coralAuthenticated:false,splatnetAuthenticated:false,canStart:false,reason:'not_checked'},authLoginUrl=null,authLoginBusy=false,authCompleteBusy=false,authCoralBusy=false,authSplatnetBusy=false;
let db=null,mode=localStorage.getItem('iw3-tab')||'player',detail=null,settings=false,analysisMode='battle',analysisDimension='battleType',filter={},filterDraft={},filterPanelOpen=false,filterSearchTimer=null,currentFilteredHistoryIds=[],battleSortOrder=localStorage.getItem('iw3-battle-sort-order')==='oldest'?'oldest':'newest',salmonSortOrder=localStorage.getItem('iw3-salmon-sort-order')==='oldest'?'oldest':'newest',filterOpenGroups=new Set(),theme=localStorage.getItem('iw3-theme')||'system',uiDesign=['current','inkwidget2-iphone','inkwidget2-android','imink'].includes(localStorage.getItem('iw3-ui-design'))?localStorage.getItem('iw3-ui-design'):'current',compact=localStorage.getItem('iw3-compact')==='true',animations=localStorage.getItem('iw3-animations')!=='false',battleRecordHeight=Math.max(55,Math.min(83,Number(localStorage.getItem('iw3-battle-record-height'))||55));
let data={profile:null,friends:[],battles:[],battleDetails:{},jobs:[],coopDetails:{}};
let fullHistory={battle:null,salmon:null},fullHistoryLoading={battle:null,salmon:null},historyLoadProgress={battle:{done:0,total:0},salmon:{done:0,total:0}},historyLoadAllBusy={battle:false,salmon:false},detailLoads=new Set(),detailChecked=new Set();
let analysisHtmlCache={battle:{},salmon:{}};
let analysisHistory={battle:null,salmon:null},analysisHistoryLoading={battle:null,salmon:null};
let analysisDimensionLoading=false,analysisFocus=null,analysisSortOrder=localStorage.getItem('iw3-analysis-sort-order')||'game';
let syncAudit=null;
let dataIsPartial=false,battleHasMore=false,salmonHasMore=false,battleTotalCount=0,salmonTotalCount=0;
let battleVisibleLimit=100,salmonVisibleLimit=100;

let battleGroupByDate=localStorage.getItem('iw3-battle-group-date')!=='false';
let salmonGroupByDate=localStorage.getItem('iw3-salmon-group-date')!=='false';
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const icon=n=>'<span class="material-symbols-rounded">'+n+'</span>',fmt=v=>v===undefined||v===null||v===''?'—':esc(v);
function salmonDangerPercent(value){if(value===undefined||value===null||value===''||!Number.isFinite(Number(value)))return null;const n=Number(value),percent=n>0&&n<=5?n*100:n;return Math.floor(percent);}
function formatBattleDate(value){const d=new Date(value);if(Number.isNaN(d.getTime()))return value||'日時不明';const parts=Object.fromEntries(new Intl.DateTimeFormat('ja-JP',{timeZone:'Asia/Tokyo',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23'}).formatToParts(d).map(x=>[x.type,x.value]));return parts.year+'年'+parts.month+'月'+parts.day+'日 '+parts.hour+':'+parts.minute+':'+parts.second;}
function formatBattleDuration(value){if(value===null||value===undefined||value==='')return '—';if(typeof value==='string'&&/^\d{1,3}:\d{2}(?::\d{2})?$/.test(value))return value;let n=Number(value);if(!Number.isFinite(n))return String(value);if(n>3600&&n%1000===0)n/=1000;n=Math.max(0,Math.round(n));const h=Math.floor(n/3600),m=Math.floor(n%3600/60),s=n%60;return h?String(h)+':'+String(m).padStart(2,'0')+':'+String(s).padStart(2,'0'):String(m)+':'+String(s).padStart(2,'0');}
function formatBattlePower(value){if(value===null||value===undefined||value==='')return '';const n=Number(value);return Number.isFinite(n)?n.toFixed(1):String(value);}
const demo=()=>({profile:null,friends:[],battles:[],battleDetails:{},jobs:[],coopDetails:{}});
function openDB(){return new Promise((resolve,reject)=>{if(!('indexedDB'in window))return reject(Error('IndexedDB unavailable'));const q=indexedDB.open(DB,4);q.onupgradeneeded=()=>{const d=q.result;let st;if(!d.objectStoreNames.contains(STORE))st=d.createObjectStore(STORE,{keyPath:'key'});else st=q.transaction.objectStore(STORE);if(d.objectStoreNames.contains('kv')){const old=q.transaction.objectStore('kv');old.openCursor().onsuccess=e=>{const cur=e.target.result;if(cur){st.put({key:cur.key,value:cur.value});cur.continue();}}}upgradeLocalDatabase(d);};q.onsuccess=()=>{q.result.onversionchange=()=>q.result.close();resolve(q.result);};q.onerror=()=>reject(q.error);q.onblocked=()=>reject(Error('database blocked'));});}
function dbGet(key){return new Promise((resolve,reject)=>{const q=db.transaction(STORE).objectStore(STORE).get(key);q.onsuccess=()=>resolve(q.result?.value);q.onerror=()=>reject(q.error);});}
function dbPut(key,value){return new Promise((resolve,reject)=>{const q=db.transaction(STORE,'readwrite').objectStore(STORE).put({key,value});q.onsuccess=()=>resolve();q.onerror=()=>reject(q.error);});}
function dbDelete(key){return new Promise((resolve,reject)=>{const q=db.transaction(STORE,'readwrite').objectStore(STORE).delete(key);q.onsuccess=()=>resolve();q.onerror=()=>reject(q.error);});}
async function loadAnalysisCache(id){analysisHtmlCache={battle:{},salmon:{}};if(!db)return;for(const kind of ['battle','salmon']){try{const saved=await dbGet(id+':analysis-cache:'+kind);if(saved?.version===3&&saved.entries&&typeof saved.entries==='object')analysisHtmlCache[kind]=saved.entries;}catch{}}}
function invalidateAnalysisCache(kind=null,id=ACCOUNT){const kinds=kind?[kind]:['battle','salmon'];for(const key of kinds){analysisHtmlCache[key]={};analysisHistory[key]=null;analysisHistoryLoading[key]=null;}if(db)for(const key of kinds)dbDelete(id+':analysis-cache:'+key).catch(()=>{});}
async function refreshAccountList(){
 if(!db){accountList=[{id:ACCOUNT,label:'この端末の保存領域'}];return;}
 const saved=await dbGet('__accounts__'),map=new Map();
 if(Array.isArray(saved))for(const x of saved)if(x&&typeof x.id==='string'&&/^[a-zA-Z0-9._-]{1,100}$/.test(x.id))map.set(x.id,{id:x.id,label:String(x.label||'保存領域').slice(0,40)});
 if(!Array.isArray(saved)||saved.length===0)await new Promise((resolve,reject)=>{const q=db.transaction(STORE).objectStore(STORE).openCursor();q.onsuccess=e=>{const c=e.target.result;if(!c)return resolve();const m=String(c.key).match(/^(.+):profile$/);if(m&&!map.has(m[1]))map.set(m[1],{id:m[1],label:m[1]==='demo-local'?'メインの保存領域':'保存領域'});c.continue();};q.onerror=()=>reject(q.error);});
 if(!map.has(ACCOUNT))map.set(ACCOUNT,{id:ACCOUNT,label:'この端末の保存領域'});
 accountList=[...map.values()];await dbPut('__accounts__',accountList);
}
async function loadAccountData(id){if(db)return readStoredAccountData(db,id);return{profile:null,friends:[],battles:[],battleDetails:{},jobs:[],coopDetails:{}};}
async function loadInitialAccountData(id){if(!db)return loadAccountData(id);const loaded=await readStoredAccountData(db,id,{limit:100,battleOrder:battleSortOrder,salmonOrder:salmonSortOrder});dataIsPartial=true;battleHasMore=loaded.battleHasMore===true;salmonHasMore=loaded.salmonHasMore===true;battleTotalCount=loaded.battleTotalCount??loaded.battles.length;salmonTotalCount=loaded.salmonTotalCount??loaded.jobs.length;return loaded;}
async function ensureFullHistory(kind){if(fullHistory[kind])return fullHistory[kind];if(fullHistoryLoading[kind])return fullHistoryLoading[kind];if(!db){fullHistory[kind]=kind==='battle'?data.battles:data.jobs;return fullHistory[kind];}historyLoadProgress[kind]={done:0,total:kind==='battle'?battleTotalCount:salmonTotalCount};fullHistoryLoading[kind]=(async()=>{const rows=await readAllAccountRecords(db,ACCOUNT,kind,(done,total)=>{historyLoadProgress[kind]={done,total};const node=$('[data-history-load-progress="'+kind+'"]');if(node)node.textContent=total?done.toLocaleString('ja-JP')+' / '+total.toLocaleString('ja-JP')+'件':'読み込み中…';});if(kind==='salmon'){let details={};for(let offset=0;offset<rows.length;offset+=100){const page=await readAccountDetailsByIds(db,ACCOUNT,'salmon',rows.slice(offset,offset+100).map(r=>r.id));details={...details,...page};historyLoadProgress[kind]={done:Math.min(rows.length,offset+100),total:rows.length};const node=$('[data-history-load-progress="'+kind+'"]');if(node)node.textContent='詳細 '+Math.min(rows.length,offset+100).toLocaleString('ja-JP')+' / '+rows.length.toLocaleString('ja-JP')+'件';}data.coopDetails={...data.coopDetails,...details};}fullHistory[kind]=rows;if(kind==='battle'){data.battles=rows;battleTotalCount=rows.length;battleHasMore=false;}else{data.jobs=rows;salmonTotalCount=rows.length;salmonHasMore=false;}render();return rows;})().catch(error=>{console.warn('[history] full history load failed',error);return kind==='battle'?data.battles:data.jobs;}).finally(()=>{fullHistoryLoading[kind]=null;});return fullHistoryLoading[kind];}
async function ensureVisibleDetails(kind,rows){if(!db||!Array.isArray(rows))return;const map=kind==='battle'?data.battleDetails:data.coopDetails,missing=rows.map(r=>String(r.id)).filter(id=>!Object.prototype.hasOwnProperty.call(map,id)&&!detailLoads.has(kind+':'+id)&&!detailChecked.has(kind+':'+id));if(!missing.length)return;missing.forEach(id=>detailLoads.add(kind+':'+id));try{const details=await readAccountDetailsByIds(db,ACCOUNT,kind,missing);if(kind==='battle')data.battleDetails={...data.battleDetails,...details};else data.coopDetails={...data.coopDetails,...details};}catch(error){console.warn('[history] detail load failed',error);}finally{missing.forEach(id=>{detailLoads.delete(kind+':'+id);detailChecked.add(kind+':'+id);});if(missing.length)render();}}
async function loadMoreHistory(kind){const battle=kind==='battle',key=battle?'battle':'salmon',all=fullHistory[key];if(all){const limit=battle?battleVisibleLimit:salmonVisibleLimit,next=Math.min(all.length,limit+100),source=mode==='battle'||mode==='salmon'?all:all;const ids=source.slice(limit,next).map(r=>String(r.id)),missing=ids.filter(id=>!Object.prototype.hasOwnProperty.call(battle?data.battleDetails:data.coopDetails,id));if(db&&missing.length){try{const details=await readAccountDetailsByIds(db,ACCOUNT,battle?'battle':'salmon',missing);if(battle)data.battleDetails={...data.battleDetails,...details};else data.coopDetails={...data.coopDetails,...details};}catch{toast('続きの履歴を読み込めませんでした');return;}}if(battle)battleVisibleLimit=next;else salmonVisibleLimit=next;render();return;}if(!db||!dataIsPartial)return;const rows=battle?data.battles:data.jobs,hasMore=battle?battleHasMore:salmonHasMore;if(!hasMore)return;try{const page=await readStoredAccountDataPage(db,ACCOUNT,key,rows.length,100,{order:battle?battleSortOrder:salmonSortOrder});if(battle){data.battles=[...data.battles,...page.rows];data.battleDetails={...data.battleDetails,...page.details};battleHasMore=page.hasMore;battleTotalCount=page.total;battleVisibleLimit+=100;}else{data.jobs=[...data.jobs,...page.rows];data.coopDetails={...data.coopDetails,...page.details};salmonHasMore=page.hasMore;salmonTotalCount=page.total;salmonVisibleLimit+=100;}render();}catch{toast('続きの履歴を読み込めませんでした');}}
async function changeHistorySort(kind){const battle=kind==='battle',key=battle?'battle':'salmon';if(battle){battleSortOrder=battleSortOrder==='newest'?'oldest':'newest';localStorage.setItem('iw3-battle-sort-order',battleSortOrder);}else{salmonSortOrder=salmonSortOrder==='newest'?'oldest':'newest';localStorage.setItem('iw3-salmon-sort-order',salmonSortOrder);}if(dataIsPartial&&!fullHistory[key]&&db){if(historyLoadAllBusy[key])return;historyLoadAllBusy[key]=true;render();try{const page=await readStoredAccountDataPage(db,ACCOUNT,key,0,100,{order:battle?battleSortOrder:salmonSortOrder});if(battle){data.battles=page.rows;data.battleDetails={...data.battleDetails,...page.details};battleHasMore=page.hasMore;battleTotalCount=page.total;battleVisibleLimit=100;}else{data.jobs=page.rows;data.coopDetails={...data.coopDetails,...page.details};salmonHasMore=page.hasMore;salmonTotalCount=page.total;salmonVisibleLimit=100;}}catch(error){console.warn('[history] sorted page load failed',error);toast('並び順の履歴を読み込めませんでした');}finally{historyLoadAllBusy[key]=false;render();}return;}if(battle)battleVisibleLimit=100;else salmonVisibleLimit=100;render();}
async function loadAllHistory(kind){const battle=kind==='battle',key=battle?'battle':'salmon';if(fullHistory[key]){if(battle)battleVisibleLimit=fullHistory[key].length;else salmonVisibleLimit=fullHistory[key].length;render();return;}if(historyLoadAllBusy[key])return;historyLoadAllBusy[key]=true;historyLoadProgress[key]={done:0,total:battle?battleTotalCount:salmonTotalCount};render();try{const rows=await ensureFullHistory(key);if(!fullHistory[key]){toast('すべての履歴を読み込めませんでした。端末の保存領域を確認してください');return;}if(battle)battleVisibleLimit=rows.length;else salmonVisibleLimit=rows.length;toast('すべての履歴を表示しました（'+rows.length.toLocaleString('ja-JP')+'件）');}finally{historyLoadAllBusy[key]=false;render();}}
async function load(){
 try{db=await openDB();await refreshAccountList();setTimeout(()=>cleanupStaleImportStages(db).catch(()=>{}),0);if(!accountList.some(x=>x.id===ACCOUNT)){ACCOUNT='demo-local';localStorage.setItem(ACCOUNT_KEY,ACCOUNT);}data=await loadInitialAccountData(ACCOUNT);try{syncAudit=db?await dbGet(ACCOUNT+':__sync_audit__'):JSON.parse(localStorage.getItem(ACCOUNT+':__sync_audit__')||'null');}catch{syncAudit=null;}if(data.profile?.updatedAt==='サンプルデータ'){data=demo();await saveAll();}else if(!data.profile){data.profile=null;}}
 catch{try{const raw=localStorage.getItem('iw3-data');data=raw?JSON.parse(raw):demo();if(data.profile?.updatedAt==='サンプルデータ')data=demo();syncAudit=JSON.parse(localStorage.getItem(ACCOUNT+':__sync_audit__')||'null');}catch{data=demo();syncAudit=null;}accountList=[{id:ACCOUNT,label:'この端末の保存領域'}];toast('一時データで表示中：端末保存が利用できません');}
 await loadAnalysisCache(ACCOUNT);
}
async function switchAccount(id){if(id===ACCOUNT)return;if(!accountList.some(x=>x.id===id))return toast('保存領域が見つかりません');if(!confirm('保存領域を切り替えますか？現在の保存データは削除されません。')){render();return;}try{const next=await loadInitialAccountData(id);ACCOUNT=id;localStorage.setItem(ACCOUNT_KEY,id);data=next;await loadAnalysisCache(id);fullHistory={battle:null,salmon:null};fullHistoryLoading={battle:null,salmon:null};detailLoads.clear();detailChecked.clear();detail=null;battleVisibleLimit=100;salmonVisibleLimit=100;render();toast('保存領域を切り替えました');}catch{toast('保存領域を読み込めませんでした。現在の表示を維持します');}}
async function createLocalAccount(){if(!db)return toast('端末ストレージが利用できないため追加できません');const label=(prompt('新しい保存領域の名前を入力してください（Nintendo連携ではありません）')||'').trim().slice(0,40);if(!label)return;const id='local-'+(crypto.randomUUID?crypto.randomUUID():Date.now().toString(36)+'-'+Math.random().toString(36).slice(2,8)),next=[...accountList,{id,label}];try{await new Promise((resolve,reject)=>{const tx=db.transaction(STORE,'readwrite'),st=tx.objectStore(STORE);for(const k of BACKUP_KEYS)st.put({key:id+':'+k,value:k==='profile'?null:OBJECT_DATA_KEYS.has(k)?{}:[]});st.put({key:'__accounts__',value:next});tx.oncomplete=resolve;tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(tx.error);});accountList=next;await switchAccount(id);}catch{toast('保存領域を作成できませんでした');}}
async function saveAll(previousData=null){invalidateAnalysisCache();try{if(db){await writeStoredAccountData(db,ACCOUNT,data,previousData||undefined,{preserveUnloaded:dataIsPartial});}else{localStorage.setItem('iw3-data',JSON.stringify(data));}return true;}catch(e){toast('保存できませんでした。既存データは変更していません。空き容量を確認してください。');return false;}}
function toast(s){const el=$('#toast');el.textContent=s;el.classList.add('show');clearTimeout(window._toast);window._toast=setTimeout(()=>el.classList.remove('show'),2600);}
function header(t){$('#page-title').textContent=t;}
function dataNotice(){if(authStatusLoading||authStatus.splatnetAuthenticated||authStatus.authenticated||authStatus.reason==='status_unavailable')return '';return '<div class="data-notice">Nintendo Accountは未連携です。連携するとフレンド・バトル・サーモンランのデータを取得できます。<button data-action="auth-info">連携について</button></div>';}
function title(t,r=''){return '<div class="section-heading"><h2>'+t+'</h2><span>'+r+'</span></div>';}
function card(x,c=''){return '<section class="card '+c+'">'+x+'</section>';}
function imageURL(value){if(!value)return '';const u=typeof value==='string'?value:(value&&typeof value==='object'?(value.imageUrl||value.image_url||value.image||value.url||value.iconUrl||''):'');return typeof u==='string'&&(u.startsWith('https://')||u.startsWith('http://'))?u:'';}
function avatar(n,small=false,source=null){const url=imageURL(source);return '<span class="avatar '+(small?'avatar-sm':'')+'">'+(url?'<img src="'+esc(url)+'" data-image-kind="player" alt="" loading="lazy" referrerpolicy="no-referrer" onerror="this.hidden=true;this.nextElementSibling.hidden=false"><span class="avatar-fallback" hidden>'+icon('person')+'</span>':icon('person'))+'</span>';}
function playerPage(){
 header('フレンド');
 const friends=Array.isArray(data.friends)?data.friends:[];
 const playing=f=>!!f.online&&/マッチ|バトル|バイト|プレイ中|フェス/i.test(String([f.status,f.mode].filter(Boolean).join(' ')));
 const online=f=>f.online===true;
 const sorted=friends.map((f,i)=>({...f,_order:i})).sort((a,b)=>{
  const rank=f=>playing(f)?0:online(f)?1:2;
  return rank(a)-rank(b)||a._order-b._order;
 });
 const onlineCount=friends.filter(online).length;
 const friendRows=sorted.map(f=>{
  const isPlaying=playing(f),isOnline=online(f);
  const rawMode=String(f.mode||f.status||'').trim();
  const battle=/マッチ|バトル|フェス/i.test(rawMode);
  const salmon=/バイト|サーモン/i.test(rawMode);
  const sub=isPlaying?(battle?'バトル中':salmon?'バイト中':'プレイ中'):(!isOnline&&f.lastOnline?'最終オンライン '+fmt(f.lastOnline):'');
  const label=isPlaying?(rawMode|| (battle?'バトル':salmon?'バイト':'プレイ中')):isOnline?'オンライン':f.online===null?'状態不明':'オフライン';
  const tone=isPlaying?(salmon?'salmon':battle?'battle':'playing'):isOnline?'on':'off';
  return '<div class="friend-row friend-row-rich friend-row-reference">'+avatar(f.name,true,f.icon||f.playerIcon||f.avatar)+'<div class="friend-info"><b>'+fmt(f.name)+'</b>'+(sub?'<small>'+fmt(sub)+'</small>':'')+'</div><span class="friend-state '+tone+'">'+fmt(label)+'</span></div>';
 }).join('');
 const friendHeading=title('フレンド','オンライン '+onlineCount+' / '+friends.length+'人');
 return dataNotice()+friendHeading+card('<div class="friend-list">'+(friendRows||'<div class="empty">フレンドがいません</div>')+'</div>','friend-list-card');
}
function salmonOwnPlayer(r){
 const profile=data.profile||{},ownName=String(profile.name||profile.nickname||profile.playerName||'').trim();
 const detail=data.coopDetails?.[String(r?.id)]||r?.detailPayload||{},candidates=[];
 if(Array.isArray(r.players))candidates.push(...r.players);
 for(const w of r.waves||[])if(Array.isArray(w.players))candidates.push(...w.players);
 if(Array.isArray(detail.players))candidates.push(...detail.players);
 for(const w of detail.waves||[])if(Array.isArray(w.players))candidates.push(...w.players);
 return candidates.filter(p=>p&&typeof p==='object'&&!Array.isArray(p)).find(p=>{
  const name=String(p.name||p.playerName||p.nickname||'').trim();
  return (ownName&&name===ownName)||p.isSelf===true||p.isMe===true||p.isMyself===true;
 })||null;
}
function salmonPersonalValue(r,keys){
 const own=salmonOwnPlayer(r);
 if(!own)return null;
 for(const k of keys){
  const v=own[k]??own.stats?.[k]??own.result?.[k];
  if(v!==undefined&&v!==null&&v!==''&&Number.isFinite(Number(v)))return Number(v);
 }
 return null;
}
function salmonSpecials(r){
 return salmonSpecialNames(r,data.coopDetails?.[String(r?.id)]||r?.detailPayload||null);
}
function salmonSpecialImageForGroup(rows,name){
 for(const row of rows||[]){
  const payload=data.coopDetails?.[String(row?.id)]||row?.detailPayload||null;
  if(!payload)continue;
  let mapped=payload;
  if(payload.coopHistoryDetail){try{mapped=mapSalmonDetail(row,payload);}catch{}}
  const players=Array.isArray(mapped.players)?mapped.players:[];
  const candidates=[
   ...players.map(p=>p?.special),
   ...(Array.isArray(mapped.supplyWeapons)?mapped.supplyWeapons:[]),
   ...(Array.isArray(mapped.waves)?mapped.waves.flatMap(w=>Array.isArray(w.specialWeapons)?w.specialWeapons:[]):[])
  ];
  const found=candidates.find(item=>item&&typeof item==='object'&&String(item.name||item.weaponName||'').trim()===String(name||'').trim());
  const src=found&&(found.image||found.imageUrl||found.image_url);
  if(src)return imageURL(src)||'';
 }
 return '';
}
function salmonTypeLabel(r){
 return normalizeSalmonJobType(r?.type||r?.jobType||r?.mode||r?.rule);
}
function weaponLabel(value){
 if(value===null||value===undefined||value==='')return '';
 if(typeof value==='string')return value;
 if(typeof value==='object')return String(value.name||value.weaponName||value.label||value.id||'');
 return '';
}
function battleWeaponInfo(r){
 const ownName=String(data.profile?.name||data.profile?.nickname||'').trim();
 const own=Array.isArray(r.players)?r.players.find(p=>p&&(p.isSelf===true||p.isMe===true||p.isMyself===true||(ownName&&String(p.name||p.playerName||'').trim()===ownName))):null;
 const weapon=own?.weapon||own?.mainWeapon||own?.weaponName||r.weapon||r.mainWeapon||r.weaponName||null;
 return{name:weaponLabel(weapon),image:weapon&&typeof weapon==='object'?(weapon.image||weapon.imageUrl||weapon.image_url||''):(own?.weaponImage||r.weaponImage||'')};
}
function battleWeaponNames(r){
 const info=battleWeaponInfo(r),values=info.name?[info.name]:[];
 if(Array.isArray(r.players))for(const p of r.players){const name=weaponLabel(p?.weapon||p?.mainWeapon||p?.weaponName);if(name&&!values.includes(name))values.push(name);}
 return values;
}
function filterValues(kind,key,rows){
 const values=[];
 for(const r of rows){
  const found=kind==='battle'?(key==='weapon'?battleWeaponNames(r):[r[key]]):(key==='special'?salmonSpecials(r):key==='type'?[salmonTypeLabel(r)]:key==='stage'?[r.stage,r.stageName]:[r[key]]);
  for(const raw of found){const value=weaponLabel(raw)||String(raw??'').trim();if(value&&!values.includes(value))values.push(value);}
 }
 return values.sort((a,b)=>a.localeCompare(b,'ja'));
}
function normalizeSearchText(value){
 return String(value??'').normalize('NFKC').toLocaleLowerCase('ja').replace(/[ァ-ヶ]/g,ch=>String.fromCharCode(ch.charCodeAt(0)-0x60));
}
function battleResultCategory(r){
 const v=String(r.result||'');
 return /WIN|勝ち|勝利/i.test(v)?'勝ち':/LOSE|負け|敗北|DEEMED_LOSE|EXEMPTED_LOSE/i.test(v)?'負け':/DRAW|ドロー|引き分け/i.test(v)?'ドロー':'その他';
}
function selectedFilterCount(){
 return ['battleType','rule','stage','weapon','result','type','special'].reduce((n,k)=>n+(Array.isArray(filter[k])?filter[k].length:0),0)+(filter.dateFrom?1:0)+(filter.dateTo?1:0);
}
function filterChip(label,key,value=''){
 return '<button class="filter-chip" data-action="clear-filter-chip" data-key="'+esc(key)+'" data-value="'+esc(value)+'">'+fmt(label)+' '+icon('close')+'</button>';
}
function filterBar(kind){
 const defs=kind==='battle'?[['battleType','モード'],['rule','ルール'],['stage','ステージ'],['weapon','ブキ'],['result','結果']]:[['type','バイトの種類'],['stage','ステージ'],['special','スペシャル']];
 const rows=fullHistory[kind]||(kind==='battle'?data.battles:data.jobs);
 const chips=[];
 for(const [key,label] of defs)for(const value of (Array.isArray(filter[key])?filter[key]:[]))chips.push(filterChip(label+'：'+value,key,value));
 if(filter.dateFrom||filter.dateTo)chips.push(filterChip('日付：'+(filter.dateFrom||'指定なし')+' ～ '+(filter.dateTo||'指定なし'),'date'));
 const categories=defs.map(([key,label])=>{
  const values=key==='result'?['勝ち','負け','ドロー','その他']:filterValues(kind,key,rows);
  const selected=Array.isArray(filterDraft[key])?filterDraft[key]:[];
  return '<details class="filter-group" data-filter-group="'+key+'" '+(filterOpenGroups.has(key)?'open':'')+'><summary><span>'+label+'</span><small>'+selected.length+'件選択</small></summary><div class="filter-options">'+values.map(value=>'<label class="filter-option"><input type="checkbox" data-filter-option="'+key+'" value="'+esc(value)+'" '+(selected.includes(value)?'checked':'')+'><span>'+fmt(value)+'</span></label>').join('')+'</div></details>';
 }).join('');
 const count=selectedFilterCount();
 return '<div class="iw3-history-filter-tools"><label class="iw3-history-search"><span>キーワード検索</span><input type="search" data-filter-search placeholder="'+(kind==='battle'?'プレイヤー名・ブキ・ステージ・日付など':'プレイヤー名・ステージ・スペシャル・日付など')+'" value="'+esc(filter.search||'')+'"></label><button type="button" class="iw3-history-filter-button" data-action="open-filter">'+icon('tune')+' 絞り込み'+(count?' <b>'+count+'</b>':'')+'</button></div>'+
  (chips.length?'<div class="active-filter-chips">'+chips.join('')+'<button class="filter-clear-inline" data-action="clear-filter">すべて解除</button></div>':'')+
  (filterPanelOpen?'<div class="filter-sheet-backdrop" data-action="close-filter"></div><section class="filter-sheet" data-filter-kind="'+kind+'" role="dialog" aria-modal="true" aria-label="'+(kind==='battle'?'バトル':'サーモンラン')+'の絞り込み"><div class="filter-sheet-grabber"></div><div class="filter-sheet-header"><b>絞り込み</b><button class="mini-icon" data-action="close-filter" aria-label="閉じる">'+icon('close')+'</button></div><div class="filter-sheet-body">'+categories+
   '<details class="filter-group" data-filter-group="date" '+(filterOpenGroups.has('date')?'open':'')+'><summary><span>日付</span><small>'+(filterDraft.dateFrom||filterDraft.dateTo?'指定あり':'指定なし')+'</small></summary><div class="filter-date-range"><label>開始日<input type="date" data-filter-date="dateFrom" value="'+esc(filterDraft.dateFrom||'')+'"></label><label>終了日<input type="date" data-filter-date="dateTo" value="'+esc(filterDraft.dateTo||'')+'"></label></div></details></div><div class="filter-sheet-actions"><button type="button" class="filter-clear" data-action="clear-filter">条件をクリア</button><button type="button" class="filter-apply" data-action="apply-filter">この条件で絞り込む</button></div></section>':'');
}
function salmonJobModeAsset(type){
 const value=String(type||'');
 if(/プライベート|PRIVATE/i.test(value))return 'salmon-run/private.png';
 if(/ビッグラン|BIG[_ -]?RUN|BIGRUN/i.test(value))return 'salmon-run/big-run.png';
 if(/バイトチームコンテスト|バチコン|TEAM[_ -]?CONTEST|TEAMCONTEST/i.test(value))return 'salmon-run/team-contest.png';
 return 'salmon-run/regular.png';
}
function battleModeAsset(type,rule=''){
 const value=String(type||'')+' '+String(rule||'');
 if(/Xマッチ|X[_ -]?MATCH|XMATCH/i.test(value))return 'battle/xmatch.svg';
 if(/フェス|FEST|トリカラ|TRI[_ -]?COLOR/i.test(value))return 'battle/fest.svg';
 if(/バンカラ|BANKARA/i.test(value))return 'battle/anarchy.svg';
 if(/イベント|LEAGUE|CHALLENGE/i.test(value))return 'battle/event.svg';
 if(/プライベート|PRIVATE/i.test(value))return 'battle/private.svg';
 return 'battle/regular.svg';
}
function battleRuleAsset(value){
 const v=String(value||'');
 if(/トリカラ|TRI[_ -]?COLOR/i.test(v))return 'battle/tricolor.png';
 if(/ナワバリ|TURF/i.test(v))return 'battle/turf-war.png';
 if(/エリア|ZONE/i.test(v))return 'battle/splat-zones.png';
 if(/ヤグラ|TOWER/i.test(v))return 'battle/tower-control.png';
 if(/ホコ|RAINMAKER/i.test(v))return 'battle/rainmaker.png';
 if(/アサリ|CLAM/i.test(v))return 'battle/clam-blitz.png';
 return '';
}
function battleWeaponImageForGroup(rows,name){
 for(const row of rows){
  const own=battleWeaponInfo(row);
  if(own.name===name){const url=imageURL(own.image);if(url)return url;}
  const detail=data.battleDetails?.[String(row.id)]||row.detailPayload||{};
  const players=Array.isArray(row.players)&&row.players.length?row.players:Array.isArray(detail.players)?detail.players:[];
  for(const player of players){
   const weapon=player?.weapon||player?.mainWeapon||player?.weaponName;
   if(weaponLabel(weapon)!==name)continue;
   const url=imageURL(weapon&&typeof weapon==='object'?(weapon.image?.url||weapon.image2d?.url||weapon.image||weapon.imageUrl||weapon.image_url||weapon.iconUrl||player?.weaponImage||player?.weapon_image):player?.weaponImage||player?.weapon_image);
   if(url)return url;
  }
 }
 return '';
}
function analysisDimensionVisual(dimension,name,rows){
 if(dimension==='inkColor'){
  const color=String(name||'').trim();
  const safeColor=/^#[0-9a-f]{3,8}$/i.test(color)||/^rgba?\(\s*[\d.]+\s*,\s*[\d.]+\s*,\s*[\d.]+(?:\s*,\s*[\d.]+)?\s*\)$/i.test(color)?color:'#888888';
  return '<span class="iw-analysis-category-image iw-ink-color-swatch" aria-label="インク色 '+esc(color)+'"><i style="background-color:'+safeColor+'"></i></span>';
 }
 if(dimension==='period')return '<span class="iw-analysis-category-image"><span class="material-symbols-rounded">calendar_month</span></span>';
 let src='',fallback=dimension==='award'?'workspace_premium':dimension==='rule'?'sports_esports':dimension==='weapon'?'sports_esports':dimension==='special'?'bolt':dimension==='stage'?'landscape':'sports_esports';
 if(dimension==='battleType')src='./assets/'+battleModeAsset(name);
 else if(dimension==='rule')src='./assets/'+battleRuleAsset(name);
 else if(dimension==='weapon')src=battleWeaponImageForGroup(rows,name);
 else if(dimension==='type'){
  const type=normalizeSalmonJobType(name);
  src=type==='ビッグラン'?'./assets/salmon-run/big-run.png':type==='バイトチームコンテスト'?'./assets/salmon-run/team-contest.png':type==='プライベートバイト'?'./assets/salmon-run/private.png':'./assets/salmon-run/regular.png';
 }
 else if(dimension==='special')src=salmonSpecialImageForGroup(rows,name);
 if(src)return '<span class="iw-analysis-category-image"><img src="'+esc(src)+'" alt="" loading="eager" onerror="this.hidden=true;this.parentElement.classList.add(\'image-fallback\')"><span class="material-symbols-rounded" aria-hidden="true">'+fallback+'</span></span>';
 return '<span class="iw-analysis-category-image"><span class="material-symbols-rounded">'+fallback+'</span></span>';
}
function recordRow(r,k){
 if(k==='battle'||k==='salmon')r=resolveStoredDetail(k,r);
 const result=String(r.result||'');
 const win=/WIN|勝ち|成功|クリア/i.test(result),lose=/LOSE|負け|失敗|敗北/i.test(result),draw=/DRAW|ドロー|引き分け/i.test(result);
 const resultLabel=win?'WIN!':lose?'LOSE...':draw?'DRAW':result||'—';
 const own=k==='salmon'?salmonOwnPlayer(r):null;
 const stage=r.stage||r.stageName||'';
 const listDanger=k==='salmon'?salmonDangerPercent(r.danger??r.dangerRate??r.hazardLevel??r.danger_level):null;
  const label=k==='battle'?[r.battleType||r.mode,r.rule].filter(Boolean).join(' ・ '):[salmonTypeLabel(r),listDanger!==null?'危険度 '+fmt(listDanger)+'%':null].filter(Boolean).join(' ・ ');
 const gold=own?(own.gold??own.goldEggs??own.goldenEggs??own.golden_eggs):null;
 const red=own?(own.red??own.redEggs??own.powerEggs??own.red_eggs):null;
 const asPercent=value=>{if(value===null||value===undefined||value===''||!Number.isFinite(Number(value)))return null;const n=Number(value);return Math.max(0,Math.min(100,n>=0&&n<=1?n*100:n));};
 const isTricolor=k==='battle'&&(r.tricolor===true||/トリカラ|TRI[_ -]?COLOR/i.test(String(r.battleType||r.mode||r.rule||'')));
 const tricolorPaint=isTricolor?(Array.isArray(r.teamPaint)&&r.teamPaint.length>=3?r.teamPaint.slice(0,3).map(asPercent):[asPercent(r.myPercent),...(Array.isArray(r.otherTeams)?r.otherTeams.slice(0,2).map(team=>asPercent(team?.result?.paintRatio??team?.paintRatio)):[]) ]):[];
 const isDraw=k==='battle'&&/DRAW|ドロー|引き分け/i.test(String(r.result||''));
 const myPaint=asPercent(r.myPercent??r.myTeam?.result?.paintRatio??r.result?.myTeam?.paintRatio),opponentPaint=asPercent(r.opponentPercent??r.opponentTeam?.result?.paintRatio??r.result?.opponentTeam?.paintRatio),paintTotal=(myPaint??0)+(opponentPaint??0),hasPaint=myPaint!==null&&opponentPaint!==null&&paintTotal>0;
 const isTurf=k==='battle'&&/ナワバリ|TURF/i.test([r.battleType,r.mode,r.rule,r.ruleName].filter(Boolean).join(' '));
 const isBankara=k==='battle'&&/バンカラ|BANKARA|CHALLENGE|OPEN/i.test(String(r.battleType||r.mode||''));
 const tricolorScore=isTricolor&&tricolorPaint.length===3&&tricolorPaint.every(v=>v!==null)?tricolorPaint.map(v=>v.toFixed(1)+'%').join(' - '):null;
 const score=k==='battle'
  ?(isTricolor?(tricolorScore||'ー - ー - ー')
   :isTurf?(myPaint!==null?myPaint.toFixed(1)+'%':'ー%')+' - '+(opponentPaint!==null?opponentPaint.toFixed(1)+'%':'ー%')
   :isDraw?'ー'
   :(r.myCount!==undefined&&r.myCount!==null
     ?fmt(r.myCount)+'カウント - '+fmt(r.opponentCount)+'カウント'
     :(r.kill!==undefined&&r.kill!==null?'K '+fmt(r.kill)+' / D '+fmt(r.death):'—')))
  :(gold!==null&&gold!==undefined?fmt(gold)+' 金イクラ':'—');
 const secondary=k==='battle'?'':'WAVE '+(Array.isArray(r.waves)?r.waves.length:'—')+'　赤イクラ '+fmt(red);
 const weapon=k==='battle'?battleWeaponInfo(r):null;
 const weaponVisual=k==='battle'?'<span class="record-weapon">'+(weapon.image&&/^https?:\/\//i.test(weapon.image)?'<img src="'+esc(weapon.image)+'" alt="" loading="lazy" referrerpolicy="no-referrer" onerror="this.hidden=true">':icon('sports_esports'))+'</span>':'';
 const battleResult=k==='battle'?'<span class="record-result-text '+(win?'win':lose?'lose':draw?'draw':'')+'">'+fmt(resultLabel)+'</span>':'';
 if(k==='salmon'){
  const clear=win,failed=lose;
  const status=clear?'Clear!!':failed?'Failure':resultLabel;
  const evaluation=r.evaluation||r.afterGrade?.name||r.grade?.name||r.grade||'';
  const evaluationPoints=r.afterGradePoint;
  const rankLine=[evaluation,evaluationPoints!==undefined&&evaluationPoints!==null&&evaluationPoints!==''?fmt(evaluationPoints):''].filter(Boolean).join(' ');
  const danger=r.danger??r.dangerRate??r.hazardLevel??r.danger_level;
  const dangerDisplay=salmonDangerPercent(danger);
  const dangerText=dangerDisplay===null?'':String(dangerDisplay);
  const detailLine=[salmonTypeLabel(r),dangerText!==''?'危険度 '+fmt(dangerText)+'%':null].filter(Boolean).join(' ・ ');
  const salmonDetail=data.coopDetails?.[String(r.id)]||r.detailPayload||r;
  const bossName=String(salmonDetail?.bossResult?.name||salmonDetail?.bossResult||salmonDetail?.boss?.name||'').trim();
  const historyTitle=(stage||'ステージ不明')+(bossName?' / '+bossName:'');
  const egg=(asset,value)=>'<span class="salmon-history-egg"><img src="./assets/'+asset+'" alt="" loading="lazy"><b>×'+fmt(value)+'</b></span>';
  return '<button class="record salmon-history-record '+(clear?'is-clear':failed?'is-failure':'is-unknown')+'" data-open="salmon" data-id="'+esc(r.id)+'"><span class="salmon-history-result">'+fmt(status)+'</span><span class="salmon-history-copy"><b>'+fmt(historyTitle)+'</b><small>'+fmt(detailLine||'バイト')+'</small><strong>'+fmt(rankLine||'評価情報なし')+'</strong></span><span class="salmon-history-eggs">'+egg('salmon-run/golden-egg.png',gold)+egg('salmon-run/power-egg.png',red)+'</span><span class="record-trailing">'+icon('chevron_right')+'</span></button>';
 }
  const paintBar=hasPaint?'<span class="record-paint-bar" aria-label="自チーム '+myPaint.toFixed(1)+'パーセント、相手チーム '+opponentPaint.toFixed(1)+'パーセント"><i style="width:'+myPaint+'%"></i><i style="width:'+opponentPaint+'%"></i></span>':'';
  return '<button class="record record-rich battle-record" data-open="battle" data-id="'+esc(r.id)+'">'+battleResult+weaponVisual+'<span class="record-copy"><b>'+fmt(stage)+'</b><small class="battle-mode-label"><span>'+fmt(label)+'</span></small><span class="record-score">'+fmt(score)+'</span>'+paintBar+'</span><span class="record-trailing">'+icon('chevron_right')+'</span></button>';
}
function listPage(k){
 header(k==='battle'?'バトル':'サーモンラン');
 const loadedSource=k==='battle'?data.battles:data.jobs;
 const sortOrder=k==='battle'?battleSortOrder:salmonSortOrder;
 const valuesFor=(r,key)=>{
  if(key==='result')return [battleResultCategory(r)];
  if(key==='battleType')return [r.battleType||r.mode||''];
  if(key==='weapon')return battleWeaponNames(r);
  if(key==='stage')return [r.stage,r.stageName];
  if(key==='rule')return [r.rule,r.ruleName];
  if(key==='type')return [salmonTypeLabel(r)];
  if(key==='special')return salmonSpecials(r);
  return [];
 };
 const query=normalizeSearchText(filter.search||'').split(/\s+/).filter(Boolean);
 const hasActiveFilter=selectedFilterCount()>0||query.length>0;
 if(hasActiveFilter&&!fullHistory[k])ensureFullHistory(k);
 if(historyLoadAllBusy[k]&&!fullHistory[k]){const progress=historyLoadProgress[k]||{done:0,total:0};const progressText=progress.total?progress.done.toLocaleString('ja-JP')+' / '+progress.total.toLocaleString('ja-JP')+'件':'読み込みを準備しています';return dataNotice()+'<div class="history-loading" role="status" aria-live="polite"><span class="material-symbols-rounded">autorenew</span><b>すべての履歴を読み込んでいます</b><small data-history-load-progress="'+k+'">'+progressText+'</small></div>';}
 if(hasActiveFilter&&!fullHistory[k]&&fullHistoryLoading[k]){
  const progress=historyLoadProgress[k]||{done:0,total:0};
  const progressText=progress.total?progress.done.toLocaleString('ja-JP')+' / '+progress.total.toLocaleString('ja-JP')+'件':'読み込みを準備しています';
  return dataNotice()+'<div class="history-loading" role="status" aria-live="polite"><span class="material-symbols-rounded">autorenew</span><b>履歴を読み込んでいます</b><small data-history-load-progress="'+k+'">'+progressText+'</small></div>';
 }
 const source=hasActiveFilter?(fullHistory[k]||loadedSource):loadedSource;
 const rows=source.filter(r=>{
  const activeKeys=k==='battle'?['battleType','rule','stage','weapon','result']:['type','stage','special'];
  for(const key of activeKeys){
   const selected=Array.isArray(filter[key])?filter[key]:[];
   if(selected.length&&!valuesFor(r,key).some(v=>selected.includes(weaponLabel(v)||String(v??''))))return false;
  }
  const day=String(r.date||'').slice(0,10);
  if((filter.dateFrom||filter.dateTo)&&(!day||(filter.dateFrom&&day<filter.dateFrom)||(filter.dateTo&&day>filter.dateTo)))return false;
  if(query.length){const haystack=normalizeSearchText(JSON.stringify(r));if(!query.every(word=>haystack.includes(word)))return false;}
  return true;
 }).sort((a,b)=>{
  const da=Date.parse(a.date||''),db=Date.parse(b.date||'');
  if(!Number.isFinite(da))return Number.isFinite(db)?1:0;
  if(!Number.isFinite(db))return -1;
  return sortOrder==='oldest'?da-db:db-da;
 });
 currentFilteredHistoryIds=rows.map(r=>String(r.id));
 const grouping=k==='battle'?battleGroupByDate:salmonGroupByDate;
 const visibleLimit=k==='battle'?battleVisibleLimit:salmonVisibleLimit;
 const hasMore=fullHistory[k]?rows.length>visibleLimit:(k==='battle'?battleHasMore:salmonHasMore);
 const totalCount=k==='battle'?battleTotalCount:salmonTotalCount;
 const visibleRows=rows.slice(0,visibleLimit);
 ensureVisibleDetails(k,visibleRows);
 let html=dataNotice()+'<div class="list-intro"><div><strong>'+rows.length+'</strong><span>件を読み込み済み'+(dataIsPartial?' / 保存済み '+totalCount+'件':'')+'</span></div><span>'+(k==='battle'?'BATTLE HISTORY':'SALMON RUN HISTORY')+'</span></div>';
 if(rows.length>visibleRows.length)html+='<div class="list-visible-count">'+visibleRows.length+'件を表示中 / 全'+rows.length+'件</div>';
  html+='<div class="iw3-history-options"><div class="iw3-history-option"><span>日付ごとの区切り</span><button type="button" class="iw3-history-toggle '+(grouping?'is-on':'')+'" data-action="'+(k==='battle'?'toggle-battle-group':'toggle-salmon-group')+'" aria-pressed="'+grouping+'">'+(grouping?'ON':'OFF')+'</button></div><div class="iw3-history-option"><span>並び順</span><button type="button" class="iw3-history-toggle" data-action="'+(k==='battle'?'toggle-battle-sort':'toggle-salmon-sort')+'">'+(sortOrder==='newest'?'新しい順':'古い順')+'</button></div></div>';
 html+=filterBar(k);
 {
  let last=null,listOpen=false;
  for(const r of visibleRows){
   const day=String(r.date||'').slice(0,10)||'日付不明';
   if(grouping&&day!==last){if(listOpen)html+='</div>';html+=title(day)+'<div class="battle-record-list">';last=day;listOpen=true;}
   else if(!listOpen){html+='<div class="battle-record-list">';listOpen=true;}
   html+=recordRow(r,k);
  }
  if(listOpen)html+='</div>';
 }
 const showLoadMore=hasActiveFilter?rows.length>=100&&(rows.length>visibleRows.length||hasMore):(rows.length>visibleRows.length||hasMore);
 if(showLoadMore){const suffix=k==='battle'?'battles':'salmon';html+='<div class="list-load-actions" role="group" aria-label="履歴の読み込み"><button type="button" class="list-load-icon" data-action="load-more-'+suffix+'" aria-label="さらに100件読み込む" title="さらに100件読み込む">'+icon('expand_more')+'</button><button type="button" class="list-load-icon" data-action="load-all-'+suffix+'" aria-label="すべて読み込む" title="すべて読み込む">'+icon('vertical_align_bottom')+'</button></div>';}
 if(!rows.length)html+=card(source.length?'条件に一致する記録がありません':(k==='battle'?'バトルデータがありません':'サーモンランのデータがありません')+'。Nintendo Account連携後、取得できた記録がここに表示されます。','empty-state-card');
 return html;
}
function battleDetail(r){
 header('バトル詳細');
 const ordered=Array.isArray(detail.navigationIds)?detail.navigationIds.map(id=>data.battles.find(x=>String(x.id)===String(id))).filter(Boolean):[...data.battles].sort((a,b)=>String(a.date||'').localeCompare(String(b.date||''))||String(a.id||'').localeCompare(String(b.id||'')));
 const idx=ordered.findIndex(x=>x.id===r.id),players=Array.isArray(r.players)?r.players:[];
 const battleType=r.battleType||r.mode||'',rule=r.rule||r.ruleName||'';
 const isTurfWar=/ナワバリ|TURF/i.test(battleType+' '+rule);
 const hasPercent=r.myPercent!==undefined&&r.myPercent!==null&&r.opponentPercent!==undefined&&r.opponentPercent!==null;
 const hasCount=r.myCount!==undefined&&r.myCount!==null&&r.opponentCount!==undefined&&r.opponentCount!==null;
 const percent=isTurfWar&&hasPercent;
 const left=percent?r.myPercent:(hasCount?r.myCount:undefined);
 const right=percent?r.opponentPercent:(hasCount?r.opponentCount:undefined);
 const myColor=r.myInkColor||'#ed3989',enemyColor=r.opponentInkColor||'#25b9d4';
 const teamOf=(p,i)=>{
  const raw=p.team??p.teamType??p.side??p.teamColor??'';
  const v=String(raw).toLowerCase().replace(/[ _-]/g,'');
  if(['my','self','own','ours','myteam','ally','friendly','自分','自分のチーム'].includes(v)||p.isMyTeam===true)return 0;
  if(['opponent','enemy','rival','theirs','opponentteam','foe','相手','相手チーム'].includes(v)||p.isOpponent===true)return 1;
  return i<4?0:1;
 };
 const teamCount=Math.max(r.tricolor?3:2,...players.map((p,i)=>Number.isInteger(Number(p.teamIndex))?Number(p.teamIndex)+1:(teamOf(p,i)+1)));const teams=Array.from({length:teamCount},(_,teamIndex)=>players.map((p,i)=>({p,i})).filter(x=>Number.isInteger(Number(x.p.teamIndex))?Number(x.p.teamIndex)===teamIndex:teamOf(x.p,x.i)===teamIndex));
 const weaponName=w=>typeof w==='string'?w:(w&&typeof w==='object'?(w.name||w.weaponName||w.label||''):'');
 const image=(url,cls)=>url&&/^https?:\/\//i.test(url)?'<img class="'+cls+'" src="'+esc(url)+'" alt="" loading="lazy" referrerpolicy="no-referrer" onerror="this.hidden=true">':'';
 const stageImage=r.stageImage&&/^https?:\/\//i.test(r.stageImage)?'<img class="iw3-battle-stage-image" src="'+esc(r.stageImage)+'" alt="" loading="lazy" referrerpolicy="no-referrer" onerror="this.hidden=true">':'';
 const result=String(r.result||'');
 const win=/WIN|勝ち|勝利/i.test(result),lose=/LOSE|負け|敗北/i.test(result),draw=/DRAW|ドロー|引き分け/i.test(result);
 const hasScore=left!==undefined&&left!==null&&right!==undefined&&right!==null;
 const leftNum=hasScore?Math.max(0,Number(left)||0):0,rightNum=hasScore?Math.max(0,Number(right)||0):0;
 const total=leftNum+rightNum;
 const leftWidth=total?leftNum/total*100:0;
 const rightWidth=total?rightNum/total*100:0;
 const tricolor=Array.isArray(r.teamPaint)&&r.teamPaint.length>=3&&r.teamPaint.every(v=>v!==null&&v!==undefined&&Number.isFinite(Number(v)));
 const tricolorValues=tricolor?r.teamPaint.slice(0,3).map(v=>Math.max(0,Number(v)||0)):[];
 const tricolorTotal=tricolorValues.reduce((sum,value)=>sum+value,0);
 const knockoutFlag=r.isKnockout===true||r.knockout===true||r.knockout===1||r.is_knockout===true||/ノックアウト|KNOCKOUT/i.test(result);
 const knockout= !percent&&!tricolor&&(knockoutFlag||((leftNum===100||rightNum===100)&&(win||lose)));
 const winnerColor=win?myColor:lose?enemyColor:null;
 const leftLabel=knockout?'':percent?(total?(leftNum/total*100).toFixed(1):'0.0')+'%':fmt(left)+'カウント';
 const rightLabel=knockout?'':percent?(total?(rightNum/total*100).toFixed(1):'0.0')+'%':fmt(right)+'カウント';
 const knockoutLabel=knockout&&winnerColor
  ?'<b class="iw3-battle-knockout" style="'+(win?'left:0':'right:0')+';background:'+winnerColor+'">ノックアウト！</b>':'';
 const leftSegment=leftNum>0
  ?'<i style="width:'+leftWidth+'%;background:'+myColor+'"><b>'+leftLabel+'</b></i>':'';
 const rightSegment=rightNum>0
  ?'<i style="width:'+rightWidth+'%;background:'+enemyColor+'"><b>'+rightLabel+'</b></i>':'';
 const score=tricolor
  ?'<div class="iw3-battle-score-bar iw3-battle-score-bar-three">'+tricolorValues.map((v,i)=>{const width=tricolorTotal>0?v/tricolorTotal*100:0;return width>0?'<i style="width:'+width+'%;background:'+(r.teamColors?.[i]||'#888')+'"><b>'+width.toFixed(1)+'%</b></i>':'';}).join('')+'</div>'
  :hasScore?'<div class="iw3-battle-score-bar'+(percent?' iw3-battle-score-bar-percent':'')+'">'+
   leftSegment+rightSegment+knockoutLabel+'</div>':'';
 const roster=players.length?teams.map((team,t)=>{
  const color=r.teamColors?.[t]||(t===0?myColor:enemyColor);
  return '<section class="iw3-battle-team" style="--iw3-team-color:'+color+'">'+team.map(({p,i})=>{
   const self=p.name===data.profile?.name||p.isSelf===true||p.isMe===true||p.isMyself===true;
   const tricolorPlayerChallenge=r.tricolor===true||/トリカラ|TRI[_ -]?COLOR/i.test(battleType+' '+rule);
   const signalChallenge=tricolorPlayerChallenge&&p.ultraSignal!==undefined&&p.ultraSignal!==null&&p.ultraSignal!==''?'<span class="tricolor-challenge" aria-label="シグナル取得チャレンジ回数"><img src="./assets/battle/tricolor-signal.png" alt="" aria-hidden="true"><b>'+fmt(p.ultraSignal)+'</b></span>':'';
   const weapon=p.weapon||p.mainWeapon||p.weaponName;
   const weaponImage=weapon&&typeof weapon==='object'?(weapon.image||weapon.imageUrl||weapon.image_url):'';
   const festCrownType=String(p.festDragonCert||'').toUpperCase();
   const crownType=/DOUBLE_DRAGON|333/.test(festCrownType)?'fest-333':/DRAGON|100/.test(festCrownType)?'fest-100':p.crown===true?'x-top500':'';
   const crownAsset=crownType==='fest-333'?'crown-333.png':crownType==='fest-100'?'crown-100.png':crownType==='x-top500'?'crown-x-top500.png':'';
   const crownMarkup=crownType?'<img class="iw3-battle-weapon-crown '+crownType+'" src="./assets/battle/'+crownAsset+'" alt="" role="img" aria-label="'+(crownType==='fest-333'?'333倍マッチ勝利':crownType==='fest-100'?'100倍マッチ勝利':'Xマッチ上位500位')+'">':'';
   const special=p.weapon?.specialWeapon||p.specialWeapon||p.special_weapon;
   const specialImage=special&&typeof special==='object'?(special.image||special.imageUrl||special.image_url):'';
   const title=p.title||p.epithet||'';
   const kills=p.kill??p.kills,assists=p.assist??p.assists,deaths=p.death??p.deaths,specials=p.specials??p.specialCount??p.specialsUsed??p.special_count??p.specialCountUsed??((typeof p.special==='number'||(typeof p.special==='string'&&p.special.trim()!==''&&Number.isFinite(Number(p.special))))?p.special:null),paint=p.paint??p.paintPoint??p.paintPoints;
   const hasKills=kills!==undefined&&kills!==null&&Number.isFinite(Number(kills)),hasDeaths=deaths!==undefined&&deaths!==null&&Number.isFinite(Number(deaths)),hasAssists=assists!==undefined&&assists!==null&&Number.isFinite(Number(assists)),hasPaint=paint!==undefined&&paint!==null&&Number.isFinite(Number(paint));
   const kd=hasKills&&hasDeaths?(Number(deaths)>0?(Number(kills)/Number(deaths)).toFixed(1):Number(kills)>0?fmt(kills):'0.0'):null;
   const disconnected=p.isDisconnected===true||p.disconnected===true||String(p.connectionState||p.status||'').toUpperCase()==='DISCONNECTED';
   const kdMarkup=kd!==null?'<b class="iw3-kd-ratio">'+kd+' k/d</b>':disconnected?'<b class="iw3-kd-ratio is-disconnected">-k/d</b>':'';
   const stats=['<b class="iw3-kd-kills">'+signalChallenge+(hasKills?fmt(kills):'ー')+'<small>&lt;'+(hasAssists?fmt(assists):'ー')+'&gt;</small>k</b>','<b class="iw3-kd-deaths">'+(hasDeaths?fmt(deaths):'ー')+'d</b>',kdMarkup,'<b>'+(hasPaint?fmt(paint):'ー')+'p</b>'].filter(Boolean).join('');
   return '<button class="iw3-battle-player '+(self?'is-self':'')+'" data-player="'+i+'">'+
    '<span class="iw3-battle-player-weapon">'+(image(weaponImage,'iw3-battle-weapon-image')||'<span class="material-symbols-rounded">sports_esports</span>')+crownMarkup+'</span>'+
    '<span class="iw3-battle-player-name"><span class="iw3-battle-player-name-line"><b>'+fmt(p.name||p.playerName||p.nickname)+'</b>'+(p.faction?'<em class="iw3-battle-player-faction">'+fmt(p.faction)+'</em>':'')+'</span>'+(title?'<small>'+fmt(title)+'</small>':'')+'</span>'+
    '<span class="iw3-battle-player-stats">'+(stats||'<small>成績情報なし</small>')+'</span>'+
    '<span class="iw3-battle-player-special">'+(image(specialImage,'iw3-battle-special-image')||'<span class="material-symbols-rounded">bolt</span>')+'</span>'+(specials!==undefined&&specials!==null?'<b class="iw3-battle-special-count">'+fmt(specials)+'</b>':'<b class="iw3-battle-special-count is-empty">ー</b>')+
    '<span class="material-symbols-rounded iw3-battle-chevron">chevron_right</span></button>';
  }).join('')+'</section>';
 }).join(''):'<div class="empty">参加者情報がありません。詳細データを取得できていない可能性があります。</div>';
 const awards=Array.isArray(r.awards)?r.awards:Array.isArray(r.myAwards)?r.myAwards:Array.isArray(r.selfAwards)?r.selfAwards:[];
 const awardNames=awards.map(x=>typeof x==='string'?x:(x&&typeof x==='object'?(x.name||x.title||x.label||x.awardName||x.description||''):'')).filter(Boolean);
 const awardHtml=awardNames.length?'<div class="iw3-battle-awards">'+awardNames.map(name=>'<span>'+icon('military_tech')+'<b>'+fmt(name)+'</b></span>').join('')+'</div>':'';
 const eventTitle=String(r.eventTitle||r.eventName||r.challengeName||r.leagueMatchEvent?.name||'').trim();
 const matchLabel=String(battleType||'バトル').includes('イベントマッチ')?'イベントマッチ'+(eventTitle?'（'+eventTitle+'）':''):String(battleType||'バトル');
 const modeIconFile=battleModeAsset(battleType,rule);
 const modeIcon='<img class="iw3-battle-match-icon" src="./assets/'+modeIconFile+'" alt="" loading="lazy">';
 const stageCard='<section class="iw3-battle-stage" style="--iw3-my-ink:'+myColor+';--iw3-enemy-ink:'+enemyColor+'"><div class="iw3-battle-stage-header">'+(result?'<b class="iw3-battle-result '+(win?'win':lose?'lose':'')+'">'+(win?'WIN!':lose?'LOSE...':fmt(result))+'</b>':'<span></span>')+'<div class="iw3-battle-stage-top"><span class="iw3-battle-match">'+modeIcon+'<b>'+fmt(matchLabel)+'</b></span><span class="iw3-battle-mode">'+(rule?'/ '+fmt(rule):'')+'</span></div></div><div class="iw3-battle-stage-visual">'+stageImage+'<div class="iw3-battle-stage-shade"></div><div class="iw3-battle-stage-name '+(score?'has-score':'')+'">'+fmt(r.stage||'ステージ情報なし')+'</div>'+(score?'<div class="iw3-battle-stage-score">'+score+'</div>':'')+'</div></section>';
 const powerSource=r.powerStats||{};const powerEntries=[['ブキチャレパワー',powerSource.weaponChallenge??r.weaponChallengePower],['Xパワー',powerSource.xMatch??r.xMatch?.lastXPower??r.xMatch?.entireXPower],['バンカラパワー',powerSource.bankara??r.bankaraPower],['イベントパワー',powerSource.event??r.eventPower],['フェスパワー',powerSource.fest??r.festMatch?.myFestPower]].filter(([,v])=>v!==null&&v!==undefined&&v!=='');
 const powerHtml=powerEntries.map(([label,value])=>'<div class="iw3-battle-meta-line">'+label+'：'+fmt(formatBattlePower(value))+'</div>').join('');
 const durationHtml='<div class="iw3-battle-meta-line">試合時間：'+fmt(formatBattleDuration(r.duration))+'</div>';
 const extraHtml='<section class="iw3-battle-extra">'+powerHtml+durationHtml+'</section>';
 return '<div class="detail-toolbar iw3-battle-toolbar"><button class="back-button" data-action="back" aria-label="戻る" title="戻る">'+icon('arrow_back')+'</button><b>'+fmt(formatBattleDate(r.date))+'</b><div><button class="mini-icon" data-action="prev" '+(idx===ordered.length-1?'disabled':'')+' aria-label="古いバトル">'+icon('chevron_left')+'</button><button class="mini-icon" data-action="next" '+(idx===0?'disabled':'')+' aria-label="新しいバトル">'+icon('chevron_right')+'</button></div></div>'+stageCard+'<div class="iw3-battle-roster">'+roster+'</div>'+awardHtml+extraHtml;
}
function playerDetail(p){
 const name=p.name||p.playerName||p.nickname||'プレイヤー詳細';
 const embedded=!!detail?.parent;
 if(!embedded)header(name);
 const isSalmon=detail?.parent?.kind==='salmon';
 const pick=(obj,keys)=>{for(const k of keys){const v=obj?.[k];if(v!==undefined&&v!==null&&v!=='')return v;}return null;};
 const label=x=>typeof x==='string'?x:(x&&typeof x==='object'?(x.name||x.label||x.title||x.type||'—'):'—');
 const image=x=>{const u=typeof x==='string'?x:pick(x,['imageUrl','image_url','image','url','iconUrl']);return typeof u==='string'&&/^https?:\/\//i.test(u)?u:null;};
 const imageOrIcon=(src,ic)=>src?'<img class="player-item-image" src="'+esc(src)+'" data-image-kind="item" alt="" loading="lazy" referrerpolicy="no-referrer" onerror="this.hidden=true;this.nextElementSibling.hidden=false"><span class="player-item-fallback" hidden>'+icon(ic)+'</span>':'<span class="player-item-fallback">'+icon(ic)+'</span>';
 const badgeList=Array.isArray(p.badges)?p.badges:[];
 const plate=p.plate&&typeof p.plate==='object'?p.plate:null;
 const plateName=plate?label(plate):p.plate;
 const plateImage=image(plate)||image(p.plateImage)||image(p.nameplate);
 const titleText=pick(p,['title','epithet']);
 const playerNumber=pick(p,['nameId','nameID','name_id','number','playerNumber','player_number','playerCode','player_code']);
 const badgeRows=badgeList.map(x=>{const src=image(x);return src?'<span class="player-nameplate-badge" title="'+esc(label(x))+'"><img src="'+esc(src)+'" alt="'+esc(label(x))+'" loading="lazy" referrerpolicy="no-referrer" onerror="this.parentElement.remove()"></span>':'';}).filter(Boolean).join('');
 const plateBackground=plateImage?'<img class="player-nameplate-background" src="'+esc(plateImage)+'" alt="" loading="lazy" referrerpolicy="no-referrer" onerror="this.hidden=true">':'';
 const nameWidth=[...String(name)].reduce((sum,ch)=>sum+(/[A-Za-z0-9]/.test(ch)?0.62:1),0),nameScale=Math.max(0.48,Math.min(1,8.5/Math.max(1,nameWidth)));
 const profile='<div class="player-detail-profile"><div class="player-nameplate">'+plateBackground+'<div class="player-nameplate-copy"><div class="player-nameplate-title">'+fmt(titleText||'')+'</div><div class="player-nameplate-name" style="--iw3-player-name-scale:'+nameScale.toFixed(3)+'">'+fmt(name)+'</div>'+(playerNumber!==null?'<div class="player-nameplate-number">#'+fmt(playerNumber)+'</div>':'')+(badgeRows?'<div class="player-nameplate-badges">'+badgeRows+'</div>':'')+'</div></div></div>';
 const battleSection='';
 const mainWeapon=pick(p,['weapon','mainWeapon','main_weapon']);
 const subWeapon=pick(p,['sub','subWeapon','sub_weapon'])||mainWeapon?.subWeapon||mainWeapon?.sub_weapon;
 const specialWeapon=pick(p,['specialWeapon','special_weapon','special'])||mainWeapon?.specialWeapon||mainWeapon?.special_weapon;
 const weaponVisual=(value,ic,cls)=>value?'<div class="'+cls+'">'+imageOrIcon(image(value),ic)+'</div>':'';
 const weaponSection=!isSalmon?'<div class="player-equipment-section"><div class="player-equipment-heading">そうびしていたブキ</div><div class="player-equipment-weapon">'+
  weaponVisual(mainWeapon,'sports_esports','player-equipment-main')+
  '<div class="player-equipment-support">'+weaponVisual(subWeapon,'radio_button_checked','player-equipment-sub')+weaponVisual(specialWeapon,'bolt','player-equipment-special')+'</div>'+
  (!mainWeapon&&!subWeapon&&!specialWeapon?'<div class="empty">ブキ情報がありません</div>':'')+
 '</div></div>':'';
 const gear=p.gear||p.gears||{};
 const gearSlots=[{keys:['head','headgear','headGear']},{keys:['clothes','clothing','cloth']},{keys:['shoes','footwear']}];
 const gearCards=gearSlots.map(slot=>{
  const g=pick(gear,slot.keys),item=g&&typeof g==='object'?g:{};
  if(!g)return '<div class="player-equipment-gear is-empty"></div>';
  const powers=pick(item,['powers','abilities','gearPowers','additionalAbilities']);
  const powerList=Array.isArray(powers)?powers:(powers?[powers]:[]);
  const primary=powerList[0],subs=powerList.slice(1,4);
  const powerIcon=(x,kind)=>{
   const src=image(x);
   if(!src)return '';
   return '<span class="player-equipment-power '+kind+'" title="'+esc(label(x))+'"><img src="'+esc(src)+'" alt="'+esc(label(x))+'" loading="lazy" referrerpolicy="no-referrer" onerror="this.parentElement.remove()"></span>';
  };
  return '<div class="player-equipment-gear"><div class="player-equipment-gear-image">'+imageOrIcon(image(item),'checkroom')+'</div><div class="player-equipment-powers">'+powerIcon(primary,'is-primary')+subs.map(x=>powerIcon(x,'is-sub')).join('')+'</div></div>';
 }).join('');
 const gearSection=!isSalmon?'<div class="player-equipment-section"><div class="player-equipment-heading">そうびしていたギア</div><div class="player-equipment-gear-grid">'+gearCards+'</div></div>':'';
 const salmonFields=[['金イクラ',pick(p,['gold']),'egg'],['赤イクラ',pick(p,['red']),'water_drop'],['救助数',pick(p,['rescue']),'favorite'],['デス数',pick(p,['death']),'close']];
 const boss=p.bosses||p.bossCounts||p.bossDefeats||{};
 const bossEntries=boss&&typeof boss==='object'&&!Array.isArray(boss)?Object.entries(boss):[];
 const personalBoss=pick(p,['bossCount','bossKills','defeatedBosses']);
 const salmonFieldsWithBoss=personalBoss!==null?[...salmonFields,['オオモノシャケ撃破数',personalBoss,'target']]:salmonFields;
 const salmonValues=salmonFieldsWithBoss.filter(x=>x[1]!==null);
 const salmonSection=isSalmon&&salmonValues.length?title('今回のバイト成績')+card('<div class="metric-grid">'+salmonValues.map(x=>'<div class="metric"><span>'+icon(x[2])+'</span><small>'+x[0]+'</small><b>'+fmt(x[1])+'</b></div>').join('')+'</div>'):'';
 const bossRows=bossEntries.map(([n,v])=>{
  let display=v;
  if(v&&typeof v==='object'){
   const total=pick(v,['total','count','defeated']),self=pick(v,['self','personal','myCount']);
   display=self!==null&&total!==null?String(self)+' / '+String(total):pick(v,['count','defeated','total']);
  }
  return '<div class="boss-stat"><span>'+fmt(n)+'</span><b>'+fmt(display)+'</b></div>';
 }).join('');
 const bossSection=isSalmon&&bossRows?title('オオモノシャケ撃破数')+card('<div class="ikaring-boss-grid">'+bossRows+'</div>'):'';
 const suit=pick(p,['suit','workSuit','uniform','salmonSuit']);
 const suitImage=image(suit)||image(p.suitImage);
 const suitName=label(suit);
 const suitSection=isSalmon&&suit?'<div class="player-equipment-section"><div class="player-equipment-heading">そうびしていたつなぎ</div><div class="player-equipment-weapon"><div class="player-equipment-main">'+imageOrIcon(suitImage,'checkroom')+'</div></div></div>':'';
 const salmonWeapons=Array.isArray(p.weapons)?p.weapons:(mainWeapon?[mainWeapon]:[]);
 const salmonSpecial=pick(p,['assignedSpecial','special','specialWeapon']);
 const salmonEquipment=isSalmon?(salmonWeapons.length?title('今回のブキ')+card('<div class="salmon-weapon-list">'+salmonWeapons.map(x=>'<div class="weapon-tile">'+imageOrIcon(image(x),'sports_esports')+'<div><small>支給ブキ</small><b>'+fmt(label(x))+'</b></div></div>').join('')+'</div>'):'')+(salmonSpecial?title('支給スペシャル')+card('<div class="weapon-tile">'+imageOrIcon(image(salmonSpecial),'bolt')+'<div><small>スペシャルウェポン</small><b>'+fmt(label(salmonSpecial))+'</b></div></div>'):''):'';
 return '<section class="player-detail-overlay-content">'+(isSalmon?profile+suitSection:profile+weaponSection+gearSection)+'<button class="player-detail-footer-close" data-action="close-player-detail">閉じる</button></section>';
}
function listSalmonPlayers(r){
 const map=new Map(),add=p=>{
  if(!p)return;
  const x=typeof p==='string'?{name:p}:p;
  if(!x||typeof x!=='object')return;
  const n=String(x.name||x.playerName||x.nickname||'');
  if(n)map.set(n,{...(map.get(n)||{}),...x,name:n});
 };
 if(Array.isArray(r.players))r.players.forEach(add);
 (r.waves||[]).forEach(w=>(Array.isArray(w.players)?w.players:[]).forEach(add));
 return [...map.values()].slice(0,4);
}
function salmonDetail(r){
 header('バイト詳細');
 const rawWaves=Array.isArray(r.waves)?r.waves:[];
 const jobType=String(r.type||r.jobType||r.mode||r.rule||'');
 const jobTypeText=jobType+' '+String(r.eventType||'')+' '+String(r.eventName||'');
 const isTeamContest=!!r.isTeamContest||/TEAM[_\s-]*CONTEST|TEAMCONTEST|バチコン|バイトチームコンテスト/i.test(jobTypeText);
 const isBigRun=!!r.isBigRun||/BIG[_\\s-]*RUN|BIGRUN|ビッグラン/i.test(jobTypeText);
 const specialJob=isBigRun||isTeamContest;
 const waves=rawWaves.slice(0,specialJob?5:4);
 const success=/成功|クリア|clear|success/i.test(String(r.result||''));
 const failure=/失敗|failed|failure|lose|敗北/i.test(String(r.result||''));
 const num=(...values)=>{for(const v of values)if(v!==undefined&&v!==null&&v!==''&&Number.isFinite(Number(v)))return Number(v);return null;};
 const first=(obj,keys)=>{for(const k of keys)if(obj&&obj[k]!==undefined&&obj[k]!==null&&obj[k]!=='')return obj[k];return null;};
 const label=x=>typeof x==='string'?x:(x&&typeof x==='object'?(x.name||x.weaponName||x.label||x.title||'—'):'—');
 const img=x=>{const u=typeof x==='string'?x:(x&&typeof x==='object'?(x.imageUrl||x.image_url||x.image||x.url||x.iconUrl||''):'');return typeof u==='string'&&/^https?:\/\//i.test(u)?u:'';};
 const image=(url,cls)=>url?'<img class="'+cls+'" src="'+esc(url)+'" alt="" loading="lazy" referrerpolicy="no-referrer" onerror="this.hidden=true">':'';
 const players=listSalmonPlayers(r);
 const stageImage=img(r.stageImage||r.stageImageUrl||r.stageThumbnail||r.stage?.image||r.stage?.imageUrl);
 const resultLabel=success?'Clear!!':failure?'Failure':String(r.result||'');
 const stageName=first(r,['stageName','stage'])||'ステージ情報なし';
 const dateText=r.date?formatBattleDate(r.date):'';
 const rawHazard=num(r.danger,r.dangerRate,r.hazardLevel,r.danger_level);
 const hazard=rawHazard===null?null:salmonDangerPercent(rawHazard);
 const hazardText=hazard===null?'':String(hazard);
 const hazardWidth=hazard===null?0:Math.max(0,Math.min(100,hazard/333*100));
 const totalGold=num(r.teamGold,r.teamGoldenEggs,r.team_gold,r.gold,r.goldEggs,r.goldenEggs,r.golden_eggs);
 const totalPower=num(r.teamRed,r.teamPowerEggs,r.team_red,r.red,r.redEggs,r.powerEggs,r.red_eggs);
 const scaleGold=num(r.scale?.gold,r.goldScale,r.goldScales,r.gold_scale);
 const scaleSilver=num(r.scale?.silver,r.silverScale,r.silverScales,r.silver_scale);
 const scaleBronze=num(r.scale?.bronze,r.bronzeScale,r.bronzeScales,r.bronze_scale);
 const bossGaugeRaw=num(r.smellMeter,r.bossGauge,r.bossMeter,r.boss_meter);
 const bossGauge=Number.isInteger(bossGaugeRaw)&&bossGaugeRaw>=0&&bossGaugeRaw<=5?bossGaugeRaw:null;
 const bossGaugeMarkup=bossGauge===null?'':'<div class="iw3-salmon-boss-meter" role="img" aria-label="オカシラゲージ '+bossGauge+' / 5">'+Array.from({length:5},(_,i)=>'<i class="'+(i<bossGauge?'is-filled':'')+'"></i>').join('')+'</div>';
 const score=num(r.jobScore,r.jobPoint,r.score);
 const evaluation=first(r,['evaluation','afterGrade','grade','rank']);
 const evaluationPoint=num(r.afterGradePoint,r.level,r.rankPoint,r.rank_point);
 const isLegend=/伝説|LEGEND/i.test(String(evaluation||''));
 const evaluationProgress=evaluationPoint===null?0:Math.max(0,Math.min(100,evaluationPoint));
 const evaluationPointDisplay=evaluationPoint===null?'—':String(evaluationPoint);
 const evaluationPointSuffix=isLegend?' / 100%':' / 100p';
 const rate=num(r.jobRate,r.evaluationRate,r.ratingRate);
 const bonus=num(r.jobBonus,r.clearBonus,r.clear_bonus,r.bonus);
 const earnedPoints=score!==null&&rate!==null?score*rate+(bonus??0):null;
 const earnedPointsDisplay=earnedPoints!==null?Math.round(earnedPoints):null;
 const scoreEquation=score!==null||rate!==null||bonus!==null
  ?'<div class="iw3-salmon-equation">'+(score!==null?fmt(score):'—')+' × '+(rate!==null?fmt(rate):'—')+(bonus!==null?' + '+fmt(bonus):'')+'</div>':'';
 const summaryStats=[['golden-egg.png',totalGold],['power-egg.png',totalPower],['bronze-scale.png',scaleBronze],['silver-scale.png',scaleSilver],['gold-scale.png',scaleGold]].filter(x=>x[1]!==null);
 const specialCounts=Array.isArray(r.specialCounts)?r.specialCounts:[];
 const summary='<section class="iw3-salmon-summary">'+
  '<div class="iw3-salmon-rank"><small>バイト評価</small><b>'+fmt(evaluation||'—')+'</b><div class="iw3-salmon-grade-track" role="img" aria-label="評価ポイント '+evaluationPointDisplay+evaluationPointSuffix+'"><i style="width:'+evaluationProgress+'%"></i></div><span>評価ポイント '+evaluationPointDisplay+evaluationPointSuffix+'</span></div>'+
  '<div class="iw3-salmon-stats-stack"><div class="iw3-salmon-total-stats">'+summaryStats.map(([asset,value])=>'<div><img class="iw3-salmon-stat-icon" src="./assets/salmon-run/'+asset+'" alt="" onerror="this.hidden=true"><b>×'+fmt(value)+'</b></div>').join('')+
  (specialCounts.length?'<div class="iw3-salmon-special-counts">'+specialCounts.map(x=>'<span>'+fmt(x)+'</span>').join('')+'</div>':'')+'</div>'+bossGaugeMarkup+'</div>'+
  '<div class="iw3-salmon-points"><small>獲得ポイント</small><b>'+fmt(earnedPointsDisplay!==null?earnedPointsDisplay:'—')+'<small>p</small></b>'+scoreEquation+'</div></section>';
 const waveCards=waves.map((w,i)=>{
  const quota=num(w.quota,w.norm,w.deliverNorm,w.deliver_norm);
  const delivered=num(w.delivered,w.deliveries,w.deliveredEggs,w.goldEggs,w.gold,w.deliver_count);
  const tide=first(w,['tide','waterLevel','water_level']);
  const waveEggs=num(w.gold,w.goldEggs,w.goldenEggs,w.deliveredEggs);
  const special=first(w,['special','specialWave','special_wave','eventWave','event_wave']);
  const isEx=!isTeamContest&&!!(w.isExWave||String(w.waveType||'').toUpperCase()==='EX'||String(w.waveType||'').toUpperCase()==='EX_WAVE');
  const explicitWaveClear=[w.clear,w.cleared,w.isClear,w.success].find(value=>typeof value==='boolean');
   const cleared=explicitWaveClear!==undefined?explicitWaveClear:(quota!==null&&delivered!==null?delivered>=quota:false);
  const extra=first(w,['event','eventName','specialWave','special_wave','eventWave']);
  const waveBody=isEx
   ?'<div class="iw3-salmon-wave-boss"><b>'+fmt(r.bossResult||r.bossName||'—')+'</b>'+(r.bossResultImage?image(r.bossResultImage,'iw3-salmon-boss-image'):'')+'</div>'
   :'<div class="iw3-salmon-wave-delivery"><strong>'+fmt(delivered)+'<small> / '+fmt(quota)+'</small></strong></div>';
  const waveSpecials=Array.isArray(w.specialWeapons)&&w.specialWeapons.length
   ?'<div class="iw3-salmon-wave-specials">'+w.specialWeapons.map(x=>img(x)?image(img(x),'iw3-salmon-weapon-icon'):'<span>'+fmt(label(x))+'</span>').join('')+'</div>'
   :'';
  return '<div class="iw3-salmon-wave-item"><section class="iw3-salmon-wave '+(cleared?'is-clear':'is-fail')+(isEx?' is-ex':'')+'">'+
   '<div class="iw3-salmon-wave-head"><b>'+(isEx?'EX-WAVE':'WAVE '+(w.waveNumber||i+1))+'</b></div>'+
   '<span class="iw3-salmon-wave-result '+(cleared?'is-clear':'is-fail')+'">'+(cleared?'GJ!':'NG')+'</span>'+
   waveBody+
   '<div class="iw3-salmon-wave-meta"><b>'+fmt(tide)+'</b>'+(special||extra?'<b>'+fmt(special||extra)+'</b>':'<b>－</b>')+'</div>'+
   (waveEggs!==null?'<div class="iw3-salmon-wave-eggs"><img class="iw3-salmon-stat-icon iw3-salmon-wave-egg-icon" src="./assets/salmon-run/golden-egg.png" alt=""> <b>×'+fmt(waveEggs)+'</b><small>出現数</small></div>':'')+
  '</section>'+waveSpecials+'</div>';
 }).join('');
 const playerRow=(p,pi)=>{
  const playerName=String(p.name||p.playerName||p.nickname||'').trim();
  const wavePlayers=waves.flatMap(w=>Array.isArray(w.players)?w.players:[]).filter(wp=>String(wp.name||wp.playerName||wp.nickname||'').trim()===playerName);
  const equipmentItems=[
   ...(Array.isArray(p.weapons)?p.weapons:(p.weapon?[p.weapon]:[])).map(item=>({item,special:false})),
   ...wavePlayers.flatMap(wp=>[
    ...(Array.isArray(wp.weapons)?wp.weapons:(wp.weapon?[wp.weapon]:[])).map(item=>({item,special:false})),
    ...(wp.special?[{item:wp.special,special:true}]:[])
   ]),
   ...((first(p,['special','specialWeapon','assignedSpecial']))?[{item:first(p,['special','specialWeapon','assignedSpecial']),special:true}]:[])
  ];
  const seenEquipment=new Set();
  const equipment=equipmentItems.filter(({item})=>{
   const key=img(item)||label(item);if(!key||seenEquipment.has(key))return false;seenEquipment.add(key);return true;
  });
  const defeated=num(p.defeatEnemyCount,p.enemyDefeats,p.totalEnemyDefeats);
  const gold=first(p,['gold','goldEggs','goldenEggs','golden_eggs']);
  const goldenAssist=first(p,['goldenAssist','goldAssist','goldenAssistCount']);
  const red=first(p,['red','redEggs','powerEggs','red_eggs']);
  const rescues=first(p,['rescue','rescues','revive','revives']);
  const deaths=first(p,['death','deaths']);
  const tags=equipment.map(({item,special})=>'<span class="iw3-salmon-player-tag '+(special?'special':'')+'">'+(img(item)?image(img(item),'iw3-salmon-player-item-image'):'<span>'+fmt(label(item))+'</span>')+'</span>').join('');
  const stats=[['golden-egg.png',gold===null||gold===undefined?gold:String(gold)+(goldenAssist!==null&&goldenAssist!==undefined?'<'+String(goldenAssist)+'>':'')],['power-egg.png',red],['rescue.png',rescues],['death.png',deaths]].filter(x=>x[1]!==null&&x[1]!==undefined&&x[1]!=='');
  const self=p.name===data.profile?.name||p.isSelf===true||p.isMe===true||p.isMyself===true;
  return '<button class="iw3-salmon-player '+(self?'is-self':'')+'" data-job-wave-player="-1:'+pi+'">'+
   '<span class="iw3-salmon-player-main"><b>'+fmt(p.name||p.playerName||p.nickname)+'</b><small>'+(defeated!==null?'オオモノシャケ ×'+fmt(defeated):'プレイヤー成績')+'</small></span>'+
   '<span class="iw3-salmon-player-equipment">'+(tags||'<span class="iw3-salmon-player-tag">ブキ情報なし</span>')+'</span>'+
   '<span class="iw3-salmon-player-stats">'+stats.map(([ic,v])=>'<span>'+(ic.endsWith('.png')?'<img class="iw3-salmon-stat-icon '+(ic==='rescue.png'?'iw3-salmon-rescue-icon':ic==='death.png'?'iw3-salmon-death-icon':'')+'" src="./assets/salmon-run/'+ic+'" alt="">':icon(ic))+'<b>×'+fmt(v)+'</b></span>').join('')+'</span>'+
   '</button>';
 };
 const bossRows=Array.isArray(r.bossStats)?r.bossStats:[];
 const bossSection=bossRows.length?'<section class="iw3-salmon-boss-section"><div class="iw3-salmon-section-heading">倒したオオモノシャケ</div><div class="iw3-salmon-boss-list">'+bossRows.map(b=>{
  const name=b.name||'';
  const total=b.teamDefeatCount;
  const self=b.defeatCount;
  const appearances=b.popCount;
  const personal=Number(self)>0;
  return '<div class="iw3-salmon-boss-row'+(personal?' has-personal-defeat':'')+'">'+(img(b.image)?image(img(b.image),'iw3-salmon-boss-image'):'')+'<b>'+fmt(name)+'</b><strong>'+fmt(total)+(self!==null&&self!==undefined?' <small>('+fmt(self)+')</small>':'')+'</strong><span>/ 出現数×'+fmt(appearances)+'</span></div>';
 }).join('')+'</div><small class="iw3-salmon-boss-note">※カッコ内の数字は自分で倒した数です</small></section>':'';
 const normalizedJobType=normalizeSalmonJobType(jobType);
 const jobModeLabel=/プライベート|PRIVATE/i.test(jobType)?'プライベートバイト':normalizedJobType==='ビッグラン'?'ビッグラン':normalizedJobType==='バイトチームコンテスト'?'バイトチームコンテスト':'バイト';
 const jobModeIcon='<img class="iw3-battle-match-icon" src="./assets/'+salmonJobModeAsset(jobType)+'" alt="" loading="lazy" onerror="this.hidden=true">';
 const hero='<section class="iw3-salmon-hero"><section class="iw3-battle-stage iw3-salmon-stage">'+
  '<div class="iw3-battle-stage-header"><b class="iw3-battle-result '+(success?'win':'lose')+'">'+fmt(resultLabel||'—')+'</b><div class="iw3-battle-stage-top"><span class="iw3-battle-match">'+jobModeIcon+'<b>'+fmt(jobModeLabel)+'</b></span></div></div>'+
  '<div class="iw3-battle-stage-visual">'+(stageImage?image(stageImage,'iw3-battle-stage-image'):'')+'<div class="iw3-battle-stage-shade"></div><div class="iw3-battle-stage-name '+(hazard!==null?'has-score':'')+'">'+fmt(stageName)+'</div>'+
  (Array.isArray(r.supplyWeapons)&&r.supplyWeapons.length?'<div class="iw3-salmon-supplied-weapons">'+r.supplyWeapons.slice(0,4).map(x=>img(x)?image(img(x),'iw3-salmon-weapon-icon'):'<b>'+fmt(label(x))+'</b>').join('')+'</div>':'')+

  (hazard!==null?'<div class="iw3-battle-stage-score iw3-salmon-danger-score"><div class="iw3-battle-score-bar iw3-salmon-danger-bar"><i style="width:'+hazardWidth+'% !important;flex:0 0 '+hazardWidth+'% !important;background:#f28a24"></i><b class="iw3-salmon-danger-value">'+hazardText+'%</b></div></div>':'')+
  '</div></section></section>';
 const navigationIds=Array.isArray(detail.navigationIds)?detail.navigationIds.map(String):null;
 const navigationIndex=navigationIds?navigationIds.indexOf(String(r.id)):-1;
 const previousId=navigationIds?(navigationIndex>=0&&navigationIndex<navigationIds.length-1?navigationIds[navigationIndex+1]:null):(r.previousHistoryDetailId||null);
 const nextId=navigationIds?(navigationIndex>0?navigationIds[navigationIndex-1]:null):(r.nextHistoryDetailId||null);
 return '<div class="detail-toolbar iw3-battle-toolbar"><button class="back-button" data-action="back" aria-label="戻る" title="戻る">'+icon('arrow_back')+'</button><b>'+fmt(dateText||'バイト詳細')+'</b><div><button class="mini-icon" data-action="salmon-prev" '+(!previousId?'disabled':'')+' aria-label="前のバイト">'+icon('chevron_left')+'</button><button class="mini-icon" data-action="salmon-next" '+(!nextId?'disabled':'')+' aria-label="次のバイト">'+icon('chevron_right')+'</button></div></div>'+
  hero+summary+
  '<div class="iw3-salmon-section-heading">WAVE情報</div><div class="iw3-salmon-wave-grid '+(isTeamContest?'is-team-contest five-waves':waves.some((w)=>!!w.isExWave)?'has-ex-wave':waves.length===3?'three-waves':waves.length===2?'two-waves':'one-wave')+'">'+(waveCards||'<div class="empty">WAVE情報がありません</div>')+'</div>'+
  '<div class="iw3-salmon-section-heading">プレイヤー情報</div><section class="iw3-salmon-player-list">'+(players.length?players.map(playerRow).join(''):'<div class="empty">プレイヤー情報がありません</div>')+'</section>'+bossSection;
}
function avg(rows,k){const a=rows.map(x=>x[k]).filter(v=>v!==null&&v!==undefined&&v!==''&&Number.isFinite(Number(v))).map(Number);return a.length?(a.reduce((s,v)=>s+v,0)/a.length).toFixed(1):'—';}
function buildActivityHeatmap(rows){
 const dates=rows.map(r=>String(r.date||'').slice(0,10)).filter(x=>/^\d{4}-\d{2}-\d{2}$/.test(x));
 const latest=dates.length?new Date(dates.sort().at(-1)+'T00:00:00'):new Date();
 const end=new Date(latest);end.setHours(0,0,0,0);
 const start=new Date(end);start.setDate(start.getDate()-363);start.setDate(start.getDate()-start.getDay());
 const counts=new Map();dates.forEach(x=>counts.set(x,(counts.get(x)||0)+1));
 const cells=[],monthLabels=[];let lastMonth=-1;
 for(let week=0;week<53;week++){const first=new Date(start);first.setDate(start.getDate()+week*7);const month=first.getMonth();if(month!==lastMonth){monthLabels.push({week,label:(month+1)+'月'});lastMonth=month;}for(let day=0;day<7;day++){const d=new Date(first);d.setDate(first.getDate()+day);const key=d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');const count=counts.get(key)||0;const level=count===0?0:count===1?1:count<=3?2:count<=5?3:4;cells.push('<i class="iw-heat-cell level-'+level+'" title="'+key+'：'+count+'件"></i>');}}
 return '<div class="iw-heatmap-wrap"><div class="iw-heat-months">'+monthLabels.map(m=>'<span style="grid-column:'+(m.week+1)+' / span 3">'+m.label+'</span>').join('')+'</div><div class="iw-heatmap-grid">'+cells.join('')+'</div><div class="iw-heat-weekdays"><span>月</span><span>水</span><span>金</span></div></div>';
}
function totalRatio(rows,numerator,denominator){let n=0,d=0,count=0;for(const r of rows){const x=r[numerator],y=r[denominator];if(x===null||x===undefined||x===''||y===null||y===undefined||y===''||!Number.isFinite(Number(x))||!Number.isFinite(Number(y)))continue;n+=Number(x);d+=Number(y);count++;}return count&&d>0?(n/d).toFixed(2):'—';}
function analysisGroupNames(row,dimension,battle){
 if(!battle){if(dimension==='period')return [String(row.date||'').slice(0,7)||'未分類'];if(dimension==='special')return salmonSpecials(row).map(String);if(dimension==='stage')return [String(row.stage||row.stageName||'未分類')];return [String(row.type||row.jobType||row.mode||'未分類')];}
 if(dimension==='period')return [String(row.date||'').slice(0,7)||'未分類'];if(dimension==='battleType')return [String(row.battleType||row.mode||row.matchType||'未分類')];if(dimension==='weapon')return battleWeaponNames(row).map(String);if(dimension==='rule')return [String(row.rule||row.ruleName||row.vsRule||row.ruleType||'未分類')];if(dimension==='stage')return [String(row.stageName||row.stage||row.vsStage||'未分類')];
 if(dimension==='award'){const a=Array.isArray(row.myAwards)?row.myAwards:Array.isArray(row.selfAwards)?row.selfAwards:Array.isArray(row.awards)?row.awards:[];return [...new Set(a.map(x=>typeof x==='string'?x:(x?.name||x?.title||x?.label||x?.awardName||x?.description||'')).map(x=>String(x||'').trim()).filter(Boolean))];}
 if(dimension==='inkColor')return [row.myInkColor,row.opponentInkColor].filter(Boolean).map(String);return [String(row[dimension]||'未分類')];
}
const ANALYSIS_GAME_ORDERS={
 battleType:['レギュラーマッチ','ナワバリバトル','フェスマッチ','バンカラマッチ','ガチマッチ','Xマッチ','イベントマッチ','プライベートマッチ','トリカラバトル'],
 rule:['ナワバリバトル','ガチエリア','ガチヤグラ','ガチホコバトル','ガチアサリ','オープン','チャレンジ','トリカラバトル'],
 stage:['ユノハナ大渓谷','ゴンズイ地区','ヤガラ市場','マテガイ放水路','ナメロウ金属','クサヤ温泉','ナンプラー遺跡','タラポートショッピングパーク','タカアシ経済特区','オヒョウ海運','バイガイ亭','カジキ空港','リュウグウターミナル','マサバ海峡大橋','キンメダイ美術館','マヒマヒリゾート＆スパ','ヒラメが丘団地','ネギトロ炭鉱','デカライン高架下','海女美術大学','チョウザメ造船','ザトウマーケット','スメーシーワールド','マンタマリア号','コンブトラック','グランドバンカラアリーナ'],
 salmonStage:['アラマキ砦','ムニ・エール海洋発電所','シェケナダム','難破船ドン・ブラコ','すじこジャンクション跡','トキシラズいぶし工房','どんぴこ闘技場','スメーシーワールド','海女美術大学','マテガイ放水路','ナンプラー遺跡','タラポートショッピングパーク','ゴンズイ地区'],
 type:['バイト','ビッグラン','バイトチームコンテスト','プライベートバイト']
};
function analysisGameOrderGroups(groups,dimension,battle){
 const orderKey=!battle&&dimension==='stage'?'salmonStage':dimension;
 const order=ANALYSIS_GAME_ORDERS[orderKey]||[];
 const rank=new Map(order.map((name,index)=>[name,index]));
 const aliases=value=>{const v=String(value||'').trim();if(dimension==='battleType'){if(/ナワバリ/.test(v))return 'ナワバリバトル';if(/トリカラ/.test(v))return 'トリカラバトル';if(/レギュラー/.test(v))return 'レギュラーマッチ';if(/バンカラ/.test(v))return 'バンカラマッチ';if(/^X/.test(v))return 'Xマッチ';if(/イベント/.test(v))return 'イベントマッチ';if(/プライベート/.test(v))return 'プライベートマッチ';}if(dimension==='rule'&&/ホコ/.test(v))return 'ガチホコバトル';if(dimension==='type'){if(/ビッグラン/.test(v))return 'ビッグラン';if(/チームコンテスト/.test(v))return 'バイトチームコンテスト';if(/プライベート/.test(v))return 'プライベートバイト';if(/通常|レギュラー|バイト/.test(v))return 'バイト';}return v;};
 return groups.sort((a,b)=>{
  if(dimension==='period')return a.name.localeCompare(b.name,'ja',{numeric:true});
  const av=aliases(a.name),bv=aliases(b.name),ar=rank.has(av)?rank.get(av):Number.MAX_SAFE_INTEGER,br=rank.has(bv)?rank.get(bv):Number.MAX_SAFE_INTEGER;
  return ar-br||a.name.localeCompare(b.name,'ja',{numeric:true,sensitivity:'base'});
 });
}
function buildAnalysisPage(focus=null){
header(uiDesign==='imink'?'Stats':uiDesign==='current'?'分析':'統計');const battle=analysisMode==='battle';const rawSource=analysisHistory[battle?'battle':'salmon']||fullHistory[battle?'battle':'salmon']||(battle?data.battles:data.jobs);const source=focus?rawSource.filter(row=>analysisGroupNames(row,focus.dimension,battle).includes(focus.name)):rawSource;
const validNumber=(v)=>v!==undefined&&v!==null&&v!==''&&Number.isFinite(Number(v));
const sum=(rows,keys)=>{let n=0,found=false;rows.forEach(r=>{let v;for(const k of keys){if(validNumber(r[k])){v=Number(r[k]);break;}}if(v!==undefined){n+=v;found=true;}});return found?Math.round(n).toLocaleString('ja-JP'):'—';};
const average=(rows,keys)=>{const a=[];rows.forEach(r=>{for(const k of keys){if(validNumber(r[k])){a.push(Number(r[k]));break;}}});return a.length?(a.reduce((x,y)=>x+y,0)/a.length).toFixed(1):'—';};
const isWin=r=>/WIN|勝ち|勝利/i.test(r.result||'');
const isLose=r=>/LOSE|負け|敗北/i.test(r.result||'');
const wins=source.filter(isWin).length,losses=source.filter(isLose).length,draws=source.filter(r=>String(r.result||'').toUpperCase()==='DRAW'||/引き分け|DRAW/i.test(String(r.result||''))).length,decided=wins+losses;
const rate=decided?wins/decided*100:null;
const total=source.length;
const months=[...new Set(source.map(x=>String(x.date||'').slice(0,7)).filter(x=>/^\d{4}-\d{2}$/.test(x)))].sort().reverse();
const month=months[0]||'';
 const activityHeatmap=buildActivityHeatmap(source);
const profileSummary=uiDesign==='current'?'':'<div class="iw-stats-export-note">イカリングから最近の試合データを取得して、データの保存・分析を行うことができます。</div><button class="iw-stats-export-button" type="button" data-action="export">保存する</button><div class="iw-profile-summary">'+avatar(data.profile?.name||'プレイヤー',false,data.profile?.image||data.profile?.imageUrl||data.profile?.icon)+'<div><b>'+fmt(data.profile?.name||'プレイヤー')+'</b><small>'+fmt(data.profile?.title||data.profile?.rank||'')+'</small></div></div>';
const barTotal=Math.max(1,wins+losses+draws),winWidth=wins/barTotal*100,drawWidth=draws/barTotal*100,loseWidth=losses/barTotal*100;
if(!battle){
 const filtered=source;
 const ok=r=>/成功|クリア|clear|success/i.test(String(r.result||'')),ng=r=>/失敗|failed|failure/i.test(String(r.result||''));
 const wins=filtered.filter(ok).length,losses=filtered.filter(ng).length,decided=wins+losses,rate=decided?wins/decided*100:null;
 const avgV=(rows,keys)=>{const vals=rows.map(r=>salmonPersonalValue(r,keys)).filter(v=>v!==null);return vals.length?(vals.reduce((x,y)=>x+y,0)/vals.length).toFixed(1):'—';};
 const fields=[['平均金イクラ',['gold','goldEggs','goldenEggs','golden_eggs'],'gold'],['平均赤イクラ',['red','redEggs','powerEggs','red_eggs'],'red'],['平均救助',['rescue','revives','rescues'],'rescue'],['平均デス',['death','deaths'],'death']];
 const assistKeys=['goldenAssist','goldenAssistCount','golden_assist','goldAssist'];
 const metricIcon=kind=>kind==='gold'?'<img class="iw-salmon-stat-icon" src="./assets/salmon-run/golden-egg.png" alt="">':kind==='red'?'<img class="iw-salmon-stat-icon" src="./assets/salmon-run/power-egg.png" alt="">':kind==='rescue'?'<img class="iw-salmon-stat-icon" src="./assets/salmon-run/rescue.png" alt="">':'<img class="iw-salmon-stat-icon" src="./assets/salmon-run/death.png" alt="">';
 const sumV=(rows,keys)=>{const vals=rows.map(r=>salmonPersonalValue(r,keys)).filter(v=>v!==null);return vals.length?Math.round(vals.reduce((x,y)=>x+y,0)).toLocaleString('ja-JP'):'—';};
 const goldAssistText=(rows,aggregate)=>{const gold=aggregate?sumV(rows,fields[0][1]):avgV(rows,fields[0][1]);const assist=aggregate?sumV(rows,assistKeys):avgV(rows,assistKeys);return gold+(assist!=='—'?'<small class="iw-salmon-assist-value">&lt;'+assist+'&gt;</small>':'');};
 const metricValue=(rows,keys,kind,aggregate)=>kind==='gold'?goldAssistText(rows,aggregate):(aggregate?sumV(rows,keys):avgV(rows,keys));
 const metrics=fields.map(([label,keys,kind])=>'<span>'+metricIcon(kind)+'<em>×</em><b>'+metricValue(filtered,keys,kind,false)+'</b></span>').join('');
 const totalMetrics=fields.map(([label,keys,kind])=>'<span>'+metricIcon(kind)+'<em>×</em><b>'+metricValue(filtered,keys,kind,true)+'</b></span>').join('');
 const dimsSR=[['type','バイトの種類'],['stage','ステージ'],['special','スペシャル'],['period','期間']],dim=dimsSR.some(x=>x[0]===analysisDimension)?analysisDimension:'type';
 let groups=[];
 {const map=new Map();filtered.forEach(r=>{const names=dim==='period'?[String(r.date||'').slice(0,7)||'未分類']:dim==='special'?salmonSpecials(r):[String(dim==='type'?(r.type||r.jobType||r.mode||'未分類'):(r[dim]||'未分類'))];names.forEach(n=>{if(!map.has(n))map.set(n,[]);map.get(n).push(r);});});groups=[...map.entries()].map(([name,rows])=>({name,rows}));}
 if(analysisSortOrder==='game')analysisGameOrderGroups(groups,dim,false);else groups.sort((x,y)=>{const rate=g=>{const w=g.rows.filter(ok).length,l=g.rows.filter(ng).length;return w+l?w/(w+l)*100:-1;};return analysisSortOrder==='win-desc'?rate(y)-rate(x):rate(x)-rate(y);});
 const cards=groups.map(g=>{const w=g.rows.filter(ok).length,l=g.rows.filter(ng).length,d=w+l,wr=d?w/d*100:0,share=filtered.length?Math.round(g.rows.length/filtered.length*100):0;const avgs=fields.map(([label,keys,kind])=>'<span>'+metricIcon(kind)+'<em>×</em><b>'+metricValue(g.rows,keys,kind,false)+'</b></span>').join('');return '<section class="iw-breakdown-card salmon-analysis-card" data-analysis-group="'+esc(g.name)+'" data-analysis-group-dimension="'+esc(dim)+'"><div class="iw-breakdown-heading">'+(dim==='type'?analysisDimensionVisual('type',g.name,g.rows):dim==='special'?(salmonSpecialImageForGroup(g.rows,g.name)?'<span class="iw-analysis-category-image"><img src="'+esc(salmonSpecialImageForGroup(g.rows,g.name))+'" alt="" loading="eager"></span>':'<span class="iw-award-icon">'+icon('bolt')+'</span>'):dim==='stage'?'':'<span class="iw-award-icon">'+icon(dim==='period'?'calendar_month':'sailing')+'</span>')+'<b>'+fmt(g.name)+'</b><small>'+g.rows.length+'件・'+share+'%</small></div><div class="iw-breakdown-content"><div class="iw-breakdown-win"><small>成功率</small><strong>'+(d?wr.toFixed(1)+'%':'—')+'</strong><div class="iw-winloss-bar"><i class="win-segment" style="width:'+(d?w/d*100:0)+'%"></i><i class="lose-segment" style="width:'+(d?l/d*100:0)+'%"></i></div><div class="iw-winloss-label"><b>'+w+'</b><b>'+l+'</b></div></div><div class="iw-average"><div class="iw-average-title">平均成績</div><div class="iw-average-main">'+avgs+'</div></div></div></section>';}).join('');
  const activityHeatmap=buildActivityHeatmap(filtered);
 const overview=card('<div class="iw-analysis-top"><div class="analysis-overview-head"><div><small>保存したバイト数</small><strong>'+filtered.length+'<em>件</em></strong></div></div></div><div class="iw-overview-rate"><div class="iw-rate-summary"><small>成功率</small><div class="iw-rate-donut" style="--rate:'+(rate===null?0:rate)+'%"><b>'+(rate===null?'—':rate.toFixed(1)+'%')+'</b></div></div><div class="iw-overview-result"><div class="iw-overview-label"><b>成功</b><b>失敗</b></div><div class="iw-winloss-bar"><i class="win-segment" style="width:'+(decided?wins/decided*100:0)+'%"></i><i class="lose-segment" style="width:'+(decided?losses/decided*100:0)+'%"></i></div><div class="iw-winloss-label"><b>'+wins+'</b><b>'+losses+'</b></div></div></div><div class="iw-summary-score"><div class="iw-summary-label">平均スコア</div><div class="iw-average"><div class="iw-average-main">'+metrics+'</div></div></div><div class="iw-total-score"><div class="iw-total-row">'+totalMetrics+'</div></div>'+activityHeatmap,'iw-analysis-overview');
 return profileSummary+'<div class="segmented"><button data-analysis="battle">バトル</button><button data-analysis="salmon" class="active">サーモンラン</button></div>'+overview+'<div class="iw-dimension-tabs">'+dimsSR.map(([key,label])=>'<button data-analysis-dimension="'+key+'" class="'+(dim===key?'active':'')+'">'+label+'</button>').join('')+'</div>'+analysisSortControl()+'<div class="iw-breakdown-list">'+(cards||'<div class="empty">分析できる記録がありません</div>')+'</div>';
}
const dims=[['battleType','モード'],['rule','ルール'],['stage','ステージ'],['weapon','ブキ'],['award','表彰'],['inkColor','チーム色'],['period','期間']];
const dimension=dims.some(x=>x[0]===analysisDimension)?analysisDimension:'battleType';
const dimensionLabel=(key)=>({period:'期間',battleType:'モード',rule:'ルール',stage:'ステージ',weapon:'ブキ',award:'表彰',inkColor:'チーム色'})[key]||key;
const analysisLabel=value=>{if(value&&typeof value==='object')return String(value.name||value.label||value.title||value.rule||value.stage||value.value||value.id||'').trim();return String(value??'').trim();};
let groups=[];
if(dimension==='award'){
 const map=new Map();source.forEach(r=>{const awards=Array.isArray(r.myAwards)?r.myAwards:Array.isArray(r.selfAwards)?r.selfAwards:Array.isArray(r.awards)?r.awards:[];const names=[...new Set(awards.map(a=>typeof a==='string'?a:(a?.name||a?.title||a?.label||a?.awardName||a?.description||'')).map(x=>String(x||'').trim()).filter(Boolean))];names.forEach(name=>{if(!map.has(name))map.set(name,[]);map.get(name).push(r);});});groups=[...map.entries()].map(([name,rows])=>({name,rows}));
}else if(dimension==='inkColor'){
 const map=new Map();source.forEach(r=>{for(const c of [r.myInkColor,r.opponentInkColor].filter(Boolean)){if(!map.has(c))map.set(c,[]);map.get(c).push(r);}});groups=[...map.entries()].map(([name,rows])=>({name,rows}));
}else{
 const key=dimension;
 const map=new Map();source.forEach(r=>{
  let values=[];
  if(key==='period')values=[String(r.date||'').slice(0,7)||'未分類'];
  else if(key==='battleType')values=[r.battleType||r.mode||r.matchType||'未分類'];
  else if(key==='weapon')values=battleWeaponNames(r);
  else if(key==='rule')values=[r.rule||r.ruleName||r.vsRule||r.ruleType||'未分類'];
  else if(key==='stage')values=[r.stageName||r.stage||r.vsStage||'未分類'];
  else values=[r[key]||'未分類'];
  values=[...new Set(values.map(analysisLabel).filter(Boolean))];if(!values.length)values=['未分類'];
  values.forEach(name=>{if(!map.has(name))map.set(name,[]);map.get(name).push(r);});
 });
 groups=[...map.entries()].map(([name,rows])=>({name,rows}));
}
if(analysisSortOrder==='game')analysisGameOrderGroups(groups,dimension,true);else groups.sort((a,b)=>{const rate=g=>{const w=g.rows.filter(isWin).length,l=g.rows.filter(isLose).length;return w+l?w/(w+l)*100:-1;};return analysisSortOrder==='win-desc'?rate(b)-rate(a):rate(a)-rate(b);});
const averageScore=(rows)=>{
 const kill=average(rows,['kill','kills']),assist=average(rows,['assist','assists','assistCount','assistKills','assistKill','killAssist','kill_assist','assist_kill','assist_kills']),death=average(rows,['death','deaths']),sp=average(rows,['specials','special']),paint=average(rows,['paint','paintPoint','paintPoints']);
 const kd=totalRatio(rows,'kill','death'),spd=totalRatio(rows,'specials','death'),ptd=totalRatio(rows,'paint','death');
 const kills=rows.reduce((n,r)=>n+(validNumber(r.kill??r.kills)?Number(r.kill??r.kills):0),0),deaths=rows.reduce((n,r)=>n+(validNumber(r.death??r.deaths)?Number(r.death??r.deaths):0),0),hasKD=rows.some(r=>validNumber(r.kill??r.kills))&&rows.some(r=>validNumber(r.death??r.deaths)),killShare=kills+deaths?Math.round(kills/(kills+deaths)*100):0;
 const donut=hasKD?'<div class="iw-kd-visual"><span class="iw-kd-donut" style="--kd-share:'+killShare+'%"><b>'+kd+'</b></span><span class="iw-kd-legend"><i><em></em> K '+kills.toLocaleString('ja-JP')+'</i><i><em></em> D '+deaths.toLocaleString('ja-JP')+'</i></span></div>':'';
 return '<div class="iw-average"><div class="iw-average-main"><span>'+kill+'<small>&lt;'+assist+'&gt;</small><i>k</i></span><span>'+death+' <i>d</i></span><span>'+sp+' <i>sp.</i></span><span>'+paint+' <i>pt.</i></span></div><div class="iw-average-sub">'+donut+'<span>'+kd+' <i>kill / death</i></span><span>'+spd+' <i>special / death</i></span><span>'+ptd+' <i>point / death</i></span></div></div>';
};
const groupCards=groups.map(g=>{
 const rows=g.rows,w=rows.filter(isWin).length,l=rows.filter(isLose).length,dr=rows.filter(r=>String(r.result||'').toUpperCase()==='DRAW'||/引き分け|DRAW/i.test(String(r.result||''))).length,d=w+l,allOutcomes=Math.max(1,d+dr),wr=d?w/d*100:0;
 const percent=total?Math.round(rows.length/total*100):0;
 return '<section class="iw-breakdown-card '+(dimension==='award'?'iw-award-breakdown-card':'')+'" data-analysis-group="'+esc(g.name)+'" data-analysis-group-dimension="'+esc(dimension)+'"><div class="iw-breakdown-heading">'+(dimension==='stage'?'':'<span class="iw-award-icon">'+analysisDimensionVisual(dimension,g.name,rows)+'</span>')+'<b>'+fmt(g.name)+'</b><small>'+rows.length+'件・'+percent+'%</small></div><div class="iw-breakdown-content"><div class="iw-breakdown-win"><small>勝率</small><strong>'+(d?wr.toFixed(1)+'%':'—')+'</strong><div class="iw-winloss-bar"><i class="win-segment" style="width:'+(w/allOutcomes*100)+'%"></i><i class="draw-segment" style="width:'+(dr/allOutcomes*100)+'%"></i><i class="lose-segment" style="width:'+(l/allOutcomes*100)+'%"></i></div><div class="iw-winloss-label"><b>'+w+'</b><b>'+dr+'</b><b>'+l+'</b></div></div>'+averageScore(rows)+'</div></section>';
}).join('');
const avgKill=average(source,['kill','kills']),avgAssist=average(source,['assist','assists','assistCount','assistKills','assistKill','killAssist','kill_assist','assist_kill','assist_kills']),avgDeath=average(source,['death','deaths']),avgSp=average(source,['specials','special']),avgPaint=average(source,['paint','paintPoint','paintPoints']);
const totalStats='<div class="iw-total-row"><span>'+sum(source,['kill','kills'])+'<small>&lt;'+sum(source,['assist','assists','assistCount','assistKills','assistKill','killAssist','kill_assist','assist_kill','assist_kills'])+'&gt;k</small></span><span>'+sum(source,['death','deaths'])+' <small>d</small></span><span>'+sum(source,['specials','special'])+' <small>special</small></span><span>'+sum(source,['paint','paintPoint','paintPoints'])+' <small>point</small></span></div>';
const overview=card('<div class="iw-analysis-top"><div class="analysis-overview-head"><div><small>保存した試合数</small><strong>'+total+'<em>件</em></strong></div></div></div><div class="iw-overview-rate"><div class="iw-rate-summary"><small>勝率</small><div class="iw-rate-donut" style="--rate:'+(rate===null?0:rate)+'%"><b>'+(rate===null?'—':rate.toFixed(1)+'%')+'</b></div></div><div class="iw-overview-result"><div class="iw-overview-label"><b>WIN</b><b>DRAW</b><b>LOSE</b></div><div class="iw-winloss-bar"><i class="win-segment" style="width:'+winWidth+'%"></i><i class="draw-segment" style="width:'+drawWidth+'%"></i><i class="lose-segment" style="width:'+loseWidth+'%"></i></div><div class="iw-winloss-label"><b>'+wins+'</b><b>'+draws+'</b><b>'+losses+'</b></div></div></div><div class="iw-summary-score"><div class="iw-summary-label">平均スコア</div>'+averageScore(source)+'</div><div class="iw-total-score"><div class="iw-summary-label">合計スコア</div>'+totalStats+'</div>'+activityHeatmap,'iw-analysis-overview');
return profileSummary+'<div class="segmented"><button data-analysis="battle" class="active">バトル</button><button data-analysis="salmon">サーモンラン</button></div>'+overview+
'<div class="iw-dimension-tabs">'+dims.map(([key,label])=>'<button data-analysis-dimension="'+key+'" class="'+(dimension===key?'active':'')+'">'+label+'</button>').join('')+'</div>'+analysisSortControl()+
'<div class="iw-breakdown-list">'+(groupCards||'<div class="empty">分析できる記録がありません</div>')+'</div>';
}
async function ensureAnalysisHistory(kind){
 if(analysisHistory[kind])return analysisHistory[kind];
 if(analysisHistoryLoading[kind])return analysisHistoryLoading[kind];
 if(!db){analysisHistory[kind]=kind==='battle'?data.battles:data.jobs;return analysisHistory[kind];}
 analysisHistoryLoading[kind]=(async()=>{
  let rows=await readAllAccountRecords(db,ACCOUNT,kind);
  if(kind==='battle'&&rows.length){
   const enriched=[];
   for(let offset=0;offset<rows.length;offset+=100){
    const batch=rows.slice(offset,offset+100),details=await readAccountDetailsByIds(db,ACCOUNT,'battle',batch.map(r=>String(r.id)));
    for(const row of batch){
     const detail=details?.[String(row.id)]||{},players=Array.isArray(detail.players)?detail.players:[],own=players.find(p=>p?.isMyself)||players.find(p=>p?.team==='my')||players.find(p=>String(p?.name||p?.playerName||'').trim()===String(data.profile?.name||data.profile?.nickname||'').trim())||{};
     enriched.push({...row,kill:row.kill??detail.kill??own.kill??null,assist:row.assist??row.assists??row.assistCount??row.assistKills??row.killAssist??row.kill_assist??detail.assist??detail.assists??detail.assistCount??detail.assistKills??detail.killAssist??detail.kill_assist??own.assist??own.assists??own.assistCount??own.assistKills??own.killAssist??own.kill_assist??null,death:row.death??detail.death??own.death??null,specials:row.specials??detail.specials??own.specials??null,paint:row.paint??detail.paint??own.paint??null});
    }
   }
   rows=enriched;
  }else if(kind==='salmon'&&rows.length){
   const details={};
   for(let offset=0;offset<rows.length;offset+=100){
    const batch=rows.slice(offset,offset+100),page=await readAccountDetailsByIds(db,ACCOUNT,'salmon',batch.map(r=>String(r.id)));
    Object.assign(details,page||{});
   }
   data.coopDetails={...data.coopDetails,...details};
  }
  analysisHistory[kind]=rows;return rows;
 })().catch(error=>{console.warn('[analysis] summary history load failed',error);return kind==='battle'?data.battles:data.jobs;}).finally(()=>{analysisHistoryLoading[kind]=null;});
 return analysisHistoryLoading[kind];
}
function analysisSortControl(){return '<label class="iw-analysis-sort"><span>並び順</span><select data-analysis-sort><option value="game" '+(analysisSortOrder==='game'?'selected':'')+'>ゲームの順番</option><option value="win-desc" '+(analysisSortOrder==='win-desc'?'selected':'')+'>勝率が高い順</option><option value="win-asc" '+(analysisSortOrder==='win-asc'?'selected':'')+'>勝率が低い順</option></select></label>';}
function analysisFocusOverlay(loading=false){
 if(!analysisFocus)return '';
 const battle=analysisMode==='battle',kind=battle?'battle':'salmon';
 const source=analysisHistory[kind]||(battle?data.battles:data.jobs)||[];
 const rows=source.filter(row=>analysisGroupNames(row,analysisFocus.dimension,battle).includes(analysisFocus.name));
 const visual=analysisDimensionVisual(analysisFocus.dimension,analysisFocus.name,rows);
 const heading='<div class="analysis-focus-title">'+visual+'<div class="analysis-focus-title-copy"><small>'+esc(analysisFocus.dimensionLabel||analysisFocus.dimension)+'</small><h2>'+fmt(analysisFocus.name)+'</h2><span>'+(loading?'全データを読み込み中…':rows.length.toLocaleString('ja-JP')+'件')+'</span></div></div>';
 if(loading)return '<div class="player-detail-overlay analysis-detail-overlay"><button class="player-detail-overlay-backdrop" data-action="close-analysis-detail" aria-label="分析詳細を閉じる"></button><div class="player-detail-overlay-panel analysis-detail-panel"><button class="analysis-focus-back" data-action="close-analysis-detail" aria-label="戻る">'+icon('arrow_back')+'</button>'+heading+'<div class="analysis-focus-loading"><span class="material-symbols-rounded">progress_activity</span>全データを読み込んでいます</div></div></div>';
 const focus={dimension:analysisFocus.dimension,name:analysisFocus.name};
 const page=document.createElement('div');
 page.innerHTML=buildAnalysisPage(focus);
 const overview=page.querySelector('.iw-analysis-overview')?.outerHTML||'<section class="card iw-analysis-overview"><div class="empty">この項目の分析データがありません</div></section>';
 return '<div class="player-detail-overlay analysis-detail-overlay"><button class="player-detail-overlay-backdrop" data-action="close-analysis-detail" aria-label="分析詳細を閉じる"></button><div class="player-detail-overlay-panel analysis-detail-panel"><button class="analysis-focus-back" data-action="close-analysis-detail" aria-label="戻る">'+icon('arrow_back')+'</button>'+heading+overview+'</div></div>';
}

function analysisPage(){
 const kind=analysisMode==='battle'?'battle':'salmon',dimension=analysisDimension||'battleType';
 const cached=analysisHtmlCache[kind]?.[dimension];
 if(typeof cached==='string'&&cached)return cached;
 if(db&&!analysisHistory[kind]){
  if(!analysisHistoryLoading[kind])ensureAnalysisHistory(kind).then(()=>{if(mode==='analysis'&&!settings&&!detail&&analysisMode===(kind==='battle'?'battle':'salmon'))render();});
  return '<div class="analysis-loading-spinner" role="status" aria-label="分析を読み込み中"><span class="material-symbols-rounded">progress_activity</span></div>';
 }
 const html=buildAnalysisPage();
 if(!analysisHtmlCache[kind])analysisHtmlCache[kind]={};
 analysisHtmlCache[kind][dimension]=html;
 if(db){const entries={...analysisHtmlCache[kind]};dbPut(ACCOUNT+':analysis-cache:'+kind,{version:3,entries,updatedAt:Date.now()}).catch(()=>{});}
 return html;
}
function refreshAnalysisBreakdown(){
 const kind=analysisMode==='battle'?'battle':'salmon',dimension=analysisDimension||'battleType';
 const current=document.querySelector('#main-content .iw-breakdown-list');
 if(!current)return;
 let html=analysisHtmlCache[kind]?.[dimension];
 if(typeof html!=='string'||!html){
  if(db&&!analysisHistory[kind]){
   current.innerHTML='<div class="analysis-loading-spinner" role="status" aria-label="分析を読み込み中"><span class="material-symbols-rounded">progress_activity</span></div>';
   ensureAnalysisHistory(kind).then(()=>refreshAnalysisBreakdown());
   return;
  }
  html=buildAnalysisPage();
  if(!analysisHtmlCache[kind])analysisHtmlCache[kind]={};
  analysisHtmlCache[kind][dimension]=html;
  if(db){const entries={...analysisHtmlCache[kind]};dbPut(ACCOUNT+':analysis-cache:'+kind,{version:2,entries,updatedAt:Date.now()}).catch(()=>{});}
 }
 const parsed=document.createElement('div');
 parsed.innerHTML=html;
 const next=parsed.querySelector('.iw-breakdown-list');
 if(next)current.innerHTML=next.innerHTML;
 const currentTabs=document.querySelector('#main-content .iw-dimension-tabs');
 const nextTabs=parsed.querySelector('.iw-dimension-tabs');
 if(currentTabs&&nextTabs)currentTabs.innerHTML=nextTabs.innerHTML;
 analysisDimensionLoading=false;
}
function settingsPage(){
 header('設定');
 const opts=accountList.map(a=>'<option value="'+esc(a.id)+'" '+(a.id===ACCOUNT?'selected':'')+'>'+esc(a.label)+'</option>').join('');
 const themeOptions='<option value="system">端末設定に従う</option><option value="light">ライト</option><option value="dark">ダーク</option>';
 return '<div class="settings-v14">'+
 title('アカウント管理')+
 card('<div class="settings-row"><div><b>Nintendo Account</b><small>接続状態は「Nintendo連携と外部送信について」から確認できます。</small></div><span class="pill">'+(authStatus.splatnetAuthenticated?'連携済み':authStatus.authenticated?'認証済み':'未接続')+'</span></div><div class="settings-row"><div><b>現在の端末内保存領域</b><small>ゲームデータは保存領域ごとに分離されます。</small></div><code>'+esc(ACCOUNT)+'</code></div><label class="field-label" for="account-select">保存領域を切り替え</label><select id="account-select" class="filter-select account-select">'+opts+'</select><button class="wide-button" data-action="add-account">'+icon('person_add')+' 端末内の保存領域を追加</button><button class="wide-button" data-action="auth-info">'+icon('info')+' Nintendo連携と外部送信について</button>')+
 title('端末管理')+
 card('<div class="settings-row"><div><b>この端末</b><small>端末登録・端末間同期はまだ有効化されていません。</small></div><span class="pill">ローカル利用</span></div><div class="settings-row"><div><b>QRペアリング</b><small>登録端末の承認・解除機能は未実装です。</small></div><span class="pill">準備中</span></div>')+
 title('セキュリティ')+
 card('<div class="settings-row"><div><b>アプリ専用パスワード</b><small>端末登録機能と合わせて実装予定です。</small></div><span class="pill">未設定</span></div><div class="settings-row"><div><b>端末セッション</b><small>サーバー認証セッションはまだ発行していません。</small></div><span class="pill">未接続</span></div>')+
 title('データ管理')+
 card('<div class="settings-row"><div><b>最終更新日時</b><small>'+fmt(data.profile?.updatedAt||'実データ未取得')+'</small></div>'+icon('schedule')+'</div><div class="settings-row"><div><b>欠損データの修復</b><small>端末に保存済みの履歴だけを調べ、詳細が欠けているバトル／サーモンランを再取得します。通常の新規同期とは別に実行します。</small></div></div><button class="wide-button" data-action="repair-missing-data" '+(syncBusy?'disabled':'')+'>'+icon('healing')+' 欠損しているデータを修復</button><button class="wide-button" data-action="clear-image-cache">'+icon('image')+' 画像キャッシュを削除</button><button class="wide-button" data-action="export">'+icon('download')+' バックアップを書き出す</button><button class="wide-button" data-action="restore">'+icon('upload')+' JSON / ZIPから復元・ほらがいべいをインポート</button><button class="wide-button danger-text" data-action="delete">'+icon('delete')+' 保存データを削除</button>')+
 title('表示デザイン')+
 card('<div class="settings-row"><div><b>アプリのデザイン</b><small>画面の配色・レイアウト・アプリアイコンを切り替えます。ゲームデータや同期設定は変わりません。</small></div><select id="ui-design-select" class="filter-select"><option value="current" '+(uiDesign==='current'?'selected':'')+'>イカウィジェット3（現在のデザイン）</option><option value="inkwidget2-iphone" '+(uiDesign==='inkwidget2-iphone'?'selected':'')+'>InkWidget2 iPhone版（新しいバージョン）</option><option value="inkwidget2-android" '+(uiDesign==='inkwidget2-android'?'selected':'')+'>InkWidget2 Android版（古いバージョン）</option><option value="imink" '+(uiDesign==='imink'?'selected':'')+'>imink for Splatoon 2</option></select></div><div class="ui-design-note">Splatoon 2版の画面構成を参考にし、Splatoon 3で取得できる情報だけを表示します。</div>')+
 title('表示設定')+
 card('<div class="settings-row"><div><b>テーマ</b><small>ライト・ダーク・端末設定に対応</small></div><select id="theme-select" class="filter-select">'+themeOptions+'</select></div><div class="settings-row"><div><b>バトル・サーモンラン一覧の縦幅</b><small>1件ごとの一覧行の高さを変更します</small></div><select id="battle-record-height-select" class="filter-select"><option value="55" '+(battleRecordHeight===55?'selected':'')+'>標準</option><option value="62" '+(battleRecordHeight===62?'selected':'')+'>少し広く</option><option value="69" '+(battleRecordHeight===69?'selected':'')+'>広く</option><option value="76" '+(battleRecordHeight===76?'selected':'')+'>かなり広く</option><option value="83" '+(battleRecordHeight===83?'selected':'')+'>最大</option></select></div><label class="settings-row settings-toggle"><span><b>コンパクト表示</b><small>カードや一覧の余白を小さくします</small></span><input id="compact-select" type="checkbox" '+(compact?'checked':'')+'></label><label class="settings-row settings-toggle"><span><b>アニメーション</b><small>画面切り替えなどの動きを有効にします</small></span><input id="animation-select" type="checkbox" '+(animations?'checked':'')+'></label>')+
 title('アプリ情報')+
 card('<div class="settings-row"><b>アプリ名</b><span>イカウィジェット3</span></div><div class="settings-row"><b>バージョン</b><span>1.2.0</span></div><div class="settings-row"><b>データ保存</b><span>IndexedDB・端末内</span></div><div class="settings-row"><b>Nintendo連携</b><span>'+(authStatus.splatnetAuthenticated?'連携済み':authStatus.authenticated?'認証済み':'未接続')+'</span></div><div class="settings-row"><b>nxapi</b><span>'+(authStatus.nxapiConfigured?'接続設定済み':'未設定')+'</span></div>')+
 (deleteDialogOpen?deleteDialog():'')+(backupDialogOpen?backupDialog():'')+(authDialogOpen?authDialog():'');
}
function authDialog(){
 const statusText=authStatusLoading?'接続状況を確認中…':authStatus.splatnetAuthenticated?'SplatNet 3連携済み':authStatus.coralAuthenticated?'Coral認証済み（SplatNet 3認証が未完了）':authStatus.authenticated?'Nintendo Account認証済み（Coral認証は未完了）':authStatus.reason==='encryption_key_missing'?'暗号化キーが未設定です。WorkerのSecret設定が必要です。':authStatus.reason==='auth_database_not_migrated'?'認証用データベースのマイグレーションが必要です。':authStatus.reason==='status_unavailable'?'接続状態を確認できませんでした。':'Nintendo Account未接続';
 const canStart=authStatus.canStart===true&&!authStatus.authenticated&&!authLoginBusy&&!authCompleteBusy;
 return '<div class="modal-backdrop" role="presentation"><section class="confirm-modal auth-modal" role="dialog" aria-modal="true" aria-labelledby="auth-title"><h2 id="auth-title">Nintendo Account連携</h2><p class="auth-lead">Nintendo Accountを連携すると、プロフィール・バトル履歴・サーモンラン履歴を取得し、端末内に保存できます。</p><div class="auth-detail"><b>Nintendoへの送信</b><p>ログインはNintendo公式（accounts.nintendo.com）で行います。認証後の一時コードをCloudflare Worker経由でNintendo公式APIへ送信し、セッショントークンをCloudflare D1へ暗号化保存します。</p><b>第三者サービスへの送信（必ず確認）</b><p>Coral認証ではNintendoのid_token、Coralトークン、およびCoral APIへ送信するデータ・Coral APIから受信したデータを、第三者サービスのnxapi-znca-apiへ送信します。同サービスはf生成、Coralリクエストの暗号化、Coralレスポンスの復号に使用されます。Nintendoパスワードは送信しません。</p><p><a href="https://github.com/samuelthomas2774/nxapi-znca-api" target="_blank" rel="noopener noreferrer">nxapi-znca-apiのプロジェクトと利用条件</a></p><b>保存される情報</b><p>Nintendoセッショントークン、Coralアクセストークン、SplatNet 3のBullet TokenはCloudflare D1へAES-GCMで暗号化保存します。SplatNet 3のゲームデータは取得時にCloudflare Workerを経由しますが、Workerには保存せず、取得後すぐ端末内へ保存します。手動の更新操作時に同期します。nxapi-authの短期API認証トークンはWorkerメモリ内だけで扱います。</p><b>リスクと料金</b><p>第三者サービス側で認証情報とCoral APIデータが処理されます。外部サービスの障害や仕様変更で認証できない場合があります。この機能は無料で提供し、広告や有料プランは設けません。</p></div><div class="auth-status-box"><b>'+statusText+'</b><p>'+(authLoginBusy?'NintendoログインURLを準備中…':authCompleteBusy?'Nintendo認証を確認中…':authCoralBusy?'Coral認証を実行中…':authSplatnetBusy?'SplatNet 3認証を実行中…':authStatus.splatnetAuthenticated?'SplatNet 3の認証が完了しています。ゲームデータは右上の更新操作で端末へ同期されます。':authStatus.coralAuthenticated?'Coral認証が完了しています。次にSplatNet 3認証を行います。':authStatus.authenticated?'Nintendo認証済みです。次にCoral認証を行います。':'認証を開始する前に、送信先・送信内容・保存情報・リスクを確認してください。')+'</p>'+(authStatus.authenticated&&!authStatus.coralAuthenticated&&!authStatus.nxapiConfigured?'<small>Coral認証にはnxapi-authのconfidential client登録とWorker Secret「NXAPI_AUTH_CLIENT_SECRET」の設定が必要です。</small>':'')+'</div><label class="auth-consent"><input type="checkbox" data-auth-consent '+(authConsentChecked?'checked':'')+'> 上記の第三者送信内容・保存方法・リスクを確認し、Nintendo連携およびnxapi-znca-apiへの認証情報・Coral APIデータ送信に同意します。</label>'+(authLoginUrl?'<div class="auth-return-step"><a class="wide-button" href="'+esc(authLoginUrl)+'" target="_blank" rel="noopener noreferrer">Nintendo Accountログインを開く</a><label class="field-label" for="auth-return-url">認証後に表示されたURLを貼り付け</label><textarea id="auth-return-url" class="auth-return-url" rows="3" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="npf...://auth#state=...&session_token_code=..."></textarea><small>このURLには一時的な認証コードが含まれます。第三者に共有しないでください。</small></div>':'')+'<div class="modal-actions"><button class="secondary-button" data-action="close-auth">閉じる</button>'+(authStatus.authenticated?'<button class="secondary-button" data-action="logout-nintendo">Nintendo連携を解除</button>':'')+(authLoginUrl?'<button class="wide-button" data-action="complete-nintendo-auth" '+(!authConsentChecked||authCompleteBusy?'disabled':'')+'>URLを送信して認証を完了</button>':authStatus.authenticated?(authStatus.coralAuthenticated?(authStatus.splatnetAuthenticated?'':'<button class="wide-button" data-action="start-splatnet-auth" '+(!authConsentChecked||!authStatus.splatnetCanStart||authSplatnetBusy?'disabled':'')+'>同意してSplatNet 3認証を開始</button>'):'<button class="wide-button" data-action="start-coral-auth" '+(!authConsentChecked||!authStatus.coralCanStart||authCoralBusy?'disabled':'')+'>同意してCoral認証を開始</button>'):'<button class="wide-button" data-action="start-nintendo-auth" '+(!authConsentChecked||!canStart?'disabled':'')+'>同意してNintendoログインを開始</button>')+'</div></section></div>';
}
async function refreshAuthStatus(){
 try{const r=await fetch('./api/auth/status',{method:'GET',credentials:'same-origin',cache:'no-store',headers:{Accept:'application/json'},signal:AbortSignal.timeout(7000)});if(!r.ok)throw Error('status');authStatus=await r.json();}
 catch{authStatus={available:false,authenticated:false,coralAuthenticated:false,splatnetAuthenticated:false,coralCanStart:false,splatnetCanStart:false,nxapiConfigured:false,canStart:false,reason:'status_unavailable'};}
}
function mergeSyncRecord(previous,next){
 const merged={...previous,...next};
 for(const [key,value] of Object.entries(next)){
  const empty=value===null||value===undefined||value===""||(Array.isArray(value)&&value.length===0);
  const old=previous?.[key];
  if(empty&&old!==null&&old!==undefined&&old!==""&&(!Array.isArray(old)||old.length))merged[key]=old;
 }
 if(previous?.detailStatus==="complete"&&next?.detailStatus!=="complete")merged.detailStatus="complete";
 return merged;
}
function mergeSyncRecords(previous,next,kind=null){
 const records=[],byId=new Map(),byFingerprint=new Map();
 const add=item=>{
  if(!item?.id)return;
  const id=String(item.id);
  let index=byId.get(id);
  const fingerprint=kind?importRecordFingerprint(item,kind):"";
  if(index===undefined&&fingerprint)index=byFingerprint.get(fingerprint);
  if(index===undefined){
   index=records.length;records.push(item);
  }else{
   records[index]=mergeSyncRecord(records[index]||{},item);
  }
  byId.set(id,index);
  const mergedFingerprint=kind?importRecordFingerprint(records[index],kind):"";
  if(mergedFingerprint&&!byFingerprint.has(mergedFingerprint))byFingerprint.set(mergedFingerprint,index);
 };
 for(const item of Array.isArray(previous)?previous:[])add(item);
 for(const item of Array.isArray(next)?next:[])add(item);
 return records.sort((a,b)=>{
  const left=Date.parse(a.date||"");const right=Date.parse(b.date||"");
  return (Number.isFinite(right)?right:0)-(Number.isFinite(left)?left:0);
 });
}
function canonicalBattleRecord(item){
 if(!item?.id||!item?.modeId)return item;
 try{
  const decode=value=>{const s=String(value).replace(/-/g,"+").replace(/_/g,"/");return atob(s+"=".repeat((4-s.length%4)%4));};
  const raw=decode(item.id);if(!raw.includes("RECENT"))return item;
  const modeRaw=decode(item.modeId),number=modeRaw.startsWith("VsMode-")?Number(modeRaw.slice(7)):NaN;
  const mode=({1:"REGULAR",6:"FEST",7:"FEST",8:"FEST",2:"BANKARA",51:"BANKARA",3:"XMATCH",4:"LEAGUE",5:"PRIVATE"})[number];
  return mode?{...item,id:btoa(raw.replace("RECENT",mode))}:item;
 }catch{return item;}
}
function mergeBattleSyncRecords(previous,next){
 return mergeSyncRecords((Array.isArray(previous)?previous:[]).map(canonicalBattleRecord),(Array.isArray(next)?next:[]).map(canonicalBattleRecord),"battle");
}
function mergeSalmonSyncRecords(previous,next){
 return mergeSyncRecords(previous,next,"salmon");
}
function auditCounts(rows,checker){
 const list=Array.isArray(rows)?rows:[];
 return{total:list.length,complete:list.filter(x=>x?.detailStatus==="complete"&&!checker(x)).length,failed:list.filter(x=>x?.detailStatus==="failed").length,pending:list.filter(checker).length};
}
function syncAuditPanel(){
 if(!syncAudit)syncAudit={status:'unknown',profile:!!data.profile?.name,profileFresh:false,friends:Array.isArray(data.friends)?data.friends.length:0,friendsFresh:false,battles:auditCounts(data.battles,needsBattleDetail),jobs:auditCounts(data.jobs,needsCoopDetail),updatedAt:'同期履歴なし'};
 const row=(label,value)=>'<div class="sync-audit-row"><span>'+label+'</span><b>'+value+'</b></div>';
 const status=syncAudit.status==='complete'?'取得完了':syncAudit.status==='partial'?'一部未取得':syncAudit.status==='failed'?'取得失敗':'同期履歴なし';
 const b=syncAudit.battles||{},j=syncAudit.jobs||{},q=syncAudit.queries||{};
 const queryFailed=Object.values(q).filter(x=>x==='rejected').length;
 const queryTotal=Object.keys(q).length;
 const queryNames={home:'プロフィール',friends:'フレンド',latest:'最新バトル',regular:'ナワバリ',bankara:'バンカラ',xmatch:'Xマッチ',event:'イベント',private:'プライベート',coop:'サーモンラン'};
 const failedQueryLabels=Object.entries(q).filter(([,v])=>v==='rejected').map(([k])=>queryNames[k]||k);
 const battleErrors=Array.isArray(syncAudit.battleErrors)?syncAudit.battleErrors:[];
 const coopErrors=Array.isArray(syncAudit.coopErrors)?syncAudit.coopErrors:[];
 return '<section class="card sync-audit-card"><div class="sync-audit-heading"><b>データ取得状況</b><span class="sync-audit-status '+esc(syncAudit.status||'unknown')+'">'+status+'</span></div>'+
 row('プロフィール',syncAudit.profile?(syncAudit.profileFresh?'今回取得':'保存済みデータ'):'未取得')+
 row('フレンド',fmt(syncAudit.friends)+'人（'+(syncAudit.friendsFresh?'今回取得':'保存済みデータ')+'）')+
 (syncAudit.newBattles!==undefined?row('今回追加した履歴','バトル '+fmt(syncAudit.newBattles)+'件・サーモンラン '+fmt(syncAudit.newJobs)+'件'):'')+
 row('バトル履歴',fmt(b.total)+'件（詳細取得 '+fmt(b.complete)+'件）')+
 row('バトル詳細の未完了',fmt((b.total||0)-(b.complete||0))+'件（失敗 '+fmt(b.failed||0)+'・未試行/不完全 '+fmt(Math.max(0,(b.total||0)-(b.complete||0)-(b.failed||0)))+'）')+
 row('サーモンラン履歴',fmt(j.total)+'件（詳細取得 '+fmt(j.complete)+'件）')+
 row('サーモンラン詳細の未完了',fmt((j.total||0)-(j.complete||0))+'件（失敗 '+fmt(j.failed||0)+'・未試行/不完全 '+fmt(Math.max(0,(j.total||0)-(j.complete||0)-(j.failed||0)))+'）')+
 (queryTotal?row('履歴取得クエリ',Math.max(0,queryTotal-queryFailed)+' / '+queryTotal+' 成功'):'')+
 (failedQueryLabels.length?'<small class="sync-audit-error">失敗したクエリ：'+failedQueryLabels.map(fmt).join('、')+'</small>':'')+
 (battleErrors.length?'<small class="sync-audit-error">バトル詳細エラー：'+battleErrors.map(fmt).join('、')+'</small>':'')+
 (coopErrors.length?'<small class="sync-audit-error">サーモンラン詳細エラー：'+coopErrors.map(fmt).join('、')+'</small>':'')+
 (syncAudit.error?'<small class="sync-audit-error">'+fmt(syncAudit.error)+'</small>':'')+
 '<small class="sync-audit-updated">最終確認：'+fmt(syncAudit.updatedAt||'—')+'　※端末に保存された記録を集計。同期履歴がない場合、今回取得した件数は未確認です。</small></section>';
}
function updateSyncProgress(percent,title,detail){
 syncProgress={visible:true,percent:Math.max(0,Math.min(100,Math.round(percent))),title,detail};
 const panel=$('#sync-progress');if(!panel)return;
 panel.hidden=false;panel.setAttribute('aria-label',title+' '+syncProgress.percent+'%');
 const bar=panel.querySelector('.sync-progress-fill');if(bar)bar.style.width=syncProgress.percent+'%';
 const value=panel.querySelector('[data-sync-percent]');if(value)value.textContent=syncProgress.percent+'%';
 const heading=panel.querySelector('[data-sync-title]');if(heading)heading.textContent=title;
 const caption=panel.querySelector('[data-sync-detail]');if(caption)caption.textContent=detail;
}
function hideSyncProgress(){
 syncProgress.visible=false;const panel=$('#sync-progress');if(panel)panel.hidden=true;
}
function hasValidRecordDate(item){
 return !!item?.date&&Number.isFinite(Date.parse(String(item.date)));
}
function needsBattleDetail(item){return isBattleDetailIncomplete(item);}
function needsCoopDetail(item){return isCoopDetailIncomplete(item);}
function hydrateCompleteStoredDetails(kind,rows,storedDetails){
 let changed=false;
 const mappedRows=rows.map(item=>{
  const id=String(item?.id??"");
  const payload=storedDetails?.[id]||item?.detailPayload;
  if(!payload||typeof payload!=="object")return item;
  try{
   const mapped=kind==="battle"?mapBattleDetail(item,payload):mapSalmonDetail(item,payload);
   const complete=kind==="battle"?!needsBattleDetail(mapped):!needsCoopDetail(mapped);
   if(!complete)return item;
   changed=true;
   return mapped;
  }catch{return item;}
 });
 return{rows:mappedRows,changed};
}
async function syncGameData(silent=false,mode='new'){
 if(syncBusy){if(!silent)toast('現在データを同期しています。完了するまでお待ちください。');return false;}
 syncBusy=true;const button=$('#refresh-button');if(button){button.disabled=false;button.setAttribute('aria-busy','true');}updateSyncProgress(3,'データを同期しています','SplatNet 3に接続しています');
 try{
  if(!authStatus.splatnetAuthenticated)await refreshAuthStatus();
  if(!authStatus.splatnetAuthenticated){
   if(!silent){authDialogOpen=true;render();toast(authStatus.authenticated?'SplatNet 3認証を完了してください。':'Nintendo Account連携を完了してください。');}
   return false;
  }
  const send=async body=>{
   const response=await fetch('./api/auth/sync',{method:'POST',credentials:'same-origin',cache:'no-store',headers:{Accept:'application/json','Content-Type':'application/json'},body:JSON.stringify(body)});
   const result=await response.json().catch(()=>null);
   if(!response.ok||!result?.ok)throw Error(result?.error||'sync_failed');
   return result;
  };
  // Split non-auth batch failures so one bad batch cannot block all remaining records.
  const sendDetails=async(kind,items)=>{
   const run=async(group)=>{
    try{
     const result=await send({phase:'details',kind,items:group.map(item=>({id:String(item.sourceId||item.id),recordId:String(item.id),modeId:String(item.modeId||'')}))});
     if(!Array.isArray(result.details))throw Error(kind+'_detail_response_invalid');
     return result.details;
    }catch(error){
     const code=String(error?.message||'detail_batch_failed');
     if(/token_invalid|auth|rate_limit|nintendo_session_expired/i.test(code))throw error;
     if(group.length===1){
      const safe=/^[A-Za-z0-9_.-]{1,80}$/.test(code)?code:'detail_batch_failed';
      return[{id:String(group[0]?.id||''),detailStatus:'failed',detailError:safe}];
     }
     const middle=Math.ceil(group.length/2);
     const left=await run(group.slice(0,middle));
     const right=await run(group.slice(middle));
     return[...left,...right];
    }
   };
   return run(items);
  };
  const repairMode=mode==='repair';
  const initialMode=mode==='initial';
  const previous=data;
  let knownBattleIdsBeforeSync=new Set((Array.isArray(previous.battles)?previous.battles:[]).map(item=>String(item?.id||'')));
  let knownJobIdsBeforeSync=new Set((Array.isArray(previous.jobs)?previous.jobs:[]).map(item=>String(item?.id||'')));
  if(!repairMode&&db){
   const [storedBattleRows,storedJobRows]=await Promise.all([
    readAllAccountRecords(db,ACCOUNT,'battle'),
    readAllAccountRecords(db,ACCOUNT,'salmon')
   ]);
   knownBattleIdsBeforeSync=new Set(storedBattleRows.map(item=>String(item?.id||'')));
   knownJobIdsBeforeSync=new Set(storedJobRows.map(item=>String(item?.id||'')));
  }
  let initial={data:{profile:previous.profile,friends:previous.friends,battles:[],jobs:[]},partial:{}};
  let newBattleIds=new Set(),newJobIds=new Set();
  if(!repairMode){
   updateSyncProgress(8,'新規データを同期しています','バトル・サーモンランの新しい履歴を取得しています');
   initial=await send({phase:'start'});
   if(!initial.data)throw Error('sync_data_missing');
   newBattleIds=new Set((Array.isArray(initial.data.battles)?initial.data.battles:[]).filter(item=>item?.id&&!knownBattleIdsBeforeSync.has(String(item.id))).map(item=>String(item.id)));
   newJobIds=new Set((Array.isArray(initial.data.jobs)?initial.data.jobs:[]).filter(item=>item?.id&&!knownJobIdsBeforeSync.has(String(item.id))).map(item=>String(item.id)));
   data={
    profile:initial.data.profile?.name?{...previous.profile,...initial.data.profile}:previous.profile,
    friends:Array.isArray(initial.data.friends)?initial.data.friends:previous.friends,
    battles:mergeBattleSyncRecords(previous.battles,initial.data.battles),
    jobs:mergeSalmonSyncRecords(previous.jobs,initial.data.jobs),
    battleDetails:previous.battleDetails||{},
    coopDetails:previous.coopDetails||{}
   };
   if(fullHistory.battle)fullHistory.battle=mergeBattleSyncRecords(fullHistory.battle,initial.data.battles);
   if(fullHistory.salmon)fullHistory.salmon=mergeSalmonSyncRecords(fullHistory.salmon,initial.data.jobs);
   if(!await saveAll(previous)){data=previous;return false;}
  }else{
   updateSyncProgress(8,'欠損データを修復しています','端末に保存済みの履歴を確認しています');
  }
  const failedHistoryQueries=Number(initial.partial?.failedQueries||0);
  const MAX_BATTLE_DETAILS_PER_SYNC=2000,MAX_COOP_DETAILS_PER_SYNC=2000;
  let detailFailures=0,stopBattleDetails=false,stopCoopDetails=false,battleDetailsFetched=0,coopDetailsFetched=0;
  updateSyncProgress(20,'履歴を保存しました','保存済みの詳細データを確認しています');
  const hydratedBattles=hydrateCompleteStoredDetails('battle',data.battles,data.battleDetails);
  const hydratedJobs=hydrateCompleteStoredDetails('salmon',data.jobs,data.coopDetails);
  if(hydratedBattles.changed||hydratedJobs.changed){
   const beforeHydration=data;
   data={...data,battles:hydratedBattles.rows,jobs:hydratedJobs.rows};
   if(fullHistory.battle)fullHistory.battle=hydratedBattles.rows;
   if(fullHistory.salmon)fullHistory.salmon=hydratedJobs.rows;
   if(!await saveAll(beforeHydration)){data=beforeHydration;throw Error('local_save_failed');}
  }
  updateSyncProgress(20,'履歴を保存しました',initialMode?'初回取得した新しい履歴の詳細を取得しています':'今回追加された履歴の詳細を取得しています');
  const battleQueue=[...new Map(data.battles.filter(item=>needsBattleDetail(item)&&item?.id&&(repairMode||newBattleIds.has(String(item.id)))).map(item=>[String(item.id),item])).values()].sort((a,b)=>{const left=Date.parse(a.date||''),right=Date.parse(b.date||'');return (Number.isFinite(left)?left:Infinity)-(Number.isFinite(right)?right:Infinity);});
  const queuedBattleIds=new Set(battleQueue.map(item=>String(item.id)));
  const knownBattleIds=new Set([...knownBattleIdsBeforeSync,...data.battles.map(item=>String(item.id))]);
  while(battleQueue.length&&battleDetailsFetched<MAX_BATTLE_DETAILS_PER_SYNC&&!stopBattleDetails){
   const batch=battleQueue.splice(0,Math.min(10,MAX_BATTLE_DETAILS_PER_SYNC-battleDetailsFetched));
   try{
    const details=await sendDetails('battle',batch);
    const checkedDetails=details.map(detail=>detail?.historyLinksAvailable===true?{...detail,historyLinksChecked:true,historyLinkVersion:2}:detail);
    const rawDetails={...(data.battleDetails||{})};for(const item of checkedDetails)if(item?.detailPayload)rawDetails[String(item.id)]=item.detailPayload;
    const summaryDetails=checkedDetails.map(({detailPayload,...item})=>item);
    const merged=mergeBattleSyncRecords(data.battles,summaryDetails),discovered=[];
    for(const detail of checkedDetails){
     if(detail?.historyLinksAvailable!==true)continue;
     const source=batch.find(item=>String(item.id)===String(detail?.id));
     const modeId=String(detail?.modeId||source?.modeId||'');
     for(const linkedId of [detail?.previousHistoryDetailId]){
      const rawId=String(linkedId||'');if(!rawId)continue;
      const linked=canonicalBattleRecord({id:rawId,modeId});
      const id=String(linked.id||'');
      if(!id||knownBattleIds.has(id)||queuedBattleIds.has(id))continue;
      knownBattleIds.add(id);queuedBattleIds.add(id);
      discovered.push({id,sourceId:rawId,modeId:'',date:'',detailStatus:'pending'});
     }
    }
    const before=data;
    data={...data,battles:mergeBattleSyncRecords(merged,discovered),battleDetails:rawDetails};if(fullHistory.battle)fullHistory.battle=mergeBattleSyncRecords(fullHistory.battle,data.battles);
    if(!await saveAll(before)){data=before;throw Error('local_save_failed');}
    battleQueue.push(...discovered);
    detailFailures+=details.filter(item=>item?.detailStatus!=='complete').length;
    battleDetailsFetched+=batch.length;
    updateSyncProgress(20+Math.round(48*battleDetailsFetched/MAX_BATTLE_DETAILS_PER_SYNC),'バトル詳細を取得しています','詳細 '+battleDetailsFetched+'件を確認・保存しました');
   }catch(error){
    detailFailures+=batch.length;
    updateSyncProgress(20+Math.round(48*battleDetailsFetched/MAX_BATTLE_DETAILS_PER_SYNC),'バトル詳細の取得を一部中断しました','取得済みの記録は保存し、未取得分は次回再試行します');
    stopBattleDetails=true;
   }
  }
  const battleHistoryContinuation=battleQueue.length>0;
  // Salmon Run details are processed independently; one battle failure must not skip them.
  const coopQueue=[...new Map(data.jobs.filter(item=>needsCoopDetail(item)&&item?.id&&(repairMode||newJobIds.has(String(item.id)))).map(item=>[String(item.id),item])).values()].sort((a,b)=>{const left=Date.parse(a.date||''),right=Date.parse(b.date||'');return (Number.isFinite(left)?left:Infinity)-(Number.isFinite(right)?right:Infinity);});
  const queuedCoopIds=new Set(coopQueue.map(item=>String(item.id)));
  const knownCoopIds=new Set([...knownJobIdsBeforeSync,...data.jobs.map(item=>String(item.id))]);
  while(coopQueue.length&&coopDetailsFetched<MAX_COOP_DETAILS_PER_SYNC&&!stopCoopDetails){
   const batch=coopQueue.splice(0,Math.min(10,MAX_COOP_DETAILS_PER_SYNC-coopDetailsFetched));
   try{
    const details=await sendDetails('coop',batch);
    const checkedDetails=details.map(detail=>detail?.historyLinksAvailable===true?{...detail,historyLinksChecked:true,historyLinkVersion:2}:detail);
    const rawDetails={...(data.coopDetails||{})};for(const item of checkedDetails)if(item?.detailPayload)rawDetails[String(item.id)]=item.detailPayload;
    const summaryDetails=checkedDetails.map(({detailPayload,...item})=>item);
    const merged=mergeSalmonSyncRecords(data.jobs,summaryDetails),discovered=[];
    for(const detail of checkedDetails){
     if(detail?.historyLinksAvailable!==true)continue;
     for(const linkedId of [detail?.previousHistoryDetailId]){
      const id=String(linkedId||'');if(!id||knownCoopIds.has(id)||queuedCoopIds.has(id))continue;
      knownCoopIds.add(id);queuedCoopIds.add(id);
      discovered.push({id,date:'',detailStatus:'pending'});
     }
    }
    const before=data;
    data={...data,jobs:mergeSalmonSyncRecords(merged,discovered),coopDetails:rawDetails};if(fullHistory.salmon)fullHistory.salmon=mergeSalmonSyncRecords(fullHistory.salmon,data.jobs);
    if(!await saveAll(before)){data=before;throw Error('local_save_failed');}
    coopQueue.push(...discovered);
    detailFailures+=details.filter(item=>item?.detailStatus!=='complete').length;
    coopDetailsFetched+=batch.length;
    updateSyncProgress(70+Math.round(25*coopDetailsFetched/MAX_COOP_DETAILS_PER_SYNC),'サーモンラン詳細を取得しています','バイト詳細 '+coopDetailsFetched+'件を確認・保存しました');
   }catch(error){
    detailFailures+=batch.length;
    updateSyncProgress(70+Math.round(25*coopDetailsFetched/MAX_COOP_DETAILS_PER_SYNC),'サーモンラン詳細の取得を一部中断しました','取得済みの記録は保存し、未取得分は次回再試行します');
    stopCoopDetails=true;
   }
  }
  const coopHistoryContinuation=coopQueue.length>0;
  updateSyncProgress(96,'同期データを確認しています','保存内容を確認しています');
  render();
  const pendingBattles=data.battles.filter(needsBattleDetail).length;
  const pendingJobs=data.jobs.filter(needsCoopDetail).length;
  const incomplete=pendingBattles+pendingJobs;
  const battleCounts=auditCounts(data.battles,needsBattleDetail),coopCounts=auditCounts(data.jobs,needsCoopDetail);
  const uniqueErrors=rows=>[...new Set((Array.isArray(rows)?rows:[]).map(x=>String(x?.detailError||'')).filter(Boolean))].slice(0,8);
  const battleErrors=uniqueErrors(data.battles),coopErrors=uniqueErrors(data.jobs);
  const queryStatus=initial.partial?.queryStatus||{};
  const failedQueries=Object.values(queryStatus).filter(x=>x==='rejected').length;
  const hasFailures=failedHistoryQueries>0||detailFailures>0||(!initialMode&&incomplete>0)||battleHistoryContinuation||coopHistoryContinuation||!data.profile?.name||queryStatus.home==='rejected'||queryStatus.friends==='rejected';
  syncAudit={status:hasFailures?'partial':'complete',profile:!!data.profile?.name,profileFresh:queryStatus.home==='fulfilled'&&!!initial.data.profile?.name,friends:Array.isArray(data.friends)?data.friends.length:0,friendsFresh:queryStatus.friends==='fulfilled'||initial.partial?.homeFriendFallback===true,battles:battleCounts,jobs:coopCounts,queries:queryStatus,battleErrors,coopErrors,failedQueryNames:Array.isArray(initial.partial?.failedQueryNames)?initial.partial.failedQueryNames:[],detailAttempts:{battle:battleDetailsFetched,coop:coopDetailsFetched},updatedAt:new Date().toLocaleString('ja-JP'),error:failedQueries?'履歴取得クエリ '+failedQueries+'件が失敗':(detailFailures?'詳細取得に失敗した記録があります':'')};
  try{if(db)await dbPut(ACCOUNT+':__sync_audit__',syncAudit);else localStorage.setItem(ACCOUNT+':__sync_audit__',JSON.stringify(syncAudit));}catch{}
  const previousBattleIds=new Set((Array.isArray(previous.battles)?previous.battles:[]).map(item=>String(item?.id||'')));
  const previousJobIds=new Set((Array.isArray(previous.jobs)?previous.jobs:[]).map(item=>String(item?.id||'')));
  const newlyFetchedBattles=data.battles.filter(item=>item?.id&&!previousBattleIds.has(String(item.id))).length;
  const newlyFetchedJobs=data.jobs.filter(item=>item?.id&&!previousJobIds.has(String(item.id))).length;
   battleTotalCount=Math.max(battleTotalCount,data.battles.length);
   salmonTotalCount=Math.max(salmonTotalCount,data.jobs.length);
  syncAudit.newBattles=newlyFetchedBattles;syncAudit.newJobs=newlyFetchedJobs;
  try{if(db)await dbPut(ACCOUNT+':__sync_audit__',syncAudit);else localStorage.setItem(ACCOUNT+':__sync_audit__',JSON.stringify(syncAudit));}catch{}
  renderPreservingViewport();
  const fetchedSummary=repairMode?'修復モード：欠損詳細を確認・取得':initialMode?'初回同期：新しい履歴を保存（詳細の修復は設定から実行）':'今回新規取得：バトル '+newlyFetchedBattles+'件・サーモンラン '+newlyFetchedJobs+'件';
  const savedSummary='保存合計：バトル '+data.battles.length+'件・サーモンラン '+data.jobs.length+'件';
  const finalTitle=hasFailures?'同期は一部未完了です':'同期が完了しました';
  updateSyncProgress(hasFailures?98:100,finalTitle,fetchedSummary+' ／ '+savedSummary+(initialMode?'':' ／ 詳細完了：バトル '+battleCounts.complete+'/'+battleCounts.total+'・サーモンラン '+coopCounts.complete+'/'+coopCounts.total));
  if(!silent){
   const sourceCounts=initial.partial?.battleSourceCounts||{},sourceLabels={latest:'全体',regular:'ナワバリ',bankara:'バンカラ',xmatch:'Xマッチ',event:'イベント',private:'プライベート'},sourceSummary=Object.entries(sourceLabels).filter(([key])=>sourceCounts[key]!==undefined).map(([key,label])=>label+' '+sourceCounts[key]).join(' / ');
   toast((hasFailures?'同期一部未完了：':'同期完了：')+fetchedSummary+'（'+savedSummary+'）'+(sourceSummary?'（取得元：'+sourceSummary+'）':'')+(incomplete&&!initialMode?'（詳細未取得 '+incomplete+'件）':'')+((battleHistoryContinuation||coopHistoryContinuation)?'（取得上限に達した履歴は次回同期で続きから取得）':'')+((stopBattleDetails||stopCoopDetails)?'（一部の取得に失敗。未取得分は次回同期で再試行）':'')+(failedHistoryQueries?'（履歴取得に失敗した項目 '+failedHistoryQueries+'件）':''));
   if(detailFailures||incomplete)toast('詳細を取得できなかった記録は、次回の更新時にも再取得します。');
  }
  return !hasFailures;
 }catch(error){
  syncAudit={...(syncAudit||{}),status:'failed',updatedAt:new Date().toLocaleString('ja-JP'),error:String(error?.message||'network_error')};try{if(db)await dbPut(ACCOUNT+':__sync_audit__',syncAudit);else localStorage.setItem(ACCOUNT+':__sync_audit__',JSON.stringify(syncAudit));}catch{}render();
  if(!silent)toast('データを更新できませんでした：'+fmt(error.message||'network_error'));
  return false;
 }finally{syncBusy=false;const b=$('#refresh-button');if(b){b.disabled=false;b.removeAttribute('aria-busy');}setTimeout(hideSyncProgress,1800);if(syncRequested){syncRequested=false;queueMicrotask(()=>syncGameData(false));}}
}
async function startNintendoAuth(){
 if(!authConsentChecked||authLoginBusy||!authStatus.canStart)return;
 authLoginBusy=true;render();
 try{const r=await fetch('./api/auth/start',{method:'POST',credentials:'same-origin',cache:'no-store',headers:{Accept:'application/json'}});const v=await r.json();if(!r.ok||!v.ok)throw Error(v.error||'auth_start_failed');authLoginUrl=v.authUrl;toast('NintendoログインURLを準備しました');}
 catch(e){toast('認証を開始できませんでした：'+fmt(e.message||'network_error'));}
 finally{authLoginBusy=false;await refreshAuthStatus();if(authDialogOpen)render();}
}
async function completeNintendoAuth(){
 const returnUrl=$('#auth-return-url')?.value.trim();
 if(!authConsentChecked||!returnUrl||authCompleteBusy)return;
 if(!confirm('貼り付けたURLに含まれる一時認証コードを、アプリのCloudflare Worker経由でNintendo公式のセッション交換APIへ送信します。続行しますか？'))return;
 authCompleteBusy=true;render();
 try{const r=await fetch('./api/auth/complete',{method:'POST',credentials:'same-origin',cache:'no-store',headers:{'Content-Type':'application/json',Accept:'application/json'},body:JSON.stringify({returnUrl})});const v=await r.json();if(!r.ok||!v.ok)throw Error(v.error||'auth_complete_failed');authLoginUrl=null;authConsentChecked=false;await refreshAuthStatus();toast('Nintendo Account認証が完了しました。次はCoral認証です。');}
 catch(e){toast('認証を完了できませんでした：'+fmt(e.message||'network_error'));}
 finally{authCompleteBusy=false;if(authDialogOpen)render();}
}
async function startCoralAuth(){
 if(!authConsentChecked||authCoralBusy||!authStatus.coralCanStart)return;
 if(!confirm('Nintendoのid_tokenをnxapi-znca-apiへ送信し、Coral APIのリクエストデータとレスポンスデータも同サービスで処理します。続行しますか？'))return;
 authCoralBusy=true;render();
 try{const r=await fetch('./api/auth/coral',{method:'POST',credentials:'same-origin',cache:'no-store',headers:{Accept:'application/json'}});const v=await r.json();if(!r.ok||!v.ok)throw Error(v.error||'coral_auth_failed');if(v.player?.name){const previous=data.profile||{};data.profile={...previous,name:v.player.name,icon:v.player.icon||previous.icon||'',updatedAt:new Date().toLocaleString('ja-JP')};await saveAll();}authConsentChecked=false;await refreshAuthStatus();toast('Coral認証が完了しました。次にSplatNet 3認証を行います。');}
 catch(e){toast('Coral認証に失敗しました：'+fmt(e.message||'network_error'));}
 finally{authCoralBusy=false;if(authDialogOpen)render();}
}
async function startSplatnetAuth(){
 if(!authConsentChecked||authSplatnetBusy||!authStatus.splatnetCanStart)return;
 if(!confirm('CoralトークンとCoral APIの認証用データをnxapi-znca-apiへ送信してSplatNet 3用トークンを取得します。その後、SplatNet 3へ直接接続します。続行しますか？'))return;
 authSplatnetBusy=true;render();
 try{const r=await fetch('./api/auth/splatnet',{method:'POST',credentials:'same-origin',cache:'no-store',headers:{Accept:'application/json'}});const v=await r.json();if(!r.ok||!v.ok)throw Error(v.error||'splatnet_auth_failed');authConsentChecked=false;await refreshAuthStatus();const synced=await syncGameData(true,'initial');toast(synced?'SplatNet 3認証と初回データ同期が完了しました。':'SplatNet 3認証が完了しました。更新ボタンからデータを同期できます。');}
 catch(e){toast('SplatNet 3認証に失敗しました：'+fmt(e.message||'network_error'));}
 finally{authSplatnetBusy=false;if(authDialogOpen)render();}
}
async function logoutNintendo(){
 if(!confirm('この端末のNintendo認証セッションを解除しますか？'))return;
 try{const r=await fetch('./api/auth/logout',{method:'POST',credentials:'same-origin',cache:'no-store',headers:{Accept:'application/json'}});if(!r.ok)throw Error('logout_failed');authLoginUrl=null;authConsentChecked=false;await refreshAuthStatus();toast('Nintendo認証を解除しました');}
 catch{toast('Nintendo認証を解除できませんでした');}
 if(authDialogOpen)render();
}
function deleteDialog(){return '<div class="modal-backdrop" role="presentation"><section class="confirm-modal" role="dialog" aria-modal="true" aria-labelledby="delete-title"><h2 id="delete-title">削除するデータを選択</h2><p>選択したデータだけを、この保存領域から削除します。削除したデータは元に戻せません。</p><label class="delete-option"><input type="checkbox" data-delete-all> <b>すべて</b></label><div class="delete-options"><label class="delete-option"><input type="checkbox" data-delete-key="profile"> プロフィール</label><label class="delete-option"><input type="checkbox" data-delete-key="friends"> フレンド</label><label class="delete-option"><input type="checkbox" data-delete-key="battles"> バトル履歴</label><label class="delete-option"><input type="checkbox" data-delete-key="battleDetails"> バトル詳細データ</label><label class="delete-option"><input type="checkbox" data-delete-key="jobs"> サーモンラン履歴</label><label class="delete-option"><input type="checkbox" data-delete-key="coopDetails"> サーモンラン詳細データ</label></div><div class="modal-actions"><button class="secondary-button" data-action="cancel-delete">キャンセル</button><button class="wide-button danger-button" data-action="confirm-delete">選択したデータを削除</button></div></section></div>'; }

const BACKUP_KEYS=['profile','friends','battles','battleDetails','jobs','coopDetails'];
const OBJECT_DATA_KEYS=new Set(['battleDetails','coopDetails']);
function crc32(bytes){let c=0xffffffff;for(const b of bytes){c^=b;for(let k=0;k<8;k++)c=(c>>>1)^((c&1)?0xedb88320:0);}return(c^0xffffffff)>>>0;}
function zipStore(files){const enc=new TextEncoder(),locals=[],centrals=[];let offset=0;for(const file of files){const name=enc.encode(file.name),body=enc.encode(file.content),crc=crc32(body),local=new Uint8Array(30+name.length+body.length),v=new DataView(local.buffer);v.setUint32(0,0x04034b50,true);v.setUint16(4,20,true);v.setUint16(6,0x0800,true);v.setUint16(8,0,true);v.setUint16(10,0,true);v.setUint16(12,0x21,true);v.setUint32(14,crc,true);v.setUint32(18,body.length,true);v.setUint32(22,body.length,true);v.setUint16(26,name.length,true);v.setUint16(28,0,true);local.set(name,30);local.set(body,30+name.length);locals.push(local);const central=new Uint8Array(46+name.length),d=new DataView(central.buffer);d.setUint32(0,0x02014b50,true);d.setUint16(4,20,true);d.setUint16(6,20,true);d.setUint16(8,0x0800,true);d.setUint16(10,0,true);d.setUint16(12,0,true);d.setUint16(14,0x21,true);d.setUint32(16,crc,true);d.setUint32(20,body.length,true);d.setUint32(24,body.length,true);d.setUint16(28,name.length,true);d.setUint16(30,0,true);d.setUint16(32,0,true);d.setUint16(34,0,true);d.setUint16(36,0,true);d.setUint32(38,0,true);d.setUint32(42,offset,true);central.set(name,46);centrals.push(central);offset+=local.length;}const centralSize=centrals.reduce((n,x)=>n+x.length,0),end=new Uint8Array(22),ev=new DataView(end.buffer);ev.setUint32(0,0x06054b50,true);ev.setUint16(4,0,true);ev.setUint16(6,0,true);ev.setUint16(8,files.length,true);ev.setUint16(10,files.length,true);ev.setUint32(12,centralSize,true);ev.setUint32(16,offset,true);ev.setUint16(20,0,true);const out=new Uint8Array(offset+centralSize+22);let p=0;for(const x of locals){out.set(x,p);p+=x.length;}for(const x of centrals){out.set(x,p);p+=x.length;}out.set(end,p);return out;}
async function unzipRead(file){
 if(file.size>50*1024*1024)throw Error('ZIPファイルが大きすぎます');const b=new Uint8Array(await file.arrayBuffer()),v=new DataView(b.buffer),dec=new TextDecoder();let end=-1;
 for(let i=b.length-22;i>=Math.max(0,b.length-65558);i--)if(v.getUint32(i,true)===0x06054b50){end=i;break;}if(end<0)throw Error('ZIP形式を確認できません');
 if(v.getUint16(end+4,true)!==0||v.getUint16(end+6,true)!==0)throw Error('複数ディスク形式には対応していません');
 const count=v.getUint16(end+10,true),centralSize=v.getUint32(end+12,true),centralOffset=v.getUint32(end+16,true);if(count===65535||centralSize===4294967295||centralOffset===4294967295)throw Error('ZIP64形式には対応していません');if(count>500||centralOffset+centralSize>end)throw Error('ZIP目録が不正です');
 const files=Object.create(null);let p=centralOffset,total=0;
 for(let i=0;i<count;i++){if(p+46>b.length||v.getUint32(p,true)!==0x02014b50)throw Error('ZIP目録が壊れています');
  const flags=v.getUint16(p+8,true),method=v.getUint16(p+10,true),crc=v.getUint32(p+16,true),cs=v.getUint32(p+20,true),size=v.getUint32(p+24,true),nl=v.getUint16(p+28,true),el=v.getUint16(p+30,true),cl=v.getUint16(p+32,true),disk=v.getUint16(p+34,true),off=v.getUint32(p+42,true);
  if(flags&1)throw Error('暗号化ZIPには対応していません');if(disk||cs===4294967295||size===4294967295||off===4294967295)throw Error('未対応のZIP形式です');if(p+46+nl+el+cl>b.length)throw Error('ZIP目録が不正です');
  const name=dec.decode(b.slice(p+46,p+46+nl));p+=46+nl+el+cl;if(!name||name.includes('..')||name.startsWith('/')||name.includes('\\')||name.endsWith('/')||Object.prototype.hasOwnProperty.call(files,name))throw Error('ZIP内のファイル名が不正または重複しています');
  if(size>30*1024*1024||(total+=size)>60*1024*1024)throw Error('ZIP内のデータが大きすぎます');if(off+30>b.length||v.getUint32(off,true)!==0x04034b50)throw Error('ZIPデータが壊れています');
  const lf=v.getUint16(off+6,true),lm=v.getUint16(off+8,true),start=off+30+v.getUint16(off+26,true)+v.getUint16(off+28,true);if(lf!==flags||lm!==method||start+cs>b.length)throw Error('ZIPヘッダーが一致しません');
  const packed=b.slice(start,start+cs);let raw;if(method===0)raw=packed;else if(method===8){if(typeof DecompressionStream==='undefined')throw Error('このブラウザーは圧縮ZIPの展開に未対応です');raw=new Uint8Array(await new Response(new Blob([packed]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer());}else throw Error('未対応のZIP圧縮方式です');
  if(raw.length!==size||crc32(raw)!==crc)throw Error('ZIP内のデータ検証に失敗しました');files[name]=dec.decode(raw);
 }
 if(!files['manifest.json'])throw Error('バックアップ情報が見つかりません');const m=JSON.parse(files['manifest.json']);
 if(m?.format==='InkWidget3Accounts'&&m.version===1){if(!Array.isArray(m.accounts)||!m.accounts.length||m.accounts.length>100)throw Error('保存領域一覧が不正です');const accounts=[],seen=new Set();
  for(const a of m.accounts){if(!a||typeof a.id!=='string'||!/^[a-zA-Z0-9._-]{1,100}$/.test(a.id)||seen.has(a.id)||!Array.isArray(a.datasets)||!a.datasets.length)throw Error('保存領域情報が不正です');seen.add(a.id);const data={};for(const k of a.datasets){if(!BACKUP_KEYS.includes(k)||Object.prototype.hasOwnProperty.call(data,k))throw Error('データ項目が不正です');const path='accounts/'+a.id+'/'+k+'.json';if(!Object.prototype.hasOwnProperty.call(files,path))throw Error('バックアップ内のデータが不足しています');data[k]=JSON.parse(files[path]);}accounts.push({id:a.id,label:String(a.label||'復元した保存領域').slice(0,40),data});}
  if(Object.keys(files).some(path=>path!=='manifest.json'&&!/^accounts\/[a-zA-Z0-9._-]+\/(profile|friends|battles|battleDetails|jobs|coopDetails)\.json$/.test(path)))throw Error('ZIP内に想定外のファイルがあります');return{format:'InkWidget3Accounts',version:1,accounts};}
 if(m?.format==='InkWidget3'&&m.version===1){const data={};for(const k of m.datasets||[]){if(!BACKUP_KEYS.includes(k)||!Object.prototype.hasOwnProperty.call(files,k+'.json'))throw Error('バックアップ内のデータが不足しています');data[k]=JSON.parse(files[k+'.json']);}return{format:'InkWidget3',version:1,accountId:m.accountId,data};}
 throw Error('未対応のバックアップ形式です');
}
function saveBlob(blob,name){const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1500);}
function backupDialog(){return '<div class="modal-backdrop"><section class="confirm-modal backup-modal" role="dialog" aria-modal="true" aria-labelledby="backup-title"><h2 id="backup-title">バックアップするデータ</h2><p>保存領域とデータを選択してください。1つの保存領域・1種類ならJSON、それ以外はZIP形式で保存します。</p><label class="delete-option"><input type="checkbox" data-backup-accounts-all checked> <b>すべての保存領域</b></label><div class="account-backup-options">'+accountList.map(a=>'<label class="delete-option"><input type="checkbox" data-backup-account="'+esc(a.id)+'" checked> '+esc(a.label)+'</label>').join('')+'</div><label class="delete-option"><input type="checkbox" data-backup-all checked> <b>すべてのデータ</b></label><div class="delete-options"><label class="delete-option"><input type="checkbox" data-backup-key="profile" checked> プロフィール</label><label class="delete-option"><input type="checkbox" data-backup-key="friends" checked> フレンド</label><label class="delete-option"><input type="checkbox" data-backup-key="battles" checked> バトル履歴</label><label class="delete-option"><input type="checkbox" data-backup-key="battleDetails" checked> バトル詳細データ</label><label class="delete-option"><input type="checkbox" data-backup-key="jobs" checked> サーモンラン履歴</label><label class="delete-option"><input type="checkbox" data-backup-key="coopDetails" checked> サーモンラン詳細データ</label></div><div class="modal-actions"><button class="secondary-button" data-action="cancel-backup">キャンセル</button><button class="wide-button" data-action="create-backup">バックアップ作成</button></div></section></div>';}
async function createBackup(){const ids=$$('[data-backup-account]:checked').map(x=>x.dataset.backupAccount),keys=$$('[data-backup-key]:checked').map(x=>x.dataset.backupKey);if(!ids.length||!keys.length)return toast('保存領域とデータをそれぞれ1つ以上選択してください');const stamp=new Date().toISOString(),date=stamp.slice(0,10),accounts=[];try{for(const id of ids){const d=await loadAccountData(id);accounts.push({id,label:accountList.find(x=>x.id===id)?.label||id,data:Object.fromEntries(keys.map(k=>[k,d[k]??(k==='profile'?{}:OBJECT_DATA_KEYS.has(k)?{}:[])]))});}}catch{return toast('保存データを読み込めませんでした。バックアップは作成されていません');}
 if(accounts.length===1&&keys.length===1){const a=accounts[0];saveBlob(new Blob([JSON.stringify({format:'InkWidget3',version:1,accountId:a.id,accountLabel:a.label,exportedAt:stamp,data:a.data},null,2)],{type:'application/json'}),'InkWidget3_'+keys[0]+'_'+date+'.json');}
 else{const manifest={format:'InkWidget3Accounts',version:1,exportedAt:stamp,accounts:accounts.map(a=>({id:a.id,label:a.label,datasets:keys}))},files=[{name:'manifest.json',content:JSON.stringify(manifest,null,2)}];for(const a of accounts)for(const k of keys)files.push({name:'accounts/'+a.id+'/'+k+'.json',content:JSON.stringify(a.data[k],null,2)});if(files.length>500)return toast('選択項目が多すぎます。保存領域を分けてください');saveBlob(new Blob([zipStore(files)],{type:'application/zip'}),'InkWidget3_backup_'+date+'.zip');}backupDialogOpen=false;render();toast('バックアップを作成しました');}
function recordImageMetadata(url,kind){if(!db||!url)return;dbGet('__image_meta__').then(rows=>{const list=Array.isArray(rows)?rows:[],next=[{url,kind,accessedAt:Date.now()},...list.filter(x=>x?.url!==url)].slice(0,5000);return dbPut('__image_meta__',next);}).catch(()=>{});}
function attachImageCache(){const root=$('#main-content');if(!root)return;root.querySelectorAll('img[data-image-kind]').forEach(img=>{if(img.dataset.cacheBound)return;img.dataset.cacheBound='1';img.addEventListener('load',()=>recordImageMetadata(img.currentSrc||img.src,img.dataset.imageKind||'other'),{once:true});});}
function resolveStoredDetail(kind,item){if(!item)return item;const raw=(kind==='battle'?data.battleDetails:data.coopDetails)?.[String(item.id)];if(!raw)return item;try{return kind==='battle'?mapBattleDetail(item,raw):mapSalmonDetail(item,raw);}catch(error){console.warn('[detail] stored payload could not be mapped',{kind,error:String(error?.message||'mapping_failed')});return item;}}

function profileHistoryModel(kind){
 const battle=kind==='battle',source=battle?data.battles:data.jobs,sort=battle?battleSortOrder:salmonSortOrder;
 const keys=battle?['battleType','rule','stage','weapon','result']:['type','stage','special'];
 const query=normalizeSearchText(filter.search||'').split(/\s+/).filter(Boolean),active=selectedFilterCount()>0||query.length>0;
 if(active&&!fullHistory[kind])ensureFullHistory(kind);
 if(historyLoadAllBusy[kind]&&!fullHistory[kind])return {loading:true,battle,sort,rows:[],visible:[]};
 const rows=(active?(fullHistory[kind]||source):source).filter(r=>{
  for(const key of keys){const selected=Array.isArray(filter[key])?filter[key]:[];if(selected.length){const vals=key==='weapon'?battleWeaponNames(r):key==='type'?[salmonTypeLabel(r)]:key==='special'?salmonSpecials(r):key==='stage'?[r.stage,r.stageName]:key==='result'?[battleResultCategory(r)]:[r[key]||r.ruleName];if(!vals.some(v=>selected.includes(weaponLabel(v)||String(v??''))))return false;}}
  const day=String(r.date||'').slice(0,10);if((filter.dateFrom||filter.dateTo)&&(!day||(filter.dateFrom&&day<filter.dateFrom)||(filter.dateTo&&day>filter.dateTo)))return false;
  return !query.length||query.every(q=>normalizeSearchText(JSON.stringify(r)).includes(q));
 }).sort((a,b)=>{const x=Date.parse(a.date||''),y=Date.parse(b.date||'');return ((Number.isFinite(x)?x:0)-(Number.isFinite(y)?y:0))*(sort==='oldest'?1:-1);});
 const limit=battle?battleVisibleLimit:salmonVisibleLimit,visible=rows.slice(0,limit),hasMore=fullHistory[kind]?rows.length>limit:(battle?battleHasMore:salmonHasMore);
 currentFilteredHistoryIds=rows.map(r=>String(r.id));ensureVisibleDetails(kind,visible);
 return {battle,sort,rows,visible,hasMore,count:battle?battleTotalCount:salmonTotalCount,active,query};
}
function iphoneHistoryTools(kind){
 const count=selectedFilterCount();return '<div class="iphone-history-tools"><input type="search" data-filter-search placeholder="ステージ・ルール・ブキを検索" value="'+esc(filter.search||'')+'"><button data-action="open-filter">絞り込み'+(count?' '+count:'')+'</button></div>';
}
function androidHistoryTools(kind){
 const count=selectedFilterCount();return '<div class="android-history-tools"><input type="search" data-filter-search placeholder="キーワード検索" value="'+esc(filter.search||'')+'"><button data-action="open-filter">条件指定'+(count?' '+count:'')+'</button></div>';
}
function iminkHistoryTools(kind){
 const count=selectedFilterCount();return '<div class="imink-history-tools"><input type="search" data-filter-search placeholder="Search stages, rules, weapons…" value="'+esc(filter.search||'')+'"><button data-action="open-filter"><span class="material-symbols-rounded">tune</span> FILTER '+(count?'· '+count:'')+'</button></div>';
}
function iphoneHistoryMore(kind,m){
 if(!m.visible.length)return '<p class="iphone-history-empty">'+(m.rows.length?'条件に一致する記録がありません':'保存された記録はありません')+'</p>';
 return m.hasMore?'<div class="iphone-history-more"><button data-action="load-more-'+(kind==='battle'?'battles':'salmon')+'">さらに100件読み込む</button><button data-action="load-all-'+(kind==='battle'?'battles':'salmon')+'">すべて読み込む</button></div>':'';
}
function androidHistoryMore(kind,m){
 if(!m.visible.length)return '<div class="android-history-empty">'+(m.rows.length?'条件に一致する記録がありません':'保存された記録はありません')+'</div>';
 return m.hasMore?'<div class="android-history-more"><button data-action="load-more-'+(kind==='battle'?'battles':'salmon')+'">さらに100件読み込む</button><button data-action="load-all-'+(kind==='battle'?'battles':'salmon')+'">すべて読み込む</button></div>':'';
}
function iminkHistoryMore(kind,m){
 if(!m.visible.length)return '<div class="imink-history-empty">'+(m.rows.length?'No records match your filters':'No saved records yet')+'</div>';
 return m.hasMore?'<div class="imink-history-more"><button data-action="load-more-'+(kind==='battle'?'battles':'salmon')+'">LOAD 100 MORE</button><button data-action="load-all-'+(kind==='battle'?'battles':'salmon')+'">LOAD ALL</button></div>':'';
}
function renderIphoneHistory(kind,m){
 const battle=kind==='battle';header(battle?'Results':'SalmonRun');
 if(m.loading)return '<div class="iphone-history-loading">読み込み中…</div>';
 let out='<main class="iphone-history '+(battle?'battle':'salmon')+'"><div class="iphone-history-caption"><b>'+(battle?'バトル結果':'サーモンラン')+'</b><span>'+m.rows.length+' RECORDS</span></div>'+iphoneHistoryTools(kind)+'<div class="iphone-history-sort"><span>'+(dataIsPartial?'保存済みデータ':'プレイ履歴')+'</span><button data-action="'+(battle?'toggle-battle-sort':'toggle-salmon-sort')+'">'+(m.sort==='newest'?'新しい順':'古い順')+'</button></div>';
 let day='';
 for(const r of m.visible){
  const d=String(r.date||'').slice(0,10)||'日付不明';if(d!==day){out+='<div class="iphone-history-day">'+esc(d.replaceAll('-','/'))+'</div>';day=d;}
  const win=/WIN|勝ち|成功|クリア/i.test(String(r.result||'')),lose=/LOSE|負け|失敗|敗北/i.test(String(r.result||'')),stage=esc(r.stage||r.stageName||'ステージ情報なし');
  const time=r.date&&Number.isFinite(Date.parse(r.date))?new Intl.DateTimeFormat('ja-JP',{hour:'2-digit',minute:'2-digit'}).format(new Date(r.date)):'--:--';
  if(battle){const w=battleWeaponInfo(r),mode=[r.battleType||r.mode,r.rule||r.ruleName].filter(Boolean).join(' / '),score=/ナワバリ|TURF/i.test(mode)?[r.myPercent,r.opponentPercent].map(v=>v==null?'—':Number(v).toFixed(1)+'%').join(' - '):r.tricolor&&Array.isArray(r.teamPaint)?r.teamPaint.join(' - '):'';out+='<button class="iphone-result-row" data-open="battle" data-id="'+esc(r.id)+'"><b class="iphone-result-mark '+(win?'win':lose?'lose':'')+'">'+(win?'WIN!':lose?'LOSE':'—')+'</b><span class="iphone-result-copy"><strong>'+stage+'</strong><small>'+esc(mode||'バトル')+' · '+time+'</small>'+(score?'<em>'+esc(score)+'</em>':'')+'</span><span class="iphone-result-weapon">'+(w?.image?'<img src="'+esc(w.image)+'" alt="">':'')+'</span></button>';}
  else{const own=salmonOwnPlayer(r),danger=salmonDangerPercent(r.danger??r.dangerRate??r.hazardLevel);out+='<button class="iphone-salmon-row" data-open="salmon" data-id="'+esc(r.id)+'"><b class="iphone-salmon-mark '+(win?'clear':lose?'fail':'')+'">'+(win?'CLEAR':lose?'FAIL':'—')+'</b><span><strong>'+stage+'</strong><small>'+esc(salmonTypeLabel(r))+' · '+time+(danger!==null?' · '+danger+'%':'')+'</small></span><span class="iphone-salmon-eggs"><b>'+fmt(own?.gold??own?.goldEggs??'—')+'</b><small>金イクラ</small></span></button>';}
 }
 out+=iphoneHistoryMore(kind,m);if(filterPanelOpen)out+=filterBar(kind).slice(filterBar(kind).indexOf('<div class="filter-sheet-backdrop"'));return out+'</main>';
}
function renderAndroidHistory(kind,m){
 const battle=kind==='battle';header(battle?'リザルト':'バイト');
 if(m.loading)return '<div class="android-history-loading">読み込み中…</div>';
 let out='<main class="android-history '+(battle?'battle':'salmon')+'"><div class="android-history-toolbar"><b>'+(battle?'リザルト':'サーモンラン')+'</b><span>'+m.rows.length+'件</span></div>'+androidHistoryTools(kind)+'<div class="android-history-sort"><span>並び順</span><button data-action="'+(battle?'toggle-battle-sort':'toggle-salmon-sort')+'">'+(m.sort==='newest'?'新しい順':'古い順')+' ↕</button></div>';
 for(const r of m.visible){
  const win=/WIN|勝ち|成功|クリア/i.test(String(r.result||'')),lose=/LOSE|負け|失敗|敗北/i.test(String(r.result||'')),stage=esc(r.stage||r.stageName||'ステージ情報なし'),date=r.date&&Number.isFinite(Date.parse(r.date))?new Intl.DateTimeFormat('ja-JP',{month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit'}).format(new Date(r.date)):'';
  if(battle){const turf=/ナワバリ|TURF/i.test(String(r.rule||r.ruleName||'')),left=turf?Number(r.myPercent):Number(r.myCount),right=turf?Number(r.opponentPercent):Number(r.opponentCount),valid=Number.isFinite(left)&&Number.isFinite(right),total=valid?Math.max(1,left+right):1,weapon=battleWeaponInfo(r);out+='<button class="android-result-row" data-open="battle" data-id="'+esc(r.id)+'"><b class="android-result-word '+(win?'win':lose?'lose':'')+'">'+(win?'WIN':lose?'LOSE':'—')+'</b><span class="android-result-info"><strong>'+stage+'</strong><small>'+esc(r.battleType||r.mode||'バトル')+'　'+date+'</small><span class="android-result-meter"><i style="width:'+(valid?left/total*100:50)+'%"></i><i style="width:'+(valid?right/total*100:50)+'%"></i></span></span><span class="android-result-weapon">'+(weapon?.image?'<img src="'+esc(weapon.image)+'" alt="">':'')+'</span></button>';}
  else{const own=salmonOwnPlayer(r),danger=salmonDangerPercent(r.danger??r.dangerRate??r.hazardLevel);out+='<button class="android-salmon-row" data-open="salmon" data-id="'+esc(r.id)+'"><b class="android-salmon-word '+(win?'win':lose?'lose':'')+'">'+(win?'CLEAR':lose?'FAIL':'—')+'</b><span><strong>'+stage+'</strong><small>'+esc(salmonTypeLabel(r))+' · '+date+(danger!==null?' · '+danger+'%':'')+'</small></span><b class="android-salmon-eggs">'+fmt(own?.gold??own?.goldEggs??'—')+'<small>金イクラ</small></b></button>';}
 }
 out+=profileHistoryMore(kind,m);if(filterPanelOpen)out+=filterBar(kind).slice(filterBar(kind).indexOf('<div class="filter-sheet-backdrop"'));return out+'</main>';
}
function renderIminkHistory(kind,m){
 const battle=kind==='battle';header(battle?'Battle':'Salmon Run');
 if(m.loading)return '<div class="imink-history-loading">Loading records…</div>';
 let out='<main class="imink-history '+(battle?'battle':'salmon')+'"><div class="imink-history-title"><div><small>INK DATA / ARCHIVE</small><h2>'+(battle?'すべての戦績':'サーモンラン')+'</h2></div><strong>'+m.rows.length+'</strong></div>'+iminkHistoryTools(kind)+'<div class="imink-history-controls"><span>'+(m.sort==='newest'?'NEWEST FIRST':'OLDEST FIRST')+'</span><button data-action="'+(battle?'toggle-battle-sort':'toggle-salmon-sort')+'">SORT ↕</button></div><div class="imink-history-feed">';
 for(const r of m.visible){
  const win=/WIN|勝ち|成功|クリア/i.test(String(r.result||'')),lose=/LOSE|負け|失敗|敗北/i.test(String(r.result||'')),stage=esc(r.stage||r.stageName||'ステージ情報なし'),date=r.date&&Number.isFinite(Date.parse(r.date))?new Intl.DateTimeFormat('ja-JP',{month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit'}).format(new Date(r.date)):'';
  if(battle){const w=battleWeaponInfo(r),mode=[r.battleType||r.mode,r.rule||r.ruleName].filter(Boolean).join(' / ');out+='<button class="imink-feed-battle" data-open="battle" data-id="'+esc(r.id)+'"><span class="imink-feed-state '+(win?'win':lose?'lose':'')+'">'+(win?'WIN!':lose?'LOSE':'—')+'</span><span class="imink-feed-data"><b>'+stage+'</b><small>'+esc(mode||'BATTLE')+' · '+date+'</small></span><span class="imink-feed-weapon">'+(w?.image?'<img src="'+esc(w.image)+'" alt="">':'')+'</span><span class="material-symbols-rounded">chevron_right</span></button>';}
  else{const own=salmonOwnPlayer(r),danger=salmonDangerPercent(r.danger??r.dangerRate??r.hazardLevel);out+='<button class="imink-feed-salmon" data-open="salmon" data-id="'+esc(r.id)+'"><span class="imink-feed-state '+(win?'win':lose?'lose':'')+'">'+(win?'CLEAR':lose?'FAIL':'—')+'</span><span class="imink-feed-data"><b>'+stage+'</b><small>'+esc(salmonTypeLabel(r))+' · '+date+'</small></span><span class="imink-feed-eggs">'+fmt(own?.gold??own?.goldEggs??'—')+' <small>GOLD</small></span><span class="material-symbols-rounded">chevron_right</span></button>';}
 }
 out+='</div>'+profileHistoryMore(kind,m);if(filterPanelOpen)out+=filterBar(kind).slice(filterBar(kind).indexOf('<div class="filter-sheet-backdrop"'));return out+'</main>';
}
function profileHistoryPage(kind){
 const model=profileHistoryModel(kind);
 if(uiDesign==='inkwidget2-iphone')return renderIphoneHistory(kind,model);
 if(uiDesign==='inkwidget2-android')return renderAndroidHistory(kind,model);
 return renderIminkHistory(kind,model);
}
function renderIminkBattleDetail(r){
 const players=Array.isArray(r.players)?r.players:[],result=String(r.result||''),win=/WIN|勝ち|勝利/i.test(result),lose=/LOSE|負け|敗北/i.test(result),draw=/DRAW|ドロー|引き分け/i.test(result);
 const modeLabel=[r.battleType||r.mode||'バトル',r.rule||r.ruleName].filter(Boolean).join(' / ');
 const date=formatBattleDate(r.date),stage=r.stage||r.stageName||'ステージ情報なし',stageImage=imageURL(r.stageImage||r.stageImageUrl);
 const turf=/ナワバリ|TURF/i.test(modeLabel),hasPercent=r.myPercent!==undefined&&r.opponentPercent!==undefined,hasCount=r.myCount!==undefined&&r.opponentCount!==undefined;
 const left=turf&&hasPercent?Number(r.myPercent):hasCount?Number(r.myCount):null,right=turf&&hasPercent?Number(r.opponentPercent):hasCount?Number(r.opponentCount):null;
 const score=left!==null&&right!==null?'<div class="profile-detail-score"><div><b>'+esc(left.toFixed(turf?1:0)+(turf?'%':''))+'</b><small>自分のチーム</small></div><span>—</span><div><b>'+esc(right.toFixed(turf?1:0)+(turf?'%':''))+'</b><small>相手チーム</small></div></div>':'';
 const teamOf=(p,i)=>{if(Number.isInteger(Number(p.teamIndex)))return Number(p.teamIndex);const t=String(p.team??p.teamType??p.side??'').toLowerCase();if(/opponent|enemy|rival|相手/.test(t)||p.isOpponent)return 1;if(/my|self|own|自分/.test(t)||p.isMyTeam)return 0;return i<4?0:1;};
 const teamCount=Math.max(r.tricolor?3:2,...players.map((p,i)=>teamOf(p,i)+1));
 const teams=Array.from({length:teamCount},(_,team)=>players.map((p,i)=>({p,i})).filter(x=>teamOf(x.p,x.i)===team));
 const teamNames=['自分のチーム','相手のチーム','第3チーム'];
 const roster=teams.map((team,ti)=>'<section class="profile-detail-team"><h3>'+teamNames[ti]+'</h3>'+team.map(({p,i})=>{
  const weapon=p.weapon||p.mainWeapon||p.weaponName,special=p.specialWeapon||p.weapon?.specialWeapon||p.special_weapon;
  const weaponSrc=imageURL(weapon?.image||weapon?.imageUrl||weapon?.image_url||p.weaponImage),specialSrc=imageURL(special?.image||special?.imageUrl||special?.image_url);
  const self=p.isSelf===true||p.isMe===true||p.isMyself===true||String(p.name||p.playerName||'')===String(data.profile?.name||'');
  const stats=[['K',p.kill??p.kills],['A',p.assist??p.assists],['D',p.death??p.deaths],['SP',p.specials??p.specialCount??p.specialsUsed]].filter(x=>x[1]!==null&&x[1]!==undefined);
  return '<button class="profile-detail-player '+(self?'is-self':'')+'" data-player="'+i+'"><span class="profile-detail-player-weapon">'+(weaponSrc?'<img src="'+esc(weaponSrc)+'" alt="">':'')+'</span><span class="profile-detail-player-name"><b>'+fmt(p.name||p.playerName||p.nickname||'プレイヤー')+'</b><small>'+esc(weaponLabel(weapon)||'ブキ情報なし')+'</small></span><span class="profile-detail-player-stats">'+stats.map(x=>'<b>'+x[0]+' '+fmt(x[1])+'</b>').join('')+'</span>'+(specialSrc?'<img class="profile-detail-special" src="'+esc(specialSrc)+'" alt="">':'')+'</button>';
 }).join('')+'</section>').join('');
 const awards=Array.isArray(r.awards)?r.awards:Array.isArray(r.myAwards)?r.myAwards:[];
 const power=r.powerStats||{},powerRows=[['Xパワー',power.xMatch??r.xMatch?.lastXPower],['バンカラパワー',power.bankara??r.bankaraPower],['フェスパワー',power.fest??r.festMatch?.myFestPower]].filter(x=>x[1]!==null&&x[1]!==undefined);
 const ordered=Array.isArray(detail.navigationIds)?detail.navigationIds.map(String):[],idx=ordered.indexOf(String(r.id));
 return '<div class="profile-detail profile-battle-detail"><div class="profile-detail-toolbar"><button data-action="back">‹ 戻る</button><b>'+esc(date)+'</b><span><button data-action="prev" '+(idx===ordered.length-1?'disabled':'')+'>‹</button><button data-action="next" '+(idx===0?'disabled':'')+'>›</button></span></div><section class="profile-detail-hero"><div class="profile-detail-hero-top"><b class="'+(win?'win':lose?'lose':'')+'">'+(win?'WIN!':lose?'LOSE...':draw?'DRAW':fmt(result))+'</b><span>'+esc(modeLabel)+'</span></div><div class="profile-detail-stage" '+(stageImage?'style="background-image:url(&quot;'+esc(stageImage)+'&quot;)"':'')+'><b>'+esc(stage)+'</b></div>'+score+'</section><div class="profile-detail-roster">'+(roster||'<div class="profile-empty">プレイヤー情報がありません</div>')+'</div>'+(awards.length?'<section class="profile-detail-extra"><h3>表彰</h3>'+awards.map(x=>'<span>'+esc(typeof x==='string'?x:x.name||x.title||'')+'</span>').join('')+'</section>':'')+(powerRows.length||r.duration!==undefined?'<section class="profile-detail-extra"><h3>試合データ</h3>'+powerRows.map(x=>'<span>'+x[0]+'：'+fmt(formatBattlePower(x[1]))+'</span>').join('')+'<span>試合時間：'+fmt(formatBattleDuration(r.duration))+'</span></section>':'')+'</div>';
}
function renderIminkSalmonDetail(r){
 const type=String(r.type||r.jobType||r.mode||r.rule||''),modeLabel=/ビッグラン|BIG[_ -]?RUN/i.test(type)?'ビッグラン':/バチコン|TEAM[_ -]?CONTEST|バイトチームコンテスト/i.test(type)?'バイトチームコンテスト':/プライベート|PRIVATE/i.test(type)?'プライベートバイト':'バイト';
 const stage=r.stageName||r.stage||'ステージ情報なし',stageImage=imageURL(r.stageImage||r.stageImageUrl||r.stageThumbnail),hazard=salmonDangerPercent(r.danger??r.dangerRate??r.hazardLevel),success=/成功|クリア|clear|success/i.test(String(r.result||'')),waves=Array.isArray(r.waves)?r.waves.slice(0,/ビッグラン|BIG[_ -]?RUN|バチコン|TEAM[_ -]?CONTEST|バイトチームコンテスト/i.test(type)?5:4):[];
 const own=salmonOwnPlayer(r),gold=own?.gold??own?.goldEggs??own?.goldenEggs??r.gold??r.goldEggs,red=own?.red??own?.redEggs??own?.powerEggs??r.red??r.redEggs;
 const players=listSalmonPlayers(r);
 const waveHtml=waves.map((w,i)=>{const quota=w.quota??w.deliverNorm??w.targetCount??'—',delivered=w.delivered??w.goldenEggs??w.teamDeliverCount??'—',water=w.waterLevel||w.water||'';return '<section class="profile-detail-wave"><div><b>WAVE '+(i+1)+'</b><span>'+esc(water)+'</span></div><strong>'+fmt(delivered)+' <small>/ '+fmt(quota)+'</small></strong><div class="profile-detail-wave-track"><i style="width:'+(Number.isFinite(Number(quota))&&Number(quota)>0?Math.min(100,Number(delivered)/Number(quota)*100):0)+'%"></i></div></section>';}).join('');
 const boss=Array.isArray(r.bossStats)?r.bossStats:[];
 const bossHtml=boss.length?'<section class="profile-detail-extra"><h3>オオモノシャケ</h3>'+boss.map(b=>'<span>'+fmt(b.name)+'：'+fmt(b.teamDefeatCount)+' <small>('+fmt(b.defeatCount)+')</small></span>').join('')+'</section>':'';
 const navigationIds=Array.isArray(detail.navigationIds)?detail.navigationIds.map(String):[],idx=navigationIds.indexOf(String(r.id));
 return '<div class="profile-detail profile-salmon-detail"><div class="profile-detail-toolbar"><button data-action="back">‹ 戻る</button><b>'+esc(r.date?formatBattleDate(r.date):'バイト詳細')+'</b><span><button data-action="salmon-prev" '+(idx===navigationIds.length-1?'disabled':'')+'>‹</button><button data-action="salmon-next" '+(idx===0?'disabled':'')+'>›</button></span></div><section class="profile-detail-hero salmon"><div class="profile-detail-hero-top"><b class="'+(success?'win':'lose')+'">'+(success?'CLEAR!!':'FAILURE')+'</b><span>'+esc(modeLabel)+'</span></div><div class="profile-detail-stage" '+(stageImage?'style="background-image:url('+JSON.stringify(stageImage)+')"':'')+'><b>'+esc(stage)+'</b></div>'+(hazard!==null?'<div class="profile-detail-danger"><span>危険度</span><b>'+hazard+'%</b><i><em style="width:'+Math.min(100,hazard/333*100)+'%"></em></i></div>':'')+'<div class="profile-detail-egg-metrics"><span>金イクラ <b>'+fmt(gold)+'</b></span><span>赤イクラ <b>'+fmt(red)+'</b></span></div></section><h3 class="profile-detail-section-title">WAVE情報</h3><div class="profile-detail-waves">'+(waveHtml||'<div class="profile-empty">WAVE情報がありません</div>')+'</div><h3 class="profile-detail-section-title">プレイヤー情報</h3><section class="profile-detail-team">'+(players.map((p,i)=>'<button class="profile-detail-player" data-job-wave-player="-1:'+i+'"><span class="profile-detail-player-weapon"></span><span class="profile-detail-player-name"><b>'+fmt(p.name||p.playerName||p.nickname)+'</b><small>オオモノ '+fmt(p.defeatEnemyCount??p.enemyDefeats??'—')+'</small></span><span class="profile-detail-player-stats"><b>金 '+fmt(p.gold??p.goldEggs??'—')+'</b><b>赤 '+fmt(p.red??p.redEggs??'—')+'</b><b>救 '+fmt(p.rescue??p.revives??'—')+'</b><b>死 '+fmt(p.death??p.deaths??'—')+'</b></span></button>').join('')||'<div class="profile-empty">プレイヤー情報がありません</div>')+'</section>'+bossHtml+'</div>';
}
function alternateStageImage(r){return imageURL(r.stageImage||r.stageImageUrl||r.stageThumbnail||r.stage?.image);}
function alternatePlayers(r){return Array.isArray(r.players)?r.players:[];}
function renderIphoneBattleDetail(r){
 const players=alternatePlayers(r),result=String(r.result||''),win=/WIN|勝ち|勝利/i.test(result),lose=/LOSE|負け|敗北/i.test(result);
 const stage=esc(r.stage||r.stageName||'ステージ情報なし'),image=alternateStageImage(r),mode=[r.battleType||r.mode,r.rule||r.ruleName].filter(Boolean).join(' / '),power=r.powerStats||{};
 const powerRows=[['自分のリーグパワー',power.myLeague??r.myLeaguePower],['最高リーグパワー',power.maxLeague??r.maxLeaguePower],['味方の推定平均リーグパワー',power.allyAverage??r.allyAveragePower],['相手の推定平均リーグパワー',power.opponentAverage??r.opponentAveragePower]].filter(x=>x[1]!==undefined&&x[1]!==null);
 const playersHtml=players.map((p,i)=>{const w=p.weapon||p.mainWeapon,src=imageURL(w?.image||w?.imageUrl||p.weaponImage),stats=[['K',p.kill??p.kills],['A',p.assist??p.assists],['D',p.death??p.deaths],['SP',p.specials??p.specialCount]].filter(x=>x[1]!==undefined&&x[1]!==null);return '<div class="iphone-detail-player"><b class="iphone-detail-x">'+(p.rank||p.rankName||'X')+'</b><span class="iphone-detail-weapon">'+(src?'<img src="'+esc(src)+'" alt="">':'')+'</span><span class="iphone-detail-name"><b>'+fmt(p.name||p.playerName||'プレイヤー')+'</b><small>'+fmt(p.paint??p.point??p.points??'')+' p</small></span><span class="iphone-detail-stats">'+stats.map(x=>x[0]+' '+fmt(x[1])).join('　')+'</span><b class="iphone-detail-special">'+fmt(p.specialCount??p.specials??'')+'</b></div>';}).join('');
 const date=r.date?formatBattleDate(r.date):'';
 const stageBg=image?'<img src="'+esc(image)+'" alt="">':'';
 const resultText=win?'WIN!':lose?'LOSE...':fmt(result);
 return '<main class="iphone-battle-detail"><div class="iphone-detail-nav"><button data-action="back">‹</button><b>'+esc(mode||'バトル')+'</b></div><div class="iphone-detail-meta">No.'+esc(r.id||'')+'　'+esc(date)+'</div><section class="iphone-detail-result"><div class="iphone-detail-result-top"><b class="'+(win?'win':lose?'lose':'')+'">'+resultText+'</b><span>'+esc(mode)+'</span></div><div class="iphone-detail-stage">'+stageBg+'<b>'+stage+'</b></div><div class="iphone-detail-result-ribbon">'+esc(r.resultLabel||resultText)+'</div><div class="iphone-detail-power">'+(powerRows.map(x=>'<div><span>'+x[0]+'</span><b>'+fmt(formatBattlePower(x[1]))+' power</b></div>').join('')||'<div><span>'+esc(mode||'試合結果')+'</span><b>'+fmt(r.myCount??r.myPercent??'')+'</b></div>')+'</div></section><div class="iphone-detail-roster">'+playersHtml+'</div></main>';
}
function renderAndroidBattleDetail(r){
 const players=alternatePlayers(r),result=String(r.result||''),win=/WIN|勝ち|勝利/i.test(result),stage=esc(r.stage||r.stageName||'ステージ情報なし'),image=alternateStageImage(r),mode=r.battleType||r.mode||'レギュラーマッチ',rule=r.rule||r.ruleName||'ナワバリバトル';
 const turf=/ナワバリ|TURF/i.test(String(rule)),left=turf?r.myPercent:r.myCount,right=turf?r.opponentPercent:r.opponentCount;
 const playerRows=players.map((p,i)=>{const w=p.weapon||p.mainWeapon,src=imageURL(w?.image||w?.imageUrl||p.weaponImage),sp=imageURL(p.specialWeapon?.image||p.specialWeapon?.imageUrl||p.specialImage);return '<div class="android-detail-player"><b class="android-detail-level">'+fmt(p.level||p.rank||'')+'</b><span class="android-detail-weapon">'+(src?'<img src="'+esc(src)+'" alt="">':'')+'</span><span class="android-detail-player-name"><b>'+fmt(p.name||p.playerName||'プレイヤー')+'</b><small>'+fmt(p.paint??p.point??p.points??'')+' p</small></span><span class="android-detail-player-numbers"><b>'+fmt(p.kill??p.kills??0)+' k</b><b>'+fmt(p.death??p.deaths??0)+' d</b><b>'+fmt(p.kd??p.killDeathRatio??'')+' k/d</b></span><span class="android-detail-special">'+(sp?'<img src="'+esc(sp)+'" alt="">':'')+fmt(p.specialCount??p.specials??'')+'</span></div>';}).join('');
 return '<main class="android-battle-detail"><div class="android-detail-titlebar"><button data-action="back">‹ リザルト</button><b>詳細</b></div><section class="android-detail-hero"><div class="android-detail-mode"><b>'+esc(mode)+'</b><strong>'+esc(rule)+'</strong></div>'+(image?'<img class="android-detail-stage-image" src="'+esc(image)+'" alt="">':'<div class="android-detail-no-image"></div>')+'<div class="android-detail-score"><b>'+fmt(left??'—')+(turf?' %':'')+'</b><strong>'+(win?'WIN!':esc(result))+'</strong><b>'+fmt(right??'—')+(turf?' %':'')+'</b></div></section><div class="android-detail-player-heading">プレイヤー</div><section class="android-detail-roster">'+playerRows+'</section></main>';
}
function renderIminkBattleDetail(r){
 const players=alternatePlayers(r),image=alternateStageImage(r),stage=esc(r.stage||r.stageName||'Unknown stage'),win=/WIN|勝ち|勝利/i.test(String(r.result||'')),lose=/LOSE|負け|敗北/i.test(String(r.result||'')),mode=[r.battleType||r.mode,r.rule||r.ruleName].filter(Boolean).join(' / ');
 const rows=players.map(p=>{const w=p.weapon||p.mainWeapon,src=imageURL(w?.image||w?.imageUrl||p.weaponImage);return '<div class="imink-detail-player"><span class="imink-detail-avatar">'+(src?'<img src="'+esc(src)+'" alt="">':'')+'</span><b>'+fmt(p.name||p.playerName||'Player')+'</b><span>'+fmt(p.kill??p.kills??'—')+' K</span><span>'+fmt(p.death??p.deaths??'—')+' D</span><span>'+fmt(p.specials??p.specialCount??'—')+' SP</span></div>';}).join('');
 return '<main class="imink-battle-detail"><div class="imink-detail-heading"><button data-action="back">‹ BATTLE</button><small>'+esc(r.date?formatBattleDate(r.date):'')+'</small></div><section class="imink-detail-cover">'+(image?'<img src="'+esc(image)+'" alt="">':'')+'<div><b class="'+(win?'win':lose?'lose':'')+'">'+(win?'WIN!':lose?'LOSE':'BATTLE')+'</b><span>'+stage+'</span><small>'+esc(mode)+'</small></div></section><div class="imink-detail-result-grid"><div><small>MY TEAM</small><b>'+fmt(r.myPercent??r.myCount??'—')+'</b></div><div><small>OPPONENT</small><b>'+fmt(r.opponentPercent??r.opponentCount??'—')+'</b></div></div><div class="imink-detail-roster">'+rows+'</div></main>';
}
function renderIphoneSalmonDetail(r){
 const waves=Array.isArray(r.waves)?r.waves.slice(0,5):[],image=alternateStageImage(r),own=salmonOwnPlayer(r),danger=salmonDangerPercent(r.danger??r.dangerRate??r.hazardLevel),players=alternatePlayers(r);
 const waveCards=waves.map((w,i)=>'<section class="iphone-salmon-wave"><b>Wave '+(i+1)+'</b><strong>'+fmt(w.delivered??w.goldenEggs??w.teamDeliverCount??'—')+'<small> / '+fmt(w.quota??w.deliverNorm??'—')+'</small></strong><span>'+esc(w.waterLevel||w.water||'')+'</span></section>').join('');
 const people=players.map(p=>'<div class="iphone-detail-player"><b class="iphone-detail-x">×</b><span class="iphone-detail-weapon"></span><span class="iphone-detail-name"><b>'+fmt(p.name||p.playerName||'プレイヤー')+'</b><small>オオモノ '+fmt(p.defeatEnemyCount??p.enemyDefeats??'—')+'</small></span><span class="iphone-detail-stats">金 '+fmt(p.gold??p.goldEggs??'—')+'　赤 '+fmt(p.red??p.redEggs??'—')+'</span></div>').join('');
 return '<main class="iphone-salmon-detail"><div class="iphone-detail-nav"><button data-action="back">‹</button><b>サーモンラン　たつじん '+fmt(r.gradePoint??r.grade??'')+'</b></div><section class="iphone-salmon-hero"><div class="iphone-salmon-cover">'+(image?'<img src="'+esc(image)+'" alt="">':'')+'<b>'+esc(r.stageName||r.stage||'ステージ')+'</b></div><div class="iphone-salmon-clear">'+(/成功|クリア|clear|success/i.test(String(r.result||''))?'Clear!':'Result')+' <b>'+fmt(danger??'—')+'%</b></div><div class="iphone-salmon-wave-grid">'+waveCards+'</div><div class="iphone-salmon-egg-total"><span>金イクラ <b>'+fmt(own?.gold??own?.goldEggs??r.gold??'—')+'</b></span><span>赤イクラ <b>'+fmt(own?.red??own?.redEggs??r.red??'—')+'</b></span></div></section><div class="iphone-detail-roster">'+people+'</div></main>';
}
function renderAndroidSalmonDetail(r){
 const image=alternateStageImage(r),waves=Array.isArray(r.waves)?r.waves.slice(0,5):[],players=alternatePlayers(r),danger=salmonDangerPercent(r.danger??r.dangerRate??r.hazardLevel);
 return '<main class="android-salmon-detail"><div class="android-detail-titlebar"><button data-action="back">‹ リザルト</button><b>バイト詳細</b></div><div class="android-salmon-banner">'+(image?'<img src="'+esc(image)+'" alt="">':'')+'<b>'+esc(r.stageName||r.stage||'ステージ')+'</b><span>'+fmt(danger??'—')+'% DANGER</span></div><div class="android-salmon-wave-list">'+waves.map((w,i)=>'<div><b>WAVE '+(i+1)+'</b><strong>'+fmt(w.delivered??w.goldenEggs??'—')+' / '+fmt(w.quota??w.deliverNorm??'—')+'</strong><i><em style="width:'+(Number(w.quota)?Math.min(100,Number(w.delivered??w.goldenEggs??0)/Number(w.quota)*100):0)+'%"></em></i></div>').join('')+'</div><h3 class="android-detail-player-heading">プレイヤー</h3><section class="android-detail-roster">'+players.map(p=>'<div class="android-detail-player"><b class="android-detail-level">•</b><span class="android-detail-weapon"></span><span class="android-detail-player-name"><b>'+fmt(p.name||p.playerName||'プレイヤー')+'</b><small>オオモノ '+fmt(p.defeatEnemyCount??p.enemyDefeats??'—')+'</small></span><span class="android-detail-player-numbers"><b>金 '+fmt(p.gold??p.goldEggs??'—')+'</b><b>赤 '+fmt(p.red??p.redEggs??'—')+'</b></span></div>').join('')+'</section></main>';
}
function renderIminkSalmonDetail(r){
 const image=alternateStageImage(r),waves=Array.isArray(r.waves)?r.waves.slice(0,5):[],danger=salmonDangerPercent(r.danger??r.dangerRate??r.hazardLevel);
 return '<main class="imink-salmon-detail"><div class="imink-detail-heading"><button data-action="back">‹ SALMON RUN</button><small>'+esc(r.date?formatBattleDate(r.date):'')+'</small></div><section class="imink-salmon-cover">'+(image?'<img src="'+esc(image)+'" alt="">':'')+'<div><small>CO-OP RESULT</small><b>'+esc(r.stageName||r.stage||'Salmon Run')+'</b><strong>'+fmt(danger??'—')+'% DANGER</strong></div></section><div class="imink-salmon-wave-grid">'+waves.map((w,i)=>'<article><small>WAVE '+(i+1)+'</small><b>'+fmt(w.delivered??w.goldenEggs??'—')+' <i>/ '+fmt(w.quota??w.deliverNorm??'—')+'</i></b></article>').join('')+'</div><div class="imink-salmon-players">'+alternatePlayers(r).map(p=>'<div><b>'+fmt(p.name||p.playerName||'Player')+'</b><span>GOLD '+fmt(p.gold??p.goldEggs??'—')+'</span><span>RESCUE '+fmt(p.rescue??p.revives??'—')+'</span></div>').join('')+'</div></main>';
}
function renderAlternateDetail(kind,r){
 if(uiDesign==='inkwidget2-iphone')return kind==='battle'?renderIphoneBattleDetail(r):renderIphoneSalmonDetail(r);
 if(uiDesign==='inkwidget2-android')return kind==='battle'?renderAndroidBattleDetail(r):renderAndroidSalmonDetail(r);
 return kind==='battle'?renderIminkBattleDetail(r):renderIminkSalmonDetail(r);
}
function profileStatsModel(){
 const battle=analysisMode==='battle',rows=battle?(analysisHistory.battle||data.battles||[]):(analysisHistory.salmon||data.jobs||[]);
 const wins=rows.filter(r=>battle?/WIN|勝ち|勝利/i.test(String(r.result||'')):/成功|クリア|clear|success/i.test(String(r.result||''))).length;
 const losses=rows.filter(r=>battle?/LOSE|負け|敗北/i.test(String(r.result||'')):/失敗|failed|failure/i.test(String(r.result||''))).length;
 const draws=battle?rows.filter(r=>/DRAW|ドロー|引き分け/i.test(String(r.result||''))).length:0,total=wins+losses,rate=total?wins/total*100:0;
 const battles=analysisHistory.battle||data.battles||[],jobs=analysisHistory.salmon||data.jobs||[],history=[...battles,...jobs],heat=buildActivityHeatmap(history);\n const ownName=String(data.profile?.name||data.profile?.nickname||'').trim(),ownRows=battles.flatMap(r=>(Array.isArray(r.players)?r.players:[]).filter(p=>p.isSelf||p.isMe||p.isMyself||(ownName&&String(p.name||p.playerName||'').trim()===ownName))),kills=ownRows.reduce((n,p)=>n+Number(p.kill??p.kills??0),0),deaths=ownRows.reduce((n,p)=>n+Number(p.death??p.deaths??0),0),kd=deaths?(kills/deaths).toFixed(2):kills?kills.toFixed(2):'—',profileAvatar=avatar(data.profile?.name||'プレイヤー',false,data.profile?.image||data.profile?.imageUrl||data.profile?.icon);
 const groups=new Map();rows.forEach(r=>{const label=String(battle?(r.battleType||r.mode||'その他'):salmonTypeLabel(r)||'その他');if(!groups.has(label))groups.set(label,[]);groups.get(label).push(r);});
 const breakdown=[...groups.entries()].map(([name,list])=>{const w=list.filter(r=>battle?/WIN|勝ち|勝利/i.test(String(r.result||'')):/成功|クリア|clear|success/i.test(String(r.result||''))).length,l=list.filter(r=>battle?/LOSE|負け|敗北/i.test(String(r.result||'')):/失敗|failed|failure/i.test(String(r.result||''))).length;return{name,count:list.length,rate:w+l?w/(w+l)*100:null};}).sort((a,b)=>b.count-a.count).slice(0,8);
 return {battle,rows,wins,losses,draws,total,rate,history,heat,breakdown,kills,deaths,kd,profileAvatar,profileName:data.profile?.name||'プレイヤー',profileTitle:data.profile?.title||data.profile?.rank||''};
}
function renderIphoneStats(m){
 header('統計');
 const tabs=[['battleType','All'],['period','日付'],['battleType','モード'],['rule','ルール'],['stage','場所'],['weapon','ブキ']];
 return '<main class="iphone-stats"><div class="iphone-stats-export-head"><button data-action="export">データ出力</button></div><section class="iphone-stats-save"><p>イカリングから直近50件の戦績をダウンロードし、データの保存・分析を行うことができます</p><button data-action="export">保存する</button></section><section class="iphone-stats-profile">'+m.profileAvatar+'<div><b>'+fmt(m.profileName)+'</b><small>'+fmt(m.profileTitle)+'</small></div></section><section class="iphone-stats-summary"><div class="iphone-stats-wdl"><div><b>'+m.wins+'</b><small>WIN</small></div><div><b>'+m.losses+'</b><small>LOSE</small></div></div><div class="iphone-stats-ring" style="--rate:'+m.rate+'%"><div><small>勝率</small><b>'+(m.total?m.rate.toFixed(0)+'%':'—')+'</b></div></div><div class="iphone-stats-extra"><small>合計スコア</small><b>'+m.kills+' k　'+m.deaths+' d</b><small>平均スコア</small><b>'+m.kd+' K/D</b></div></section><section class="iphone-stats-count-heat"><div><b>'+m.rows.length+'</b><small>データ数</small></div>'+m.heat+'</section><nav class="iphone-stats-dimensions">'+tabs.map(([key,label],i)=>'<button data-analysis-dimension="'+key+'" class="'+(i===0?'active':'')+'">'+label+'</button>').join('')+'</nav><section class="iphone-stats-breakdown"><h3>戦績</h3>'+m.breakdown.map(x=>'<div><span>'+esc(x.name)+'</span><b>'+x.count+'</b><i><em style="width:'+(x.rate||0)+'%"></em></i><strong>'+(x.rate===null?'—':x.rate.toFixed(1)+'%')+'</strong></div>').join('')+'</section></main>';
}
function renderAndroidStats(m){
 header('統計');
 const tabs=[['battleType','All'],['period','日付'],['battleType','モード'],['rule','ルール'],['stage','場所'],['weapon','ブキ']];
 return '<main class="android-stats"><section class="android-stats-save"><p>イカリングから直近50件の戦績をダウンロードし、データの保存・分析を行うことができます</p><button data-action="export">保存する</button></section><section class="android-stats-profile">'+m.profileAvatar+'<div><b>'+fmt(m.profileName)+'</b><small>'+fmt(m.profileTitle)+'</small></div><strong>'+m.rows.length+'</strong></section><section class="android-stats-summary"><div class="android-stats-results"><b>'+m.wins+'<small>WIN</small></b><b>'+m.losses+'<small>LOSE</small></b></div><div class="android-stats-ring" style="--rate:'+m.rate+'%"><b>'+(m.total?m.rate.toFixed(0)+'%':'—')+'</b></div><div class="android-stats-kd"><small>合計スコア</small><b>'+m.kills+' k　'+m.deaths+' d</b><small>平均 K/D</small><b>'+m.kd+'</b></div></section><section class="android-stats-calendar"><div><b>データ数</b><strong>'+m.rows.length+'</strong></div>'+m.heat+'</section><nav class="android-stats-dimensions">'+tabs.map(([key,label],i)=>'<button data-analysis-dimension="'+key+'" class="'+(i===0?'active':'')+'">'+label+'</button>').join('')+'</nav><section class="android-stats-modes">'+m.breakdown.map(x=>'<div><b>'+esc(x.name)+'</b><span>'+x.count+' 件</span><strong>'+(x.rate===null?'—':x.rate.toFixed(1)+'%')+'</strong><i><em style="width:'+(x.rate||0)+'%"></em></i></div>').join('')+'</section></main>';
}
function renderIminkStats(m){
 header('Stats');
 return '<main class="imink-stats"><header><small>INKWIDGET ANALYTICS</small><h2>プレイデータ</h2></header><nav><button data-analysis="battle" class="'+(m.battle?'active':'')+'">BATTLE</button><button data-analysis="salmon" class="'+(!m.battle?'active':'')+'">SALMON RUN</button></nav><section class="imink-stats-score"><div class="imink-stats-donut" style="--rate:'+m.rate+'%"><b>'+(m.total?m.rate.toFixed(1)+'%':'—')+'</b></div><div><small>WIN RATE</small><strong>'+m.wins+' <i>W</i></strong><strong>'+m.losses+' <i>L</i></strong><small>'+m.rows.length+' MATCHES</small></div></section><section class="imink-stats-history"><h3>ACTIVITY</h3>'+m.heat+'</section><section class="imink-stats-breakdown"><h3>MODE BREAKDOWN</h3>'+m.breakdown.map(x=>'<article><div><b>'+esc(x.name)+'</b><span>'+x.count+'</span></div><i><em style="width:'+(x.rate||0)+'%"></em></i><small>'+(x.rate===null?'—':x.rate.toFixed(1)+'%')+'</small></article>').join('')+'</section></main>';
}
function profileStatsPage(){
 const m=profileStatsModel();
 if(uiDesign==='inkwidget2-iphone')return renderIphoneStats(m);
 if(uiDesign==='inkwidget2-android')return renderAndroidStats(m);
 return renderIminkStats(m);
}
function applyUiDesign(){
 const designs={
  current:{manifest:'./manifest.webmanifest?v=ui-v1.2.0',icon:'./assets/icon.svg?v=ui-v1.2.0',color:'#ffffff',className:''},
  'inkwidget2-iphone':{manifest:'./manifest-inkwidget2-iphone.webmanifest?v=ui-v1.2.0',icon:'./assets/icon-inkwidget2-iphone.svg?v=ui-v1.2.0',color:'#f23883',className:'ui-inkwidget2-iphone'},
  'inkwidget2-android':{manifest:'./manifest-inkwidget2-android.webmanifest?v=ui-v1.2.0',icon:'./assets/icon-inkwidget2-android.svg?v=ui-v1.2.0',color:'#f23883',className:'ui-inkwidget2-android'},
  imink:{manifest:'./manifest-imink.webmanifest?v=ui-v1.2.0',icon:'./assets/icon-imink.svg?v=ui-v1.2.0',color:'#17171b',className:'ui-imink'}
 };
 const selected=designs[uiDesign]||designs.current;
 document.body.classList.remove('ui-inkwidget2','ui-inkwidget2-iphone','ui-inkwidget2-android','ui-imink');
 if(selected.className)document.body.classList.add(selected.className);
 if(uiDesign.startsWith('inkwidget2-'))document.body.classList.add('ui-inkwidget2');
 const manifest=document.querySelector('link[rel="manifest"]');if(manifest&&manifest.getAttribute('href')!==selected.manifest)manifest.setAttribute('href',selected.manifest);
 const favicon=document.querySelector('link[rel="icon"]');if(favicon&&favicon.getAttribute('href')!==selected.icon)favicon.setAttribute('href',selected.icon);
 const appleIcon=document.querySelector('link[rel="apple-touch-icon"]');if(appleIcon&&appleIcon.getAttribute('href')!=='./assets/icon-180.png?v=icon-v2')appleIcon.setAttribute('href','./assets/icon-180.png?v=icon-v2');
 const themeColor=document.querySelector('meta[name="theme-color"]');if(themeColor)themeColor.content=selected.color;
}
function profileHomeRecord(r,kind){
 const battle=kind==='battle',result=String(r.result||''),win=/WIN|勝ち|成功|クリア/i.test(result),lose=/LOSE|負け|失敗|敗北/i.test(result);
 const stage=esc(r.stage||r.stageName||'ステージ情報なし'),date=esc(r.date&&Number.isFinite(Date.parse(r.date))?new Intl.DateTimeFormat('ja-JP',{month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit'}).format(new Date(r.date)):'');
 const extra=battle?[r.battleType||r.mode,r.rule||r.ruleName].filter(Boolean).join(' / '):salmonTypeLabel(r);
 return '<button class="imink-home-record" data-open="'+kind+'" data-id="'+esc(r.id)+'"><span class="imink-home-record-result '+(win?'win':lose?'lose':'')+'">'+(win?(battle?'WIN':'CLEAR'):lose?(battle?'LOSE':'FAIL'):'—')+'</span><span><b>'+stage+'</b><small>'+esc(extra)+'　'+date+'</small></span><span class="material-symbols-rounded">chevron_right</span></button>';
}
function iminkHomePage(){
 header('Home');
 const battles=Array.isArray(data.battles)?data.battles:[],jobs=Array.isArray(data.jobs)?data.jobs:[];
 const wins=battles.filter(r=>/WIN|勝ち|勝利/i.test(String(r.result||''))).length,losses=battles.filter(r=>/LOSE|負け|敗北/i.test(String(r.result||''))).length,decided=wins+losses,rate=decided?wins/decided*100:null;
 const kdRows=battles.flatMap(r=>Array.isArray(r.players)?r.players.filter(p=>p.isSelf||p.isMe||p.isMyself||String(p.name||'')===String(data.profile?.name||'')):[]);
 const kills=kdRows.reduce((n,p)=>n+Number(p.kills??p.kill??0),0),deaths=kdRows.reduce((n,p)=>n+Number(p.deaths??p.death??0),0),kd=deaths?kills/deaths:kills;
 const heat=buildActivityHeatmap([...battles,...jobs].sort((a,b)=>Date.parse(b.date||'')-Date.parse(a.date||'')));
 const now=Date.now(),scheduled=analysisMode==='battle'?battleSchedules(scheduleState.schedules):salmonSchedules(scheduleState.schedules);
 const current=scheduled.filter(x=>Date.parse(x.startTime||'')<=now&&Date.parse(x.endTime||'')>now);
 const stageRows=current.flatMap(x=>(analysisMode==='battle'?arr(x.stages):x.coopStage?[x.coopStage]:[]).map(stage=>({stage,category:x.category,label:x.label,rule:x.rule})));
 const seen=new Set(),unique=stageRows.filter(x=>{const k=stageName(x.stage)||String(x.stage?.id||'');if(!k||seen.has(k))return false;seen.add(k);return true;});
 const stageCards=unique.slice(0,9).map(x=>'<article><span class="imink-home-stage-mode">'+esc(x.rule||x.label||'')+'</span>'+(imageURL(x.stage?.image||x.stage?.imageUrl)?'<img src="'+esc(imageURL(x.stage?.image||x.stage?.imageUrl))+'" alt="">':'')+'<b>'+esc(stageName(x.stage))+'</b></article>').join('');
 return '<main class="imink-home"><section class="imink-home-today"><header><b>今日</b><small>(3:00 リセット)</small></header><div class="imink-home-today-cards"><article><div class="imink-home-pie"><i></i></div><div><b>じょうしょう: '+(rate===null?'—':rate.toFixed(1)+'%')+'</b><small>WIN　　　 LOSE</small><strong><em>'+wins+'</em><i>'+losses+'</i></strong></div></article><article><div class="imink-home-kd-icon">K/D</div><div><b>K/D: '+(kdRows.length?kd.toFixed(1):'—')+'</b><small>KILL　　 DEATH</small><strong><em>'+kills+'</em><i>'+deaths+'</i></strong></div></article></div></section><section class="imink-home-heat"><header><b>きろく</b><small>(直近500回)</small></header>'+heat+'</section><section class="imink-home-stages"><header><b>ステージ情報</b><div><button data-analysis="battle" class="'+(analysisMode==='battle'?'active':'')+'">バトル</button><button data-analysis="salmon" class="'+(analysisMode==='salmon'?'active':'')+'">サーモンラン</button></div></header><div class="imink-home-current"><span>現在</span></div><div class="imink-home-stage-grid">'+(stageCards||'<p>現在のスケジュール情報はありません</p>')+'</div></section><section class="imink-home-recent"><header><b>最近の戦績</b><button data-tab="battle">すべて見る ›</button></header>'+battles.slice(0,3).map(r=>profileHomeRecord(r,'battle')).join('')+'</section></main>';
}
function renderProfileNavigation(){
 const nav=document.querySelector('.tabbar'),top=document.querySelector('.topbar');if(!nav)return;
 const profiles={
  'inkwidget2-iphone':[
   ['schedule','calendar_month','Schedule'],['gesotown','storefront','GesoTown'],['battle','sports_esports','Results'],['analysis','analytics','Stats'],['salmon','set_meal','SalmonRun']
  ],
  'inkwidget2-android':[
   ['schedule','widgets','Widget'],['gesotown','storefront','GesoTown'],['battle','sports_esports','Results'],['analysis','analytics','Stats']
  ],
  imink:[
   ['schedule','home','Home'],['battle','sports_esports','Battle'],['salmon','set_meal','Salmon Run'],['analysis','analytics','Stats']
  ]
 };
 const tabs=profiles[uiDesign]||[['battle','sports_esports','バトル'],['salmon','set_meal','サーモンラン'],['analysis','analytics','分析'],['schedule','calendar_month','スケジュール']];
 nav.classList.remove('profile-nav-iphone','profile-nav-android','profile-nav-imink');
 if(uiDesign==='inkwidget2-iphone')nav.classList.add('profile-nav-iphone');
 else if(uiDesign==='inkwidget2-android')nav.classList.add('profile-nav-android');
 else if(uiDesign==='imink')nav.classList.add('profile-nav-imink');
 if(top){top.classList.remove('profile-top-iphone','profile-top-android','profile-top-imink');if(uiDesign==='inkwidget2-iphone')top.classList.add('profile-top-iphone');else if(uiDesign==='inkwidget2-android')top.classList.add('profile-top-android');else if(uiDesign==='imink')top.classList.add('profile-top-imink');document.body.classList.toggle('profile-detail-open',!!detail&&['battle','salmon'].includes(detail.kind));}
 nav.innerHTML=tabs.map(([key,ic,label])=>'<button class="tab-button" data-tab="'+key+'"><span class="material-symbols-rounded">'+ic+'</span><span>'+label+'</span></button>').join('');
}
function render(){applyUiDesign();if(uiDesign==='current'&&mode==='gesotown'||uiDesign==='imink'&&mode==='gesotown'||uiDesign==='inkwidget2-android'&&mode==='salmon'||uiDesign==='inkwidget2-iphone'&&mode==='player'){mode='schedule';localStorage.setItem('iw3-tab',mode);}renderProfileNavigation();document.documentElement.style.setProperty('--battle-record-height',battleRecordHeight+'px');document.body.classList.toggle('dark',theme==='dark'||(theme==='system'&&matchMedia('(prefers-color-scheme: dark)').matches));document.body.classList.toggle('compact',compact);document.body.classList.toggle('no-motion',!animations);$$('.tab-button').forEach(b=>b.classList.toggle('is-active',b.dataset.tab===mode));if(detail?.kind==='battle'||detail?.kind==='salmon')detail.item=resolveStoredDetail(detail.kind,detail.item);let h;if(settings)h=settingsPage();else if(detail?.kind==='battle')h=uiDesign==='current'?battleDetail(detail.item):renderAlternateDetail('battle',detail.item);else if(detail?.kind==='salmon')h=uiDesign==='current'?salmonDetail(detail.item):renderAlternateDetail('salmon',detail.item);else if(detail?.kind==='player'&&['battle','salmon'].includes(detail.parent?.kind)){h=(detail.parent.kind==='battle'?(uiDesign==='current'?battleDetail(detail.parent.item):renderAlternateDetail('battle',detail.parent.item)):(uiDesign==='current'?salmonDetail(detail.parent.item):renderAlternateDetail('salmon',detail.parent.item)))+'<div class="player-detail-overlay"><button class="player-detail-overlay-backdrop" data-action="close-player-detail" aria-label="プレイヤー詳細を閉じる"></button><div class="player-detail-overlay-panel" data-player-detail-panel>'+playerDetail(detail.item)+'</div></div>';}else if(detail?.kind==='player')h=playerDetail(detail.item);else if(detail?.kind==='gear')h=renderGearDetail(detail.item);else if(detail?.kind==='gear-catalog')h=uiDesign==='current'?renderGearCatalog():renderProfileGearCatalog(uiDesign);else if(mode==='gesotown')h=uiDesign==='current'?renderGearCatalog():renderProfileGearCatalog(uiDesign);else if(detail?.kind==='schedule-list')h=uiDesign==='current'?renderScheduleList(detail.item.category):renderProfileScheduleList(detail.item.category,uiDesign);else if(mode==='schedule')h=uiDesign==='imink'?iminkHomePage():uiDesign==='current'?renderSchedulePage():renderProfileSchedulePage(uiDesign);else if(mode==='player')h=playerPage();else if(mode==='battle'||mode==='salmon')h=uiDesign==='current'?listPage(mode):profileHistoryPage(mode);else h=uiDesign==='current'?analysisPage():profileStatsPage();if(!settings&&!detail&&!analysisFocus&&['player','battle','salmon','analysis','schedule','gesotown'].includes(mode))h+='<button type="button" class="back-to-top" data-action="back-to-top" aria-label="一番上に戻る" title="一番上に戻る">'+icon('keyboard_arrow_up')+'</button>';$('#main-content').innerHTML=h;attachImageCache();const t=$('#theme-select');if(t)t.value=theme;if(!settings&&!detail){const kind=mode==='battle'?'battle':mode==='salmon'?'salmon':mode==='analysis'?(analysisMode==='battle'?'battle':'salmon'):null;if(mode==='analysis'&&!analysisHistory[kind]&&!analysisHistoryLoading[kind]&&typeof analysisHtmlCache[kind]?.[analysisDimension||'battleType']!=='string')ensureAnalysisHistory(kind).then(()=>{if(mode==='analysis'&&!settings&&!detail&&analysisMode===(kind==='battle'?'battle':'salmon'))render();});}}
function renderPreservingViewport(){const y=window.scrollY;const panel=$('#main-content .analysis-detail-panel');const panelScroll=panel?.scrollTop||0;render();window.scrollTo(0,y);const nextPanel=$('#main-content .analysis-detail-panel');if(nextPanel)nextPanel.scrollTop=panelScroll;}
function back(){if(detail?.parent){detail=detail.parent;render();return;}if(detail){detail=null;render();window.scrollTo({top:listScrollTop,behavior:'auto'});return;}settings=false;render();}
function downloadJSON(){const blob=new Blob([JSON.stringify({format:'InkWidget3',version:1,accountId:ACCOUNT,exportedAt:new Date().toISOString(),data},null,2)],{type:'application/json'}),a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download='InkWidget3_backup_'+new Date().toISOString().slice(0,10)+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);toast('バックアップを作成しました');}
function setHoragaiProgress(progress){
 const percent=progress.total?Math.min(100,Math.round(progress.done/progress.total*100)):0;
 updateSyncProgress(percent,'ほらがいべいのバックアップを読み込んでいます',progress.stage+' '+progress.done+'/'+progress.total);
}
function hideHoragaiProgress(){hideSyncProgress();}
function mergeImportedValue(existing,incoming,key=''){
 const empty=value=>value===null||value===undefined||value===''||(Array.isArray(value)&&value.length===0);
 if(key==='detailStatus'&&existing!=='complete'&&incoming==='complete')return incoming;
 if(empty(existing))return incoming;
 if(incoming===null||incoming===undefined)return existing;
 if(Array.isArray(existing)&&Array.isArray(incoming))return existing.length?existing:incoming;
 if(existing&&incoming&&typeof existing==='object'&&typeof incoming==='object'&&!Array.isArray(existing)&&!Array.isArray(incoming)){
  const out={...existing};for(const [name,value] of Object.entries(incoming))out[name]=mergeImportedValue(existing[name],value,name);return out;
 }
 return existing;
}
function importRecordFingerprint(item,kind){
 const time=Date.parse(item?.date||'');
 const stage=String(item?.stage||'').trim().toLowerCase();
 const players=Array.isArray(item?.players)?item.players:[];
 if(!Number.isFinite(time)||!stage||players.length<(kind==='battle'?2:4))return '';
 const names=players.map(player=>{
  const name=String(player?.name||'').trim().toLowerCase();
  if(!name)return '';
  const weapon=kind==='battle'?(player?.weapon?.id||player?.weapon?.name||''):(Array.isArray(player?.weapons)?player.weapons.map(w=>typeof w==='string'?w:(w?.id||w?.name||'')).sort().join(','):'');
  return name+'@'+String(weapon||'').trim().toLowerCase();
 }).sort();
 if(names.some(name=>name.startsWith('@')))return '';
 if(kind==='battle'){
  const mode=String(item.modeId||item.mode||'').trim().toLowerCase(),rule=String(item.ruleCode||item.rule||'').trim().toLowerCase(),result=String(item.result||'').trim().toLowerCase();
  if(!mode||!rule||!result)return '';
  return JSON.stringify([time,mode,rule,stage,result,names]);
 }
 const type=String(item.type||item.jobType||item.rule||'').trim().toLowerCase(),resultWave=item.resultWave;
 if(!type||resultWave===null||resultWave===undefined||resultWave==='')return '';
 return JSON.stringify([time,type,stage,String(resultWave),names]);
}
function planImportedRows(existing,incoming,kind,normalize=x=>x){
 const rows=(Array.isArray(existing)?existing:[]).map(normalize),indices=new Map(),fingerprints=new Map();
 const addFingerprint=(item,index)=>{const key=importRecordFingerprint(item,kind);if(key){const list=fingerprints.get(key)||[];list.push(index);fingerprints.set(key,list);}};
 rows.forEach((item,index)=>{if(item?.id)indices.set(String(item.id),index);addFingerprint(item,index);});
 const idMap=new Map();let added=0,duplicates=0;
 for(const source of Array.isArray(incoming)?incoming:[]){
  const item=normalize(source);if(!item?.id)continue;
  const id=String(item.id);let at=indices.get(id);
  if(at===undefined){
   const fingerprint=importRecordFingerprint(item,kind),candidates=fingerprint?(fingerprints.get(fingerprint)||[]):[];
   if(candidates.length===1)at=candidates[0];
  }
  if(at===undefined){
   at=rows.length;rows.push(item);indices.set(id,at);addFingerprint(item,at);added++;
   idMap.set(id,id);
  }else{
   const existingId=String(rows[at]?.id||id);idMap.set(id,existingId);
   rows[at]=mergeImportedValue(rows[at],item);duplicates++;
  }
 }
 rows.sort((a,b)=>{const left=Date.parse(a.date||''),right=Date.parse(b.date||'');return(Number.isFinite(right)?right:0)-(Number.isFinite(left)?left:0);});
 return{rows,idMap,added,duplicates};
}
function remapImportedDetailMap(incoming,idMap){
 const out={};
 for(const [id,value] of Object.entries(incoming||{})){
  const target=idMap.get(String(id))||String(id);
  out[target]=Object.prototype.hasOwnProperty.call(out,target)?mergeImportedValue(out[target],value):value;
 }
 return out;
}
function mergeImportedDetailMap(existing,incoming){
 const out=existing&&typeof existing==='object'&&!Array.isArray(existing)?{...existing}:{};
 for(const [id,value] of Object.entries(incoming||{}))out[id]=Object.prototype.hasOwnProperty.call(out,id)?mergeImportedValue(out[id],value):value;
 return out;
}
async function commitHoragaiBatch(records){
 const battleIncoming=records.filter(row=>row.kind==='battle').map(row=>row.summary);
 const salmonIncoming=records.filter(row=>row.kind==='salmon').map(row=>row.summary);
 const battlePlan=planImportedRows(data.battles,battleIncoming,'battle',canonicalBattleRecord);
 const salmonPlan=planImportedRows(data.jobs,salmonIncoming,'salmon');
 const battleTargetIds=new Set(battlePlan.idMap.values()),salmonTargetIds=new Set(salmonPlan.idMap.values());
 const incomingBattleDetails={},incomingSalmonDetails={};
 for(const row of records){
  if(!row.detail)continue;
  if(row.kind==='battle')incomingBattleDetails[row.id]=row.detail;
  else if(row.kind==='salmon')incomingSalmonDetails[row.id]=row.detail;
 }
 const mappedBattleDetails=remapImportedDetailMap(incomingBattleDetails,battlePlan.idMap);
 const mappedSalmonDetails=remapImportedDetailMap(incomingSalmonDetails,salmonPlan.idMap);
 const battleDetails=mergeImportedDetailMap(data.battleDetails,mappedBattleDetails);
 const coopDetails=mergeImportedDetailMap(data.coopDetails,mappedSalmonDetails);
 const changedBattles=battlePlan.rows.filter(row=>battleTargetIds.has(String(row.id)));
 const changedJobs=salmonPlan.rows.filter(row=>salmonTargetIds.has(String(row.id)));
 const changedBattleDetails=Object.fromEntries([...battleTargetIds].filter(id=>Object.prototype.hasOwnProperty.call(battleDetails,id)).map(id=>[id,battleDetails[id]]));
 const changedCoopDetails=Object.fromEntries([...salmonTargetIds].filter(id=>Object.prototype.hasOwnProperty.call(coopDetails,id)).map(id=>[id,coopDetails[id]]));
 await writeImportedBatch(db,ACCOUNT,{battles:changedBattles,jobs:changedJobs,battleDetails:changedBattleDetails,coopDetails:changedCoopDetails});
 invalidateAnalysisCache();
 data={...data,battles:battlePlan.rows,jobs:salmonPlan.rows,battleDetails,coopDetails};if(fullHistory.battle)fullHistory.battle=data.battles;if(fullHistory.salmon)fullHistory.salmon=data.jobs;
 render();
 return{addedBattles:battlePlan.added,addedJobs:salmonPlan.added,duplicateBattles:battlePlan.duplicates,duplicateJobs:salmonPlan.duplicates};
}
async function restoreFiles(files){for(const file of files)await restore(file);}
async function restore(file){
 if(!file)return;
 const isZip=file.name.toLowerCase().endsWith('.zip');
 if(isZip){
  if(!db){toast('大量データのZIPを安全に保存するにはIndexedDBが必要です。端末ストレージを利用できる環境で開いてください。');return;}
  if(!confirm('ZIPの記録を読み込めた分から100件ずつ保存して画面に反映します。途中で読み込みが止まっても、保存済みの記録は残ります。続行しますか？'))return;
  let horagai=null,savedRecords=0,totals={addedBattles:0,addedJobs:0,duplicateBattles:0,duplicateJobs:0},batch=[];
  const flushBatch=async()=>{
   if(!batch.length)return;
   const current=batch;batch=[];
   const result=await commitHoragaiBatch(current);
   for(const key of Object.keys(totals))totals[key]+=result[key];
   savedRecords+=current.length;
   updateSyncProgress(0,'ほらがいべいの記録を順次保存しています','保存済み '+savedRecords+'件（バトル '+(totals.addedBattles+totals.duplicateBattles)+'・サーモンラン '+(totals.addedJobs+totals.duplicateJobs)+'）');
  };
  try{
   horagai=await readHoragaiBayBackup(file,setHoragaiProgress,async row=>{batch.push(row);if(batch.length>=100)await flushBatch();});
   await flushBatch();
  }catch(e){
   try{await flushBatch();}catch{}
   hideHoragaiProgress();
   toast('ZIPの読み込みが途中で止まりました。保存済み '+savedRecords+'件は残しています。'+(e.message||''));
   return;
  }
  hideHoragaiProgress();
  if(horagai?.recognized){
   toast('インポート完了：新規 バトル '+totals.addedBattles+'件・サーモンラン '+totals.addedJobs+'件（重複 '+(totals.duplicateBattles+totals.duplicateJobs)+'件）。読み込んだ分から保存しました。');
   return;
  }
  if(file.size>50*1024*1024){toast('50MBを超えるZIPですが、ほらがいべい形式として認識できませんでした。');return;}
 }
 let parsed;try{parsed=isZip?await unzipRead(file):JSON.parse(await file.text());}catch(e){toast('バックアップを読み取れませんでした：'+(e.message||'ファイルを確認してください'));return;}
 let targets;if(parsed?.format==='InkWidget3Accounts'&&parsed.version===1)targets=parsed.accounts;else if(parsed?.format==='InkWidget3'&&parsed.version===1&&parsed.data&&typeof parsed.data==='object')targets=[{id:parsed.accountId||ACCOUNT,label:parsed.accountLabel,data:parsed.data}];else{toast('対応していないバックアップ形式です。既存データは変更していません。');return;}
 if(!Array.isArray(targets)||!targets.length||targets.length>100)return toast('保存領域一覧が不正です');const ids=new Set(),validRows=x=>Array.isArray(x)&&x.every(v=>v&&typeof v==='object'&&!Array.isArray(v));
 for(const a of targets){if(!a||typeof a.id!=='string'||!/^[a-zA-Z0-9._-]{1,100}$/.test(a.id)||ids.has(a.id)||!a.data||typeof a.data!=='object'||Array.isArray(a.data))return toast('保存領域情報が不正です');ids.add(a.id);const ks=Object.keys(a.data);if(!ks.length||ks.some(k=>!BACKUP_KEYS.includes(k)))return toast('バックアップ対象が正しくありません');for(const k of ks){const v=a.data[k];if(k==='profile'?(!v||typeof v!=='object'||Array.isArray(v)):OBJECT_DATA_KEYS.has(k)?(!v||typeof v!=='object'||Array.isArray(v)):!validRows(v))return toast(k+'のデータ形式が正しくありません');}}
 if(!db&&targets.some(x=>x.id!==ACCOUNT))return toast('別の保存領域への復元には端末ストレージが必要です');if(!confirm(targets.length+'個の保存領域のバックアップを復元します。既存データに統合し、現在の画面と選択中の保存領域は変更しません。続行しますか？'))return;
 const registry=new Map(accountList.map(x=>[x.id,x])),updates=[],mergeKnown=(oldValue,newValue)=>{if(newValue===null||newValue===undefined)return oldValue;if(Array.isArray(newValue)){if(!Array.isArray(oldValue))return newValue;const out=[...oldValue],keyOf=x=>x&&typeof x==='object'&&x.id!=null?'id:'+String(x.id):'v:'+JSON.stringify(x),indices=new Map(out.map((x,i)=>[keyOf(x),i]));for(const item of newValue){const key=keyOf(item),at=indices.get(key);if(at===undefined){indices.set(key,out.length);out.push(item);}else if(item&&typeof item==='object'&&!Array.isArray(item))out[at]=mergeKnown(out[at],item);}return out;}if(newValue&&typeof newValue==='object'&&oldValue&&typeof oldValue==='object'&&!Array.isArray(oldValue)){const out={...oldValue};for(const [k,v] of Object.entries(newValue))if(v!==null&&v!==undefined)out[k]=mergeKnown(oldValue[k],v);return out;}return newValue;},identity=x=>x.id!=null?'id:'+String(x.id):'row:'+JSON.stringify(x),merge=(oldRows,newRows)=>{const rows=Array.isArray(oldRows)?oldRows.map(x=>({...x})):[],indices=new Map(rows.map((x,i)=>[identity(x),i]));for(const item of newRows){const key=identity(item),at=indices.get(key);if(at===undefined){indices.set(key,rows.length);rows.push(item);}else rows[at]=mergeKnown(rows[at],item);}return rows;};
 try{for(const a of targets){const old=await loadAccountData(a.id),next={...old};for(const k of Object.keys(a.data))next[k]=k==='profile'||OBJECT_DATA_KEYS.has(k)?mergeKnown(old[k]||{},a.data[k]):merge(old[k],a.data[k]);updates.push({id:a.id,data:next,previous:old});registry.set(a.id,{id:a.id,label:String(a.label||registry.get(a.id)?.label||'復元した保存領域').slice(0,40)});}}catch{return toast('既存データを読み込めませんでした。既存データは変更していません');}
 const nextRegistry=[...registry.values()];if(db){try{await writeAccountsAtomically(db,updates,nextRegistry);for(const update of updates)invalidateAnalysisCache(null,update.id);}catch{return toast('復元に失敗しました。既存データは保持されています');}}
 else{const current=updates.find(x=>x.id===ACCOUNT);if(!current)return toast('復元先が見つかりません');const before=data;data=current.data;if(!await saveAll()){data=before;render();return;}}
 accountList=nextRegistry;fullHistory={battle:null,salmon:null};fullHistoryLoading={battle:null,salmon:null};detailLoads.clear();detailChecked.clear();const active=updates.find(x=>x.id===ACCOUNT);if(active){data=active.data;dataIsPartial=false;battleHasMore=false;salmonHasMore=false;battleTotalCount=data.battles.length;salmonTotalCount=data.jobs.length;}toast('復元完了：'+updates.length+'個の保存領域');render();
}
async function clearImageCache(){if(!confirm('保存済みの画像だけを削除しますか？ゲーム履歴やプロフィール情報は削除されません。'))return;try{await caches.delete('inkwidget3-images-v1');if(db)await dbPut('__image_meta__',[]);toast('画像キャッシュを削除しました');}catch{toast('画像キャッシュを削除できませんでした');}}
function authInfo(){authDialogOpen=true;authConsentChecked=false;authLoginUrl=null;authStatusLoading=true;authStatus={available:false,authenticated:false,canStart:false,reason:'status_unavailable'};render();refreshAuthStatus().finally(()=>{authStatusLoading=false;if(authDialogOpen)render();});}
document.addEventListener('toggle',e=>{const d=e.target;if(!d.matches?.('[data-filter-group]'))return;if(d.open)filterOpenGroups.add(d.dataset.filterGroup);else filterOpenGroups.delete(d.dataset.filterGroup);},true);
document.addEventListener('input',e=>{if(!e.target.matches('[data-filter-search]'))return;const value=e.target.value,pos=e.target.selectionStart;clearTimeout(filterSearchTimer);filterSearchTimer=setTimeout(()=>{filter.search=value;render();const input=$('[data-filter-search]');if(input){input.focus();input.setSelectionRange(pos,pos);}},300);});
document.addEventListener('change',e=>{
 if(e.target.matches('[data-auth-consent]')){authConsentChecked=e.target.checked;const sb=$('[data-action="start-nintendo-auth"]'),cb=$('[data-action="complete-nintendo-auth"]');if(sb)sb.disabled=!authConsentChecked||!authStatus.canStart||authLoginBusy;if(cb)cb.disabled=!authConsentChecked||authCompleteBusy;const coralButton=$("[data-action='start-coral-auth']");if(coralButton)coralButton.disabled=!authConsentChecked||!authStatus.coralCanStart||authCoralBusy;const splatnetButton=$("[data-action='start-splatnet-auth']");if(splatnetButton)splatnetButton.disabled=!authConsentChecked||!authStatus.splatnetCanStart||authSplatnetBusy;return;}
 if(e.target.matches('[data-filter-search]'))return;
 if(e.target.matches('[data-delete-all]'))$$('[data-delete-key]').forEach(x=>x.checked=e.target.checked);else if(e.target.matches('[data-delete-key]')){const all=$('[data-delete-all]');if(all)all.checked=$$('[data-delete-key]').every(x=>x.checked);}
 if(e.target.matches('[data-backup-accounts-all]'))$$('[data-backup-account]').forEach(x=>x.checked=e.target.checked);else if(e.target.matches('[data-backup-account]')){const all=$('[data-backup-accounts-all]');if(all)all.checked=$$('[data-backup-account]').every(x=>x.checked);}
 if(e.target.matches('[data-backup-all]'))$$('[data-backup-key]').forEach(x=>x.checked=e.target.checked);else if(e.target.matches('[data-backup-key]')){const all=$('[data-backup-all]');if(all)all.checked=$$('[data-backup-key]').every(x=>x.checked);}
 if(e.target.id==='account-select'){switchAccount(e.target.value);return;}if(e.target.matches('[data-filter]')){filter[e.target.dataset.filter]=e.target.value;render();}if(e.target.id==='ui-design-select'){uiDesign=['current','inkwidget2-iphone','inkwidget2-android','imink'].includes(e.target.value)?e.target.value:'current';localStorage.setItem('iw3-ui-design',uiDesign);applyUiDesign();render();toast('デザインを切り替えました');}if(e.target.id==='theme-select'){theme=e.target.value;localStorage.setItem('iw3-theme',theme);render();}if(e.target.id==='battle-record-height-select'){battleRecordHeight=Math.max(55,Math.min(83,Number(e.target.value)||55));localStorage.setItem('iw3-battle-record-height',String(battleRecordHeight));document.documentElement.style.setProperty('--battle-record-height',battleRecordHeight+'px');}if(e.target.id==='compact-select'){compact=e.target.checked;localStorage.setItem('iw3-compact',String(compact));render();}if(e.target.id==='animation-select'){animations=e.target.checked;localStorage.setItem('iw3-animations',String(animations));render();}if(e.target.id==='restore-file'&&e.target.files?.length){const files=[...e.target.files];e.target.value='';restoreFiles(files);}
});
document.addEventListener('click',e=>{const t=e.target.closest('[data-tab]');if(t){mode=t.dataset.tab;settings=false;detail=null;analysisFocus=null;filter={};filterDraft={};filterPanelOpen=false;localStorage.setItem('iw3-tab',mode);render();if(mode==='schedule'||mode==='gesotown'){loadScheduleData().then(()=>{if((mode==='schedule'||mode==='gesotown')&&!settings&&!detail)render();}).catch(()=>{});}return;}const o=e.target.closest('[data-open]');if(o){listScrollTop=window.scrollY;const k=o.dataset.open,arr=fullHistory[k]||(k==='battle'?data.battles:data.jobs);detail={kind:k,item:arr.find(x=>String(x.id)===String(o.dataset.id)),navigationIds:currentFilteredHistoryIds.slice()};if(db&&detail.item&&!Object.prototype.hasOwnProperty.call(k==='battle'?data.battleDetails:data.coopDetails,String(detail.item.id))&&!detailChecked.has(k+':'+String(detail.item.id))){detailLoads.add(k+':'+String(detail.item.id));readAccountDetailsByIds(db,ACCOUNT,k,[detail.item.id]).then(details=>{if(k==='battle')data.battleDetails={...data.battleDetails,...details};else data.coopDetails={...data.coopDetails,...details};detailChecked.add(k+':'+String(detail.item.id));if(detail?.kind===k&&String(detail.item?.id)===String(o.dataset.id))render();}).catch(()=>{}).finally(()=>detailLoads.delete(k+':'+String(detail.item.id)));}render();window.scrollTo({top:0,behavior:'auto'});return;}const a=e.target.closest('[data-action]')?.dataset.action;if(a){if(handleScheduleClick(a,e.target,{refresh:()=>render(),setGearCatalog:()=>{detail={kind:'gear-catalog',item:{}};render();window.scrollTo({top:0,behavior:'auto'});},setDetail:item=>{detail={kind:'gear',item,...(detail?.kind==='gear-catalog'?{parent:detail}:{})};render();window.scrollTo({top:0,behavior:'auto'});},setScheduleList:category=>{if(category){detail={kind:'schedule-list',item:{category}};render();window.scrollTo({top:0,behavior:'auto'});}},backSchedule:()=>{detail=null;if(mode==='gesotown')mode='schedule';render();window.scrollTo({top:0,behavior:'auto'});},back:()=>{detail=detail?.parent||null;render();window.scrollTo({top:0,behavior:'auto'});}}))return;if(a==='back')back();if(a==='close-analysis-detail'){analysisFocus=null;document.querySelector('#main-content .analysis-detail-overlay')?.remove();return;}if(a==='back-to-top')window.scrollTo({top:0,behavior:'smooth'});if(a==='close-player-detail'&&detail?.parent){detail=detail.parent;render();return;}if(a==='profile'){detail={kind:'player',item:{...data.profile}};render();}if(a==='clear-filter'){filter={};filterDraft={};render();}if(a==='open-filter'){filterDraft=JSON.parse(JSON.stringify(filter));filterPanelOpen=true;render();}if(a==='close-filter'){filterPanelOpen=false;render();}if(a==='apply-filter'){const panel=e.target.closest('.filter-sheet');if(!panel)return;const next={},kind=panel.dataset.filterKind||'battle',keys=kind==='battle'?['battleType','rule','stage','weapon','result']:['type','stage','special'];for(const key of keys){const checked=[...panel.querySelectorAll('[data-filter-option="'+key+'"]:checked')].map(x=>x.value);if(checked.length)next[key]=checked;}const from=panel.querySelector('[data-filter-date="dateFrom"]')?.value||'',to=panel.querySelector('[data-filter-date="dateTo"]')?.value||'';if(from)next.dateFrom=from;if(to)next.dateTo=to;if(from&&to&&from>to){toast('日付の範囲を確認してください');return;}if(filter.search)next.search=filter.search;filter=next;filterDraft=JSON.parse(JSON.stringify(filter));filterPanelOpen=false;render();}if(a==='clear-filter-chip'){const button=e.target.closest('[data-action]'),key=button?.dataset.key,value=button?.dataset.value;if(key==='date'){delete filter.dateFrom;delete filter.dateTo;}else if(Array.isArray(filter[key]))filter[key]=filter[key].filter(x=>x!==value);render();}if(a==='toggle-battle-sort'){changeHistorySort('battle');}if(a==='toggle-salmon-sort'){changeHistorySort('salmon');}if(a==='toggle-battle-group'){battleGroupByDate=!battleGroupByDate;localStorage.setItem('iw3-battle-group-date',String(battleGroupByDate));render();}if(a==='toggle-salmon-group'){salmonGroupByDate=!salmonGroupByDate;localStorage.setItem('iw3-salmon-group-date',String(salmonGroupByDate));render();}if(a==='load-more-battles'){loadMoreHistory('battle');}if(a==='load-more-salmon'){loadMoreHistory('salmon');}if(a==='load-all-battles'){loadAllHistory('battle');}if(a==='load-all-salmon'){loadAllHistory('salmon');}if((a==='prev'||a==='next')&&detail?.kind==='battle'){const ordered=Array.isArray(detail.navigationIds)?detail.navigationIds.map(id=>data.battles.find(x=>String(x.id)===String(id))).filter(Boolean):[...data.battles].sort((x,y)=>String(x.date||'').localeCompare(String(y.date||''))||String(x.id||'').localeCompare(String(y.id||''))),i=ordered.findIndex(x=>String(x.id)===String(detail.item.id)),n=i+(a==='prev'?1:-1);if(ordered[n]){detail.item=ordered[n];render();}}if((a==='salmon-prev'||a==='salmon-next')&&detail?.kind==='salmon'){let id;if(Array.isArray(detail.navigationIds)){const i=detail.navigationIds.findIndex(x=>String(x)===String(detail.item.id)),n=i+(a==='salmon-prev'?1:-1);id=i>=0?detail.navigationIds[n]:null;}else id=a==='salmon-prev'?detail.item.previousHistoryDetailId:detail.item.nextHistoryDetailId;const target=(data.jobs||[]).find(x=>String(x.id)===String(id));if(target){detail.item=target;render();window.scrollTo({top:0,behavior:'auto'});}else if(id)toast('前後のバイト記録がまだ保存されていません。データを更新してください。');}if(a==='repair-missing-data'){if(syncBusy){toast('現在同期中です。完了までお待ちください。');return;}syncGameData(false,'repair');}if(a==='clear-image-cache'){clearImageCache();}if(a==='export'){backupDialogOpen=true;render();}if(a==='cancel-backup'){backupDialogOpen=false;render();}if(a==='create-backup'){createBackup();}if(a==='restore')$('#restore-file').click();if(a==='add-account')createLocalAccount();if(a==='auth-info')authInfo();if(a==='start-nintendo-auth')startNintendoAuth();if(a==='complete-nintendo-auth')completeNintendoAuth();if(a==='start-coral-auth')startCoralAuth();if(a==='start-splatnet-auth')startSplatnetAuth();if(a==='logout-nintendo')logoutNintendo();if(a==='close-auth'){authDialogOpen=false;render();}if(a==='delete'){deleteDialogOpen=true;render();}if(a==='cancel-delete'){deleteDialogOpen=false;render();}if(a==='confirm-delete'){const all=$('[data-delete-all]')?.checked;const selected=all?BACKUP_KEYS:$$('[data-delete-key]:checked').map(x=>x.dataset.deleteKey);if(!selected.length){toast('削除するデータを選択してください');return;}if(!confirm('選択したデータを削除しますか？この操作は元に戻せません。'))return;const before=data;const next={...data};for(const k of selected)next[k]=k==='profile'?{}:OBJECT_DATA_KEYS.has(k)?{}:[];data=next;const persist=db?writeAccountsAtomically(db,[{id:ACCOUNT,data,previous:before}],accountList).then(()=>true).catch(()=>false):saveAll(before);persist.then(ok=>{if(!ok){data=before;render();toast('削除を完了できませんでした。既存データを確認してください');return;}deleteDialogOpen=false;invalidateAnalysisCache();toast('選択したデータを削除しました');render();});}return;}const p=e.target.closest('[data-player]');if(p&&detail?.kind==='battle'){detail={kind:'player',item:detail.item.players[Number(p.dataset.player)],parent:detail};render();window.scrollTo({top:0,behavior:'smooth'});return;}const wavePlayer=e.target.closest('[data-job-wave-player]');if(wavePlayer&&detail?.kind==='salmon'){const [wi,pi]=wavePlayer.dataset.jobWavePlayer.split(':').map(Number);const wavePlayers=wi>=0?detail.item.waves?.[wi]?.players: null;const p=wi>=0?(Array.isArray(wavePlayers)&&wavePlayers.length?wavePlayers[pi]:detail.item.players?.[pi]):listSalmonPlayers(detail.item)[pi];if(p){const item=typeof p==='string'?{name:p}:{...p};detail={kind:'player',item,parent:detail};render();return;}}});
document.addEventListener('change',e=>{if(e.target.matches('[data-analysis-sort]')){analysisSortOrder=e.target.value;localStorage.setItem('iw3-analysis-sort-order',analysisSortOrder);const current=document.querySelector('#main-content .iw-breakdown-list');if(current){const box=document.createElement('div');box.innerHTML=buildAnalysisPage();const next=box.querySelector('.iw-breakdown-list');if(next)current.innerHTML=next.innerHTML;}return;}});
document.addEventListener('click',e=>{const group=e.target.closest('[data-analysis-group]');if(group){if(analysisFocus)return;const dimension=group.dataset.analysisGroupDimension,name=group.dataset.analysisGroup,labels={battleType:'モード',rule:'ルール',stage:'ステージ',weapon:'ブキ',award:'表彰',inkColor:'チーム色',period:'期間',type:'バイトの種類',special:'スペシャル'};analysisFocus={dimension,name,dimensionLabel:labels[dimension]||dimension};const root=document.querySelector('#main-content');if(!root)return;root.insertAdjacentHTML('beforeend',analysisFocusOverlay(true));const kind=analysisMode==='battle'?'battle':'salmon';ensureAnalysisHistory(kind).then(()=>{const overlay=root.querySelector('.analysis-detail-overlay');if(overlay&&analysisFocus)overlay.outerHTML=analysisFocusOverlay(false);}).catch(()=>{const panel=root.querySelector('.analysis-detail-panel');if(panel){const loading=panel.querySelector('.analysis-focus-loading');if(loading)loading.textContent='データを読み込めませんでした。もう一度お試しください。';}});return;}const d=e.target.closest('[data-analysis-dimension]');if(d){if(d.dataset.analysisDimension===analysisDimension)return;analysisDimension=d.dataset.analysisDimension;analysisDimensionLoading=true;const tabs=document.querySelector('#main-content .iw-dimension-tabs');if(tabs)tabs.querySelectorAll('[data-analysis-dimension]').forEach(button=>button.classList.toggle('active',button.dataset.analysisDimension===analysisDimension));const breakdown=document.querySelector('#main-content .iw-breakdown-list');if(breakdown)breakdown.innerHTML='<div class="analysis-loading-spinner" role="status" aria-label="分析を読み込み中"><span class="material-symbols-rounded">progress_activity</span></div>';setTimeout(refreshAnalysisBreakdown,40);return;}const b=e.target.closest('[data-analysis]');if(b){analysisMode=b.dataset.analysis;analysisDimension='all';analysisDimensionLoading=false;render();}});
$('#friends-button')?.addEventListener('click',()=>{mode='player';settings=false;detail=null;analysisFocus=null;localStorage.setItem('iw3-tab',mode);render();});
$('#settings-button').addEventListener('click',()=>{settings=!settings;detail=null;analysisFocus=null;render();});
$('#refresh-button').addEventListener('click',()=>syncGameData(false));
render();loadScheduleData().then(()=>{if(mode==='schedule'&&!settings&&!detail)render();}).catch(()=>{});window.__IW3_APP_READY__=true;let startupLoaded=false;const startupTimer=setTimeout(()=>{if(!startupLoaded){const refresh=$('#refresh-button');if(refresh)refresh.disabled=true;toast('端末データの読み込みが遅れています。保存領域を確認しています。');}},6000);load().then(async()=>{startupLoaded=true;clearTimeout(startupTimer);render();const refresh=$('#refresh-button');if(refresh)refresh.disabled=false;authStatusLoading=true;try{await refreshAuthStatus();}finally{authStatusLoading=false;render();}if(authStatus.splatnetAuthenticated)queueMicrotask(()=>syncGameData(true,'initial'));}).catch(()=>{startupLoaded=true;clearTimeout(startupTimer);authStatusLoading=false;render();const refresh=$('#refresh-button');if(refresh)refresh.disabled=false;});