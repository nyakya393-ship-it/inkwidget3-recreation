const ENDPOINTS={schedules:'./api/schedules',gear:'./api/gear',locale:'./api/locale'};
let scheduleState={schedules:null,gear:null,locale:null,loading:false,error:false};
let expanded={battle:false,salmon:false};
let loadedAt=0;
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const unwrap=x=>x?.data??x;
function localeText(value){
 if(!value)return '';
 if(typeof value==='string')return value;
 const id=value.id??value.__splatoon3ink_id;
 const dict=unwrap(scheduleState.locale)||{};
 if(id&&dict[id])return typeof dict[id]==='string'?dict[id]:(dict[id].name||dict[id].text||'');
 return value.name||value.text||'';
}
function arr(x){return Array.isArray(x)?x:[]}
function nodes(x){return arr(x?.nodes)}
function currentAndFuture(items,now=Date.now()){
 return items.filter(x=>{const end=Date.parse(x.endTime||'');return Number.isFinite(end)&&end>now;}).sort((a,b)=>Date.parse(a.startTime||0)-Date.parse(b.startTime||0));
}
function stageName(x){return localeText(x)||'ステージ';}
function imageOf(x){return x?.image?.url||x?.imageUrl||x?.image_url||x?.url||''}
function dateRange(x){
 const a=Date.parse(x.startTime||''),b=Date.parse(x.endTime||'');
 if(!Number.isFinite(a)||!Number.isFinite(b))return '';
 const f=n=>new Intl.DateTimeFormat('ja-JP',{month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).format(n);
 return f(a)+' ～ '+f(b);
}
function settingList(nodesList){
 return nodesList.flatMap(n=>{
  const settings=['regularMatchSetting','bankaraMatchSettings','xMatchSetting','eventMatchSetting','festMatchSettings','setting'].flatMap(k=>{const v=n[k];return Array.isArray(v)?v:v?[v]:[];});
  if(settings.length)return settings.map(s=>({rotation:n,setting:s}));
  return [{rotation:n,setting:n}];
 });
}
function battleSchedules(root){
 const d=unwrap(root)||{};
 const groups=[
  ['レギュラーマッチ',nodes(d.regularSchedules)],
  ['バンカラマッチ',nodes(d.bankaraSchedules)],
  ['Xマッチ',nodes(d.xSchedules)],
  ['イベントマッチ',nodes(d.eventSchedules)],
  ['フェスマッチ',nodes(d.festSchedules)]
 ];
 const all=[];
 for(const [category,list] of groups)for(const entry of settingList(list)){
  const n=entry.rotation,s=entry.setting;
  let label=category;
  const mode=s.bankaraMode||s.festMode||s.mode;
  if(mode){const m=String(mode).toUpperCase();if(m.includes('CHALLENGE'))label='バンカラマッチ（チャレンジ）';else if(m.includes('OPEN'))label='バンカラマッチ（オープン）';else if(m.includes('TRICOLOR'))label='フェスマッチ（トリカラ）';else if(m.includes('CHALLENGE'))label='フェスマッチ（チャレンジ）';else if(m.includes('OPEN'))label='フェスマッチ（オープン）';}
  all.push({startTime:n.startTime,endTime:n.endTime,label,rule:localeText(s.vsRule||s.rule)||'',stages:arr(s.vsStages||s.stages),weapons:arr(s.weapons),raw:s});
 }
 return currentAndFuture(all);
}
function salmonSchedules(root){
 const coop=unwrap(root)?.coopGroupingSchedule||{};
 return [
  ...nodes(coop.regularSchedules).map(x=>({...x,label:'バイト'})),
  ...nodes(coop.bigRunSchedules).map(x=>({...x,label:'ビッグラン'})),
  ...nodes(coop.teamContestSchedules).map(x=>({...x,label:'バイトチームコンテスト'}))
 ].filter(x=>Date.parse(x.endTime||'')>Date.now()).sort((a,b)=>Date.parse(a.startTime)-Date.parse(b.startTime));
}
function scheduleCard(x){
 const settings=x.setting||x;
 const stages=arr(x.stages).length?arr(x.stages):(settings?.coopStage?[settings.coopStage]:[]);
 const stageHtml=stages.map(s=>'<div class="schedule-stage">'+(imageOf(s)?'<img src="'+esc(imageOf(s))+'" alt="" loading="lazy">':'')+esc(stageName(s))+'</div>').join('');
 const weapons=arr(x.weapons||settings.weapons).map(w=>localeText(w)||'').filter(Boolean);
 return '<article class="schedule-item"><div class="schedule-item-top"><span>'+esc(x.label||'スケジュール')+(x.rule?' ・ '+esc(x.rule):'')+'</span><time>'+esc(dateRange(x))+'</time></div>'+(stageHtml?'<div class="schedule-stages">'+stageHtml+'</div>':'')+(weapons.length?'<div class="schedule-weapons">ブキ：'+weapons.map(esc).join(' / ')+'</div>':'')+'</article>';
}
function gearEntries(root){
 const g=unwrap(root)?.gesotown||unwrap(root)||{};
 const all=[...arr(g.brandGears),...arr(g.limitedGears)];
 const seen=new Set();
 return all.map(x=>x?.gear?{...x.gear,saleId:x.id,saleEndTime:x.saleEndTime||x.endTime,price:x.price,isAlreadyOrdered:x.isAlreadyOrdered,ownedGear:x.ownedGear}:x).filter(x=>{
  const id=x.id||x.__splatoon3ink_id||x.name;if(!id||seen.has(id))return false;seen.add(id);return true;
 });
}
function gearName(g){return localeText(g)||'ギア';}
function primaryPower(g){return localeText(g.primaryGearPower)||'—';}
function slotCount(g){const p=g.additionalGearPowers;return Math.max(0,Math.min(3,Array.isArray(p)?p.length:Number(g.additionalGearPowerSlots??g.additionalGearPowerSlotCount??3)));}
function slots(n,detail=false){return '<span class="'+(detail?'gear-detail-slots':'gear-slots')+'">'+Array.from({length:n},()=>'<i class="gear-slot" aria-hidden="true"></i>').join('')+'</span>';}
function gearImage(g){return imageOf(g)||g?.image?.url||''}
function gearId(g){return String(g.id||g.__splatoon3ink_id||g.name||'')}
export async function loadScheduleData(force=false){
 if(scheduleState.loading)return;
 if(!force&&scheduleState.schedules&&Date.now()-loadedAt<3600000)return;
 scheduleState.loading=true;scheduleState.error=false;
 try{
  const [s,g,l]=await Promise.all(Object.entries(ENDPOINTS).map(async([k,url])=>{const r=await fetch(url,{cache:'no-store',headers:{Accept:'application/json'}});if(!r.ok)throw Error(k);return r.json();}));
  scheduleState={schedules:s,gear:g,locale:l,loading:false,error:false};loadedAt=Date.now();
 }catch(e){scheduleState.loading=false;scheduleState.error=true;console.warn('[schedule] source unavailable',e);}
}
export function renderSchedulePage(){
 const battle=battleSchedules(scheduleState.schedules),salmon=salmonSchedules(scheduleState.schedules),gear=gearEntries(scheduleState.gear);
 const activeBattle=battle.find(x=>Date.parse(x.startTime)<=Date.now())||battle[0];
 const activeSalmon=salmon.find(x=>Date.parse(x.startTime)<=Date.now())||salmon[0];
 const battleShown=expanded.battle?battle:(activeBattle?[activeBattle]:[]);
 const salmonShown=expanded.salmon?salmon:(activeSalmon?[activeSalmon]:[]);
 const gearHtml=gear.length?'<div class="gear-strip">'+gear.map(g=>'<button class="gear-tile" data-action="open-gear" data-gear-id="'+esc(gearId(g))+'">'+(gearImage(g)?'<img src="'+esc(gearImage(g))+'" alt="" loading="lazy">':'<span class="schedule-empty">画像なし</span>')+'<b>'+esc(gearName(g))+'</b><small>メイン：'+esc(primaryPower(g))+'</small>'+slots(slotCount(g))+'</button>').join('')+'</div>':'<div class="schedule-empty">ゲソタウンの商品情報を取得できませんでした。</div>';
 const loading=scheduleState.loading?'<div class="schedule-empty">スケジュールを読み込んでいます…</div>':'';
 const error=scheduleState.error?'<div class="schedule-empty">最新データを取得できませんでした。時間をおいて再度開いてください。</div>':'';
 return '<div class="schedule-page">'+loading+error+
 '<section class="schedule-section"><button class="schedule-section-head" data-action="toggle-battle-schedules"><b>バトルスケジュール</b><small>'+(expanded.battle?'すべての予定を表示中':'開催中の予定')+'　'+(expanded.battle?'▲':'▼')+'</small></button><div class="schedule-list">'+(battleShown.length?battleShown.map(scheduleCard).join(''):'<div class="schedule-empty">開催予定はありません。</div>')+'</div></section>'+
 '<section class="schedule-section"><button class="schedule-section-head" data-action="toggle-salmon-schedules"><b>サーモンランスケジュール</b><small>'+(expanded.salmon?'すべての予定を表示中':'開催中の予定')+'　'+(expanded.salmon?'▲':'▼')+'</small></button><div class="schedule-list">'+(salmonShown.length?salmonShown.map(scheduleCard).join(''):'<div class="schedule-empty">開催予定はありません。</div>')+'</div></section>'+
 '<section class="schedule-section"><div class="section-heading"><h2>ゲソタウン</h2><span>販売中のギア</span></div>'+gearHtml+'</section>'+
 '<p class="schedule-credit">スケジュール・ギアデータ：<a href="https://splatoon3.ink/" target="_blank" rel="noopener noreferrer">Splatoon3.ink</a></p></div>';
}
export function renderGearDetail(g){
 const end=g.saleEndTime?new Date(g.saleEndTime):null;
 const endText=end&&!Number.isNaN(end.getTime())?new Intl.DateTimeFormat('ja-JP',{dateStyle:'long',timeStyle:'short'}).format(end):'—';
 const brand=localeText(g.brand)||'—',price=g.price;
 return '<div class="gear-detail"><button class="secondary-button" data-action="schedule-back">← スケジュールに戻る</button>'+(gearImage(g)?'<img class="gear-detail-image" src="'+esc(gearImage(g))+'" alt="">':'')+
 '<h2 class="gear-detail-title">'+esc(gearName(g))+'</h2>'+
 '<div class="gear-detail-row"><b>販売終了</b><span>'+esc(endText)+'</span></div>'+
 '<div class="gear-detail-row"><b>ブランド</b><span>'+esc(brand)+'</span></div>'+
 '<div class="gear-detail-row"><b>メインギアパワー</b><span>'+esc(primaryPower(g))+'</span></div>'+
 '<div class="gear-detail-row"><b>追加ギアパワー枠</b>'+slots(slotCount(g),true)+'</div>'+
 (g.ownedGear?'<div class="gear-detail-row"><b>所持状況</b><span>所持済み</span></div>':'')+(g.isAlreadyOrdered!==undefined?'<div class="gear-detail-row"><b>注文状況</b><span>'+(g.isAlreadyOrdered?'注文済み':'未注文')+'</span></div>':'')+
 (price!==undefined?'<div class="gear-detail-row"><b>価格</b><span>'+esc(price)+' ゲソ</span></div>':'')+
 '<button class="wide-button" type="button" disabled aria-disabled="true">注文する（アプリからの注文には未対応）</button><p class="schedule-credit">商品情報：<a href="https://splatoon3.ink/" target="_blank" rel="noopener noreferrer">Splatoon3.ink</a></p></div>';
}
export function handleScheduleClick(action,target,callbacks){
 if(action==='toggle-battle-schedules'){expanded.battle=!expanded.battle;callbacks.refresh();return true;}
 if(action==='toggle-salmon-schedules'){expanded.salmon=!expanded.salmon;callbacks.refresh();return true;}
 if(action==='schedule-back'){callbacks.back();return true;}
 if(action==='open-gear'){
  const id=target.closest('[data-gear-id]')?.dataset.gearId;
  const item=gearEntries(scheduleState.gear).find(g=>gearId(g)===id);
  if(item)callbacks.setDetail(item);
  return true;
 }
 return false;
}
