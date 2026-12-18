const $=(s,r=document)=>r.querySelector(s),$$=(s,r=document)=>[...r.querySelectorAll(s)];
const DB='inkwidget3-local',STORE='records';
const ACCOUNT_KEY='iw3-active-account';
const ACCOUNT=localStorage.getItem(ACCOUNT_KEY)||'demo-local';
let deleteDialogOpen=false;
let db=null,mode=localStorage.getItem('iw3-tab')||'player',detail=null,settings=false,analysisMode='battle',filter={},theme=localStorage.getItem('iw3-theme')||'system';
let data={profile:null,friends:[],battles:[],jobs:[]};
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const icon=n=>'<span class="material-symbols-rounded">'+n+'</span>',fmt=v=>v===undefined||v===null||v===''?'—':esc(v);
const demo=()=>({profile:{name:'かなと',title:'海の向こうのイカ',plate:'ネオン・プレート',badges:['バトル好き','サーモンラン好き'],level:87,updatedAt:'サンプルデータ'},friends:[{name:'イカすフレンド',online:true,status:'バンカラマッチ中'},{name:'タコのともだち',online:true,status:'ロビー'},{name:'スプラ仲間',online:true,status:'レギュラーマッチ中'},{name:'インク研究員',online:false,status:'最終オンライン 2時間前'},{name:'クラゲ好き',online:false,status:'最終オンライン 昨日'}],battles:[
{id:'b1',date:'2026-12-18 16:42',battleType:'レギュラーマッチ',rule:'ナワバリバトル',stage:'ユノハナ大渓谷',result:'WIN',myPercent:56.8,opponentPercent:38.2,weapon:'スプラシューター',kill:12,death:5,specials:4,paint:1280,awards:['塗りポイント No.1','味方のジャンプ先 No.1'],players:[['かなと','スプラシューター',12,5,4,1280],['イカすフレンド','N-ZAP85',8,6,3,1102],['タコのともだち','わかばシューター',7,7,4,998],['インク研究員','シャープマーカー',9,5,3,1120],['クラゲ好き','スプラローラー',6,8,2,880],['イカ焼き','52ガロン',8,7,3,1020],['ミズタコ','スプラチャージャー',5,6,2,760],['エビフライ','ホットブラスター',7,8,3,920]].map(p=>({name:p[0],weapon:p[1],kill:p[2],death:p[3],specials:p[4],paint:p[5]}))},
{id:'b2',date:'2026-12-18 15:58',battleType:'バンカラマッチ(オープン)',rule:'ガチエリア',stage:'マテガイ放水路',result:'LOSE',myCount:42,opponentCount:80,weapon:'52ガロン',kill:7,death:9,specials:2,paint:910,awards:[],players:[]},
{id:'b3',date:'2026-12-17 21:12',battleType:'Xマッチ',rule:'ガチヤグラ',stage:'ゴンズイ地区',result:'WIN',myCount:80,opponentCount:35,weapon:'スプラシューター',kill:14,death:4,specials:5,paint:1040,awards:['バトル No.1'],players:[]},
{id:'b4',date:'2026-12-17 20:42',battleType:'バンカラマッチ(チャレンジ)',rule:'ガチホコバトル',stage:'ナメロウ金属',result:'WIN',myCount:80,opponentCount:0,weapon:'スプラシューター',kill:11,death:6,specials:4,paint:990,players:[]},
{id:'b5',date:'2026-12-16 19:20',battleType:'レギュラーマッチ',rule:'ナワバリバトル',stage:'キンメダイ美術館',result:'LOSE',myPercent:43.1,opponentPercent:51.7,weapon:'N-ZAP85',kill:5,death:8,specials:2,paint:870,players:[]}
],jobs:[
{id:'s1',date:'2026-12-18 13:20',type:'通常',stage:'アラマキ砦',result:'成功',danger:185,waves:[{quota:16,delivered:22,tide:'普通',players:['かなと','イカすフレンド','タコのともだち','インク研究員']},{quota:18,delivered:25,tide:'満潮',players:['かなと','イカすフレンド','タコのともだち','インク研究員']},{quota:20,delivered:24,tide:'干潮',special:'グリル発進',players:['かなと','イカすフレンド','タコのともだち','インク研究員']}],gold:71,red:1320,rescue:5,death:2},
{id:'s2',date:'2026-12-17 17:10',type:'BIG RUN',stage:'スメーシーワールド',result:'成功',danger:220,waves:[{quota:18,delivered:24,tide:'干潮',players:['かなと','フレンドA','フレンドB','フレンドC']},{quota:20,delivered:28,tide:'普通',players:['かなと','フレンドA','フレンドB','フレンドC']},{quota:22,delivered:31,tide:'満潮',players:['かなと','フレンドA','フレンドB','フレンドC']},{quota:22,delivered:26,tide:'満潮',special:'ラッシュ',players:['かなと','フレンドA','フレンドB','フレンドC']},{quota:24,delivered:29,tide:'干潮',players:['かなと','フレンドA','フレンドB','フレンドC']}],gold:138,red:2300,rescue:8,death:1},
{id:'s3',date:'2026-12-16 20:00',type:'通常',stage:'ムニ・エール海洋発電所',result:'失敗',danger:160,waves:[{quota:14,delivered:18,tide:'普通',players:['かなと','フレンドA','フレンドB','フレンドC']},{quota:16,delivered:12,tide:'満潮',players:['かなと','フレンドA','フレンドB','フレンドC']}],gold:28,red:810,rescue:2,death:5}
]});
function openDB(){return new Promise((resolve,reject)=>{if(!('indexedDB'in window))return reject(Error('IndexedDB unavailable'));const q=indexedDB.open(DB,3);q.onupgradeneeded=()=>{const d=q.result;let st;if(!d.objectStoreNames.contains(STORE))st=d.createObjectStore(STORE,{keyPath:'key'});else st=q.transaction.objectStore(STORE);if(d.objectStoreNames.contains('kv')){const old=q.transaction.objectStore('kv');old.openCursor().onsuccess=e=>{const cur=e.target.result;if(cur){st.put({key:cur.key,value:cur.value});cur.continue();}}}};q.onsuccess=()=>resolve(q.result);q.onerror=()=>reject(q.error);q.onblocked=()=>reject(Error('database blocked'));});}
function dbGet(key){return new Promise((resolve,reject)=>{const q=db.transaction(STORE).objectStore(STORE).get(key);q.onsuccess=()=>resolve(q.result?.value);q.onerror=()=>reject(q.error);});}
function dbPut(key,value){return new Promise((resolve,reject)=>{const q=db.transaction(STORE,'readwrite').objectStore(STORE).put({key,value});q.onsuccess=()=>resolve();q.onerror=()=>reject(q.error);});}
async function load(){try{db=await openDB();for(const k of Object.keys(data)){const v=await dbGet(ACCOUNT+':'+k);if(v!==undefined)data[k]=v;}if(!data.profile){data=demo();await saveAll();}}catch{try{const raw=localStorage.getItem('iw3-data');data=raw?JSON.parse(raw):demo();}catch{data=demo();}toast('一時データで表示中：端末保存が利用できません');}}
async function saveAll(){try{if(db){await new Promise((resolve,reject)=>{const tx=db.transaction(STORE,'readwrite'),store=tx.objectStore(STORE);for(const k of Object.keys(data))store.put({key:ACCOUNT+':'+k,value:data[k]});tx.oncomplete=resolve;tx.onerror=()=>reject(tx.error||Error('保存に失敗しました'));tx.onabort=()=>reject(tx.error||Error('保存が中断されました'));});}else{localStorage.setItem('iw3-data',JSON.stringify(data));}return true;}catch(e){toast('保存できませんでした。既存データは変更していません。空き容量を確認してください。');return false;}}
function toast(s){const el=$('#toast');el.textContent=s;el.classList.add('show');clearTimeout(window._toast);window._toast=setTimeout(()=>el.classList.remove('show'),2600);}
function header(t){$('#page-title').textContent=t;$('#updated-at').textContent=data.profile?.updatedAt||'サンプルデータ';}
function title(t,r=''){return '<div class="section-heading"><h2>'+t+'</h2><span>'+r+'</span></div>';}
function card(x,c=''){return '<section class="card '+c+'">'+x+'</section>';}
function avatar(n,small=false){return '<span class="avatar '+(small?'avatar-sm':'')+'">'+(icon('person'))+'</span>';}
function playerPage(){
header('プレイヤー');
const p=data.profile||{};
const friends=data.friends||[];
const playing=f=>f.online&&/マッチ|バイト|プレイ中|フェス/i.test(f.status||'');
const online=f=>!!f.online;
const sorted=friends.map((f,i)=>({...f,_order:i})).sort((a,b)=>{
const rank=f=>playing(f)?0:online(f)?1:2;
return rank(a)-rank(b)||a._order-b._order;
});
const on=friends.filter(online).length;
const playingCount=friends.filter(playing).length;
const friendRows=sorted.map(f=>'<div class="friend-row friend-row-rich">'+avatar(f.name,true)+'<div class="friend-info"><b>'+fmt(f.name)+'</b><small>'+fmt(f.status|| (f.online?'オンライン':'オフライン'))+'</small></div><span class="friend-state '+(playing(f)?'playing':online(f)?'on':'off')+'">'+(playing(f)?'プレイ中':online(f)?'オンライン':'オフライン')+'</span></div>').join('');
return '<button class="profile-cover profile-cover-button" data-action="profile"><span class="profile-avatar-large">'+icon('person')+'</span><span class="profile-main"><span class="eyebrow">PLAYER PROFILE</span><strong>'+fmt(p.name)+'</strong><span class="profile-title">'+fmt(p.title)+'</span><span class="badge-row">'+(p.badges||[]).map(x=>'<span class="mini-badge">'+fmt(x)+'</span>').join('')+'</span></span><span class="round-action">'+icon('chevron_right')+'</span></button>'+
card('<div class="profile-meta"><div><span>プレート</span><b>'+fmt(p.plate)+'</b></div><div><span>レベル</span><b>'+fmt(p.level)+'</b></div><div><span>最終更新</span><b>'+fmt(p.updatedAt)+'</b></div></div>')+
'<div class="friend-summary"><div><strong>'+friends.length+'</strong><span>フレンド</span></div><div><strong>'+on+'</strong><span>オンライン</span></div><div><strong>'+playingCount+'</strong><span>プレイ中</span></div></div>'+
title('フレンド','オンライン '+on+' / '+friends.length+'人')+
card(friendRows||'<div class="empty">フレンドがいません</div>');
}
function filterBar(kind){const rows=kind==='battle'?data.battles:data.jobs,defs=kind==='battle'?[['battleType','バトルの種類'],['rule','ルール'],['stage','ステージ'],['weapon','ブキ']]:[['type','バイトの種類'],['stage','ステージ'],['special','スペシャル']];return '<div class="filters">'+defs.map(([k,l])=>{const vals=[...new Set(rows.map(x=>x[k]).filter(Boolean))];return '<select class="filter-select" data-filter="'+k+'"><option value="">'+l+'</option>'+vals.map(v=>'<option '+(filter[k]===v?'selected':'')+'>'+fmt(v)+'</option>').join('')+'</select>';}).join('')+'<button class="filter-clear" data-action="clear-filter">リセット</button></div>';}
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
const rows=source.filter(r=>Object.entries(filter).every(([a,v])=>!v||String(r[a]||'')===v)).sort((a,b)=>b.date.localeCompare(a.date));
let html='<div class="list-intro"><div><strong>'+rows.length+'</strong><span>件の記録</span></div><span>'+ (k==='battle'?'BATTLE HISTORY':'SALMON RUN HISTORY')+'</span></div>'+filterBar(k);
let last='';
for(const r of rows){const day=String(r.date||'').slice(0,10);if(day!==last){html+=title(day);last=day;}html+=card(recordRow(r,k),'record-card');}
return html||'<div class="empty">条件に一致する記録がありません</div>';
}
function battleDetail(r){
header('バトル詳細');
const idx=data.battles.findIndex(x=>x.id===r.id);
const percent=r.myPercent!==undefined;
const left=percent?r.myPercent:r.myCount;
const right=percent?r.opponentPercent:r.opponentCount;
const ko=!percent&&Number(right)===0;
const myColor=r.myInkColor||'#ed3989';
const enemyColor=r.opponentInkColor||'#25b9d4';
const players=r.players||[];
const selfName=data.profile?.name;
const teams=[players.filter((p,i)=>p.team==='my'||p.team==='self'||(p.team===undefined&&i<4)),players.filter((p,i)=>p.team==='opponent'||p.team==='enemy'||(p.team===undefined&&i>=4))];
const playerRows=players.length?teams.map((team,t)=>'<div class="battle-team" style="--team-color:'+(t===0?myColor:enemyColor)+'"><div class="battle-team-heading"><i></i><b>'+(t===0?'自分のチーム':'相手チーム')+'</b><small>'+team.length+'人</small></div>'+team.map(p=>{const self=p.name===selfName;return '<button class="battle-player '+(self?'self':'')+'" data-player="'+players.indexOf(p)+'"><span class="player-rank">'+icon('person')+'</span>'+avatar(p.name,true)+'<span class="player-info"><b>'+(p.title?'<small class="player-title">'+fmt(p.title)+'</small>':'')+fmt(p.name)+'</b><small>'+fmt(p.weapon)+'</small></span><span class="player-stats">K '+fmt(p.kill)+'　D '+fmt(p.death)+'<small>SP '+fmt(p.specials)+'　'+fmt(p.paint)+'p</small></span>'+icon('chevron_right')+'</button>';}).join('')+'</div>').join(''):'<div class="empty">参加者情報がありません</div>';
const bar=percent?'<div class="battle-ratio-label"><b>'+fmt(left)+'%</b><span>塗りポイント割合</span><b>'+fmt(right)+'%</b></div><div class="battle-ratio"><i style="width:'+Math.max(0,Math.min(100,Number(left)||0))+'%;background:'+myColor+'"></i><i style="width:'+Math.max(0,Math.min(100,Number(right)||0))+'%;background:'+enemyColor+'"></i></div>':'<div class="battle-ratio-label"><b>'+fmt(left??(ko?0:'—'))+'</b><span>カウント</span><b>'+fmt(right??0)+'</b></div><div class="battle-ratio"><i style="width:'+Math.max(0,Math.min(100,(Number(left)||0)/Math.max(1,Number(left)+Number(right))*100))+'%;background:'+myColor+'"></i><i style="width:'+Math.max(0,Math.min(100,(Number(right)||0)/Math.max(1,Number(left)+Number(right))*100))+'%;background:'+enemyColor+'"></i></div>';
return '<div class="detail-toolbar"><button class="back-button" data-action="back">'+icon('arrow_back')+' 戻る</button><b>'+fmt(r.date)+'</b><div><button class="mini-icon" data-action="prev" '+(idx===data.battles.length-1?'disabled':'')+'>'+icon('chevron_left')+'</button><button class="mini-icon" data-action="next" '+(idx===0?'disabled':'')+'>'+icon('chevron_right')+'</button></div></div>'+
'<section class="battle-stage-hero" style="--my-ink:'+myColor+';--enemy-ink:'+enemyColor+'"><div class="stage-labels"><span>'+fmt(r.battleType)+'</span><span>／</span><span>'+fmt(r.rule)+'</span></div><div class="stage-hero-name">'+fmt(r.stage)+'</div><div class="stage-hero-result">'+fmt(r.result)+'</div></section>'+
card('<div class="score-head"><span>自分のチーム</span><span>相手チーム</span></div><div class="score-values"><b style="color:'+myColor+'">'+fmt(left??(ko?0:'—'))+(percent?'%':'')+'</b><b style="color:'+enemyColor+'">'+fmt(right??0)+(percent?'%':'')+'</b></div>'+bar+(ko?'<div class="ko-label">ノックアウト!!</div>':''),'battle-score-card')+
title('参加プレイヤー','8人')+(playerRows||'<div class="empty">参加者情報がありません</div>')+
(r.awards?.length?title('表彰','自分の表彰')+card(r.awards.map(x=>'<div class="award-row">'+icon('military_tech')+fmt(x)+'</div>').join('')):'');
}
function playerDetail(p){
header(p.name||'プレイヤー詳細');
const gear=p.gear||p.gears||{};
const slots=[['頭','head'],['服','clothes'],['靴','shoes']];
const stats=[['キル',p.kill,'swords'],['デス',p.death,'close'],['スペシャル',p.specials,'bolt'],['塗りポイント',p.paint,'format_paint']];
const hasStats=['kill','death','specials','paint'].some(k=>p[k]!==undefined);
const gearCard=slots.map(([label,key])=>{const g=gear[key]||{};const powers=g.powers||g.abilities||[];return '<div class="gear-slot"><div class="gear-image">'+icon('checkroom')+'</div><small>'+label+'</small><b>'+fmt(g.name||'未取得')+'</b><span>'+ (powers.length?powers.map(x=>typeof x==='string'?fmt(x):fmt(x.name||x)).join(' ・ '):'ギアパワー未取得')+'</span></div>';}).join('');
return '<div class="detail-toolbar"><button class="back-button" data-action="back">'+icon('arrow_back')+' 戻る</button><b>プレイヤー詳細</b></div>'+
card('<div class="player-profile">'+avatar(p.name)+'<div><div class="eyebrow">PLAYER</div><h2>'+fmt(p.name)+'</h2><p>'+fmt(p.title||'二つ名未取得')+'</p><small>'+fmt(p.weapon)+'</small></div></div><div class="player-cosmetics"><div><small>プレート</small><b>'+fmt(p.plate||'未取得')+'</b></div><div><small>バッジ</small><b>'+((p.badges||[]).length?(p.badges||[]).map(fmt).join(' ・ '):'未取得')+'</b></div></div>')+
(hasStats?title('このバトルの成績')+card('<div class="metric-grid">'+stats.map(x=>'<div class="metric"><span>'+icon(x[2])+'</span><small>'+x[0]+'</small><b>'+fmt(x[1])+'</b></div>').join('')+'</div>'):'')+
title('ブキ構成')+card('<div class="weapon-detail"><div class="weapon-mark">'+icon('sports_esports')+'</div><div><small>メインウェポン</small><b>'+fmt(p.weapon)+'</b></div><div><small>サブ・スペシャル</small><b>'+fmt(p.sub||'未取得')+' / '+fmt(p.special||'未取得')+'</b></div></div>')+
title('ギア')+card('<div class="gear-grid">'+gearCard+'</div>');
}
function salmonDetail(r){
header('バイト詳細');
const danger=Math.max(0,Math.min(333,Number(r.danger)||0));
const waves=r.waves||[];
const bossNames=['バクダン','ヘビ','テッキュウ','ダイバー','ナベブタ','モグラ','ハシラ','コウモリ','タワー','カタパッド','ドスコイ','キンシャケ'];
const bossValues=bossNames.filter(k=>r.bosses&&r.bosses[k]!==undefined).map(k=>'<div class="boss-stat"><span>'+fmt(k)+'</span><b>'+fmt(r.bosses[k])+'</b></div>').join('');
return '<div class="detail-toolbar"><button class="back-button" data-action="back">'+icon('arrow_back')+' 戻る</button><b>'+fmt(r.date)+'</b></div>'+
card('<div class="salmon-summary"><div><div class="eyebrow">'+fmt(r.type)+'</div><h2>'+fmt(r.stage)+'</h2><span class="job-result '+(r.result==='成功'?'success':'failed')+'">'+fmt(r.result)+'</span></div><div class="danger"><small>危険度</small><b>'+danger+'%</b><div class="danger-track"><i style="width:'+Math.min(100,danger/333*100)+'%"></i></div></div></div>')+
title('WAVE','全'+waves.length+' WAVE')+
waves.map((w,i)=>{const quota=Number(w.quota)||0,delivered=Number(w.delivered)||0,rate=quota?Math.min(100,delivered/quota*100):0;const tide=w.tide||'—';const wavePlayers=(w.players||[]).map(p=>{const name=typeof p==='string'?p:p.name;return '<button class="player-chip" data-wave-player="'+esc(name)+'">'+avatar(name,true)+'<span>'+fmt(name)+'</span></button>';}).join('');return card('<div class="wave-head"><b>WAVE '+(i+1)+'</b><span>'+fmt(tide)+'潮'+(w.special?'　·　'+fmt(w.special):'')+'</span></div><div class="wave-quota-row"><div><small>ノルマ</small><b>'+quota+'</b></div><div class="wave-delivered"><small>納品数</small><b>'+delivered+'</b></div><strong class="wave-ratio">'+(quota?Math.round(delivered/quota*100):'—')+'%</strong></div><div class="quota-track"><i style="width:'+rate+'%"></i></div><div class="wave-players-title">参加プレイヤー</div><div class="wave-players">'+wavePlayers+'</div>','wave-card');}).join('')+
title('バイト成績')+card('<div class="metric-grid">'+[['金イクラ',r.gold,'egg'],['赤イクラ',r.red,'water_drop'],['救助',r.rescue,'favorite'],['デス',r.death,'close']].map(x=>'<div class="metric"><span>'+icon(x[2])+'</span><small>'+x[0]+'</small><b>'+fmt(x[1])+'</b></div>').join('')+'</div>')+
(r.bosses?title('オオモノシャケ撃破数')+card((bossValues||Object.entries(r.bosses).map(([k,v])=>'<div class="boss-stat"><span>'+fmt(k)+'</span><b>'+fmt(v)+'</b></div>').join(''))):'');
}
function avg(rows,k){const a=rows.map(x=>Number(x[k])).filter(Number.isFinite);return a.length?(a.reduce((s,v)=>s+v,0)/a.length).toFixed(1):'—';}
function analysisPage(){
header('分析');
const battle=analysisMode==='battle';
const source=battle?data.battles:data.jobs;
const defs=battle?[['period','期間'],['battleType','モード'],['rule','ルール'],['stage','ステージ'],['weapon','ブキ'],['award','表彰'],['inkColor','インク色']]:[['period','期間'],['type','バイトの種類'],['stage','ステージ'],['special','スペシャル']];
const rows=source.filter(r=>defs.every(([key])=>{const v=filter[key];if(!v)return true;if(key==='period')return String(r.date||'').slice(0,7)===v;if(key==='award')return (r.awards||[]).includes(v);if(key==='special')return (r.waves||[]).some(w=>w.special===v);return String(r[key]??'')===v;}));
const wins=battle?rows.filter(x=>/WIN|勝ち/i.test(x.result)).length:rows.filter(x=>x.result==='成功').length;
const rate=rows.length?Math.round(wins/rows.length*100):0;
const metrics=battle?[['平均キル',avg(rows,'kill'),'swords'],['平均デス',avg(rows,'death'),'close'],['平均SP',avg(rows,'specials'),'bolt'],['平均塗り',avg(rows,'paint'),'format_paint']]:[['平均金イクラ',avg(rows,'gold'),'egg'],['平均赤イクラ',avg(rows,'red'),'water_drop'],['平均救助',avg(rows,'rescue'),'favorite'],['平均デス',avg(rows,'death'),'close']];
const monthKeys=[...new Set(source.map(x=>String(x.date||'').slice(0,7)).filter(Boolean))].sort().reverse();
const month=filter.period||monthKeys[0]||'';
const monthRows=source.filter(x=>String(x.date||'').slice(0,7)===month);
const counts={};monthRows.forEach(x=>{const d=String(x.date).slice(8,10);counts[Number(d)]=(counts[Number(d)]||0)+1;});
const [yy,mm]=month?month.split('-').map(Number):[new Date().getFullYear(),new Date().getMonth()+1];
const first=new Date(yy,mm-1,1).getDay(),days=new Date(yy,mm,0).getDate();
const calendar=Array.from({length:first},()=>'<span class="calendar-blank"></span>').concat(Array.from({length:days},(_,i)=>{const n=i+1,c=counts[n]||0;return '<span class="calendar-day '+(c?'has-record':'')+'"><i>'+n+'</i>'+(c?'<b>'+c+'</b>':'')+'</span>';})).join('');
const filterHTML='<div class="filters">'+defs.map(([key,label])=>{let vals=[];if(key==='period')vals=monthKeys;else if(key==='award')vals=[...new Set(source.flatMap(x=>x.awards||[]))];else if(key==='special')vals=[...new Set(source.flatMap(x=>(x.waves||[]).map(w=>w.special).filter(Boolean)))];else if(key==='inkColor')vals=[...new Set(source.flatMap(x=>[x.myInkColor,x.opponentInkColor]).filter(Boolean))];else vals=[...new Set(source.map(x=>x[key]).filter(Boolean))];return '<select class="filter-select" data-filter="'+key+'"><option value="">'+label+'</option>'+vals.map(v=>'<option value="'+esc(v)+'" '+(filter[key]===v?'selected':'')+'>'+fmt(v)+'</option>').join('')+'</select>';}).join('')+'<button class="filter-clear" data-action="clear-filter">リセット</button></div>';
let awards='';
if(battle){const map={};rows.forEach(r=>(r.awards||[]).forEach(name=>{map[name]??={n:0,w:0};map[name].n++;if(/WIN|勝ち/i.test(r.result))map[name].w++;}));awards=Object.entries(map).sort((x,y)=>y[1].n-x[1].n).map(([name,v])=>'<div class="award-analysis-card"><div class="award-analysis-head"><span>'+icon('workspace_premium')+'</span><b>'+fmt(name)+'</b><small>'+v.n+'件</small></div><div class="award-analysis-body"><strong>'+Math.round(v.w/v.n*100)+'%</strong><div><div class="split-bar"><i style="width:'+Math.round(v.w/v.n*100)+'%"></i></div><small>勝率　'+v.w+' WIN / '+(v.n-v.w)+' LOSE</small></div></div></div>').join('');}
return '<div class="segmented"><button data-analysis="battle" class="'+(battle?'active':'')+'">バトル</button><button data-analysis="salmon" class="'+(!battle?'active':'')+'">サーモンラン</button></div>'+
(battle?'<section class="card calendar-card"><div class="calendar-head"><div><small>保存した試合数</small><strong>'+monthRows.length+'<em>件</em></strong></div><b>'+month.replace('-','年 ')+'月</b></div><div class="calendar-grid calendar-week">'+['日','月','火','水','木','金','土'].map(x=>'<span>'+x+'</span>').join('')+'</div><div class="calendar-grid">'+calendar+'</div></section>':'')+
card('<div class="analysis-top"><div><small>'+(battle?'勝率':'成功率')+'</small><strong>'+rate+'%</strong><span>'+rows.length+'件の記録</span></div><div class="analysis-bars"><div class="row"><b>'+(battle?'WIN':'成功')+' '+wins+'</b><b>'+(battle?'LOSE':'失敗')+' '+(rows.length-wins)+'</b></div><div class="split-bar"><i style="width:'+rate+'%"></i></div></div></div>','analysis-card')+
title('平均スコア')+card('<div class="metric-grid">'+metrics.map(x=>'<div class="metric"><span>'+icon(x[2])+'</span><small>'+x[0]+'</small><b>'+x[1]+'</b></div>').join('')+'</div>')+
title('分析フィルター')+filterHTML+
(battle?title('表彰別の分析')+(awards||card('<div class="empty">該当する表彰データがありません</div>')):title('ステージ別の記録')+card(rows.map(x=>'<div class="breakdown"><span>'+fmt(x.stage)+'</span><b>'+fmt(x.result)+'</b></div>').join('')));
}
function settingsPage(){header('設定');return title('アカウント')+card('<div class="settings-row"><div><b>Nintendo Account</b><small>連携は未設定です</small></div><span class="pill">未連携</span></div><div class="settings-row"><div><b>現在の保存領域</b><small>この領域のデータだけを表示・復元します</small></div><code>'+esc(ACCOUNT)+'</code></div><button class="wide-button" data-action="auth-info">連携について</button>')+title('データ')+card('<div class="settings-row"><div><b>最終更新日時</b><small>サンプルデータ</small></div>'+icon('schedule')+'</div><button class="wide-button" data-action="export">'+icon('download')+' バックアップを書き出す</button><button class="wide-button" data-action="restore">'+icon('upload')+' JSONから復元</button><button class="wide-button danger-text" data-action="delete">'+icon('delete')+' 保存データを削除</button>')+(deleteDialogOpen?deleteDialog():'')+title('表示')+card('<div class="settings-row"><b>テーマ</b><select id="theme-select" class="filter-select"><option value="system">端末設定</option><option value="light">ライト</option><option value="dark">ダーク</option></select></div>')+title('アプリ情報')+card('<div class="settings-row"><b>バージョン</b><span>1.0.0</span></div><div class="settings-row"><b>保存方式</b><span>IndexedDB</span></div>');}
function deleteDialog(){return '<div class="modal-backdrop" role="presentation"><section class="confirm-modal" role="dialog" aria-modal="true" aria-labelledby="delete-title"><h2 id="delete-title">削除するデータを選択</h2><p>選択したデータだけを、この保存領域から削除します。削除したデータは元に戻せません。</p><label class="delete-option"><input type="checkbox" data-delete-all> <b>すべて</b></label><div class="delete-options"><label class="delete-option"><input type="checkbox" data-delete-key="profile"> プロフィール</label><label class="delete-option"><input type="checkbox" data-delete-key="friends"> フレンド</label><label class="delete-option"><input type="checkbox" data-delete-key="battles"> バトル</label><label class="delete-option"><input type="checkbox" data-delete-key="jobs"> サーモンラン</label></div><div class="modal-actions"><button class="secondary-button" data-action="cancel-delete">キャンセル</button><button class="wide-button danger-button" data-action="confirm-delete">選択したデータを削除</button></div></section></div>'; }
function render(){document.body.classList.toggle('dark',theme==='dark'||(theme==='system'&&matchMedia('(prefers-color-scheme: dark)').matches));$$('.tab-button').forEach(b=>b.classList.toggle('is-active',b.dataset.tab===mode));let h;if(settings)h=settingsPage();else if(detail?.kind==='battle')h=battleDetail(detail.item);else if(detail?.kind==='salmon')h=salmonDetail(detail.item);else if(detail?.kind==='player')h=playerDetail(detail.item);else if(mode==='player')h=playerPage();else if(mode==='battle'||mode==='salmon')h=listPage(mode);else h=analysisPage();$('#main-content').innerHTML=h;const t=$('#theme-select');if(t)t.value=theme;}
function back(){if(detail?.parent)detail=detail.parent;else if(detail)detail=null;else settings=false;render();}
function downloadJSON(){const blob=new Blob([JSON.stringify({format:'InkWidget3',version:1,accountId:ACCOUNT,exportedAt:new Date().toISOString(),data},null,2)],{type:'application/json'}),a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download='InkWidget3_backup_'+new Date().toISOString().slice(0,10)+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);toast('バックアップを作成しました');}
async function restore(file){if(!file)return;let parsed;try{parsed=JSON.parse(await file.text());}catch{toast('JSONを読み取れませんでした。バックアップファイルを確認してください。');return;}const d=parsed?.data;if(parsed?.accountId&&parsed.accountId!==ACCOUNT){toast('このバックアップは別の保存領域のものです。現在のアカウントのデータは変更していません。');return;}if(parsed?.format!=='InkWidget3'||parsed?.version!==1||!d||typeof d!=='object'||!d.profile||typeof d.profile!=='object'||!Array.isArray(d.friends)||!Array.isArray(d.battles)||!Array.isArray(d.jobs)){toast('対応していないバックアップ形式です。現在のデータは変更していません。');return;}const validRows=a=>a.every(x=>x&&typeof x==='object'&&!Array.isArray(x));if(!validRows(d.friends)||!validRows(d.battles)||!validRows(d.jobs)){toast('バックアップ内のデータ形式が正しくありません。現在のデータは変更していません。');return;}if(!confirm('バックアップのプロフィールを取り込み、フレンド・バトル・バイト履歴を既存データに統合しますか？\n現在の画面と表示中のタブは維持されます。'))return;const identity=x=>x.id!=null?'id:'+String(x.id):'row:'+JSON.stringify(x);const merge=(a,b)=>{const seen=new Set(a.map(identity));return [...a,...b.filter(x=>{const k=identity(x);if(seen.has(k))return false;seen.add(k);return true;})];};const before=data;const candidate={profile:d.profile,friends:merge(data.friends||[],d.friends),battles:merge(data.battles||[],d.battles),jobs:merge(data.jobs||[],d.jobs)};data=candidate;const saved=await saveAll();if(!saved){data=before;render();return;}toast('バックアップを復元しました');render();}
function authInfo(){alert('Nintendo連携は未実装です。送信先・送信情報・目的・リスク・利用許可を確認し、明示的な同意を得る仕組みが整うまで認証情報は送信しません。パスワードを入力・保存することはありません。');}
document.addEventListener('change',e=>{if(e.target.matches('[data-delete-all]'))$('[data-delete-key]').forEach(x=>x.checked=e.target.checked);else if(e.target.matches('[data-delete-key]')){const all=$('[data-delete-all]');if(all)all.checked=$('[data-delete-key]').every(x=>x.checked);}});
document.addEventListener('click',e=>{const t=e.target.closest('[data-tab]');if(t){mode=t.dataset.tab;settings=false;detail=null;filter={};localStorage.setItem('iw3-tab',mode);render();return;}const o=e.target.closest('[data-open]');if(o){const k=o.dataset.open,arr=k==='battle'?data.battles:data.jobs;detail={kind:k,item:arr.find(x=>x.id===o.dataset.id)};render();return;}const a=e.target.closest('[data-action]')?.dataset.action;if(a){if(a==='back')back();if(a==='profile'){detail={kind:'player',item:{...data.profile,kill:0,death:0,specials:0,paint:0}};render();}if(a==='clear-filter'){filter={};render();}if(a==='prev'||a==='next'){const i=data.battles.findIndex(x=>x.id===detail.item.id),n=i+(a==='prev'?1:-1);if(data.battles[n]){detail.item=data.battles[n];render();}}if(a==='export')downloadJSON();if(a==='restore')$('#restore-file').click();if(a==='auth-info')authInfo();if(a==='delete'){deleteDialogOpen=true;render();}if(a==='cancel-delete'){deleteDialogOpen=false;render();}if(a==='confirm-delete'){const all=$('[data-delete-all]')?.checked;const selected=all?['profile','friends','battles','jobs']:$('[data-delete-key]:checked').map(x=>x.dataset.deleteKey);if(!selected.length){toast('削除するデータを選択してください');return;}if(!confirm('選択したデータを削除しますか？この操作は元に戻せません。'))return;const before=data;const next={...data};for(const k of selected)next[k]=k==='profile'?{}:[];data=next;saveAll().then(ok=>{if(!ok){data=before;render();return;}deleteDialogOpen=false;toast('選択したデータを削除しました');render();});}return;}const p=e.target.closest('[data-player]');if(p&&detail?.kind==='battle'){detail={kind:'player',item:detail.item.players[Number(p.dataset.player)],parent:detail};render();return;}const w=e.target.closest('[data-wave-player]');if(w){detail={kind:'player',item:{name:w.dataset.wavePlayer},parent:detail};render();}});
document.addEventListener('change',e=>{if(e.target.matches('[data-filter]')){filter[e.target.dataset.filter]=e.target.value;render();}if(e.target.id==='theme-select'){theme=e.target.value;localStorage.setItem('iw3-theme',theme);render();}if(e.target.id==='restore-file'&&e.target.files[0]){restore(e.target.files[0]);e.target.value='';}});
document.addEventListener('click',e=>{const b=e.target.closest('[data-analysis]');if(b){analysisMode=b.dataset.analysis;filter={};render();}});
$('#settings-button').addEventListener('click',()=>{settings=!settings;detail=null;render();});
$('#refresh-button').addEventListener('click',()=>toast('実データ更新はNintendo連携の準備完了後に利用できます'));
(async()=>{await load();if(!data.profile){data=demo();await saveAll();}render();})();