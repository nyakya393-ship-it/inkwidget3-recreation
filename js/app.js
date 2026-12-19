const $=(s,r=document)=>r.querySelector(s),$$=(s,r=document)=>[...r.querySelectorAll(s)];
const DB='inkwidget3-local',STORE='records';
const ACCOUNT_KEY='iw3-active-account';
let ACCOUNT=localStorage.getItem(ACCOUNT_KEY)||'demo-local';let accountList=[];
let deleteDialogOpen=false,backupDialogOpen=false,listScrollTop=0;
let db=null,mode=localStorage.getItem('iw3-tab')||'player',detail=null,settings=false,analysisMode='battle',analysisDimension='period',analysisFilters={},filter={},theme=localStorage.getItem('iw3-theme')||'system',compact=localStorage.getItem('iw3-compact')==='true',animations=localStorage.getItem('iw3-animations')!=='false';
let data={profile:null,friends:[],battles:[],jobs:[]};
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const icon=n=>'<span class="material-symbols-rounded">'+n+'</span>',fmt=v=>v===undefined||v===null||v===''?'—':esc(v);
const demo=()=>({profile:null,friends:[],battles:[],jobs:[]});
function openDB(){return new Promise((resolve,reject)=>{if(!('indexedDB'in window))return reject(Error('IndexedDB unavailable'));const q=indexedDB.open(DB,3);q.onupgradeneeded=()=>{const d=q.result;let st;if(!d.objectStoreNames.contains(STORE))st=d.createObjectStore(STORE,{keyPath:'key'});else st=q.transaction.objectStore(STORE);if(d.objectStoreNames.contains('kv')){const old=q.transaction.objectStore('kv');old.openCursor().onsuccess=e=>{const cur=e.target.result;if(cur){st.put({key:cur.key,value:cur.value});cur.continue();}}}};q.onsuccess=()=>resolve(q.result);q.onerror=()=>reject(q.error);q.onblocked=()=>reject(Error('database blocked'));});}
function dbGet(key){return new Promise((resolve,reject)=>{const q=db.transaction(STORE).objectStore(STORE).get(key);q.onsuccess=()=>resolve(q.result?.value);q.onerror=()=>reject(q.error);});}
function dbPut(key,value){return new Promise((resolve,reject)=>{const q=db.transaction(STORE,'readwrite').objectStore(STORE).put({key,value});q.onsuccess=()=>resolve();q.onerror=()=>reject(q.error);});}
async function refreshAccountList(){
 if(!db){accountList=[{id:ACCOUNT,label:'この端末の保存領域'}];return;}
 const saved=await dbGet('__accounts__'),map=new Map();
 if(Array.isArray(saved))for(const x of saved)if(x&&typeof x.id==='string'&&/^[a-zA-Z0-9._-]{1,100}$/.test(x.id))map.set(x.id,{id:x.id,label:String(x.label||'保存領域').slice(0,40)});
 await new Promise((resolve,reject)=>{const q=db.transaction(STORE).objectStore(STORE).openCursor();q.onsuccess=e=>{const c=e.target.result;if(!c)return resolve();const m=String(c.key).match(/^(.+):profile$/);if(m&&!map.has(m[1]))map.set(m[1],{id:m[1],label:m[1]==='demo-local'?'メインの保存領域':'保存領域'});c.continue();};q.onerror=()=>reject(q.error);});
 if(!map.has(ACCOUNT))map.set(ACCOUNT,{id:ACCOUNT,label:'この端末の保存領域'});
 accountList=[...map.values()];await dbPut('__accounts__',accountList);
}
async function loadAccountData(id){const out={profile:null,friends:[],battles:[],jobs:[]};if(db)for(const k of BACKUP_KEYS){const v=await dbGet(id+':'+k);if(v!==undefined)out[k]=v;}return out;}
async function load(){
 try{db=await openDB();await refreshAccountList();if(!accountList.some(x=>x.id===ACCOUNT)){ACCOUNT='demo-local';localStorage.setItem(ACCOUNT_KEY,ACCOUNT);}data=await loadAccountData(ACCOUNT);if(data.profile?.updatedAt==='サンプルデータ'){data=demo();await saveAll();}else if(!data.profile){data.profile=null;}}
 catch{try{const raw=localStorage.getItem('iw3-data');data=raw?JSON.parse(raw):demo();if(data.profile?.updatedAt==='サンプルデータ')data=demo();}catch{data=demo();}accountList=[{id:ACCOUNT,label:'この端末の保存領域'}];toast('一時データで表示中：端末保存が利用できません');}
}
async function switchAccount(id){if(id===ACCOUNT)return;if(!accountList.some(x=>x.id===id))return toast('保存領域が見つかりません');if(!confirm('保存領域を切り替えますか？現在の保存データは削除されません。')){render();return;}try{const next=await loadAccountData(id);ACCOUNT=id;localStorage.setItem(ACCOUNT_KEY,id);data=next;detail=null;render();toast('保存領域を切り替えました');}catch{toast('保存領域を読み込めませんでした。現在の表示を維持します');}}
async function createLocalAccount(){if(!db)return toast('端末ストレージが利用できないため追加できません');const label=(prompt('新しい保存領域の名前を入力してください（Nintendo連携ではありません）')||'').trim().slice(0,40);if(!label)return;const id='local-'+(crypto.randomUUID?crypto.randomUUID():Date.now().toString(36)+'-'+Math.random().toString(36).slice(2,8)),next=[...accountList,{id,label}];try{await new Promise((resolve,reject)=>{const tx=db.transaction(STORE,'readwrite'),st=tx.objectStore(STORE);for(const k of BACKUP_KEYS)st.put({key:id+':'+k,value:k==='profile'?null:[]});st.put({key:'__accounts__',value:next});tx.oncomplete=resolve;tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(tx.error);});accountList=next;await switchAccount(id);}catch{toast('保存領域を作成できませんでした');}}
async function saveAll(){try{if(db){await new Promise((resolve,reject)=>{const tx=db.transaction(STORE,'readwrite'),store=tx.objectStore(STORE);for(const k of Object.keys(data))store.put({key:ACCOUNT+':'+k,value:data[k]});tx.oncomplete=resolve;tx.onerror=()=>reject(tx.error||Error('保存に失敗しました'));tx.onabort=()=>reject(tx.error||Error('保存が中断されました'));});}else{localStorage.setItem('iw3-data',JSON.stringify(data));}return true;}catch(e){toast('保存できませんでした。既存データは変更していません。空き容量を確認してください。');return false;}}
function toast(s){const el=$('#toast');el.textContent=s;el.classList.add('show');clearTimeout(window._toast);window._toast=setTimeout(()=>el.classList.remove('show'),2600);}
function header(t){$('#page-title').textContent=t;$('#updated-at').textContent=data.profile?.updatedAt||'Nintendo未連携';}
function dataNotice(){if(!data.profile?.name)return '<div class="data-notice">Nintendo Account未連携です。連携機能の準備が整うまでは、実データの取得・送信は行いません。保存済みデータがある場合は端末内から表示します。<button data-action="auth-info">連携について</button></div>';return '';}
function title(t,r=''){return '<div class="section-heading"><h2>'+t+'</h2><span>'+r+'</span></div>';}
function card(x,c=''){return '<section class="card '+c+'">'+x+'</section>';}
function avatar(n,small=false){return '<span class="avatar '+(small?'avatar-sm':'')+'">'+(icon('person'))+'</span>';}
function playerPage(){
 header('プレイヤー');
 const p=data.profile||{},friends=data.friends||[];
 const playing=f=>!!f.online&&/マッチ|バイト|プレイ中|フェス/i.test(f.status||'');
 const online=f=>!!f.online;
 const sorted=friends.map((f,i)=>({...f,_order:i})).sort((a,b)=>{const rank=f=>playing(f)?0:online(f)?1:2;return rank(a)-rank(b)||a._order-b._order;});
 const on=friends.filter(online).length,playingCount=friends.filter(playing).length;
 const profileCard=p.name?
 '<button class="profile-cover profile-cover-button" data-action="profile"><span class="profile-avatar-large">'+icon('person')+'</span><span class="profile-main"><span class="eyebrow">PLAYER PROFILE</span><strong>'+fmt(p.name)+'</strong><span class="profile-title">'+fmt(p.title)+'</span><span class="badge-row">'+(p.badges||[]).map(x=>'<span class="mini-badge">'+fmt(x)+'</span>').join('')+'</span></span><span class="round-action">'+icon('chevron_right')+'</span></button>'+
 card('<div class="profile-meta"><div><span>プレート</span><b>'+fmt(p.plate)+'</b></div><div><span>最終更新</span><b>'+fmt(p.updatedAt)+'</b></div></div>'):
 card('<div class="profile-empty"><span class="profile-avatar-large">'+icon('person')+'</span><div><b>プロフィールデータがありません</b><small>Nintendo Accountを連携すると、取得できたプロフィール情報がここに表示されます。</small></div><button class="wide-button" data-action="auth-info">連携について</button></div>');
 const friendRows=sorted.map(f=>'<div class="friend-row friend-row-rich">'+avatar(f.name,true)+'<div class="friend-info"><b>'+fmt(f.name)+'</b><small>'+fmt(f.status||(f.online?'オンライン':'オフライン'))+'</small></div><span class="friend-state '+(playing(f)?'playing':online(f)?'on':'off')+'">'+(playing(f)?'プレイ中':online(f)?'オンライン':'オフライン')+'</span></div>').join('');
 const summary=friends.length?'<div class="friend-summary"><div><strong>'+friends.length+'</strong><span>フレンド</span></div><div><strong>'+on+'</strong><span>オンライン</span></div><div><strong>'+playingCount+'</strong><span>プレイ中</span></div></div>':'';
 return dataNotice()+profileCard+summary+title('フレンド',friends.length?'オンライン '+on+' / '+friends.length+'人':'')+card(friendRows||'<div class="empty">フレンドがいません</div>');
}
function salmonOwnPlayer(r){
 const profile=data.profile||{};
 const ownName=String(profile.name||profile.nickname||profile.playerName||'').trim();
 const candidates=[];
 if(Array.isArray(r.players))candidates.push(...r.players);
 for(const w of r.waves||[])if(Array.isArray(w.players))candidates.push(...w.players);
 const objects=candidates.filter(p=>p&&typeof p==='object'&&!Array.isArray(p));
 return objects.find(p=>{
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
 const own=salmonOwnPlayer(r),values=[];
 if(own){
  const v=own.special??own.specialWeapon??own.assignedSpecial;
  if(typeof v==='string'&&v)values.push(v);
 }
 return [...new Set(values)];
}
function filterBar(kind){const rows=kind==='battle'?data.battles:data.jobs,defs=kind==='battle'?[['battleType','バトルの種類'],['rule','ルール'],['stage','ステージ'],['weapon','ブキ']]:[['type','バイトの種類'],['stage','ステージ'],['special','スペシャル']];return '<div class="filters">'+defs.map(([k,l])=>{const vals=[...new Set(k==='special'?rows.flatMap(salmonSpecials):rows.map(x=>x[k]).filter(Boolean))];return '<select class="filter-select" data-filter="'+k+'"><option value="">'+l+'</option>'+vals.map(v=>'<option value="'+esc(v)+'" '+(filter[k]===v?'selected':'')+'>'+fmt(v)+'</option>').join('')+'</select>';}).join('')+'<button class="filter-clear" data-action="clear-filter">リセット</button></div>';}
function recordRow(r,k){
const win=/WIN|勝ち|成功/i.test(r.result);
const label=k==='battle'?(r.battleType+' ・ '+r.rule):(r.type+' ・ 危険度 '+r.danger+'%');
const score=k==='battle'?(r.myPercent!==undefined?r.myPercent+'% : '+r.opponentPercent+'%':(r.myCount!==undefined?r.myCount+' - '+r.opponentCount:(r.kill+' K / '+r.death+' D'))):(r.gold+' 金イクラ');
const secondary=k==='battle'?'K '+fmt(r.kill)+'　D '+fmt(r.death)+'　SP '+fmt(r.specials):'WAVE '+(r.waves||[]).length+'　赤イクラ '+fmt(r.red);
const ink=k==='battle'?'<span class="record-ink"><i style="background:'+esc(r.myInkColor||'#ed3989')+'"></i><i style="background:'+esc(r.opponentInkColor||'#25b9d4')+'"></i></span>':'';
return '<button class="record record-rich" data-open="'+k+'" data-id="'+r.id+'"><span class="result-symbol '+(win?'win':'lose')+'">'+icon(win?'check':'close')+'</span><span class="record-copy"><b>'+fmt(r.stage)+'</b><small>'+fmt(label)+'</small><span class="record-score">'+fmt(score)+'</span><small>'+fmt(secondary)+'</small></span><span class="record-trailing">'+ink+'<span class="result-pill '+(win?'win':'lose')+'">'+fmt(r.result)+'</span>'+icon('chevron_right')+'</span></button>';
}
function listPage(k){
 header(k==='battle'?'バトル':'サーモンラン');
 const source=k==='battle'?data.battles:data.jobs;
 const rows=source.filter(r=>Object.entries(filter).every(([a,v])=>!v||(a==='special'?salmonSpecials(r).includes(v):String(r[a]||'')===v))).sort((a,b)=>String(b.date||'').localeCompare(String(a.date||'')));
 let html=dataNotice()+'<div class="list-intro"><div><strong>'+rows.length+'</strong><span>件の記録</span></div><span>'+(k==='battle'?'BATTLE HISTORY':'SALMON RUN HISTORY')+'</span></div>'+filterBar(k);
 let last='';
 for(const r of rows){const day=String(r.date||'').slice(0,10);if(day!==last){html+=title(day);last=day;}html+=card(recordRow(r,k),'record-card');}
 if(!rows.length)html+=card(source.length?'条件に一致する記録がありません':(k==='battle'?'バトルデータがありません':'サーモンランのデータがありません')+'。Nintendo Account連携後、取得できた記録がここに表示されます。','empty-state-card');
 return html;
}
function battleDetail(r){
 header('バトル詳細');
 const ordered=[...data.battles].sort((a,b)=>String(a.date||'').localeCompare(String(b.date||'')));
 const idx=ordered.findIndex(x=>x.id===r.id),players=Array.isArray(r.players)?r.players:[];
 const percent=r.myPercent!==undefined&&r.myPercent!==null;
 const left=percent?r.myPercent:r.myCount,right=percent?r.opponentPercent:r.opponentCount;
 const ko=!!(r.knockout||r.isKnockout||/ノックアウト|K\.O\.|KO/i.test(String(r.result||'')))||(!percent&&right!==undefined&&right!==null&&Number(right)===0);
 const myColor=r.myInkColor||'#ed3989',enemyColor=r.opponentInkColor||'#25b9d4',selfName=data.profile?.name;
 const teamOf=(p,i)=>{const v=String(p.team||p.teamType||'').toLowerCase();if(['my','self','own','ours','myteam','自分','自分のチーム'].includes(v))return 0;if(['opponent','enemy','rival','theirs','相手','相手チーム'].includes(v))return 1;return i<4?0:1;};
 const teams=[players.map((p,i)=>({p,i})).filter(x=>teamOf(x.p,x.i)===0),players.map((p,i)=>({p,i})).filter(x=>teamOf(x.p,x.i)===1)];
 const playerRows=players.length?teams.map((team,t)=>'<div class="battle-team" style="--team-color:'+(t===0?myColor:enemyColor)+'"><div class="battle-team-heading"><i></i><b>'+(t===0?'自分のチーム':'相手チーム')+'</b><small>'+team.length+'人</small></div>'+team.map(({p,i})=>{const self=p.name===selfName||p.isSelf===true||p.isMe===true||p.isMyself===true;return '<button class="battle-player '+(self?'self':'')+'" data-player="'+i+'"><span class="player-rank">'+icon('person')+'</span>'+avatar(p.name,true)+'<span class="player-info"><b>'+(p.title?'<small class="player-title">'+fmt(p.title)+'</small>':'')+fmt(p.name)+'</b><small>'+fmt(p.weapon)+'</small></span><span class="player-stats">K '+fmt(p.kill)+'　D '+fmt(p.death)+'<small>SP '+fmt(p.specials)+'　'+fmt(p.paint)+'p</small></span>'+icon('chevron_right')+'</button>';}).join('')+'</div>').join(''):'<div class="empty">参加者情報がありません</div>';
 const leftValue=left===undefined||left===null?(ko?0:'—'):left,rightValue=right===undefined||right===null?(ko?0:'—'):right;
 const ratio=percent?'<div class="battle-ratio-label"><b>'+fmt(leftValue)+'%</b><span>割合</span><b>'+fmt(rightValue)+'%</b></div><div class="battle-ratio"><i style="width:'+Math.max(0,Math.min(100,Number(left)||0))+'%;background:'+myColor+'"></i><i style="width:'+Math.max(0,Math.min(100,Number(right)||0))+'%;background:'+enemyColor+'"></i></div>':'<div class="battle-ratio-label"><b>'+fmt(leftValue)+'</b><span>カウント</span><b>'+fmt(rightValue)+'</b></div><div class="battle-ratio"><i style="width:'+Math.max(0,Math.min(100,(Number(left)||0)/Math.max(1,(Number(left)||0)+(Number(right)||0))*100))+'%;background:'+myColor+'"></i><i style="width:'+Math.max(0,Math.min(100,(Number(right)||0)/Math.max(1,(Number(left)||0)+(Number(right)||0))*100))+'%;background:'+enemyColor+'"></i></div>';
 const awards=Array.isArray(r.awards)?r.awards:[];
 return '<div class="detail-toolbar"><button class="back-button" data-action="back">'+icon('arrow_back')+' 戻る</button><b>'+fmt(r.date)+'</b><div><button class="mini-icon" data-action="prev" '+(idx===ordered.length-1?'disabled':'')+'>'+icon('chevron_left')+'</button><button class="mini-icon" data-action="next" '+(idx===0?'disabled':'')+'>'+icon('chevron_right')+'</button></div></div>'+
 '<section class="battle-stage-hero" style="--my-ink:'+myColor+';--enemy-ink:'+enemyColor+'"><div class="stage-labels"><span>'+fmt(r.battleType)+'</span><span>／</span><span>'+fmt(r.rule)+'</span></div><div class="stage-hero-name">'+fmt(r.stage)+'</div><div class="stage-hero-result">'+fmt(r.result)+'</div></section>'+
 card('<div class="score-head"><span>自分のチーム</span><span>相手チーム</span></div><div class="score-values"><b style="color:'+myColor+'">'+fmt(leftValue)+(percent?'%':'')+'</b><b style="color:'+enemyColor+'">'+fmt(rightValue)+(percent?'%':'')+'</b></div>'+ratio+(ko?'<div class="ko-label">ノックアウト!!</div>':''),'battle-score-card')+
 title('参加プレイヤー',players.length+'人')+playerRows+
 (awards.length?title('表彰','自分の表彰')+card(awards.map(x=>'<div class="award-row">'+icon('military_tech')+fmt(x)+'</div>').join('')):'');
}
function playerDetail(p){
 header(p.name||p.playerName||'プレイヤー詳細');
 const isSalmon=!!(detail?.parent?.kind==='salmon'||p._waveIndex!==undefined);
 const gear=p.gear||p.gears||{},slots=[['頭','head'],['服','clothes'],['靴','shoes']];
 const battleStats=[['キル',p.kill,'swords'],['デス',p.death,'close'],['スペシャル',p.specials,'bolt'],['塗りポイント',p.paint,'format_paint']];
 const hasBattleStats=battleStats.some(x=>x[1]!==undefined&&x[1]!==null);
 const salmonStats=[['金イクラ',p.gold??p.goldEggs??p.goldenEggs,'egg'],['赤イクラ',p.red??p.redEggs??p.powerEggs,'water_drop'],['救助',p.rescue??p.rescues??p.revives,'favorite'],['デス',p.death??p.deaths,'close']];
 const boss=p.bosses||p.bossCounts||{};
 const bossEntries=boss&&typeof boss==='object'&&!Array.isArray(boss)?Object.entries(boss):[];
 const personalBossCount=p.bossCount??p.bossKills??p.defeatedBosses;
 if(personalBossCount!==undefined&&personalBossCount!==null)salmonStats.push(['オオモノシャケ',personalBossCount,'target']);
 const hasSalmonStats=salmonStats.some(x=>x[1]!==undefined&&x[1]!==null)||bossEntries.length>0;
 const bossStats=bossEntries.map(([name,value])=>{
  let label=value&&typeof value==='object'?(value.count??value.defeated??value.total??'—'):'';
  if(value&&typeof value==='object'&&value.self!==undefined&&value.total!==undefined)label=String(value.count??value.total)+'<'+String(value.self)+' >/'+String(value.total);
  else if(value&&typeof value==='object')label=value.count??value.defeated??value.total??'—';
  else label=value;
  return '<div class="boss-stat"><span>'+fmt(name)+'</span><b>'+fmt(label)+'</b></div>';
 }).join('');
 const weapons=Array.isArray(p.weapons)?p.weapons:(p.weapon?[p.weapon]:[]);
 const weaponLabel=x=>typeof x==='string'?x:(x&&typeof x==='object'?(x.name||x.weaponName||x.label||'—'):'—');
 const badgeList=Array.isArray(p.badges)?p.badges:[];
 const gearCard=slots.map(([label,key])=>{
  const g=gear[key]&&typeof gear[key]==='object'?gear[key]:{};
  const raw=g.powers||g.abilities||[];
  const powers=Array.isArray(raw)?raw:(typeof raw==='string'?[raw]:[]);
  return '<div class="gear-slot"><div class="gear-image">'+icon('checkroom')+'</div><small>'+label+'</small><b>'+fmt(g.name||g.gearName)+'</b><span>'+(powers.length?powers.map(x=>typeof x==='string'?fmt(x):fmt(x?.name||x?.ability||x)).join(' ・ '):'')+'</span></div>';
 }).join('');
 const common=card('<div class="player-profile">'+avatar(p.name||p.playerName)+'<div><div class="eyebrow">PLAYER</div><h2>'+fmt(p.name||p.playerName||p.nickname)+'</h2><p>'+fmt(p.title)+'</p><small>'+fmt(p.special?'支給スペシャル：'+weaponLabel(p.special):'')+'</small></div></div><div class="player-cosmetics"><div><small>プレート</small><b>'+fmt(p.plate)+'</b></div><div><small>バッジ</small><b>'+(badgeList.length?badgeList.map(x=>fmt(typeof x==='string'?x:(x?.name||x?.label))).join(' ・ '):'—')+'</b></div></div>');
 const salmonSection=hasSalmonStats?title('サーモンランの成績')+card('<div class="metric-grid">'+salmonStats.map(x=>'<div class="metric"><span>'+icon(x[2])+'</span><small>'+x[0]+'</small><b>'+fmt(x[1])+'</b></div>').join('')+'</div>')+(bossStats?title('オオモノシャケ撃破数')+card(bossStats):''):'';
 const battleSection=hasBattleStats?title('このバトルの成績')+card('<div class="metric-grid">'+battleStats.map(x=>'<div class="metric"><span>'+icon(x[2])+'</span><small>'+x[0]+'</small><b>'+fmt(x[1])+'</b></div>').join('')+'</div>'):'';
 const gearSection=!isSalmon?(title('ブキ構成')+card('<div class="weapon-detail"><div class="weapon-mark">'+icon('sports_esports')+'</div><div><small>メインウェポン</small><b>'+fmt(weaponLabel(p.weapon))+'</b></div><div><small>サブ・スペシャル</small><b>'+fmt(weaponLabel(p.sub))+' / '+fmt(weaponLabel(p.special))+'</b></div></div>')+title('ギア')+card('<div class="gear-grid">'+gearCard+'</div>')):'';
 const salmonWeapons=isSalmon&&weapons.length?title('今回のブキ')+card(weapons.map(x=>'<span class="ikaring-player-tag">'+fmt(weaponLabel(x))+'</span>').join('')):'';
 return '<div class="detail-toolbar"><button class="back-button" data-action="back">'+icon('arrow_back')+' 戻る</button><b>'+fmt(p.name||p.playerName||'プレイヤー詳細')+'</b></div>'+common+salmonSection+battleSection+gearSection+salmonWeapons;
}
function listSalmonPlayers(r){const map=new Map(),add=p=>{if(!p)return;const x=typeof p==='string'?{name:p}:p;if(!x||typeof x!=='object')return;const n=String(x.name||x.playerName||x.nickname||'');if(n)map.set(n,{...(map.get(n)||{}),...x,name:n});};if(Array.isArray(r.players)&&r.players.length)r.players.forEach(add);else (r.waves||[]).forEach(w=>(w.players||[]).forEach(add));return [...map.values()].slice(0,4);}
function salmonDetail(r){
 header('バイト詳細');
 const waves=Array.isArray(r.waves)?r.waves:[];
 const success=/成功|クリア/i.test(String(r.result||''));
 const num=(...values)=>{for(const v of values)if(v!==undefined&&v!==null&&v!==''&&Number.isFinite(Number(v)))return Number(v);return null;};
 const first=(obj,keys)=>{for(const k of keys)if(obj&&obj[k]!==undefined&&obj[k]!==null&&obj[k]!=='')return obj[k];return null;};
 const players=listSalmonPlayers(r);
 const playerRow=(p,wi,pi)=>{const weapons=Array.isArray(p.weapons)?p.weapons:(p.weapon?[p.weapon]:[]),special=first(p,['special','specialWeapon','assignedSpecial']),boss=num(p.bossCount,p.bossKills,p.defeatedBosses,p.totalBosses),stats=[['egg',first(p,['gold','goldEggs','goldenEggs','golden_eggs'])],['water_drop',first(p,['red','redEggs','powerEggs','red_eggs'])],['favorite',first(p,['rescue','rescues','revive','revives'])],['close',first(p,['death','deaths'])]],tags=[...weapons.map(x=>'<span class="ikaring-player-tag">'+fmt(x)+'</span>'),...(special?['<span class="ikaring-player-tag special">'+fmt(special)+'</span>']:[])].join('');return '<button class="ikaring-result-player" data-job-wave-player="'+wi+':'+pi+'"><span class="ikaring-result-player-main"><b>'+fmt(p.name||p.playerName||p.nickname)+'</b><small>'+(boss!==null?'オオモノシャケ x'+fmt(boss):'プレイヤー成績')+'</small></span><span class="ikaring-result-equipment">'+(tags||'<span class="ikaring-player-tag">ブキ情報なし</span>')+'</span><span class="ikaring-result-stats">'+stats.map(([ic,v])=>'<span>'+icon(ic)+'<b>'+fmt(v)+'</b></span>').join('')+'</span></button>';};
 const topMetrics=[['バイトスコア',first(r,['score','jobScore','job_score'])],['評価レート',first(r,['evaluation','rating','grade'])],['クリアボーナス',first(r,['clearBonus','clear_bonus','bonus'])]].filter(x=>x[1]!==null);
 const top=topMetrics.length?'<div class="ikaring-top-metrics">'+topMetrics.map(x=>'<div><small>'+x[0]+'</small><b>'+fmt(x[1])+'</b></div>').join('')+'</div>':'';
 const waveCards=waves.map((w,i)=>{const quota=num(w.quota,w.norm),delivered=num(w.delivered,w.deliveries,w.goldEggs,w.gold),tide=first(w,['tide','waterLevel','water_level']),waveEggs=num(w.gold,w.goldEggs,w.goldenEggs),special=first(w,['special','specialWave','special_wave']),cleared=!!(w.cleared||w.isClear||w.success)||(quota!==null&&delivered!==null&&delivered>=quota),wavePlayers=Array.isArray(w.players)?w.players.slice(0,4):[];return '<section class="ikaring-wave-column"><div class="ikaring-wave-heading"><b>WAVE '+(i+1)+'</b>'+(cleared?'<span>GJ!</span>':'')+'</div><div class="ikaring-wave-score"><strong>'+fmt(delivered)+'<small>/'+fmt(quota)+'</small></strong></div><div class="ikaring-wave-tide">'+fmt(tide)+'</div><div class="ikaring-wave-eggs">'+icon('egg')+' <b>'+fmt(waveEggs)+'</b></div>'+(special?'<div class="ikaring-wave-special">'+fmt(special)+'</div>':'')+(wavePlayers.length?'<div class="ikaring-wave-players">'+wavePlayers.map((p,pi)=>{const x=typeof p==='string'?{name:p}:p;return '<button data-job-wave-player="'+i+':'+pi+'">'+fmt(x.name||x.playerName||x.nickname)+'</button>';}).join('')+'</div>':'')+'</section>';}).join('');
 const bossObj=r.bosses&&typeof r.bosses==='object'?r.bosses:{};
 const bossNames=['バクダン','ヘビ','テッキュウ','ダイバー','ナベブタ','モグラ','ハシラ','コウモリ','タワー','カタパッド','ドスコイ','キンシャケ'];
 const bossValues=bossNames.filter(k=>bossObj[k]!==undefined).map(k=>'<div class="ikaring-boss-item"><span>'+fmt(k)+'</span><b>'+fmt(bossObj[k])+'</b></div>');
 const bossSection=Object.keys(bossObj).length?title('倒したオオモノシャケ')+card('<div class="ikaring-boss-grid">'+(bossValues.length?bossValues.join(''):Object.entries(bossObj).map(([k,v])=>'<div class="ikaring-boss-item"><span>'+fmt(k)+'</span><b>'+fmt(v)+'</b></div>').join(''))+'</div>'):'';
 const summary='<div class="ikaring-job-summary"><div><small>'+fmt(r.type)+' ・ '+fmt(r.date)+'</small><h2>'+fmt(r.stage)+'</h2></div><span class="job-result '+(success?'success':'failed')+'">'+fmt(r.result)+'</span><div class="ikaring-danger"><small>危険度</small><b>'+fmt(r.danger)+'%</b></div></div>';
 return '<div class="detail-toolbar"><button class="back-button" data-action="back">'+icon('arrow_back')+' 戻る</button><b>バイト詳細</b></div>'+card(summary+top,'salmon-detail-overview')+'<div class="ikaring-wave-grid">'+(waveCards||'<div class="empty">WAVE情報がありません</div>')+'</div>'+title('プレイヤー成績','4人')+'<section class="ikaring-result-player-list">'+(players.length?players.map((p,i)=>playerRow(p,-1,i)).join(''):'<div class="empty">プレイヤー情報がありません</div>')+'</section>'+bossSection;
}function avg(rows,k){const a=rows.map(x=>x[k]).filter(v=>v!==null&&v!==undefined&&v!==''&&Number.isFinite(Number(v))).map(Number);return a.length?(a.reduce((s,v)=>s+v,0)/a.length).toFixed(1):'—';}
function totalRatio(rows,numerator,denominator){let n=0,d=0,count=0;for(const r of rows){const x=r[numerator],y=r[denominator];if(x===null||x===undefined||x===''||y===null||y===undefined||y===''||!Number.isFinite(Number(x))||!Number.isFinite(Number(y)))continue;n+=Number(x);d+=Number(y);count++;}return count&&d>0?(n/d).toFixed(2):'—';}
function analysisPage(){
header('分析');
const battle=analysisMode==='battle';
const rawSource=battle?data.battles:data.jobs;
const dimensions=battle?[['period','期間'],['battleType','モード'],['rule','ルール'],['stage','ステージ'],['weapon','ブキ'],['award','表彰'],['inkColor','インク色']]:[['period','期間'],['type','バイトの種類'],['stage','ステージ'],['special','スペシャル']];
const valuesFor=(row,key)=>{
 if(key==='period')return String(row.date||'').slice(0,7)||'';
 if(key==='award')return Array.isArray(row.awards)?row.awards:[];
 if(key==='inkColor')return [row.myInkColor,row.opponentInkColor].filter(Boolean);
 if(key==='special')return salmonSpecials(row);
 if(key==='battleType')return [row.battleType||row.mode||''];
 if(key==='type')return [row.type||row.jobType||''];
 if(key==='weapon')return [row.weapon||row.weaponName||''];
 return [row[key]||''];
};
const source=rawSource.filter(row=>dimensions.every(([key])=>!analysisFilters[key]||valuesFor(row,key).some(v=>String(v)===analysisFilters[key])));
const filterControls='<div class="analysis-filter-grid">'+dimensions.map(([key,label])=>{
 const vals=[...new Set(rawSource.flatMap(row=>valuesFor(row,key)).filter(Boolean).map(String))].sort((a,b)=>a.localeCompare(b,'ja'));
 return '<label class="analysis-filter"><span>'+label+'</span><select data-analysis-filter="'+key+'"><option value="">すべて</option>'+vals.map(v=>'<option value="'+esc(v)+'" '+(analysisFilters[key]===v?'selected':'')+'>'+fmt(v)+'</option>').join('')+'</select></label>';
 }).join('')+'</div><div class="analysis-filter-actions">'+(Object.values(analysisFilters).some(Boolean)?'<button data-action="clear-analysis-filter">フィルターを解除</button>':'')+'<small>'+source.length+' / '+rawSource.length+' 件</small></div>';
const validNumber=(v)=>v!==undefined&&v!==null&&v!==''&&Number.isFinite(Number(v));
const sum=(rows,keys)=>{let n=0,found=false;rows.forEach(r=>{let v;for(const k of keys){if(validNumber(r[k])){v=Number(r[k]);break;}}if(v!==undefined){n+=v;found=true;}});return found?Math.round(n).toLocaleString('ja-JP'):'—';};
const average=(rows,keys)=>{const a=[];rows.forEach(r=>{for(const k of keys){if(validNumber(r[k])){a.push(Number(r[k]));break;}}});return a.length?(a.reduce((x,y)=>x+y,0)/a.length).toFixed(1):'—';};
const isWin=r=>/WIN|勝ち|勝利/i.test(r.result||'');
const isLose=r=>/LOSE|負け|敗北/i.test(r.result||'');
const wins=source.filter(isWin).length,losses=source.filter(isLose).length,decided=wins+losses;
const rate=decided?Math.round(wins/decided*100):0;
const total=source.length;
const months=[...new Set(source.map(x=>String(x.date||'').slice(0,7)).filter(x=>/^\d{4}-\d{2}$/.test(x)))].sort().reverse();
const month=months[0]||'';
const monthRows=source.filter(x=>String(x.date||'').slice(0,7)===month);
const counts={};monthRows.forEach(x=>{const d=Number(String(x.date||'').slice(8,10));if(d)counts[d]=(counts[d]||0)+1;});
const [yy,mm]=month?month.split('-').map(Number):[new Date().getFullYear(),new Date().getMonth()+1];
const first=new Date(yy,mm-1,1).getDay(),days=new Date(yy,mm,0).getDate();
const calendar=Array.from({length:first},()=>'<span class="calendar-blank"></span>').concat(Array.from({length:days},(_,i)=>{const n=i+1,c=counts[n]||0;return '<span class="calendar-day '+(c?'has-record':'')+'"><i>'+n+'</i>'+(c?'<b>'+c+'</b>':'')+'</span>';})).join('');
const barTotal=Math.max(1,wins+losses),winWidth=wins/barTotal*100,loseWidth=losses/barTotal*100;
if(!battle){
 const filtered=source;
 const ok=r=>/成功|クリア|clear|success/i.test(String(r.result||'')),ng=r=>/失敗|failed|failure/i.test(String(r.result||''));
 const wins=filtered.filter(ok).length,losses=filtered.filter(ng).length,decided=wins+losses,rate=decided?wins/decided*100:0;
 const avgV=(rows,keys)=>{const vals=rows.map(r=>salmonPersonalValue(r,keys)).filter(v=>v!==null);return vals.length?(vals.reduce((x,y)=>x+y,0)/vals.length).toFixed(1):'—';};
 const sumV=(rows,keys)=>{const vals=rows.map(r=>salmonPersonalValue(r,keys)).filter(v=>v!==null);return vals.length?Math.round(vals.reduce((a,b)=>a+b,0)).toLocaleString('ja-JP'):'—';};
 const fields=[['平均金イクラ',['gold','goldEggs'],'egg'],['平均赤イクラ',['red','redEggs'],'water_drop'],['平均救助',['rescue','revives'],'favorite'],['平均デス',['death','deaths'],'close']];
 const metrics=fields.map(([label,keys,ic])=>'<div class="metric"><span>'+icon(ic)+'</span><small>'+label+'</small><b>'+avgV(filtered,keys)+'</b></div>').join('');
 const dimsSR=[['period','期間'],['type','バイトの種類'],['stage','ステージ'],['special','スペシャル']],dim=dimsSR.some(x=>x[0]===analysisDimension)?analysisDimension:'period';
 let groups=[];
 {const map=new Map();filtered.forEach(r=>{if(dim==='wave'){(r.waves||[]).forEach((w,i)=>{const name=String(w.special||w.specialWave||w.special_wave||'通常WAVE');if(!map.has(name))map.set(name,[]);map.get(name).push({job:r,wave:w,index:i});});return;}const names=dim==='period'?[String(r.date||'').slice(0,7)||'未分類']:dim==='special'?salmonSpecials(r):[String(r[dim]||'未分類')];names.forEach(n=>{if(!map.has(n))map.set(n,[]);map.get(n).push(r);});});groups=[...map.entries()].map(([name,rows])=>({name,rows}));}
 groups.sort((x,y)=>y.rows.length-x.rows.length);
 const cards=groups.map(g=>{if(dim==='wave'){const rows=g.rows,clear=e=>{const w=e.wave,q=Number(w.quota),v=Number(w.delivered??w.deliveries??w.goldEggs);return !!(w.cleared||w.isClear||w.success)||(Number.isFinite(q)&&q>0&&Number.isFinite(v)&&v>=q);},cleared=rows.filter(clear).length,failed=rows.length-cleared,rate=rows.length?cleared/rows.length*100:0,avgWave=keys=>{const vals=rows.map(e=>{for(const k of keys)if(validNumber(e.wave?.[k]))return Number(e.wave[k]);return null;}).filter(v=>v!==null);return vals.length?(vals.reduce((a,b)=>a+b,0)/vals.length).toFixed(1):'—';},stages=[...new Set(rows.map(e=>e.job.stage).filter(Boolean))];return '<section class="iw-breakdown-card salmon-analysis-card salmon-wave-analysis-card"><div class="iw-breakdown-heading"><span class="iw-award-icon">'+icon('waves')+'</span><b>'+g.name+'</b><small>'+rows.length+'回</small></div><div class="iw-breakdown-content"><div class="iw-breakdown-win"><small>クリア率</small><strong>'+rate.toFixed(1)+'%</strong><div class="iw-winloss-bar"><i class="win-segment" style="width:'+rate+'%"></i><i class="lose-segment" style="width:'+(100-rate)+'%"></i></div><div class="iw-winloss-label"><b>'+cleared+' クリア</b><b>'+failed+' 未クリア</b></div></div><div class="iw-average"><div class="iw-average-title">平均成績</div><div class="salmon-analysis-averages"><span>'+avgWave(['quota','norm'])+' <small>ノルマ</small></span><span>'+avgWave(['delivered','deliveries','goldEggs'])+' <small>納品数</small></span></div></div></div><small class="salmon-wave-analysis-note">'+(stages.length?'ステージ：'+stages.map(fmt).join('・'):'')+'</small></section>';}const w=g.rows.filter(ok).length,l=g.rows.filter(ng).length,d=w+l,wr=d?w/d*100:0,share=filtered.length?Math.round(g.rows.length/filtered.length*100):0;const avgs=fields.map(([label,keys])=>'<span>'+avgV(g.rows,keys)+' <small>'+label.replace('平均','')+'</small></span>').join('');return '<section class="iw-breakdown-card salmon-analysis-card"><div class="iw-breakdown-heading"><span class="iw-award-icon">'+icon(dim==='special'?'bolt':dim==='stage'?'landscape':dim==='period'?'calendar_month':'sailing')+'</span><b>'+fmt(g.name)+'</b><small>'+g.rows.length+'件・'+share+'%</small></div><div class="iw-breakdown-content"><div class="iw-breakdown-win"><small>成功率</small><strong>'+wr.toFixed(1)+'%</strong><div class="iw-winloss-bar"><i class="win-segment" style="width:'+(d?w/d*100:0)+'%"></i><i class="lose-segment" style="width:'+(d?l/d*100:0)+'%"></i></div><div class="iw-winloss-label"><b>'+w+' 成功</b><b>'+l+' 失敗</b></div></div><div class="iw-average"><div class="iw-average-title">平均成績</div><div class="salmon-analysis-averages">'+avgs+'</div></div></div></section>';}).join('');
 const mth=months[0]||'',mr=filtered.filter(x=>String(x.date||'').slice(0,7)===mth),counts={};mr.forEach(x=>{const d=Number(String(x.date||'').slice(8,10));if(d)counts[d]=(counts[d]||0)+1;});
 const [yy,mm]=mth?mth.split('-').map(Number):[new Date().getFullYear(),new Date().getMonth()+1],first=new Date(yy,mm-1,1).getDay(),days=new Date(yy,mm,0).getDate();
 const calendar=Array.from({length:first},()=>'<span class="calendar-blank"></span>').concat(Array.from({length:days},(_,i)=>{const n=i+1,c=counts[n]||0;return '<span class="calendar-day '+(c?'has-record':'')+'"><i>'+n+'</i>'+(c?'<b>'+c+'</b>':'')+'</span>';})).join('');
 const overview=card('<div class="analysis-overview-head"><div><small>保存したバイト数</small><strong>'+filtered.length+'<em>件</em></strong></div><div class="analysis-month-label">'+(mth?mth.replace('-','年 ')+'月':'—')+'</div></div><div class="calendar-grid calendar-week">'+['日','月','火','水','木','金','土'].map(x=>'<span>'+x+'</span>').join('')+'</div><div class="calendar-grid">'+calendar+'</div><div class="iw-overview-rate"><div><small>成功率</small><strong>'+rate.toFixed(1)+'%</strong></div><div class="iw-overview-result"><div class="iw-overview-label"><b>成功</b><b>失敗</b></div><div class="iw-winloss-bar"><i class="win-segment" style="width:'+(decided?wins/decided*100:0)+'%"></i><i class="lose-segment" style="width:'+(decided?losses/decided*100:0)+'%"></i></div><div class="iw-winloss-label"><b>'+wins+'</b><b>'+losses+'</b></div></div></div><div class="iw-summary-score"><div class="iw-summary-label">平均成績</div><div class="metric-grid">'+metrics+'</div></div><div class="iw-total-score"><div class="iw-summary-label">合計成績</div><div class="iw-total-row"><span>'+sumV(filtered,['gold','goldEggs'])+' <small>金イクラ</small></span><span>'+sumV(filtered,['red','redEggs'])+' <small>赤イクラ</small></span><span>'+sumV(filtered,['rescue','revives'])+' <small>救助</small></span><span>'+sumV(filtered,['death','deaths'])+' <small>デス</small></span></div></div>','iw-analysis-overview salmon-analysis-overview');
 return '<div class="segmented"><button data-analysis="battle">バトル</button><button data-analysis="salmon" class="active">サーモンラン</button></div>'+filterControls+overview+'<div class="iw-dimension-tabs">'+dimsSR.map(([key,label])=>'<button data-analysis-dimension="'+key+'" class="'+(dim===key?'active':'')+'">'+label+'</button>').join('')+'</div><div class="iw-breakdown-list">'+(cards||'<div class="empty">分析できる記録がありません</div>')+'</div>';
}
const dims=[['period','期間'],['battleType','モード'],['rule','ルール'],['stage','ステージ'],['weapon','ブキ'],['award','表彰'],['inkColor','インク色']];
const dimension=dims.some(x=>x[0]===analysisDimension)?analysisDimension:'period';
const dimensionLabel=(key)=>({period:'期間',battleType:'モード',rule:'ルール',stage:'ステージ',weapon:'ブキ',award:'表彰',inkColor:'チーム色'})[key]||key;
let groups=[];
if(dimension==='award'){
 const map=new Map();source.forEach(r=>(r.awards||[]).forEach(a=>{if(!map.has(a))map.set(a,[]);map.get(a).push(r);}));groups=[...map.entries()].map(([name,rows])=>({name,rows}));
}else if(dimension==='inkColor'){
 const map=new Map();source.forEach(r=>{for(const c of [r.myInkColor,r.opponentInkColor].filter(Boolean)){if(!map.has(c))map.set(c,[]);map.get(c).push(r);}});groups=[...map.entries()].map(([name,rows])=>({name,rows}));
}else{
 const key=dimension;
 const map=new Map();source.forEach(r=>{const name=key==='period'?String(r.date||'').slice(0,7):(r[key]||'未分類');if(!map.has(name))map.set(name,[]);map.get(name).push(r);});
 groups=[...map.entries()].map(([name,rows])=>({name,rows}));
}
groups.sort((a,b)=>b.rows.length-a.rows.length);
const averageScore=(rows)=>{
 const kill=average(rows,['kill','kills']),assist=average(rows,['assist','assists']),death=average(rows,['death','deaths']),sp=average(rows,['specials','special']),paint=average(rows,['paint','paintPoint','paintPoints']);
 const kd=totalRatio(rows,'kill','death'),spd=totalRatio(rows,'specials','death'),ptd=totalRatio(rows,'paint','death');
 return '<div class="iw-average"><div class="iw-average-title">平均スコア</div><div class="iw-average-main"><span>'+kill+' <small>&lt;'+assist+'&gt;</small> <i>k</i></span><span>'+death+' <i>d</i></span><span>'+sp+' <i>sp.</i></span><span>'+paint+' <i>pt.</i></span></div><div class="iw-average-sub"><span>'+kd+' <i>k / d</i></span><span>'+spd+' <i>sp. / d</i></span><span>'+ptd+' <i>pt. / d</i></span></div></div>';
};
const groupCards=groups.map(g=>{
 const rows=g.rows,w=rows.filter(isWin).length,l=rows.filter(isLose).length,d=w+l,wr=d?Math.round(w/d*100):0;
 const percent=total?Math.round(rows.length/total*100):0;
 return '<section class="iw-breakdown-card"><div class="iw-breakdown-heading"><span class="iw-award-icon">'+icon(dimension==='award'?'workspace_premium':dimension==='inkColor'?'palette':'sports_esports')+'</span><b>'+fmt(g.name)+'</b><small>'+rows.length+'件・'+percent+'%</small></div><div class="iw-breakdown-content"><div class="iw-breakdown-win"><small>勝率</small><strong>'+wr.toFixed(1)+'%</strong><div class="iw-winloss-bar"><i class="win-segment" style="width:'+(d?w/d*100:0)+'%"></i><i class="lose-segment" style="width:'+(d?l/d*100:0)+'%"></i></div><div class="iw-winloss-label"><b>'+w+'</b><b>'+l+'</b></div></div>'+averageScore(rows)+'</div></section>';
}).join('');
const avgKill=average(source,['kill','kills']),avgAssist=average(source,['assist','assists']),avgDeath=average(source,['death','deaths']),avgSp=average(source,['specials','special']),avgPaint=average(source,['paint','paintPoint','paintPoints']);
const totalStats='<div class="iw-total-row"><span>'+sum(source,['kill','kills'])+' <small>&lt;'+sum(source,['assist','assists'])+'&gt; k</small></span><span>'+sum(source,['death','deaths'])+' <small>d</small></span><span>'+sum(source,['specials','special'])+' <small>special</small></span><span>'+sum(source,['paint','paintPoint','paintPoints'])+' <small>point</small></span></div>';
const overview=card('<div class="analysis-overview-head"><div><small>保存した試合数</small><strong>'+total+'<em>件</em></strong></div><div class="analysis-month-label">'+(month?month.replace('-','年 ')+'月':'—')+'</div></div><div class="calendar-grid calendar-week">'+['日','月','火','水','木','金','土'].map(x=>'<span>'+x+'</span>').join('')+'</div><div class="calendar-grid">'+calendar+'</div><div class="iw-overview-rate"><div><small>勝率</small><strong>'+rate.toFixed(1)+'%</strong></div><div class="iw-overview-result"><div class="iw-overview-label"><b>WIN</b><b>LOSE</b></div><div class="iw-winloss-bar"><i class="win-segment" style="width:'+winWidth+'%"></i><i class="lose-segment" style="width:'+loseWidth+'%"></i></div><div class="iw-winloss-label"><b>'+wins+'</b><b>'+losses+'</b></div></div></div><div class="iw-summary-score"><div class="iw-summary-label">平均スコア</div>'+averageScore(source)+'</div><div class="iw-total-score"><div class="iw-summary-label">合計スコア</div>'+totalStats+'</div>','iw-analysis-overview');
return '<div class="segmented"><button data-analysis="battle" class="active">バトル</button><button data-analysis="salmon">サーモンラン</button></div>'+filterControls+overview+
'<div class="iw-dimension-tabs">'+dims.map(([key,label])=>'<button data-analysis-dimension="'+key+'" class="'+(dimension===key?'active':'')+'">'+label+'</button>').join('')+'</div>'+
'<div class="iw-breakdown-list">'+(groupCards||'<div class="empty">分析できる記録がありません</div>')+'</div>';
}function settingsPage(){
 header('設定');
 const opts=accountList.map(a=>'<option value="'+esc(a.id)+'" '+(a.id===ACCOUNT?'selected':'')+'>'+esc(a.label)+'</option>').join('');
 const themeOptions='<option value="system">端末設定に従う</option><option value="light">ライト</option><option value="dark">ダーク</option>';
 return '<div class="settings-v14">'+
 title('アカウント管理')+
 card('<div class="settings-row"><div><b>Nintendo Account</b><small>現在は未連携です。認証情報の外部送信は行っていません。</small></div><span class="pill">未連携</span></div><div class="settings-row"><div><b>現在の端末内保存領域</b><small>ゲームデータは保存領域ごとに分離されます。</small></div><code>'+esc(ACCOUNT)+'</code></div><label class="field-label" for="account-select">保存領域を切り替え</label><select id="account-select" class="filter-select account-select">'+opts+'</select><button class="wide-button" data-action="add-account">'+icon('person_add')+' 端末内の保存領域を追加</button><button class="wide-button" data-action="auth-info">'+icon('info')+' Nintendo連携と外部送信について</button>')+
 title('端末管理')+
 card('<div class="settings-row"><div><b>この端末</b><small>端末登録・端末間同期はまだ有効化されていません。</small></div><span class="pill">ローカル利用</span></div><div class="settings-row"><div><b>QRペアリング</b><small>登録端末の承認・解除機能は未実装です。</small></div><span class="pill">準備中</span></div>')+
 title('セキュリティ')+
 card('<div class="settings-row"><div><b>アプリ専用パスワード</b><small>端末登録機能と合わせて実装予定です。</small></div><span class="pill">未設定</span></div><div class="settings-row"><div><b>端末セッション</b><small>サーバー認証セッションはまだ発行していません。</small></div><span class="pill">未接続</span></div>')+
 title('データ管理')+
 card('<div class="settings-row"><div><b>最終更新日時</b><small>'+fmt(data.profile?.updatedAt||'実データ未取得')+'</small></div>'+icon('schedule')+'</div><button class="wide-button" data-action="export">'+icon('download')+' バックアップを書き出す</button><button class="wide-button" data-action="restore">'+icon('upload')+' JSON / ZIPから復元</button><button class="wide-button danger-text" data-action="delete">'+icon('delete')+' 保存データを削除</button>')+
 title('表示設定')+
 card('<div class="settings-row"><div><b>テーマ</b><small>ライト・ダーク・端末設定に対応</small></div><select id="theme-select" class="filter-select">'+themeOptions+'</select></div><label class="settings-row settings-toggle"><span><b>コンパクト表示</b><small>カードや一覧の余白を小さくします</small></span><input id="compact-select" type="checkbox" '+(compact?'checked':'')+'></label><label class="settings-row settings-toggle"><span><b>アニメーション</b><small>画面切り替えなどの動きを有効にします</small></span><input id="animation-select" type="checkbox" '+(animations?'checked':'')+'></label>')+
 title('アプリ情報')+
 card('<div class="settings-row"><b>アプリ名</b><span>イカウィジェット3</span></div><div class="settings-row"><b>バージョン</b><span>1.0.0</span></div><div class="settings-row"><b>データ保存</b><span>IndexedDB・端末内</span></div><div class="settings-row"><b>Nintendo連携</b><span>未接続</span></div><div class="settings-row"><b>nxapi</b><span>未接続</span></div><small class="settings-footnote">未接続の外部サービスを利用中として表示しません。</small>')+
 (deleteDialogOpen?deleteDialog():'')+(backupDialogOpen?backupDialog():'');
}
function deleteDialog(){return '<div class="modal-backdrop" role="presentation"><section class="confirm-modal" role="dialog" aria-modal="true" aria-labelledby="delete-title"><h2 id="delete-title">削除するデータを選択</h2><p>選択したデータだけを、この保存領域から削除します。削除したデータは元に戻せません。</p><label class="delete-option"><input type="checkbox" data-delete-all> <b>すべて</b></label><div class="delete-options"><label class="delete-option"><input type="checkbox" data-delete-key="profile"> プロフィール</label><label class="delete-option"><input type="checkbox" data-delete-key="friends"> フレンド</label><label class="delete-option"><input type="checkbox" data-delete-key="battles"> バトル</label><label class="delete-option"><input type="checkbox" data-delete-key="jobs"> サーモンラン</label></div><div class="modal-actions"><button class="secondary-button" data-action="cancel-delete">キャンセル</button><button class="wide-button danger-button" data-action="confirm-delete">選択したデータを削除</button></div></section></div>'; }

const BACKUP_KEYS=['profile','friends','battles','jobs'];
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
  if(Object.keys(files).some(path=>path!=='manifest.json'&&!/^accounts\/[a-zA-Z0-9._-]+\/(profile|friends|battles|jobs)\.json$/.test(path)))throw Error('ZIP内に想定外のファイルがあります');return{format:'InkWidget3Accounts',version:1,accounts};}
 if(m?.format==='InkWidget3'&&m.version===1){const data={};for(const k of m.datasets||[]){if(!BACKUP_KEYS.includes(k)||!Object.prototype.hasOwnProperty.call(files,k+'.json'))throw Error('バックアップ内のデータが不足しています');data[k]=JSON.parse(files[k+'.json']);}return{format:'InkWidget3',version:1,accountId:m.accountId,data};}
 throw Error('未対応のバックアップ形式です');
}
function saveBlob(blob,name){const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1500);}
function backupDialog(){return '<div class="modal-backdrop"><section class="confirm-modal backup-modal" role="dialog" aria-modal="true" aria-labelledby="backup-title"><h2 id="backup-title">バックアップするデータ</h2><p>保存領域とデータを選択してください。1つの保存領域・1種類ならJSON、それ以外はZIP形式で保存します。</p><label class="delete-option"><input type="checkbox" data-backup-accounts-all checked> <b>すべての保存領域</b></label><div class="account-backup-options">'+accountList.map(a=>'<label class="delete-option"><input type="checkbox" data-backup-account="'+esc(a.id)+'" checked> '+esc(a.label)+'</label>').join('')+'</div><label class="delete-option"><input type="checkbox" data-backup-all checked> <b>すべてのデータ</b></label><div class="delete-options"><label class="delete-option"><input type="checkbox" data-backup-key="profile" checked> プロフィール</label><label class="delete-option"><input type="checkbox" data-backup-key="friends" checked> フレンド</label><label class="delete-option"><input type="checkbox" data-backup-key="battles" checked> バトル</label><label class="delete-option"><input type="checkbox" data-backup-key="jobs" checked> サーモンラン</label></div><div class="modal-actions"><button class="secondary-button" data-action="cancel-backup">キャンセル</button><button class="wide-button" data-action="create-backup">バックアップ作成</button></div></section></div>';}
async function createBackup(){const ids=$$('[data-backup-account]:checked').map(x=>x.dataset.backupAccount),keys=$$('[data-backup-key]:checked').map(x=>x.dataset.backupKey);if(!ids.length||!keys.length)return toast('保存領域とデータをそれぞれ1つ以上選択してください');const stamp=new Date().toISOString(),date=stamp.slice(0,10),accounts=[];try{for(const id of ids){const d=id===ACCOUNT?data:await loadAccountData(id);accounts.push({id,label:accountList.find(x=>x.id===id)?.label||id,data:Object.fromEntries(keys.map(k=>[k,d[k]??(k==='profile'?{}:[])]))});}}catch{return toast('保存データを読み込めませんでした。バックアップは作成されていません');}
 if(accounts.length===1&&keys.length===1){const a=accounts[0];saveBlob(new Blob([JSON.stringify({format:'InkWidget3',version:1,accountId:a.id,accountLabel:a.label,exportedAt:stamp,data:a.data},null,2)],{type:'application/json'}),'InkWidget3_'+keys[0]+'_'+date+'.json');}
 else{const manifest={format:'InkWidget3Accounts',version:1,exportedAt:stamp,accounts:accounts.map(a=>({id:a.id,label:a.label,datasets:keys}))},files=[{name:'manifest.json',content:JSON.stringify(manifest,null,2)}];for(const a of accounts)for(const k of keys)files.push({name:'accounts/'+a.id+'/'+k+'.json',content:JSON.stringify(a.data[k],null,2)});if(files.length>500)return toast('選択項目が多すぎます。保存領域を分けてください');saveBlob(new Blob([zipStore(files)],{type:'application/zip'}),'InkWidget3_backup_'+date+'.zip');}backupDialogOpen=false;render();toast('バックアップを作成しました');}
function render(){document.body.classList.toggle('dark',theme==='dark'||(theme==='system'&&matchMedia('(prefers-color-scheme: dark)').matches));document.body.classList.toggle('compact',compact);document.body.classList.toggle('no-motion',!animations);$$('.tab-button').forEach(b=>b.classList.toggle('is-active',b.dataset.tab===mode));let h;if(settings)h=settingsPage();else if(detail?.kind==='battle')h=battleDetail(detail.item);else if(detail?.kind==='salmon')h=salmonDetail(detail.item);else if(detail?.kind==='player')h=playerDetail(detail.item);else if(mode==='player')h=playerPage();else if(mode==='battle'||mode==='salmon')h=listPage(mode);else h=analysisPage();$('#main-content').innerHTML=h;const t=$('#theme-select');if(t)t.value=theme;}
function back(){if(detail?.parent){detail=detail.parent;render();return;}if(detail){detail=null;render();window.scrollTo({top:listScrollTop,behavior:'auto'});return;}settings=false;render();}
function downloadJSON(){const blob=new Blob([JSON.stringify({format:'InkWidget3',version:1,accountId:ACCOUNT,exportedAt:new Date().toISOString(),data},null,2)],{type:'application/json'}),a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download='InkWidget3_backup_'+new Date().toISOString().slice(0,10)+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);toast('バックアップを作成しました');}
async function restore(file){
 if(!file)return;let parsed;try{parsed=file.name.toLowerCase().endsWith('.zip')?await unzipRead(file):JSON.parse(await file.text());}catch(e){toast('バックアップを読み取れませんでした：'+(e.message||'ファイルを確認してください'));return;}
 let targets;if(parsed?.format==='InkWidget3Accounts'&&parsed.version===1)targets=parsed.accounts;else if(parsed?.format==='InkWidget3'&&parsed.version===1&&parsed.data&&typeof parsed.data==='object')targets=[{id:parsed.accountId||ACCOUNT,label:parsed.accountLabel,data:parsed.data}];else{toast('対応していないバックアップ形式です。既存データは変更していません。');return;}
 if(!Array.isArray(targets)||!targets.length||targets.length>100)return toast('保存領域一覧が不正です');const ids=new Set(),validRows=x=>Array.isArray(x)&&x.every(v=>v&&typeof v==='object'&&!Array.isArray(v));
 for(const a of targets){if(!a||typeof a.id!=='string'||!/^[a-zA-Z0-9._-]{1,100}$/.test(a.id)||ids.has(a.id)||!a.data||typeof a.data!=='object'||Array.isArray(a.data))return toast('保存領域情報が不正です');ids.add(a.id);const ks=Object.keys(a.data);if(!ks.length||ks.some(k=>!BACKUP_KEYS.includes(k)))return toast('バックアップ対象が正しくありません');for(const k of ks){const v=a.data[k];if(k==='profile'?(!v||typeof v!=='object'||Array.isArray(v)):!validRows(v))return toast(k+'のデータ形式が正しくありません');}}
 if(!db&&targets.some(x=>x.id!==ACCOUNT))return toast('別の保存領域への復元には端末ストレージが必要です');if(!confirm(targets.length+'個の保存領域のバックアップを復元します。既存データに統合し、現在の画面と選択中の保存領域は変更しません。続行しますか？'))return;
 const registry=new Map(accountList.map(x=>[x.id,x])),updates=[],mergeKnown=(oldValue,newValue)=>{if(newValue===null||newValue===undefined)return oldValue;if(Array.isArray(newValue)){if(!Array.isArray(oldValue))return newValue;const out=[...oldValue],keyOf=x=>x&&typeof x==='object'&&x.id!=null?'id:'+String(x.id):'v:'+JSON.stringify(x),indices=new Map(out.map((x,i)=>[keyOf(x),i]));for(const item of newValue){const key=keyOf(item),at=indices.get(key);if(at===undefined){indices.set(key,out.length);out.push(item);}else if(item&&typeof item==='object'&&!Array.isArray(item))out[at]=mergeKnown(out[at],item);}return out;}if(newValue&&typeof newValue==='object'&&oldValue&&typeof oldValue==='object'&&!Array.isArray(oldValue)){const out={...oldValue};for(const [k,v] of Object.entries(newValue))if(v!==null&&v!==undefined)out[k]=mergeKnown(oldValue[k],v);return out;}return newValue;},identity=x=>x.id!=null?'id:'+String(x.id):'row:'+JSON.stringify(x),merge=(oldRows,newRows)=>{const rows=Array.isArray(oldRows)?oldRows.map(x=>({...x})):[],indices=new Map(rows.map((x,i)=>[identity(x),i]));for(const item of newRows){const key=identity(item),at=indices.get(key);if(at===undefined){indices.set(key,rows.length);rows.push(item);}else rows[at]=mergeKnown(rows[at],item);}return rows;};
 try{for(const a of targets){const old=await loadAccountData(a.id),next={...old};for(const k of Object.keys(a.data))next[k]=k==='profile'?mergeKnown(old.profile||{},a.data.profile):merge(old[k],a.data[k]);updates.push({id:a.id,data:next});registry.set(a.id,{id:a.id,label:String(a.label||registry.get(a.id)?.label||'復元した保存領域').slice(0,40)});}}catch{return toast('既存データを読み込めませんでした。既存データは変更していません');}
 const nextRegistry=[...registry.values()];if(db){try{await new Promise((resolve,reject)=>{const tx=db.transaction(STORE,'readwrite'),st=tx.objectStore(STORE);for(const u of updates)for(const k of BACKUP_KEYS)st.put({key:u.id+':'+k,value:u.data[k]});st.put({key:'__accounts__',value:nextRegistry});tx.oncomplete=resolve;tx.onerror=()=>reject(tx.error||Error('save'));tx.onabort=()=>reject(tx.error||Error('abort'));});}catch{return toast('復元に失敗しました。既存データは保持されています');}}
 else{const current=updates.find(x=>x.id===ACCOUNT);if(!current)return toast('復元先が見つかりません');const before=data;data=current.data;if(!await saveAll()){data=before;render();return;}}
 accountList=nextRegistry;const active=updates.find(x=>x.id===ACCOUNT);if(active)data=active.data;toast('復元完了：'+updates.length+'個の保存領域');render();
}
function authInfo(){alert('Nintendo連携の送信先候補：nxapi公式公開認証補助API（Nintendoとは別の第三者サービス）\n\n送信される可能性がある情報：Nintendo id_token、Coral関連トークン、Coral APIの送受信データ。\n\n目的：Nintendo Switch Online / SplatNet 3の認証補助とゲームデータ取得。\n\nリスク：認証関連情報やアカウントに関係するデータが第三者サービスで処理されます。Nintendoパスワードはアプリに保存しません。\n\n現在は利用登録・許可・認証機能の実装が未完了のため、ここからログインや外部送信は開始できません。利用可能になった場合も、送信前に改めて説明し、明示的な同意を得ます。');}
document.addEventListener('change',e=>{
 if(e.target.matches('[data-delete-all]'))$$('[data-delete-key]').forEach(x=>x.checked=e.target.checked);else if(e.target.matches('[data-delete-key]')){const all=$('[data-delete-all]');if(all)all.checked=$$('[data-delete-key]').every(x=>x.checked);}
 if(e.target.matches('[data-backup-accounts-all]'))$$('[data-backup-account]').forEach(x=>x.checked=e.target.checked);else if(e.target.matches('[data-backup-account]')){const all=$('[data-backup-accounts-all]');if(all)all.checked=$$('[data-backup-account]').every(x=>x.checked);}
 if(e.target.matches('[data-backup-all]'))$$('[data-backup-key]').forEach(x=>x.checked=e.target.checked);else if(e.target.matches('[data-backup-key]')){const all=$('[data-backup-all]');if(all)all.checked=$$('[data-backup-key]').every(x=>x.checked);}
 if(e.target.id==='account-select'){switchAccount(e.target.value);return;}if(e.target.matches('[data-filter]')){filter[e.target.dataset.filter]=e.target.value;render();}if(e.target.matches('[data-analysis-filter]')){analysisFilters[e.target.dataset.analysisFilter]=e.target.value;render();}if(e.target.id==='theme-select'){theme=e.target.value;localStorage.setItem('iw3-theme',theme);render();}if(e.target.id==='compact-select'){compact=e.target.checked;localStorage.setItem('iw3-compact',String(compact));render();}if(e.target.id==='animation-select'){animations=e.target.checked;localStorage.setItem('iw3-animations',String(animations));render();}if(e.target.id==='restore-file'&&e.target.files[0]){restore(e.target.files[0]);e.target.value='';}
});
document.addEventListener('click',e=>{const t=e.target.closest('[data-tab]');if(t){mode=t.dataset.tab;settings=false;detail=null;filter={};localStorage.setItem('iw3-tab',mode);render();return;}const o=e.target.closest('[data-open]');if(o){listScrollTop=window.scrollY;const k=o.dataset.open,arr=k==='battle'?data.battles:data.jobs;detail={kind:k,item:arr.find(x=>x.id===o.dataset.id)};render();return;}const a=e.target.closest('[data-action]')?.dataset.action;if(a){if(a==='back')back();if(a==='profile'){detail={kind:'player',item:{...data.profile}};render();}if(a==='clear-filter'){filter={};render();}if(a==='clear-analysis-filter'){analysisFilters={};render();}if(a==='prev'||a==='next'){const ordered=[...data.battles].sort((x,y)=>String(x.date||'').localeCompare(String(y.date||''))),i=ordered.findIndex(x=>x.id===detail.item.id),n=i+(a==='prev'?1:-1);if(ordered[n]){detail.item=ordered[n];render();}}if(a==='export'){backupDialogOpen=true;render();}if(a==='cancel-backup'){backupDialogOpen=false;render();}if(a==='create-backup'){createBackup();}if(a==='restore')$('#restore-file').click();if(a==='add-account')createLocalAccount();if(a==='auth-info')authInfo();if(a==='delete'){deleteDialogOpen=true;render();}if(a==='cancel-delete'){deleteDialogOpen=false;render();}if(a==='confirm-delete'){const all=$('[data-delete-all]')?.checked;const selected=all?['profile','friends','battles','jobs']:$$('[data-delete-key]:checked').map(x=>x.dataset.deleteKey);if(!selected.length){toast('削除するデータを選択してください');return;}if(!confirm('選択したデータを削除しますか？この操作は元に戻せません。'))return;const before=data;const next={...data};for(const k of selected)next[k]=k==='profile'?{}:[];data=next;saveAll().then(ok=>{if(!ok){data=before;render();return;}deleteDialogOpen=false;toast('選択したデータを削除しました');render();});}return;}const p=e.target.closest('[data-player]');if(p&&detail?.kind==='battle'){detail={kind:'player',item:detail.item.players[Number(p.dataset.player)],parent:detail};render();return;}const wavePlayer=e.target.closest('[data-job-wave-player]');if(wavePlayer&&detail?.kind==='salmon'){const [wi,pi]=wavePlayer.dataset.jobWavePlayer.split(':').map(Number);const p=wi>=0?detail.item.waves?.[wi]?.players?.[pi]:listSalmonPlayers(detail.item)[pi];if(p){const item=typeof p==='string'?{name:p}:{...p};detail={kind:'player',item,parent:detail};render();return;}}});
document.addEventListener('click',e=>{const d=e.target.closest('[data-analysis-dimension]');if(d){analysisDimension=d.dataset.analysisDimension;render();return;}const b=e.target.closest('[data-analysis]');if(b){analysisMode=b.dataset.analysis;analysisDimension='period';analysisFilters={};render();}});
$('#settings-button').addEventListener('click',()=>{settings=!settings;detail=null;render();});
$('#refresh-button').addEventListener('click',()=>toast('実データ更新はNintendo連携の準備完了後に利用できます'));
(async()=>{await load();render();})();