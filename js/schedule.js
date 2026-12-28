const ENDPOINTS={schedules:'./api/schedules',gear:'./api/gear',locale:'./api/locale'};
let scheduleState={schedules:null,gear:null,locale:null,loading:false,error:false};
let loadedAt=0;
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const unwrap=x=>x?.data??x;
const arr=x=>Array.isArray(x)?x:[];
const nodes=x=>arr(x?.nodes);
function localeText(value){
 if(value==null)return '';
 const root=unwrap(scheduleState.locale)||{},dict=root.data||root.locale||root;
 const resolve=id=>{
  if(!id||typeof id!=='string')return '';
  const clean=id.replace(/^(VsRule|VsStage|Stage|CoopStage|CoopStageName|CoopEnemy|CoopBoss|KingSalmonid|Salmonid)-/,'');
  const keys=[id,'VsStage-'+clean,'Stage-'+clean,'CoopStage-'+clean,'CoopStageName-'+clean,'VsRule-'+clean,'CoopEnemy-'+clean,'CoopBoss-'+clean,'KingSalmonid-'+clean,'Salmonid-'+clean,clean];
  for(const key of keys){
   const found=dict[key];
   if(typeof found==='string'&&found)return found;
   if(found&&typeof found==='object'){
    const label=found.name||found.text||found.label||found.localizedName||found.ja||found.jaJP;
    if(typeof label==='string'&&label)return label;
   }
  }
  const normalized=clean.toLowerCase().replace(/[^a-z0-9]/g,'');
  if(normalized){
   const visited=new Set();
  const search=(source,depth=0)=>{
   if(!source||typeof source!=='object'||depth>5||visited.has(source))return '';
   visited.add(source);
   for(const [key,found] of Object.entries(source)){
    const suffix=key.replace(/^(VsRule|VsStage|Stage|CoopStage|CoopStageName|CoopEnemy|CoopBoss|KingSalmonid|Salmonid)-/,'').toLowerCase().replace(/[^a-z0-9]/g,'');
    if(suffix===normalized){
     if(typeof found==='string'&&found)return found;
     if(found&&typeof found==='object'){
      const label=found.name||found.text||found.label||found.localizedName||found.ja||found.jaJP;
      if(typeof label==='string'&&label)return label;
     }
    }
   }
   for(const found of Object.values(source)){
    if(found&&typeof found==='object'){
     const nested=search(found,depth+1);if(nested)return nested;
    }
   }
   return '';
  };
  const nested=search(dict);if(nested)return nested;
  }
  return '';
 };
 if(typeof value==='string')return resolve(value)||value;
 const candidates=[value.id,value.__splatoon3ink_id,value.key,value.name,value.localizedName,value.text,value.label];
 for(const candidate of candidates){const localized=typeof candidate==='string'?resolve(candidate):'';if(localized)return localized;}
 return value.localizedName||value.name||value.text||value.label||'';
}
function localizedEventField(event,field,fallback=''){
 const raw=event?.[field]??(field==='desc'?event?.description:undefined)??fallback;
 const root=unwrap(scheduleState.locale)||{},dict=root.data||root.locale||root;
 const ids=[event?.__splatoon3ink_id,event?.id,event?.key].filter(v=>typeof v==='string'&&v);
 const aliases=field==='name'?['name','title','eventName']:field==='desc'?['desc','description','eventDesc']:['regulation','regulationText','rule'];
 const pick=value=>{
  if(typeof value==='string')return value;
  if(!value||typeof value!=='object')return '';
  for(const k of [...aliases,'ja','jaJP','localizedName','text','label']){
   const v=value[k];
   if(typeof v==='string'&&v)return v;
   if(v&&typeof v==='object'){const nested=v.ja||v.jaJP||v.name||v.text;if(typeof nested==='string'&&nested)return nested;}
  }
  return '';
 };
 const visited=new Set();
 const find=(source,depth=0)=>{
  if(!source||typeof source!=='object'||depth>6||visited.has(source))return '';
  visited.add(source);
  for(const [key,value] of Object.entries(source)){
   const normalized=key.replace(/^(LeagueMatchEvent|Event|EventMatch)-/,'');
   if(ids.includes(key)||ids.includes(normalized)){
    const result=pick(value);if(result)return result;
   }
  }
  for(const value of Object.values(source)){if(value&&typeof value==='object'){const result=find(value,depth+1);if(result)return result;}}
  return '';
 };
 const localized=find(dict);
 if(localized)return localized;
 if(typeof raw==='string')return localeText(raw)||raw;
 return pick(raw)||'';
}
function normalizedRule(value){
 const localized=localeText(value);
 const raw=String(localized||value||'').trim(),v=raw.toUpperCase().replace(/[ _-]/g,'');
 const rules=[
  [/TURFWAR|ナワバリ/,'ナワバリバトル'],
  [/SPLATZONES|ガチエリア|エリア/,'ガチエリア'],
  [/TOWERCONTROL|ガチヤグラ|ヤグラ/,'ガチヤグラ'],
  [/RAINMAKER|ガチホコ|ホコ/,'ガチホコバトル'],
  [/CLAMBLITZ|ガチアサリ|アサリ/,'ガチアサリ'],
  [/TRICOLOR|トリカラ/,'トリカラバトル']
 ];
 for(const [pattern,label] of rules)if(pattern.test(v))return label;
 return raw.replace(/^VsRule-/,'').replace(/^RULE_/,'')||'';
}
function imageOf(x){return x?.image?.url||x?.image?.src||x?.image2d?.url||x?.originalImage?.url||x?.thumbnailImage?.url||x?.imageUrl||x?.image_url||x?.thumbnail?.url||x?.url||''}
function stageName(stage){
 if(!stage)return '';
 const candidates=typeof stage==='string'?[stage]:[stage.localizedName,stage.ja,stage.name,stage.label,stage.text,stage.internalName,stage.id,stage.__splatoon3ink_id,stage.key];
 for(const candidate of candidates){
  if(typeof candidate!=='string'||!candidate)continue;
  if(/[ぁ-んァ-ン一-龯]/.test(candidate))return candidate;
  const localized=localeText(candidate);
  if(localized&&localized!==candidate)return localized;
  const clean=candidate.replace(/^(VsStage|Stage|CoopStage|CoopStageName)-/,'');
  for(const prefix of ['CoopStage-','CoopStageName-','VsStage-','Stage-']){
   const translated=localeText(prefix+clean);
   if(translated&&translated!==prefix+clean)return translated;
  }
 }
 if(typeof stage==='object'){
  const fallback=stage.localizedName||stage.ja||stage.name||stage.label||'';
  return typeof fallback==='string'&&/^(VsStage|Stage|CoopStage|CoopStageName)-/.test(fallback)?'':fallback;
 }
 return /^(VsStage|Stage|CoopStage|CoopStageName)-/.test(stage)||/^[A-Za-z][A-Za-z0-9_-]*$/.test(stage)?'':stage;
}
function dateRange(x){
 const a=Date.parse(x.startTime||''),b=Date.parse(x.endTime||'');
 if(!Number.isFinite(a)||!Number.isFinite(b))return '';
 const f=n=>new Intl.DateTimeFormat('ja-JP',{month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).format(n);
 return f(a)+' ～ '+f(b);
}
function formatDate(value){
 const d=value?new Date(value):null;
 return d&&!Number.isNaN(d.getTime())?new Intl.DateTimeFormat('ja-JP',{month:'numeric',day:'numeric',weekday:'short',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).format(d):'';
}
function settingList(list,allowFallback=true){
 return list.flatMap(n=>{
  const settings=['regularMatchSetting','bankaraMatchSettings','xMatchSetting','eventMatchSetting','leagueMatchSetting','festMatchSettings','setting'].flatMap(k=>{const v=n[k];return Array.isArray(v)?v:v?[v]:[];});
  return (settings.length?settings:(allowFallback?[n]:[])).filter(Boolean).map(setting=>({rotation:n,setting}));
 });
}
function battleSchedules(root){
 const d=unwrap(root)||{},groups=[
  ['regular',nodes(d.regularSchedules)],
  ['bankara',nodes(d.bankaraSchedules)],
  ['xmatch',nodes(d.xSchedules)],
  ['event',nodes(d.eventSchedules)],
  ['fest',nodes(d.festSchedules)]
 ],all=[];
 for(const [source,list] of groups){
  for(const entry of settingList(list,source!=='fest')){
   const n=entry.rotation,s=entry.setting||{},mode=String(s.bankaraMode||s.festMode||s.mode||'').toUpperCase();
   let category=source,label='';
   if(source==='regular'){category='regular';label='レギュラーマッチ';}
   else if(source==='bankara'){category=mode.includes('CHALLENGE')?'bankara-challenge':'bankara-open';label=category==='bankara-challenge'?'バンカラマッチ（チャレンジ）':'バンカラマッチ（オープン）';}
   else if(source==='xmatch'){category='xmatch';label='Xマッチ';}
   else if(source==='event'){category='event';label='イベントマッチ';}
   else{category=mode.includes('CHALLENGE')?'fest-challenge':'fest-open';label=category==='fest-challenge'?'フェスマッチ（チャレンジ）':'フェスマッチ（オープン）';}
   const event=s.leagueMatchEvent||n.leagueMatchEvent||s.event||null;
   const periods=source==='event'&&arr(n.timePeriods).length?arr(n.timePeriods):[n];
   for(const period of periods){
    all.push({category,label,startTime:period.startTime||n.startTime,endTime:period.endTime||n.endTime,rule:normalizedRule(s.vsRule||s.rule),stages:arr(s.vsStages||s.stages||n.vsStages),weapons:arr(s.weapons||n.weapons),eventName:event?localizedEventField(event,'name',event.name):'',eventDesc:event?localizedEventField(event,'desc',event.desc||event.description):'',eventRegulation:event?localizedEventField(event,'regulation',event.regulation?.text||event.regulation?.description||event.regulation):'',eventRegulationUrl:event?.regulationUrl||event?.regulation?.url||'',raw:s});
   }
  }
 }
 return all.filter(x=>Number.isFinite(Date.parse(x.endTime||''))&&Date.parse(x.endTime)>Date.now()).sort((a,b)=>Date.parse(a.startTime||0)-Date.parse(b.startTime||0));
}
function salmonSchedules(root){
 const data=unwrap(root)||{},coop=data.coopGroupingSchedule||data.data?.coopGroupingSchedule||{};
 const normalize=(x,category,label)=>{
  const setting=x?.setting||{};
  return {...x,category,label,coopStage:setting.coopStage||x.coopStage||x.stage||null,weapons:arr(setting.weapons).length?setting.weapons:arr(x.weapons)};
 };
 const all=[
  ...nodes(coop.regularSchedules).map(x=>normalize(x,'salmon-regular','通常バイト')),
  ...nodes(coop.bigRunSchedules).map(x=>normalize(x,'salmon-bigrun','ビッグラン')),
  ...nodes(coop.teamContestSchedules).map(x=>normalize(x,'salmon-contest','バイトチームコンテスト'))
 ].filter(x=>Number.isFinite(Date.parse(x.endTime||''))&&Date.parse(x.endTime)>Date.now())
  .sort((a,b)=>Date.parse(a.startTime||0)-Date.parse(b.startTime||0));
 const seen=new Set();
 return all.filter(x=>{
  const stage=x.coopStage,stageId=stage?.id||stage?.__splatoon3ink_id||stage?.name||(typeof stage==='string'?stage:'');
  const id=x.id||x.__splatoon3ink_id;
  const key=id?'id:'+id:[x.startTime||'',x.endTime||'',stageId].join('|');
  if(seen.has(key))return false;
  seen.add(key);return true;
 });
}
function activeAndNext(items){
 const now=Date.now();
 const currentIndex=items.findIndex(x=>Date.parse(x.startTime||'')<=now&&Date.parse(x.endTime||'')>now);
 const firstUpcoming=items.findIndex(x=>Date.parse(x.startTime||'')>now);
 const index=currentIndex>=0?currentIndex:firstUpcoming>=0?firstUpcoming:items.length?0:-1;
 return {current:index>=0?items[index]:null,next:index>=0?items[index+1]||null:null};
}
const BATTLE_CATEGORIES=[
 ['regular','レギュラーマッチ','./assets/battle/regular.svg'],
 ['bankara-challenge','バンカラマッチ（チャレンジ）','./assets/battle/anarchy.svg'],
 ['bankara-open','バンカラマッチ（オープン）','./assets/battle/anarchy.svg'],
 ['xmatch','Xマッチ','./assets/battle/xmatch.svg'],
 ['event','イベントマッチ','./assets/battle/event.svg'],
 ['fest-open','フェスマッチ（オープン）','./assets/battle/fest.svg'],
 ['fest-challenge','フェスマッチ（チャレンジ）','./assets/battle/fest.svg']
];
const SALMON_CATEGORIES=[
 ['salmon-regular','通常バイト','./assets/salmon-run/regular.png'],
 ['salmon-bigrun','ビッグラン','./assets/salmon-run/big-run.png'],
 ['salmon-contest','バイトチームコンテスト','./assets/salmon-run/team-contest.png']
];
function stageThumbs(x){
 const stages=(arr(x?.stages).length?arr(x.stages):(x?.coopStage?[x.coopStage]:[])).slice(0,2);
 return stages.map(s=>'<div class="schedule-home-stage">'+(imageOf(s)?'<img src="'+esc(imageOf(s))+'" alt="" loading="lazy">':'<span class="schedule-stage-placeholder">画像なし</span>')+(stageName(s)?'<b>'+esc(stageName(s))+'</b>':'')+'</div>').join('');
}
function salmonWeaponImages(x){
 const weapons=arr(x?.weapons).length?arr(x.weapons):arr(x?.setting?.weapons);
 const images=weapons.map(w=>imageOf(w)).filter(Boolean);
 return images.length?'<div class="schedule-weapon-images" aria-label="支給ブキ">'+images.map(src=>'<span><img src="'+esc(src)+'" alt="" loading="lazy"></span>').join('')+'</div>':'';
}
function salmonModeLabel(category){return SALMON_CATEGORIES.find(x=>x[0]===category)?.[1]||'バイト';}
function salmonModeIcon(category){return SALMON_CATEGORIES.find(x=>x[0]===category)?.[2]||'./assets/salmon-run/regular.png';}
function ruleIcon(rule){
 const v=String(rule||'');
 if(v.includes('ナワバリ'))return './assets/battle/turf-war.png';
 if(v.includes('エリア'))return './assets/battle/splat-zones.png';
 if(v.includes('ヤグラ'))return './assets/battle/tower-control.png';
 if(v.includes('ホコ'))return './assets/battle/rainmaker.png';
 if(v.includes('アサリ'))return './assets/battle/clam-blitz.png';
 if(v.includes('トリカラ'))return './assets/battle/tricolor.png';
 return '';
}
function homeScheduleCard(category,label,iconPath,item,nextItem=null,kind='battle'){
 const isCurrent=item&&Date.parse(item.startTime||'')<=Date.now()&&Date.parse(item.endTime||'')>Date.now();
 const renderSchedule=(entry,isNext=false)=>{
  if(!entry)return '<div class="schedule-no-current">開催予定はありません</div>';
  const rule=entry.rule||'',ruleImage=ruleIcon(rule);
  const stages=kind==='salmon'?stageThumbs(entry)+salmonWeaponImages(entry):stageThumbs(entry);
  const ruleHtml=kind==='salmon'||!rule?'':'<strong class="schedule-home-rule">'+(ruleImage?'<img src="'+esc(ruleImage)+'" alt="">':'')+'<span>'+esc(rule)+'</span></strong>';
  const eventHtml=kind==='battle'&&category==='event'&&entry.eventName?'<span class="schedule-event-name">'+esc(entry.eventName)+'</span>':'';
  const period='<time class="schedule-home-period">'+esc(dateRange(entry))+'</time>';
  const salmonType=kind==='salmon'?'<span class="schedule-salmon-type"><img src="'+esc(salmonModeIcon(category))+'" alt=""><b>'+esc(category==='salmon-regular'?'通常バイト':salmonModeLabel(category))+'</b></span>':'';
  return '<span class="schedule-home-card-body '+(isNext?'is-next':'')+'"><span class="schedule-home-current"><b>'+(isNext?'次回':isCurrent?'現在':'開催予定')+'</b>'+period+salmonType+ruleHtml+eventHtml+'</span><span class="schedule-home-stages">'+stages+'</span></span>';
 };
 return '<button type="button" class="schedule-home-card category-'+esc(category)+' '+(kind==='salmon'?'is-salmon':'is-battle')+'" data-action="open-schedule-list" data-schedule-category="'+esc(category)+'"><span class="schedule-home-card-head"><img class="schedule-mode-icon" src="'+esc(iconPath)+'" alt=""><b>'+esc(label)+'</b><span class="material-symbols-rounded schedule-home-arrow">chevron_right</span></span><span class="schedule-home-schedule-block"><span class="schedule-home-block-label">開催中</span>'+renderSchedule(item)+'</span>'+(nextItem?'<span class="schedule-home-next-block"><span class="schedule-home-block-label">NEXT</span>'+renderSchedule(nextItem,true)+'</span>':'')+'</button>';
}
const INFO_SKIP=new Set(['__typename','__splatoon3ink_id','id','image','image2d','originalImage','thumbnailImage','imageUrl','image_url','thumbnail','url','src','weapons','coopStage','stage','stages','startTime','endTime','boss','kingSalmonid','kingSalmonidType','bossSalmonid','coopBoss']);
const INFO_LABELS={coopStage:'ステージ',stage:'ステージ',boss:'オカシラシャケ',kingSalmonid:'オカシラシャケ',weapons:'支給ブキ',startTime:'開始日時',endTime:'終了日時',rule:'ルール',mode:'モード',dangerRate:'危険度',isBigRun:'ビッグラン',isTeamContest:'バイトチームコンテスト',rareWeapon:'ランダムブキ',special:'スペシャル',specialWeapon:'スペシャル',event:'イベント',eventName:'イベント名',teamContest:'バイトチームコンテスト',setting:'開催設定',jobRate:'バイト回数',tide:'水位',waterLevel:'水位',waveCount:'WAVE数',kingSalmonid:'オカシラシャケ',scheduleType:'開催種別',coopStageName:'ステージ'};
function renderEventDescription(value){
 if(value==null)return '';
 return String(value)
  .replace(/<br\s*\/?\s*>/gi,'\n')
  .split(/\n+/)
  .map(line=>line.trim())
  .filter(Boolean)
  .map(line=>'<p>'+esc(line.replace(/^\s*[・•]\s*/, '・ '))+'</p>')
  .join('');
}
function infoLabel(key){return INFO_LABELS[key]||key.replace(/([a-z])([A-Z])/g,'$1 $2').replace(/^./,x=>x.toUpperCase());}
function infoValue(value){if(value===true)return 'あり';if(value===false)return 'なし';if(value===null||value===undefined||value==='')return '';if(typeof value==='string'){if(/^(VsStage|Stage|CoopStage|CoopStageName|VsRule|CoopEnemy|CoopWeapon|Weapon|Gear|Brand|Event)-/.test(value))return '';const translated=localeText(value);return translated||value;}if(typeof value==='number')return String(value);return '';}
function scheduleInfoIcon(label){
 const value=String(label||'');
 if(/ステージ/.test(value))return 'stadium';
 if(/ブキ/.test(value))return 'sports_martial_arts';
 if(/危険度/.test(value))return 'warning';
 if(/水位/.test(value))return 'water';
 if(/オカシラ/.test(value))return 'swords';
 if(/スペシャル/.test(value))return 'bolt';
 if(/日時|開始|終了|期間/.test(value))return 'schedule';
 if(/モード|開催種別|バイト/.test(value))return 'category';
 if(/WAVE/.test(value))return 'waves';
 return 'info';
}
function salmonBossName(x){
 const candidates=[x?.kingSalmonid,x?.boss,x?.kingSalmonidType,x?.bossSalmonid,x?.coopBoss,x?.setting?.kingSalmonid,x?.setting?.boss,x?.setting?.kingSalmonidType,x?.setting?.bossSalmonid,x?.setting?.coopBoss];
 const internal=/^(CoopEnemy|CoopBoss|KingSalmonid|Salmonid)-/i;
 const known=[[/cohozuna|ヨコヅナ/i,'ヨコヅナ'],[/horrorboros|タツ/i,'タツ'],[/megalodontia|ジョー/i,'ジョー'],[/triumvirate|オカシラ連合/i,'オカシラ連合']];
 for(const candidate of candidates){
  const values=typeof candidate==='string'?[candidate]:candidate&&typeof candidate==='object'?[candidate.localizedName,candidate.name,candidate.label,candidate.text,candidate.ja,candidate.id,candidate.__splatoon3ink_id]:[];
  for(const raw of values){
   if(typeof raw!=='string'||!raw)continue;
   const localized=localeText(raw);
   if(localized&&localized!==raw&&!internal.test(localized))return localized;
   const normalized=raw.replace(/^(CoopEnemy|CoopBoss|KingSalmonid|Salmonid)-/i,'');
   for(const [pattern,name] of known)if(pattern.test(normalized))return name;
   if(/[ぁ-んァ-ン一-龯]/.test(raw)&&!internal.test(raw))return raw;
  }
 }
 return '';
}
function salmonScheduleInfo(x){
 const rows=[],seen=new Set();
 const boss=salmonBossName(x);if(boss)rows.push(['オカシラシャケ',boss]);
 const walk=(obj,prefix='',depth=0)=>{
  if(!obj||typeof obj!=='object'||depth>4)return;
  for(const [key,value] of Object.entries(obj)){
   if(INFO_SKIP.has(key)||key==='setting')continue;
   if(Array.isArray(value)){
    if(value.length&&value.every(v=>v==null||['string','number','boolean'].includes(typeof v))){const text=value.map(infoValue).filter(Boolean).join('・');if(text)rows.push([prefix+infoLabel(key),text]);}
    else value.forEach((entry,index)=>{if(entry&&typeof entry==='object')walk(entry,prefix+infoLabel(key)+(value.length>1?' '+(index+1):'')+'・',depth+1);});
    continue;
   }
   if(value&&typeof value==='object'){walk(value,prefix+infoLabel(key)+'・',depth+1);continue;}
   const text=infoValue(value);if(!text||/^(VsStage|Stage|CoopStage|CoopStageName|VsRule|CoopEnemy|CoopWeapon|Weapon|Gear|Brand|Event)-/.test(text)||/^[A-Za-z][A-Za-z0-9_-]*$/.test(text))continue;
   const id=prefix+key+'|'+text;if(seen.has(id))continue;seen.add(id);rows.push([prefix+infoLabel(key),text]);
  }
 };
 const root={...x};delete root.setting;walk(root);if(x?.setting)walk(x.setting);
 return rows.map(([label,value])=>'<div class="schedule-info-row '+(label==='オカシラシャケ'?'is-boss':'')+'"><span><span class="material-symbols-rounded schedule-info-icon">'+esc(scheduleInfoIcon(label))+'</span>'+esc(label)+'</span><b>'+esc(value)+'</b></div>').join('');
}
function scheduleListCard(x,kind){
 const active=Date.parse(x.startTime||'')<=Date.now(),salmon=kind==='salmon';
 const stages=salmon?(x.coopStage?[x.coopStage]:[]):(arr(x.stages));
 const salmonStage=salmon?stages[0]:null;
 const salmonStageHtml=salmonStage?'<div class="schedule-salmon-stage-row">'+(imageOf(salmonStage)?'<img src="'+esc(imageOf(salmonStage))+'" alt="" loading="lazy">':'<span class="schedule-stage-placeholder">画像なし</span>')+'<b>'+esc(stageName(salmonStage)||'ステージ')+'</b></div>':'<div class="schedule-salmon-stage-row"><span class="schedule-stage-placeholder">ステージ情報なし</span></div>';
 const stageHtml=salmon?'<div class="schedule-salmon-visual">'+salmonStageHtml+salmonWeaponImages(x)+'</div>':'<div class="schedule-home-stages">'+stageThumbs(x)+'</div>';
 const salmonInfoRows=salmon?salmonScheduleInfo(x):'';
 const salmonInfo=salmonInfoRows?'<div class="schedule-info-list">'+salmonInfoRows+'</div>':'';
 const eventInfo=!salmon&&x.category==='event'&&(x.eventName||x.eventDesc||x.eventRegulation)?'<div class="schedule-event-info">'+(x.eventName?'<b>'+esc(x.eventName)+'</b>':'')+(x.eventDesc?renderEventDescription(x.eventDesc):'')+(x.eventRegulation?'<p class="schedule-event-regulation">'+esc(x.eventRegulation)+'</p>':'')+(x.eventRegulationUrl?'<a href="'+esc(x.eventRegulationUrl)+'" target="_blank" rel="noopener noreferrer">レギュレーション詳細</a>':'')+'</div>':'';
 const modeIcon=salmon?salmonModeIcon(x.category):(BATTLE_CATEGORIES.find(v=>v[0]===x.category)?.[2]||'');
 const ruleImage=!salmon&&x.rule?ruleIcon(x.rule):'';
 const ruleHtml=x.rule?'<strong class="schedule-list-rule">'+(ruleImage?'<img src="'+esc(ruleImage)+'" alt="">':'')+'<span>'+esc(x.rule)+'</span></strong>':'';
 return '<article class="schedule-list-item '+(salmon?'is-salmon':'is-battle')+'"><div class="schedule-list-item-head"><div><span class="schedule-status '+(active?'is-current':'')+'">'+(active?'開催中':'開催予定')+'</span><span class="schedule-detail-title">'+(modeIcon?'<img class="schedule-mode-icon" src="'+esc(modeIcon)+'" alt="">':'')+'<b>'+esc(x.label||(salmon?salmonModeLabel(x.category):'スケジュール'))+'</b></span>'+ruleHtml+'</div><time>'+esc(dateRange(x))+'</time></div>'+eventInfo+stageHtml+salmonInfo+'</article>';
}
function gearEntries(root){
 const g=unwrap(root)?.gesotown||unwrap(root)||{},pickup=g.pickupBrand||{},seen=new Set();
 const normalize=(list,group,brandFallback=null)=>arr(list).map(x=>{
  const source=x?.gear||x||{},gear={...source,brand:source.brand||brandFallback};
  return {...gear,saleId:x?.id||source.saleId,saleStartTime:x?.saleStartTime||x?.startTime||source.saleStartTime,saleEndTime:x?.saleEndTime||x?.endTime||source.saleEndTime,price:x?.price??source.price,isAlreadyOrdered:x?.isAlreadyOrdered??source.isAlreadyOrdered,ownedGear:x?.ownedGear??source.ownedGear,gesoGroup:group};
 });
 return [...normalize(pickup.brandGears,'daily',pickup.brand),...normalize(g.brandGears,'daily',pickup.brand),...normalize(g.limitedGears,'regular')].filter(x=>{const id=x.saleId||x.id||x.__splatoon3ink_id||x.name;if(!id||seen.has(id))return false;seen.add(id);return true;});
}
function gesoPrice(value,large=false){
 if(value===undefined||value===null||value==='')return '';
 return '<span class="geso-price '+(large?'is-large':'')+'"><img class="geso-price-icon" src="./assets/gesotown/geso.svg" alt="" aria-hidden="true"><b>'+esc(value)+'</b></span>';
}
function gearRemaining(endTime){
 const end=Date.parse(endTime||''),left=end-Date.now();
 if(!Number.isFinite(end)||left<=0)return '';
 const minutes=Math.ceil(left/60000),hours=Math.floor(minutes/60),days=Math.floor(hours/24);
 if(days>0)return '残り'+days+'日';
 if(hours>0)return '残り'+hours+'時間';
 return '残り'+minutes+'分';
}
function gearCard(g){
 const brandImage=imageOf(g.brand),powerImage=imageOf(g.primaryGearPower),remaining=gearRemaining(g.saleEndTime);
 return '<article class="geso-product-card">'+
 '<span class="geso-card-art">'+
 '<span class="geso-card-top">'+(remaining?'<span class="geso-card-remaining">'+esc(remaining)+'</span>':'<span></span>')+(brandImage?'<img class="geso-card-brand-mark" src="'+esc(brandImage)+'" alt="'+esc(localeText(g.brand))+'">':'')+'</span>'+
 '<span class="geso-card-gear-image">'+(gearImage(g)?'<img src="'+esc(gearImage(g))+'" alt="" loading="lazy">':'<span class="schedule-stage-placeholder">画像なし</span>')+'</span>'+
 '<span class="geso-card-abilities"><span class="geso-card-ability-primary">'+(powerImage?'<img src="'+esc(powerImage)+'" alt="'+esc(primaryPower(g))+'">':'<span class="geso-card-ability-fallback">★</span>')+'</span>'+Array.from({length:slotCount(g)},(_,i)=>{const slot=arr(g.additionalGearPowers)[i],src=imageOf(slot);return '<span class="geso-card-help" aria-hidden="true">'+(src?'<img src="'+esc(src)+'" alt="" loading="lazy">':'?')+'</span>';}).join('')+'</span>'+
 '</span><span class="geso-card-name">'+esc(gearName(g))+'</span>'+
 '<span class="geso-card-price">'+(g.price!==undefined&&g.price!==null?'<img src="./assets/gesotown/geso.svg" alt=""><b>'+esc(g.price)+'</b>':'')+'</span></article>';
}
function gearPreviewCard(g){
 return '<span class="geso-pickup-preview-item"><span class="geso-pickup-preview-image">'+(gearImage(g)?'<img src="'+esc(gearImage(g))+'" alt="" loading="lazy">':'')+'</span><b>'+esc(gearName(g))+'</b></span>';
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
  const entries=await Promise.allSettled(Object.entries(ENDPOINTS).map(async([k,url])=>{const r=await fetch(url,{cache:'no-store',headers:{Accept:'application/json'}});if(!r.ok)throw Error(k);return [k,await r.json()];}));
  const next={...scheduleState,loading:false,error:false};
  for(const result of entries){if(result.status!=='fulfilled'){next.error=true;continue;}const [key,value]=result.value;if(key==='schedules')next.schedules=value;if(key==='gear')next.gear=value;if(key==='locale')next.locale=value;}
  if(!next.schedules)throw new Error('schedules_unavailable');
  scheduleState=next;loadedAt=Date.now();
 }catch(e){scheduleState.loading=false;scheduleState.error=true;console.warn('[schedule] source unavailable',e);}
}

function scheduleProfileModel(){
 const battles=battleSchedules(scheduleState.schedules),salmon=salmonSchedules(scheduleState.schedules),gear=gearEntries(scheduleState.gear);
 const groups=[...BATTLE_CATEGORIES.map(([key,label])=>({key,label,kind:'battle',items:battles.filter(x=>x.category===key)})),...SALMON_CATEGORIES.map(([key,label])=>({key,label,kind:'salmon',items:salmon.filter(x=>x.category===key)}))].filter(g=>g.items.length);
 return {battles,salmon,gear,groups};
}
function profileScheduleStageThumb(stage){return '<span class="profile-schedule-stage">'+(imageOf(stage)?'<img src="'+esc(imageOf(stage))+'" alt="">':'')+'<b>'+esc(stageName(stage)||'ステージ')+'</b></span>';}
function renderIphoneSchedule(){
 const m=scheduleProfileModel(),groups=m.groups.map(g=>'<section class="iphone-rotation-group"><h3>'+esc(g.label)+'</h3>'+g.items.slice(0,2).map(x=>{const stages=g.kind==='salmon'?(x.coopStage?[x.coopStage]:[]):arr(x.stages);return '<button data-action="open-schedule-list" data-schedule-category="'+esc(x.category)+'"><span class="iphone-rotation-dates">'+esc(dateRange(x))+'</span><span class="iphone-rotation-preview">'+stages.slice(0,2).map(profileScheduleStageThumb).join('')+(g.kind==='salmon'?salmonWeaponImages(x):'')+'</span></button>';}).join('')+'</section>').join('');
 const pickup=m.gear.filter(g=>g.gesoGroup==='daily').slice(0,4);
 return '<main class="iphone-schedule"><div class="iphone-schedule-title"><b>スケジュール</b><span>Schedule</span></div>'+(scheduleState.loading?'<p class="iphone-schedule-state">読み込み中…</p>':'')+(scheduleState.error?'<p class="iphone-schedule-state">データを取得できませんでした</p>':'')+groups+'<section class="iphone-schedule-geso"><h3>ゲソタウン</h3><div>'+pickup.map(g=>'<span>'+(gearImage(g)?'<img src="'+esc(gearImage(g))+'" alt="">':'')+'<b>'+esc(gearName(g))+'</b></span>').join('')+'</div><button data-tab="gesotown">すべて見る　›</button></section></main>';
}
function renderAndroidSchedule(){
 const m=scheduleProfileModel();
 const tiles=m.groups.map(g=>'<section class="android-widget-group"><header><b>'+esc(g.label)+'</b><small>'+g.items.length+' ROTATIONS</small></header><div class="android-widget-tiles">'+g.items.slice(0,2).map(x=>{const stages=g.kind==='salmon'?(x.coopStage?[x.coopStage]:[]):arr(x.stages);return '<button data-action="open-schedule-list" data-schedule-category="'+esc(x.category)+'"><b>'+esc(x.label||g.label)+'</b><small>'+esc(dateRange(x))+'</small><div>'+stages.slice(0,2).map(profileScheduleStageThumb).join('')+(g.kind==='salmon'?salmonWeaponImages(x):'')+'</div></button>';}).join('')+'</div></section>').join('');
 return '<main class="android-schedule"><div class="android-widget-head"><span>WIDGET</span><b>スケジュール</b></div>'+(scheduleState.loading?'<p>データを読み込んでいます…</p>':'')+tiles+'<button class="android-widget-geso" data-tab="gesotown"><b>ゲソタウン</b><span>販売中の商品を確認　›</span></button></main>';
}
function renderIminkSchedule(){
 const m=scheduleProfileModel(),current=m.groups.map(g=>({group:g,items:g.items.slice(0,1)})).filter(x=>x.items.length);
 return '<main class="imink-schedule"><header><small>ROTATION / LIVE DATA</small><h2>Schedule</h2></header><div class="imink-schedule-stack">'+current.map(({group:g,items})=>items.map(x=>{const stages=g.kind==='salmon'?(x.coopStage?[x.coopStage]:[]):arr(x.stages);return '<button data-action="open-schedule-list" data-schedule-category="'+esc(x.category)+'"><span class="imink-schedule-kind">'+esc(g.label)+'</span><b>'+esc(x.label||g.label)+'</b><small>'+esc(dateRange(x))+'</small><div>'+stages.slice(0,2).map(profileScheduleStageThumb).join('')+'</div></button>';}).join('')).join('')+'</div><section class="imink-schedule-store"><small>GESOTOWN</small><b>Fresh gear lineup</b><button data-tab="gesotown">OPEN STORE　↗</button></section></main>';
}
function renderIphoneScheduleList(category){
 const m=scheduleProfileModel(),isSalmon=String(category||'').startsWith('salmon-'),items=(isSalmon?m.salmon:m.battles).filter(x=>x.category===category),label=[...BATTLE_CATEGORIES,...SALMON_CATEGORIES].find(x=>x[0]===category)?.[1]||'スケジュール';
 return '<main class="iphone-schedule-list"><button data-action="schedule-home-back">‹ スケジュール</button><h2>'+esc(label)+'</h2>'+items.map(x=>{const stages=isSalmon?(x.coopStage?[x.coopStage]:[]):arr(x.stages);return '<article><b>'+esc(x.label||label)+'</b><time>'+esc(dateRange(x))+'</time><div>'+stages.map(profileScheduleStageThumb).join('')+(isSalmon?salmonWeaponImages(x):'')+'</div></article>';}).join('')+'</main>';
}
function renderAndroidScheduleList(category){
 const m=scheduleProfileModel(),isSalmon=String(category||'').startsWith('salmon-'),items=(isSalmon?m.salmon:m.battles).filter(x=>x.category===category),label=[...BATTLE_CATEGORIES,...SALMON_CATEGORIES].find(x=>x[0]===category)?.[1]||'スケジュール';
 return '<main class="android-schedule-list"><header><button data-action="schedule-home-back">‹ 戻る</button><b>'+esc(label)+'</b></header>'+items.map(x=>{const stages=isSalmon?(x.coopStage?[x.coopStage]:[]):arr(x.stages);return '<section><div><b>'+esc(x.label||label)+'</b><time>'+esc(dateRange(x))+'</time></div><div>'+stages.map(profileScheduleStageThumb).join('')+(isSalmon?salmonWeaponImages(x):'')+'</div></section>';}).join('')+'</main>';
}
function renderIminkScheduleList(category){
 const m=scheduleProfileModel(),isSalmon=String(category||'').startsWith('salmon-'),items=(isSalmon?m.salmon:m.battles).filter(x=>x.category===category),label=[...BATTLE_CATEGORIES,...SALMON_CATEGORIES].find(x=>x[0]===category)?.[1]||'Schedule';
 return '<main class="imink-schedule-list"><button data-action="schedule-home-back">← SCHEDULE</button><h2>'+esc(label)+'</h2>'+items.map(x=>{const stages=isSalmon?(x.coopStage?[x.coopStage]:[]):arr(x.stages);return '<article><small>'+esc(dateRange(x))+'</small><b>'+esc(x.label||label)+'</b><div>'+stages.map(profileScheduleStageThumb).join('')+'</div></article>';}).join('')+'</main>';
}
function renderIphoneGearCatalog(){
 const gear=gearEntries(scheduleState.gear),daily=gear.filter(g=>g.gesoGroup==='daily'),brands=gear.filter(g=>g.gesoGroup!=='daily');
 const row=g=>'<article class="iphone-gear-row"><span>'+(gearImage(g)?'<img src="'+esc(gearImage(g))+'" alt="">':'')+'</span><div><b>'+esc(gearName(g))+'</b><small>'+esc(localeText(g.brand)||'')+'</small></div><strong>'+esc(g.price??'')+'</strong><aside>'+(imageOf(g.primaryGearPower)?'<img src="'+esc(imageOf(g.primaryGearPower))+'" alt="">':'')+Array.from({length:slotCount(g)},()=>'<i></i>').join('')+'</aside></article>';
 return '<main class="iphone-gesotown"><header><b>ゲソタウン</b></header><h3>商品一覧</h3>'+daily.map(row).join('')+'<h3>ブランド別商品</h3>'+brands.map(row).join('')+'</main>';
}
function renderAndroidGearCatalog(){
 const gear=gearEntries(scheduleState.gear);
 return '<main class="android-gesotown"><header><button data-action="schedule-home-back">‹ Widget</button><b>ゲソタウン</b></header><div class="android-geso-count">'+gear.length+' ITEMS AVAILABLE</div><div class="android-geso-grid">'+gear.map(g=>'<article><div>'+(gearImage(g)?'<img src="'+esc(gearImage(g))+'" alt="">':'')+'</div><b>'+esc(gearName(g))+'</b><small>'+esc(localeText(g.brand)||'')+'</small><strong>'+esc(g.price??'')+'</strong></article>').join('')+'</div></main>';
}
function renderIminkGearCatalog(){
 const gear=gearEntries(scheduleState.gear);
 return '<main class="imink-gesotown"><header><small>GEAR / DROP</small><h2>Gesotown</h2><b>'+gear.length+' ITEMS</b></header><div class="imink-gear-feed">'+gear.map(g=>'<article><span>'+(gearImage(g)?'<img src="'+esc(gearImage(g))+'" alt="">':'')+'</span><div><b>'+esc(gearName(g))+'</b><small>'+esc(localeText(g.brand)||'')+'</small><strong>'+esc(g.price??'')+'</strong></div><aside>'+Array.from({length:slotCount(g)},()=>'<i></i>').join('')+'</aside></article>').join('')+'</div></main>';
}
export function renderProfileSchedulePage(design='inkwidget2-iphone'){
 return design==='inkwidget2-iphone'?renderIphoneSchedule():design==='inkwidget2-android'?renderAndroidSchedule():renderIminkSchedule();
}
export function renderProfileScheduleList(category,design='inkwidget2-iphone'){
 return design==='inkwidget2-iphone'?renderIphoneScheduleList(category):design==='inkwidget2-android'?renderAndroidScheduleList(category):renderIminkScheduleList(category);
}
export function renderProfileGearCatalog(design='inkwidget2-iphone'){
 return design==='inkwidget2-iphone'?renderIphoneGearCatalog():design==='inkwidget2-android'?renderAndroidGearCatalog():renderIminkGearCatalog();
}

 const battles=battleSchedules(scheduleState.schedules),salmon=salmonSchedules(scheduleState.schedules),gear=gearEntries(scheduleState.gear);
 const itemCard=(x,kind)=>{
  const isSalmon=kind==='salmon',stage=isSalmon?x.coopStage:null,stages=isSalmon?(stage?[stage]:[]):arr(x.stages),name=s=>stageName(s)||'ステージ';
  const thumbs=stages.slice(0,isSalmon?1:2).map(v=>'<span class="profile-schedule-stage">'+(imageOf(v)?'<img src="'+esc(imageOf(v))+'" alt="">':'')+'<b>'+esc(name(v))+'</b></span>').join('');
  const weapons=isSalmon?salmonWeaponImages(x):'';
  const rule=x.rule?'<b class="profile-schedule-rule">'+esc(x.rule)+'</b>':'';
  const category=x.label|| (isSalmon?salmonModeLabel(x.category):'バトル');
  return '<button class="profile-schedule-item '+(isSalmon?'is-salmon':'is-battle')+'" data-action="open-schedule-list" data-schedule-category="'+esc(x.category)+'"><span class="profile-schedule-top"><b>'+esc(category)+'</b><time>'+esc(dateRange(x))+'</time></span><span class="profile-schedule-body">'+thumbs+rule+weapons+'</span></button>';
 };
 const groups=[...BATTLE_CATEGORIES.map(([key,label])=>({key,label,kind:'battle',items:battles.filter(x=>x.category===key)})),...SALMON_CATEGORIES.map(([key,label])=>({key,label,kind:'salmon',items:salmon.filter(x=>x.category===key)}))].filter(g=>g.items.length);
 const content=groups.map(g=>'<section class="profile-schedule-group '+(g.kind==='salmon'?'is-salmon':'is-battle')+'"><h3>'+esc(g.label)+'</h3>'+g.items.slice(0,2).map(x=>itemCard(x,g.kind)).join('')+'</section>').join('');
 const pickup=gear.filter(g=>g.gesoGroup==='daily').slice(0,4).map(g=>'<span class="profile-gear-preview">'+(gearImage(g)?'<img src="'+esc(gearImage(g))+'" alt="">':'')+'<b>'+esc(gearName(g))+'</b></span>').join('');
 const loading=scheduleState.loading?'<p class="profile-schedule-message">スケジュールを読み込んでいます…</p>':'';
 const error=scheduleState.error?'<p class="profile-schedule-message">最新データを取得できませんでした。</p>':'';
 return '<div class="profile-page profile-schedule '+(design==='imink'?'is-imink':design==='inkwidget2-android'?'is-android':'is-iphone')+'"><div class="profile-page-heading"><div><small>NOW / NEXT ROTATION</small><h2>スケジュール</h2></div></div>'+loading+error+'<div class="profile-schedule-layout">'+content+'</div><section class="profile-gear-preview"><div><small>GESOTOWN</small><h3>本日のピックアップ</h3></div><div class="profile-gear-preview-list">'+(pickup||'<span>商品情報はありません</span>')+'</div><button data-tab="gesotown">販売中のギアを見る　›</button></section></div>';
}
export function renderProfileScheduleList(category,design='inkwidget2-iphone'){
 const battles=battleSchedules(scheduleState.schedules),salmon=salmonSchedules(scheduleState.schedules),isSalmon=String(category||'').startsWith('salmon-');
 const items=(isSalmon?salmon:battles).filter(x=>x.category===category),label=[...BATTLE_CATEGORIES,...SALMON_CATEGORIES].find(x=>x[0]===category)?.[1]||'スケジュール';
 const cards=items.map(x=>{
  const stage=isSalmon?x.coopStage:null,stages=isSalmon?(stage?[stage]:[]):arr(x.stages);
  const thumbs=stages.map(v=>'<span class="profile-schedule-stage">'+(imageOf(v)?'<img src="'+esc(imageOf(v))+'" alt="">':'')+'<b>'+esc(stageName(v)||'ステージ')+'</b></span>').join('');
  const weapons=isSalmon?salmonWeaponImages(x):'',rule=x.rule?'<b class="profile-schedule-rule">'+esc(x.rule)+'</b>':'';
  const active=Date.parse(x.startTime||'')<=Date.now()&&Date.parse(x.endTime||'')>Date.now();
  return '<article class="profile-schedule-list-item '+(active?'is-current':'')+'"><div><b>'+esc(x.label||label)+'</b><span class="profile-schedule-status">'+(active?'開催中':'開催予定')+'</span></div><time>'+esc(dateRange(x))+'</time><div class="profile-schedule-body">'+thumbs+rule+weapons+'</div></article>';
 }).join('');
 return '<div class="profile-page profile-schedule-list '+(design==='imink'?'is-imink':design==='inkwidget2-android'?'is-android':'is-iphone')+'"><button class="profile-schedule-back" data-action="schedule-home-back">‹ 戻る</button><div class="profile-page-heading"><div><small>ROTATION ARCHIVE</small><h2>'+esc(label)+'</h2></div><strong>'+items.length+'<small> ITEMS</small></strong></div>'+cards+'</div>';
}
export function renderProfileGearCatalog(design='inkwidget2-iphone'){
 const gear=gearEntries(scheduleState.gear),daily=gear.filter(g=>g.gesoGroup==='daily'),regular=gear.filter(g=>g.gesoGroup!=='daily');
 const row=g=>'<article class="profile-gear-row"><span class="profile-gear-image">'+(gearImage(g)?'<img src="'+esc(gearImage(g))+'" alt="">':'')+'</span><span class="profile-gear-copy"><b>'+esc(gearName(g))+'</b><small>'+esc(localeText(g.brand)||'')+'</small></span><span class="profile-gear-primary">'+(imageOf(g.primaryGearPower)?'<img src="'+esc(imageOf(g.primaryGearPower))+'" alt="">':'')+'</span><span class="profile-gear-slots">'+Array.from({length:slotCount(g)},()=>'<i></i>').join('')+'</span><b class="profile-gear-price">'+esc(g.price??'')+'</b></article>';
 const section=(name,items)=>'<section class="profile-gear-section"><h3>'+esc(name)+' <small>'+items.length+'</small></h3>'+(items.map(row).join('')||'<p>商品はありません</p>')+'</section>';
 return '<div class="profile-page profile-gear-catalog"><div class="profile-page-heading"><div><small>GESOTOWN LINEUP</small><h2>販売中のギア</h2></div><b>'+gear.length+'<small> ITEMS</small></b></div>'+section('本日のピックアップ',daily)+section('通常販売',regular)+'</div>';
}
export function renderSchedulePage(){
 const title=document.getElementById('page-title');if(title)title.textContent='スケジュール';
 const battles=battleSchedules(scheduleState.schedules),salmon=salmonSchedules(scheduleState.schedules),gear=gearEntries(scheduleState.gear);
 const battleHtml=BATTLE_CATEGORIES.map(([key,label,ic])=>{const items=battles.filter(x=>x.category===key),pair=activeAndNext(items);return items.length?homeScheduleCard(key,label,ic,pair.current,pair.next,'battle'):'';}).join('');
 const salmonHtml=SALMON_CATEGORIES.map(([key,label,ic])=>{const items=salmon.filter(x=>x.category===key),pair=activeAndNext(items);return items.length?homeScheduleCard(key,key==='salmon-regular'?'サーモンラン':label,ic,pair.current,pair.next,'salmon'):'';}).join('');
 const dailyGear=gear.filter(g=>g.gesoGroup==='daily');
 const gearHtml=gear.length?'<button type="button" class="geso-pickup-card" data-action="open-gear-catalog"><span class="geso-pickup-card-head"><span><small>DAILY PICKUP</small><b>本日のピックアップ</b></span><span class="geso-pickup-card-count">'+gear.length+' アイテム <span class="material-symbols-rounded">chevron_right</span></span></span><span class="geso-pickup-preview">'+(dailyGear.length?dailyGear.map(gearPreviewCard).join(''):'<span class="schedule-empty">ピックアップギアはありません。</span>')+'</span><span class="geso-pickup-card-foot">販売中のギアをすべて見る <span class="material-symbols-rounded">arrow_forward</span></span></button>':'<div class="schedule-empty">ゲソタウンの商品情報を取得できませんでした。</div>';
 const loading=scheduleState.loading?'<div class="schedule-notice">スケジュールを読み込んでいます…</div>':'';
 const error=scheduleState.error?'<div class="schedule-notice is-error">最新データを取得できませんでした。時間をおいて再度開いてください。</div>':'';
 return '<div class="schedule-page schedule-home">'+loading+error+'<h2 class="schedule-home-title">開催スケジュール</h2><section class="schedule-home-group">'+(battleHtml||'<div class="schedule-empty">バトルの開催予定はありません。</div>')+(salmonHtml||'<div class="schedule-empty">サーモンランの開催予定はありません。</div>')+'</section><section class="schedule-section schedule-gear-section"><div class="schedule-section-heading"><div><h2>ゲソタウン</h2><p>ブランドギアと販売中のギア</p></div><span class="material-symbols-rounded">storefront</span></div>'+gearHtml+'</section><p class="schedule-credit">スケジュール・ギアデータ：<a href="https://splatoon3.ink/" target="_blank" rel="noopener noreferrer">Splatoon3.ink</a></p></div>';
}
export function renderScheduleList(category){
 const title=document.getElementById('page-title');if(title)title.textContent='スケジュール';
 const battles=battleSchedules(scheduleState.schedules),salmon=salmonSchedules(scheduleState.schedules);
 const all=[...battles,...salmon],items=all.filter(x=>x.category===category);
 const isSalmon=category.startsWith('salmon-');
 const label=[...BATTLE_CATEGORIES,...SALMON_CATEGORIES].find(x=>x[0]===category)?.[1]||'スケジュール';
 const heading=isSalmon&&category==='salmon-regular'?'<h2><img class="schedule-all-heading-icon" src="'+esc(salmonModeIcon(category))+'" alt="">サーモンラン</h2>':'<h2>'+esc(label)+'</h2>';
 return '<div class="schedule-page schedule-all-page"><button class="schedule-all-back" data-action="schedule-home-back"><span class="material-symbols-rounded">arrow_back</span>ホームに戻る</button><div class="schedule-all-heading">'+heading+'<span>'+items.length+'件</span></div><p class="schedule-all-description">開催中・開催予定のスケジュールをすべて表示しています。</p><div class="schedule-all-list">'+(items.length?items.map(x=>scheduleListCard(x,isSalmon?'salmon':'battle')).join(''):'<div class="schedule-empty">開催予定はありません。</div>')+'</div></div>';
}
function gearAbilityMarkup(value,kind){
 const name=localeText(value)||'';
 const image=imageOf(value);
 return '<div class="geso-brand-ability '+kind+'">'+(image?'<img src="'+esc(image)+'" alt="">':'<span class="material-symbols-rounded">stars</span>')+'<b>'+esc(name||'—')+'</b></div>';
}
function brandAbility(brand,keys){
 for(const key of keys){const value=brand?.[key];if(value)return Array.isArray(value)?value[0]:value;}
 return null;
}
export function renderGearCatalog(){
 const title=document.getElementById('page-title');if(title)title.textContent='ゲソタウン';
 const gear=gearEntries(scheduleState.gear),daily=gear.filter(g=>g.gesoGroup==='daily'),regular=gear.filter(g=>g.gesoGroup!=='daily');
 const group=(label,items)=>{
  if(!items.length)return '';
  const dailyGroup=label==='本日のピックアップ';
  return '<section class="geso-catalog-section '+(dailyGroup?'geso-daily-section':'geso-regular-section')+'"><div class="geso-catalog-heading"><div><span>'+esc(dailyGroup?'DAILY PICKUP':'LIMITED LINEUP')+'</span><h3>'+esc(label)+'</h3></div><b>'+items.length+' アイテム</b></div><div class="geso-product-grid '+(dailyGroup?'geso-daily-grid':'geso-regular-grid')+'">'+items.map(gearCard).join('')+'</div></section>';
 };
 return '<div class="schedule-page geso-all-page"><button class="schedule-all-back" data-action="schedule-back"><span class="material-symbols-rounded">arrow_back</span>ゲソタウンに戻る</button><div class="schedule-all-heading"><h2>販売中のギア</h2><span>'+gear.length+'件</span></div><p class="schedule-all-description">現在ゲソタウンで取得できるギアをすべて表示しています。</p><div class="geso-catalog">'+group('本日のピックアップ',daily)+group('通常販売',regular)+'</div>'+(gear.length?'':'<div class="schedule-empty">取得できるギアがありません。</div>')+'</div>';
}
export function renderGearDetail(g){
 const title=document.getElementById('page-title');if(title)title.textContent='ゲソタウン';
 const endText=formatDate(g.saleEndTime),startText=formatDate(g.saleStartTime),brand=localeText(g.brand)||'—',price=g.price,brandImage=imageOf(g.brand);
 const powerImage=imageOf(g.primaryGearPower)||g.primaryGearPower?.image?.url||g.primaryGearPower?.image2d?.url||'';
 const commonAbility=brandAbility(g.brand,['usualGearPower','usualGearPowers','frequentGearPowers','commonGearPowers','favoredGearPowers','favoriteGearPowers']);
 const uncommonAbility=brandAbility(g.brand,['unusualGearPower','unusualGearPowers','rareGearPower','rareGearPowers','uncommonGearPowers','disfavoredGearPowers','unfavoredGearPowers']);
 const owned=!!g.ownedGear,ownedGear=typeof g.ownedGear==='object'?g.ownedGear:g,ownedSlots=owned?slotCount(ownedGear):0;
 const ownedPrimary=imageOf(ownedGear?.primaryGearPower)||ownedGear?.primaryGearPower?.image?.url||'';
 const ownedSubs=Array.isArray(ownedGear?.additionalGearPowers)?ownedGear.additionalGearPowers:[];
 const ownedPowerIcons=owned?(ownedPrimary?'<img class="geso-owned-power" src="'+esc(ownedPrimary)+'" alt="">':'')+ownedSubs.map(power=>imageOf(power)?'<img class="geso-owned-power" src="'+esc(imageOf(power))+'" alt="">':'').join(''):'';
 const ownedBlank=Math.max(0,3-ownedSubs.length);
 const heroAbility='<span class="geso-hero-primary">'+(powerImage?'<img src="'+esc(powerImage)+'" alt="'+esc(primaryPower(g))+'">':'<span class="material-symbols-rounded">stars</span>')+'</span><span class="geso-hero-help" aria-hidden="true">?</span>';
 return '<div class="geso-detail-screen"><button class="geso-back" data-action="schedule-back"><span class="material-symbols-rounded">arrow_back</span><span>戻る</span></button>'+
 '<section class="geso-hero">'+(gearImage(g)?'<img class="geso-hero-image" src="'+esc(gearImage(g))+'" alt="">':'<div class="schedule-stage-placeholder">画像なし</div>')+'<div class="geso-hero-slots">'+heroAbility+slots(slotCount(g),true)+'</div></section>'+
 '<section class="geso-info"><header class="geso-detail-heading"><div class="geso-detail-title"><h2 class="geso-name">'+esc(gearName(g))+'</h2><p class="geso-period">販売期間：'+(startText?esc(startText)+' ～ ':'～ ')+(endText?esc(endText):'—')+'</p></div></header>'+
 '<section class="geso-detail-meta"><div class="geso-brand"><span>ブランド</span><div>'+(brandImage?'<img src="'+esc(brandImage)+'" alt="">':'')+'<b>'+esc(brand)+'</b></div></div></section>'+
 '<section class="geso-brand-abilities">'+gearAbilityMarkup(commonAbility,'is-common')+gearAbilityMarkup(uncommonAbility,'is-uncommon')+'</section>'+
 (owned?'<section class="geso-owned"><b>同じギアを所有しています</b><div class="geso-owned-slots">'+ownedPowerIcons+slots(ownedBlank,true)+'</div></section>':'')+
 '</section><div class="geso-detail-pricebar">'+gesoPrice(price,true)+'</div><p class="schedule-credit">商品情報：<a href="https://splatoon3.ink/" target="_blank" rel="noopener noreferrer">Splatoon3.ink</a></p></div>';
}
export function handleScheduleClick(action,target,callbacks){
 if(action==='open-schedule-list'){callbacks.setScheduleList(target.closest('[data-schedule-category]')?.dataset.scheduleCategory);return true;}
 if(action==='schedule-home-back'){callbacks.backSchedule();return true;}
 if(action==='schedule-back'){callbacks.back();return true;}
 if(action==='open-gear-catalog'){callbacks.setGearCatalog();return true;}
 return false;
}
