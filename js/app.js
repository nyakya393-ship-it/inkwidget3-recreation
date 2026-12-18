const $ = (s, r=document) => r.querySelector(s);
const DB='inkwidget3-local', STORE='records';
const titles={player:'プレイヤー',battle:'バトル',salmon:'サーモンラン',analysis:'分析'};
let db, tab='player', detail=null, settingsOpen=false, analysisMode='battle', listScroll=0, filters={};
const memoryStore=new Map();
const prefGet=k=>{try{return localStorage.getItem(k)}catch{return null}};
const prefSet=(k,v)=>{try{localStorage.setItem(k,v)}catch{}};
tab=prefGet('iw3-tab')||'player';
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const fmt=v=>v===undefined||v===null||v===''?'—':esc(v);
const DEMO_DATA={
 profile:{name:'かなと',title:'海の向こうのイカ',updatedAt:'サンプルデータ',plate:'ネオン・プレート',badges:['バトル好き','サーモンラン好き']},
 friends:[
 {id:'f1',name:'イカすフレンド',online:true,status:'バンカラマッチ中'},
 {id:'f2',name:'タコのともだち',online:true,status:'ロビー'},
 {id:'f3',name:'スプラ仲間',online:false,status:'最終オンライン 2時間前'},
 {id:'f4',name:'インク研究員',online:false,status:'最終オンライン 昨日'}
 ],
 battles:[
 {id:'demo-b1',date:'2026-12-18 16:42',battleType:'レギュラーマッチ',mode:'レギュラーマッチ',rule:'ナワバリバトル',stage:'ユノハナ大渓谷',result:'勝ち',myPercent:56.8,opponentPercent:38.2,myCount:'56.8%',opponentCount:'38.2%',weapon:'スプラシューター',kill:12,death:5,specials:4,paint:1280,awards:['塗りポイント No.1','味方のジャンプ先 No.1'],players:[
 {name:'かなと',title:'海の向こうのイカ',weapon:'スプラシューター',kill:12,death:5,specialCount:4,paint:1280},
 {name:'イカすフレンド',weapon:'N-ZAP85',kill:8,death:6,specialCount:3,paint:1102},
 {name:'タコのともだち',weapon:'わかばシューター',kill:5,death:7,specialCount:5,paint:1450},
 {name:'インク研究員',weapon:'スプラローラー',kill:9,death:4,specialCount:2,paint:980},
 {name:'ライバルA',weapon:'シャープマーカー',kill:7,death:8,specialCount:3,paint:1040},
 {name:'ライバルB',weapon:'リッター4K',kill:4,death:6,specialCount:2,paint:620},
 {name:'ライバルC',weapon:'ホットブラスター',kill:6,death:7,specialCount:2,paint:710},
 {name:'ライバルD',weapon:'スプラマニューバー',kill:5,death:8,specialCount:3,paint:890}]},
 {id:'demo-b2',date:'2026-12-18 16:20',battleType:'バンカラマッチ(オープン)',mode:'バンカラマッチ(オープン)',rule:'ガチエリア',stage:'マサバ海峡大橋',result:'負け',myCount:42,opponentCount:75,weapon:'52ガロン',kill:7,death:9,specials:2,paint:980,players:[
 {name:'かなと',weapon:'52ガロン',kill:7,death:9,specialCount:2,paint:980},{name:'イカすフレンド',weapon:'スプラシューター',kill:8,death:7},{name:'タコのともだち',weapon:'ヒッセン',kill:5,death:8},{name:'インク研究員',weapon:'スプラチャージャー',kill:4,death:6},{name:'相手A',weapon:'シャープマーカー',kill:10,death:5},{name:'相手B',weapon:'バケットスロッシャー',kill:7,death:6},{name:'相手C',weapon:'スプラローラー',kill:8,death:5},{name:'相手D',weapon:'N-ZAP85',kill:6,death:7}]},
 {id:'demo-b3',date:'2026-12-18 15:55',battleType:'Xマッチ',mode:'Xマッチ',rule:'ガチヤグラ',stage:'コンブトラック',result:'勝ち',myCount:100,opponentCount:0,weapon:'ジムワイパー',kill:14,death:4,specials:4,paint:1120,players:[{name:'かなと',weapon:'ジムワイパー',kill:14,death:4,specialCount:4,paint:1120}]},
 {id:'demo-b4',date:'2026-12-17 20:15',battleType:'イベントマッチ',mode:'イベントマッチ',rule:'ガチホコバトル',stage:'ナメロウ金属',result:'勝ち',myCount:100,opponentCount:0,weapon:'スプラシューター',kill:10,death:5,specials:3,paint:1050},
 {id:'demo-b5',date:'2026-12-17 19:48',battleType:'フェスマッチ',mode:'フェスマッチ',rule:'トリカラバトル',stage:'ゴンズイ地区',result:'負け',weapon:'わかばシューター',kill:6,death:8,specials:4,paint:1320},
 {id:'demo-b6',date:'2026-12-17 19:20',battleType:'バンカラマッチ(チャレンジ)',mode:'バンカラマッチ(チャレンジ)',rule:'ガチアサリ',stage:'タラポートショッピングパーク',result:'勝ち',myCount:100,opponentCount:0,weapon:'スプラマニューバー',kill:11,death:6,specials:3,paint:990}
 ],
 salmon:[
 {id:'demo-s1',date:'2026-12-18 14:30',stage:'すじこジャンクション跡',jobType:'通常',type:'通常',result:'成功',dangerLevel:185,players:[{name:'かなと',goldEggs:18,powerEggs:1420,rescues:3,deaths:1,bosses:5},{name:'イカすフレンド',goldEggs:22,powerEggs:1580,rescues:2,deaths:0,bosses:4},{name:'タコのともだち',goldEggs:15,powerEggs:1310,rescues:4,deaths:2,bosses:3},{name:'インク研究員',goldEggs:20,powerEggs:1490,rescues:1,deaths:1,bosses:5}],waves:[
 {tide:'満潮',quota:21,delivered:26,players:[{name:'かなと',goldEggs:7,powerEggs:420,rescues:1,deaths:0,bosses:2},{name:'イカすフレンド'},{name:'タコのともだち'},{name:'インク研究員'}]},
 {tide:'普通',quota:23,delivered:25,specialWave:'ラッシュ',players:[{name:'かなと',goldEggs:6,powerEggs:510,rescues:1,deaths:1,bosses:2},{name:'イカすフレンド'},{name:'タコのともだち'},{name:'インク研究員'}]},
 {tide:'干潮',quota:25,delivered:28,players:[{name:'かなと',goldEggs:5,powerEggs:490,rescues:1,deaths:0,bosses:1},{name:'イカすフレンド'},{name:'タコのともだち'},{name:'インク研究員'}]}]},
 {id:'demo-s2',date:'2026-12-17 21:05',stage:'アラマキ砦',jobType:'ビッグラン',type:'ビッグラン',result:'成功',dangerLevel:210,players:[{name:'かなと',goldEggs:34,powerEggs:2250,rescues:2,deaths:1,bosses:8}],waves:[{tide:'満潮',quota:28,delivered:31,players:[{name:'かなと'},{name:'フレンド1'},{name:'フレンド2'},{name:'フレンド3'}]},{tide:'普通',quota:30,delivered:33,players:[{name:'かなと'},{name:'フレンド1'},{name:'フレンド2'},{name:'フレンド3'}]},{tide:'干潮',quota:32,delivered:36,players:[{name:'かなと'},{name:'フレンド1'},{name:'フレンド2'},{name:'フレンド3'}]},{tide:'満潮',quota:34,delivered:35,players:[{name:'かなと'},{name:'フレンド1'},{name:'フレンド2'},{name:'フレンド3'}]},{tide:'普通',quota:36,delivered:38,players:[{name:'かなと'},{name:'フレンド1'},{name:'フレンド2'},{name:'フレンド3'}]}]},
 {id:'demo-s3',date:'2026-12-17 18:40',stage:'ムニ・エール海洋発電所',jobType:'通常',type:'通常',result:'失敗',dangerLevel:165,players:[{name:'かなと',goldEggs:11,powerEggs:980,rescues:1,deaths:4,bosses:3}],waves:[{tide:'普通',quota:18,delivered:20,players:[{name:'かなと'},{name:'フレンド1'},{name:'フレンド2'},{name:'フレンド3'}]},{tide:'満潮',quota:20,delivered:12,players:[{name:'かなと'},{name:'フレンド1'},{name:'フレンド2'},{name:'フレンド3'}]}]}
 ]
};

async function seedDemoData(){
 for(const key of ['profile','friends','battles','salmon']){
  const value=await get(key);
  if(value===undefined||(Array.isArray(value)&&value.length===0)||(key==='profile'&&!value?.name))await put(key,DEMO_DATA[key]);
 }
 await put('demo-seeded',true);
}
let storageMode='indexeddb';
const openDB=()=>new Promise((ok,no)=>{
 try{
  if(!window.indexedDB)throw new Error('IndexedDB unavailable');
  // v2: kv/records の保存領域名不一致を解消し、旧 kv の内容を records へ移行する。
  const q=indexedDB.open(DB,2);
  q.onupgradeneeded=event=>{
   const d=q.result,tx=q.transaction;
   if(!d.objectStoreNames.contains(STORE))d.createObjectStore(STORE);
   if(d.objectStoreNames.contains('kv')){
    const source=tx.objectStore('kv');
    const target=tx.objectStore(STORE);
    const cursorRequest=source.openCursor();
    cursorRequest.onsuccess=()=>{
     const cursor=cursorRequest.result;
     if(cursor){target.put(cursor.value,cursor.key);cursor.continue();}
    };
   }
  };
  q.onsuccess=()=>{db=q.result;storageMode='indexeddb';db.onversionchange=()=>db.close();ok(db)};
  q.onerror=()=>no(q.error||new Error('IndexedDB open failed'));
  q.onblocked=()=>no(new Error('IndexedDB upgrade blocked by another open tab'));
 }catch(error){no(error)}
}).catch(error=>{
 try{
  const test='__iw3_storage_test__';
  localStorage.setItem(test,'1');localStorage.removeItem(test);
  storageMode='localstorage';db=null;return null;
 }catch(fallbackError){storageMode='memory';db=null;return null;}
});
const localKey=k=>'iw3-data:'+k;
const get=k=>storageMode==='memory'?Promise.resolve(memoryStore.get(k)):storageMode==='localstorage'?Promise.resolve().then(()=>{const v=localStorage.getItem(localKey(k));return v===null?undefined:JSON.parse(v)}):new Promise((ok,no)=>{const q=db.transaction(STORE).objectStore(STORE).get(k);q.onsuccess=()=>ok(q.result);q.onerror=()=>no(q.error)});
const put=(k,v)=>storageMode==='memory'?Promise.resolve().then(()=>memoryStore.set(k,v)):storageMode==='localstorage'?Promise.resolve().then(()=>localStorage.setItem(localKey(k),JSON.stringify(v))):new Promise((ok,no)=>{const q=db.transaction(STORE,'readwrite').objectStore(STORE).put(v,k);q.onsuccess=()=>ok();q.onerror=()=>no(q.error)});
const allKeys=()=>storageMode==='memory'?Promise.resolve([...memoryStore.keys()]):storageMode==='localstorage'?Promise.resolve(Object.keys(localStorage).filter(k=>k.startsWith('iw3-data:')).map(k=>k.slice(9))):new Promise((ok,no)=>{const q=db.transaction(STORE).objectStore(STORE).getAllKeys();q.onsuccess=()=>ok(q.result);q.onerror=()=>no(q.error)});
const clearStore=()=>storageMode==='memory'?Promise.resolve().then(()=>memoryStore.clear()):storageMode==='localstorage'?Promise.resolve().then(()=>allKeys()).then(keys=>keys.forEach(k=>localStorage.removeItem(localKey(k)))):new Promise((ok,no)=>{const tx=db.transaction(STORE,'readwrite');tx.objectStore(STORE).clear();tx.oncomplete=()=>ok();tx.onerror=()=>no(tx.error)});
const toast=s=>{const t=$('#toast');t.textContent=s;t.classList.add('show');clearTimeout(toast.timer);toast.timer=setTimeout(()=>t.classList.remove('show'),2400)};
function setTheme(v){prefSet('iw3-theme',v);const dark=v==='dark'||(v==='system'&&matchMedia('(prefers-color-scheme: dark)').matches);document.body.classList.toggle('dark',dark)}
function head(){ $('#page-title').textContent=settingsOpen?'設定':detail?.title||titles[tab];$('#updated-at').textContent='';document.querySelectorAll('.tab-button').forEach(b=>b.classList.toggle('is-active',!settingsOpen&&!detail&&b.dataset.tab===tab));}
function show(html){$('#main-content').innerHTML=html;head()}
function empty(title,desc=''){return '<section class="card empty"><strong>'+title+'</strong><span>'+desc+'</span></section>'}
function cardTitle(t,sub=''){return '<div class="row section-heading"><span class="section-title">'+t+'</span><span class="small muted">'+sub+'</span></div>'}
function setTab(t){if(!titles[t])return;tab=t;detail=null;settingsOpen=false;prefSet('iw3-tab',t);render()}
async function render(){head();if(settingsOpen)return renderSettings();if(detail)return renderDetail();if(tab==='player')return renderPlayer();if(tab==='battle')return renderList('battle');if(tab==='salmon')return renderList('salmon');if(tab==='analysis')return renderAnalysis()}
async function renderPlayer(){
 const p=await get('profile')||{}, friends=await get('friends')||[];
 const online=friends.filter(x=>x.online===true||/オンライン|プレイ中/.test(x.status||'')).length;
 const profile='<button class="card profile-card clickable" id="profile-detail"><div class="avatar">'+'<span class="material-symbols-rounded">person</span>'+'</div><div class="grow"><strong>'+fmt(p.name||'プレイヤー情報')+'</strong><div class="small muted">'+fmt(p.title||'二つ名未取得')+'</div><div class="small muted">'+(p.updatedAt?'最終更新 '+fmt(p.updatedAt):'Nintendo Account未連携')+'</div></div><span class="pill">'+(p.name?'プロフィール':'未連携')+'</span></button>';
 const badges=Array.isArray(p.badges)&&p.badges.length?'<div class="badge-row">'+p.badges.map(x=>'<span class="pill">'+fmt(x.name||x)+'</span>').join('')+'</div>':'';
 const friendRows=friends.map(f=>'<div class="list-row"><div class="avatar small-avatar"><span class="material-symbols-rounded">person</span></div><div class="grow"><strong>'+fmt(f.name)+'</strong><small>'+fmt(f.playing||f.status||'状態不明')+(f.lastOnline?' ・ '+fmt(f.lastOnline):'')+'</small></div><span class="status-dot '+(f.online?'online':'offline')+'"></span></div>').join('');
 show('<div class="demo-banner">サンプルデータ表示中 ・ Nintendo連携前の動作確認用</div>'+profile+badges+cardTitle('フレンド','オンライン '+online+' / '+friends.length+'人')+(friends.length?'<section class="card">'+friendRows+'</section>':empty('フレンドがいません','フレンド情報は連携後に表示されます。'))+'<div class="notice">Nintendo Account連携は、外部送信先・送信情報・目的・リスクの説明と明示的同意、利用条件の確認が完了するまで開始しません。</div>');
 $('#profile-detail').onclick=()=>{detail={kind:'profile',title:'プロフィール詳細',record:p};render()};
}
function options(records,key,label){const vals=[...new Set(records.map(r=>r[key]).filter(Boolean))].sort((a,b)=>String(a).localeCompare(String(b),'ja'));return '<option value="">'+label+'</option>'+vals.map(v=>'<option value="'+esc(v)+'">'+esc(v)+'</option>').join('')}
function dateValue(r){return r.date||r.startTime||r.playedAt||''}
function sortRecords(records){return [...records].sort((a,b)=>String(dateValue(b)).localeCompare(String(dateValue(a))))}
function filterMarkup(type,records){const isB=type==='battle';return '<div class="toolbar"><select class="select" id="f-mode"><option value="">'+(isB?'すべてのバトル種類':'すべてのバイト種類')+'</option>'+((isB?['レギュラーマッチ','バンカラマッチ(オープン)','バンカラマッチ(チャレンジ)','Xマッチ','イベントマッチ','フェスマッチ']:['通常','ビッグラン','バイトチームコンテスト']).map(x=>'<option>'+x+'</option>').join(''))+'</select><select class="select" id="f-rule"><option value="">すべてのルール</option>'+options(records,'rule','すべてのルール').replace('<option value="">すべてのルール</option>','')+'</select><select class="select" id="f-stage">'+options(records,'stage','すべてのステージ')+'</select><select class="select" id="f-weapon">'+options(records,'weapon','すべてのブキ')+'</select>'+(isB?'':'<select class="select" id="f-special">'+options(records,'special','すべてのスペシャル')+'</select>')+'</div>'}
function recordCard(r,i,type){
 const result=r.result||r.resultName||'—';
 const won=/win|勝ち|成功|クリア/i.test(String(result));
 const lost=/lose|負け|失敗/i.test(String(result));
 const symbol=type==='battle'?(won?'check':lost?'close':'sports_esports'):(won?'done':'warning');
 const meta=[dateValue(r),r.rule||r.mode||r.jobType||r.type].filter(Boolean).map(esc).join(' ・ ');
 let score='';
 if(type==='battle'){
  if(r.myCount!==undefined)score=String(r.myCount)+' - '+String(r.opponentCount??'—');
  else if(r.kill!==undefined)score='K '+r.kill+' / D '+(r.death??'—');
 }else if(r.dangerLevel!==undefined)score='危険度 '+r.dangerLevel;
 return '<button class="list-row record-row" data-index="'+i+'"><span class="result-mark '+(won?'win':lost?'lose':'')+'"><span class="material-symbols-rounded">'+symbol+'</span></span><span class="grow"><strong>'+fmt(r.stage||r.name||'ステージ未取得')+'</strong><small>'+(meta||'日時・ルール未取得')+(score?' ・ '+esc(score):'')+'</small></span><span class="pill">'+fmt(result)+'</span></button>';
}
async function renderList(type){
 const key=type==='battle'?'battles':'salmon', records=sortRecords(await get(key)||[]);
 const filtersHtml=filterMarkup(type,records);
 show('<div class="demo-banner">サンプルデータ表示中 ・ 実際のプレイ記録ではありません</div>'+cardTitle(type==='battle'?'バトル履歴':'バイト記録',records.length+'件')+filtersHtml+(records.length?'<section class="card" id="record-list">'+records.map((r,i)=>recordCard(r,i,type)).join('')+'</section>':empty(type==='battle'?'バトル記録がありません':'バイト記録がありません',type==='battle'?'連携後に取得したバトル履歴がここに表示されます。':'取得したバイト履歴がここに表示されます。BIG RUN・バチコンの最大5WAVEに対応します。')));
 const ids=['f-mode','f-rule','f-stage','f-weapon','f-special'];ids.forEach(id=>$('#'+id)?.addEventListener('change',()=>applyFilters(records,type)));
 bindRecordRows(records,type);
}
function applyFilters(records,type){
 const values={mode:$('#f-mode')?.value,rule:$('#f-rule')?.value,stage:$('#f-stage')?.value,weapon:$('#f-weapon')?.value,special:$('#f-special')?.value};
 const keys={mode:['mode','battleType','type'],rule:['rule'],stage:['stage'],weapon:['weapon','weaponName'],special:['special']};
 const filtered=records.map((r,i)=>({...r,_index:i})).filter(r=>Object.entries(values).every(([k,v])=>!v||keys[k].some(key=>String(r[key]??'')===v)));
 $('#record-list').innerHTML=filtered.length?filtered.map(r=>recordCard(r,r._index,type)).join(''):empty('条件に一致する記録がありません');
 bindRecordRows(records,type);
}
function bindRecordRows(records,type){document.querySelectorAll('.record-row').forEach(el=>el.onclick=()=>{listScroll=$('#main-content').scrollTop;detail={kind:type,title:type==='battle'?'バトル詳細':'バイト詳細',record:records[Number(el.dataset.index)],index:Number(el.dataset.index)};render()})}
function playerButton(p,source){return '<button class="player-chip" data-player="'+esc(p.id||p.name||'')+'" data-source="'+source+'">'+fmt(p.name||'プレイヤー')+'</button>'}
function bindPlayerButtons(players,source){document.querySelectorAll('.player-chip').forEach(el=>el.onclick=()=>{const p=players.find(x=>String(x.id||x.name||'')===el.dataset.player)||{};detail={kind:'player',title:p.name||'プレイヤー詳細',record:p,source};render()})}
async function renderDetail(){
 const r=detail.record||{};let html='<div class="detail-head"><button class="back" id="back">← 戻る</button><strong>'+fmt(detail.title)+'</strong></div>';
 if(detail.kind==='profile'||detail.kind==='player'){
  const stats=detail.source==='battle'?[['キル',r.kill??r.kills],['デス',r.death??r.deaths],['スペシャル',r.specialCount??r.specials],['塗りポイント',r.paint??r.paintPoint]]: [['金イクラ',r.goldEggs],['赤イクラ',r.powerEggs],['救助',r.rescues],['デス',r.deaths],['オオモノ撃破',r.bosses]];
  html+='<section class="card profile-card"><div class="avatar">●</div><div class="grow"><strong>'+fmt(r.name||'プレイヤー')+'</strong><div class="small muted">'+fmt(r.title)+'</div></div></section><section class="card"><div class="stat-grid">'+[['プレート',r.plate],['メインブキ',r.weapon],['サブ',r.subWeapon],['スペシャル',r.specialWeapon]].map(x=>'<div class="stat"><span class="small muted">'+x[0]+'</span><b>'+fmt(x[1])+'</b></div>').join('')+'</div></section><div class="section-title">成績</div><section class="card"><div class="stat-grid">'+stats.map(x=>'<div class="stat"><span class="small muted">'+x[0]+'</span><b>'+fmt(x[1])+'</b></div>').join('')+'</div></section>';
 }else if(detail.kind==='battle'){
  const players=r.players||r.participants||[];
  html+='<section class="card"><div class="stage-panel"><strong>'+fmt(r.stage||'ステージ未取得')+'</strong><span>'+fmt(r.battleType||r.mode)+' / '+fmt(r.rule)+'</span></div><div class="small muted">'+fmt(dateValue(r))+' ・ '+fmt(r.result)+'</div>'+(r.myCount!==undefined?'<div class="count-line"><span>'+fmt(r.myCount)+'</span><div class="bar"><i style="width:'+Math.max(0,Math.min(100,Number(r.myPercent)||0))+'%"></i></div><span>'+fmt(r.opponentCount)+'</span></div>':'')+'</section>';
  if(players.length){html+=cardTitle('参加プレイヤー','8人');html+='<section class="card">'+players.map((p,i)=>'<div class="participant-row"><span class="rank">'+(i+1)+'</span><span class="grow">'+playerButton(p,'battle')+'<small>'+fmt(p.title)+' ・ '+fmt(p.weapon)+'</small></span><span class="small muted">K '+fmt(p.kill??p.kills)+' / D '+fmt(p.death??p.deaths)+'</span></div>').join('')+'</section>';}else html+=empty('参加者情報がありません','取得できた8人分の情報をここに表示します。');
  if(r.awards?.length)html+=cardTitle('表彰')+'<section class="card">'+r.awards.map(a=>'<div class="list-row">'+fmt(a.name||a)+'</div>').join('')+'</section>';
  html+='<div class="detail-pager"><button class="btn secondary" id="prev">← 古いバトル</button><button class="btn secondary" id="next">新しいバトル →</button></div>';
 }else if(detail.kind==='salmon'){
  const waves=Array.isArray(r.waves)?r.waves.slice(0,5):[];
  html+='<section class="card"><strong>'+fmt(r.stage||'ステージ未取得')+'</strong><div class="small muted">'+fmt(dateValue(r))+' ・ '+fmt(r.jobType||r.type)+'</div></section>';
  html+=waves.length?waves.map((w,i)=>{const ps=w.players||[];return '<section class="card wave"><div class="row"><strong>WAVE '+(i+1)+'</strong><span class="pill">'+fmt(w.tide||w.tideLevel)+'</span></div><div class="stat-grid"><div class="stat"><span class="small muted">ノルマ</span><b>'+fmt(w.quota)+'</b></div><div class="stat"><span class="small muted">納品数</span><b>'+fmt(w.delivered??w.deliveredCount)+'</b></div></div><div class="small muted">'+fmt(w.specialWave||w.eventType)+'</div><div class="player-list">'+ps.slice(0,4).map(p=>playerButton(p,'salmon')).join('')+'</div></section>'}).join(''):empty('WAVE情報がありません','取得したWAVEごとの情報を表示します。最大5WAVE。');
 }else{html+=empty('詳細情報がありません')}
 show(html);$('#back').onclick=()=>{detail=null;render().then(()=>{$('#main-content').scrollTop=listScroll})};
 if(detail.kind==='battle'){const orderedBattles=sortRecords(await get('battles')||[]);$('#prev').disabled=detail.index>=orderedBattles.length-1;$('#next').disabled=detail.index<=0;$('#prev').onclick=()=>moveBattle(1);$('#next').onclick=()=>moveBattle(-1)}
 if(detail.kind==='battle')bindPlayerButtons(r.players||r.participants||[],'battle');
 if(detail.kind==='salmon'){const ps=(r.waves||[]).flatMap(w=>w.players||[]);bindPlayerButtons(ps,'salmon')}
}
async function moveBattle(delta){const a=sortRecords(await get('battles')||[]);const n=detail.index+delta;if(n<0||n>=a.length)return;detail.index=n;detail.record=a[n];render()}
async function renderAnalysis(){
 const battle=analysisMode==='battle', rows=await get(battle?'battles':'salmon')||[];
 const filters=battle?'<div class="toolbar"><select class="select"><option>すべての期間</option><option>過去7日</option><option>過去30日</option></select><select class="select"><option>すべてのモード</option></select><select class="select"><option>すべてのルール</option></select><select class="select"><option>すべてのステージ</option></select><select class="select"><option>すべてのブキ</option></select><select class="select"><option>すべての表彰</option></select><select class="select"><option>すべてのインク色</option></select></div>':'<div class="toolbar"><select class="select"><option>すべての期間</option></select><select class="select"><option>すべてのバイト種類</option></select><select class="select"><option>すべてのステージ</option></select><select class="select"><option>すべてのスペシャル</option></select></div>';
 let metrics=[],summary='';
 if(battle){const wins=rows.filter(x=>/win|勝ち/i.test(x.result||'')).length,loss=rows.filter(x=>/lose|負け/i.test(x.result||'')).length,total=wins+loss,rate=total?Math.round(wins/total*100):0;summary='<section class="card analysis-hero"><div class="analysis-rate"><span class="small muted">勝率</span><strong>'+rate+'%</strong></div><div class="analysis-outcomes"><div class="row"><b>WIN <span>'+wins+'</span></b><b>LOSE <span>'+loss+'</span></b></div><div class="bar"><i style="width:'+rate+'%"></i></div></div></section>';metrics=[['勝率',total?Math.round(wins/total*100)+'%':'—'],['勝ち',wins],['負け',loss],['平均キル',avg(rows,'kill')],['平均デス',avg(rows,'death')],['平均SP',avg(rows,'specials')],['平均塗り',avg(rows,'paint')]];}
 else{const success=rows.filter(x=>/成功|クリア|clear/i.test(x.result||'')).length,rate=rows.length?Math.round(success/rows.length*100):0;summary='<section class="card analysis-hero"><div class="analysis-rate"><span class="small muted">成功率</span><strong>'+rate+'%</strong></div><div class="analysis-outcomes"><div class="row"><b>成功 <span>'+success+'</span></b><b>失敗 <span>'+(rows.length-success)+'</span></b></div><div class="bar"><i style="width:'+rate+'%"></i></div></div></section>';metrics=[['成功率',rows.length?Math.round(success/rows.length*100)+'%':'—'],['平均金イクラ',avgNested(rows,'goldEggs')],['平均赤イクラ',avgNested(rows,'powerEggs')],['平均救助',avgNested(rows,'rescues')],['平均デス',avgNested(rows,'deaths')]];}
 show('<div class="demo-banner">サンプルデータを集計しています</div><div class="segmented"><button data-analysis="battle" class="'+(battle?'active':'')+'">バトル</button><button data-analysis="salmon" class="'+(!battle?'active':'')+'">サーモンラン</button></div>'+filters+cardTitle(battle?'バトル分析':'サーモンラン分析',rows.length+'件')+summary+(rows.length?'<section class="card"><div class="stat-grid">'+metrics.map(x=>'<div class="stat"><span class="small muted">'+x[0]+'</span><b>'+fmt(x[1])+'</b></div>').join('')+'</div></section>':empty('分析できる記録がありません','記録が保存されると集計結果を表示します。')));
 document.querySelectorAll('[data-analysis]').forEach(b=>b.onclick=()=>{analysisMode=b.dataset.analysis;render()});
}
function avg(rows,k){const a=rows.map(x=>Number(x[k])).filter(Number.isFinite);return a.length?(a.reduce((s,n)=>s+n,0)/a.length).toFixed(1):'—'}
function avgNested(rows,k){const a=rows.flatMap(x=>(x.waves||[]).flatMap(w=>(w.players||[]).map(p=>Number(p[k])))).filter(Number.isFinite);return a.length?(a.reduce((s,n)=>s+n,0)/a.length).toFixed(1):'—'}
async function renderSettings(){
 const theme=prefGet('iw3-theme')||'system',last=prefGet('iw3-updated')||'未取得';
 show('<button class="btn secondary settings-back-top" type="button" data-action="close-settings">← 戻る</button><section class="settings-group"><h3>アカウント</h3><div class="card"><div class="settings-line"><span>Nintendo Account連携</span><span class="pill">準備中</span></div><div class="notice">外部サービスへの送信内容・目的・リスクの説明と同意、利用許可の確認が完了するまで連携は開始しません。</div><div class="settings-line"><span>ログアウト</span><span class="muted small">未連携</span></div></div></section><section class="settings-group"><h3>データ</h3><div class="card"><div class="settings-line"><span>最終更新日時</span><span class="muted small">'+fmt(last)+'</span></div><div class="settings-line"><button class="btn secondary" id="export">バックアップを書き出す</button><button class="btn secondary" id="import">バックアップを復元</button><input id="backup-file" type="file" accept=".json,application/json" class="hidden"></div><div class="settings-line"><button class="btn secondary" id="clear">保存データを削除</button></div></div></section><section class="settings-group"><h3>表示</h3><div class="card settings-line"><span>テーマ</span><select class="select" id="theme"><option value="system">端末設定に従う</option><option value="light">ライト</option><option value="dark">ダーク</option></select></div></section><section class="settings-group"><h3>アプリ情報</h3><div class="card"><div class="settings-line"><span>アプリバージョン</span><span class="muted small">0.3.0</span></div><div class="settings-line"><span>認証・データ取得</span><span class="pill">未接続</span></div></div></section>');
 $('#theme').value=theme;$('#theme').onchange=e=>{setTheme(e.target.value);toast('テーマを変更しました')};
 $('#export').onclick=exportBackup;$('#import').onclick=()=>$('#backup-file').click();$('#backup-file').onchange=importBackup;
 $('#clear').onclick=clearData;
}
async function exportBackup(){const keys=await allKeys();const data={};for(const k of keys){if(!/token|secret|password/i.test(k))data[k]=await get(k)}const blob=new Blob([JSON.stringify({app:'InkWidget3',format:'inkwidget3-backup',version:1,exportedAt:new Date().toISOString(),data},null,2)],{type:'application/json'});const u=URL.createObjectURL(blob),a=document.createElement('a');a.href=u;a.download='InkWidget3_backup_'+new Date().toISOString().slice(0,10)+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(u),1000);toast('バックアップを作成しました')}
async function importBackup(e){const f=e.target.files?.[0];if(!f)return;try{const o=JSON.parse(await f.text()),data=o.data;if(!data||typeof data!=='object'||(!['InkWidget3','inkwidget3-backup'].includes(o.app)&&o.format!=='inkwidget3-backup'))throw Error('対応していないバックアップ形式です');if(!confirm('既存データに統合して復元しますか？'))return;for(const [k,v] of Object.entries(data)){if(/token|secret|password/i.test(k))continue;if(['battles','salmon','friends'].includes(k)){const old=await get(k)||[],incoming=Array.isArray(v)?v:[],m=new Map([...old,...incoming].map(x=>[x.id||JSON.stringify(x),x]));await put(k,[...m.values()])}else if(await get(k)===undefined)await put(k,v)}toast('復元しました');}catch(err){alert('復元できません：'+err.message)}finally{e.target.value=''}}
async function clearData(){if(!confirm('プロフィール・フレンド・バトル・サーモンランの保存データをすべて削除しますか？'))return;await clearStore();toast('保存データを削除しました');render();}
document.addEventListener('click',e=>{
 const action=e.target.closest('[data-action]')?.dataset.action;
 if(action==='close-settings'){settingsOpen=false;detail=null;render();return}
});
$('#settings-button').addEventListener('click',()=>{settingsOpen=true;detail=null;render()});
$('#refresh-button').addEventListener('click',()=>toast('Nintendo連携の準備が完了するまで更新できません'));
document.querySelectorAll('.tab-button').forEach(b=>b.addEventListener('click',()=>setTab(b.dataset.tab)));
(async()=>{try{db=await openDB();await seedDemoData();setTheme(prefGet('iw3-theme')||'system');await render();if(storageMode==='memory')toast('一時表示モード：この環境ではデータを保存できません。ブラウザーのサイトデータ利用を許可してください。');if('serviceWorker'in navigator)navigator.serviceWorker.register('./sw.js',{updateViaCache:'none'}).then(reg=>reg.update()).catch(()=>{})}catch(e){show(empty('保存領域を開けません','端末内ストレージを利用できません。ブラウザーの設定やプライベートモードをご確認ください。'))}})();