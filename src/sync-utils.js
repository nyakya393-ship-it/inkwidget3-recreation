const MODE_NAMES = {1:"REGULAR",6:"REGULAR",7:"REGULAR",8:"REGULAR",2:"BANKARA",51:"BANKARA",3:"XMATCH",4:"LEAGUE",5:"PRIVATE"};
function decodeBase64(value){const normalized=String(value).replace(/-/g,"+").replace(/_/g,"/");return atob(normalized+"=".repeat((4-normalized.length%4)%4));}
function modeNumber(modeId){
 const raw=String(modeId||"");let decoded=raw;
 try{if(!/^VsMode-/.test(raw)&&!/^\d+$/.test(raw))decoded=decodeBase64(raw);}catch{throw Error("invalid_battle_mode_id");}
 const match=/VsMode-(\d+)/.exec(decoded);const value=match?Number(match[1]):Number(decoded);
 return Number.isFinite(value)?value:NaN;
}
export function convertBattleDetailId(id,modeId){
 if(typeof id!=="string"||!id||id.length>512)throw Error("invalid_battle_id");
 const mode=MODE_NAMES[modeNumber(modeId)];if(!mode)throw Error("unsupported_battle_mode");
 let decoded;try{decoded=decodeBase64(id);}catch{throw Error("invalid_battle_id");}
 if(!decoded.includes("RECENT")){if(decoded.includes(mode))return id;throw Error("invalid_battle_id_format");}
 return btoa(decoded.replace("RECENT",mode));
}
export function isSalmonWaveCleared(resultWave,waveNumber){
 if(resultWave===null||resultWave===undefined||resultWave===""||waveNumber===null||waveNumber===undefined||waveNumber==="")return null;
 const result=Number(resultWave),wave=Number(waveNumber);
 if(!Number.isFinite(result)||!Number.isFinite(wave))return null;
 return result===0||result>wave;
}
