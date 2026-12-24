const MODE_NAMES = {1:"REGULAR",6:"FEST",7:"FEST",8:"FEST",2:"BANKARA",51:"BANKARA",3:"XMATCH",4:"LEAGUE",5:"PRIVATE"};
function decodeBase64(value){const normalized=String(value).replace(/-/g,"+").replace(/_/g,"/");return atob(normalized+"=".repeat((4-normalized.length%4)%4));}
function modeNumber(modeId){
 const raw=String(modeId||"");let decoded=raw;
 try{if(!/^VsMode-/.test(raw)&&!/^\d+$/.test(raw))decoded=decodeBase64(raw);}catch{throw Error("invalid_battle_mode_id");}
 const match=/VsMode-(\d+)/.exec(decoded);const value=match?Number(match[1]):Number(decoded);
 return Number.isFinite(value)?value:NaN;
}
export function convertBattleDetailId(id,modeId){
 if(typeof id!=="string"||!id||id.length>512)throw Error("invalid_battle_id");
 let decoded;try{decoded=decodeBase64(id);}catch{throw Error("invalid_battle_id");}
 if(decoded.includes("RECENT")){
  const mode=MODE_NAMES[modeNumber(modeId)];if(!mode)throw Error("unsupported_battle_mode");
  return btoa(decoded.replace("RECENT",mode));
 }
 const embeddedMode=/:((REGULAR|BANKARA|XMATCH|LEAGUE|PRIVATE|FEST)):\d{8}T/.exec(decoded)?.[1];
 if(!embeddedMode)throw Error("invalid_battle_id_format");
 const expectedMode=MODE_NAMES[modeNumber(modeId)];
 if(expectedMode&&expectedMode!==embeddedMode)throw Error("invalid_battle_id_format");
 return id;
}
export function isSalmonWaveCleared(resultWave,waveNumber){
 if(resultWave===null||resultWave===undefined||resultWave===""||waveNumber===null||waveNumber===undefined||waveNumber==="")return null;
 const result=Number(resultWave),wave=Number(waveNumber);
 if(!Number.isFinite(result)||!Number.isFinite(wave))return null;
 return result===0||result>wave;
}

export function isBattleDetailIncomplete(item){
 if(item?.detailStatus!=="complete"||!item?.date||!Number.isFinite(Date.parse(String(item.date))))return true;
 const players=Array.isArray(item.players)?item.players:[];
 const own=players.find(player=>player?.isMyself);
 const missingPlayers=players.length<8||players.some(player=>!String(player?.name||"").trim()||!(typeof player?.weapon==="string"?player.weapon:player?.weapon?.name));
 const missingOwnStats=!own||own.kill===null||own.kill===undefined||own.death===null||own.death===undefined||own.specials===null||own.specials===undefined;
 const missingMatchInfo=!String(item.stage||"").trim()||!String(item.rule||"").trim();
 const festival=/FEST|フェス|トリカラ/i.test(String(item.mode||"")+" "+String(item.battleType||""));
 const missingFaction=festival&&players.some(player=>!String(player?.faction||"").trim());
 return missingPlayers||missingOwnStats||missingMatchInfo||missingFaction;
}
export function isCoopDetailIncomplete(item){
 if(item?.detailStatus!=="complete"||!item?.date||!Number.isFinite(Date.parse(String(item.date))))return true;
 const players=Array.isArray(item.players)?item.players:[];
 const waves=Array.isArray(item.waves)?item.waves:[];
 const missingPlayers=players.length<4||players.some(player=>!String(player?.name||"").trim()||!Array.isArray(player?.weapons)||!player.weapons.length);
 const missingWaves=waves.length<3||waves.some(wave=>wave?.quota===null||wave?.quota===undefined||wave?.delivered===null||wave?.delivered===undefined);
 const missingJobInfo=!String(item.stage||"").trim()||item.resultWave===null||item.resultWave===undefined;
 return missingPlayers||missingWaves||missingJobInfo;
}
