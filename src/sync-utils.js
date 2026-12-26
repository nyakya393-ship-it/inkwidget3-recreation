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
 // SplatNet history IDs are opaque Relay IDs. Pass the exact ID returned by
 // the history query to VsHistoryDetailQuery; rewriting RECENT or mode labels
 // can produce IDs that the detail endpoint rejects with HTTP 400.
 return id;
}
export function isSalmonWaveCleared(resultWave,waveNumber){
 if(resultWave===null||resultWave===undefined||resultWave===""||waveNumber===null||waveNumber===undefined||waveNumber==="")return null;
 const result=Number(resultWave),wave=Number(waveNumber);
 if(!Number.isFinite(result)||!Number.isFinite(wave))return null;
 return result===0||result>wave;
}

export function isBattleDetailIncomplete(item){
 // A detail is repairable when its core match record is absent or visibly truncated.
 // Null player stats, weapon subfields, paint values and optional festival metadata
 // can legitimately be omitted by SplatNet, so they must not trigger endless retries.
 if(!item?.date||!Number.isFinite(Date.parse(String(item.date))))return true;
 const players=Array.isArray(item.players)?item.players:[];
 const missingPlayers=players.length<8||players.some(player=>!String(player?.name||"").trim());
 // A null kill count is a reliable sign that the player result payload was truncated;
 // other optional stats may legitimately be absent in SplatNet responses.
 const selfPlayer=players.find(player=>player?.isMyself===true);
 const missingPlayerStats=!!selfPlayer&&(selfPlayer.kill===null||selfPlayer.kill===undefined||selfPlayer.kill==="");
 const missingMatchInfo=!String(item.stage||"").trim()||!String(item.rule||"").trim();
 const festival=/^FEST(?:_|$)/i.test(String(item.mode||""));
 const missingFestivalFaction=festival&&players.some(player=>!String(player?.faction||"").trim());
 return missingPlayers||missingPlayerStats||missingMatchInfo||missingFestivalFaction;
}
export function isCoopDetailIncomplete(item){
 // SplatNet legitimately returns null for some player stats, weapon assignments,
 // danger rate and optional boss/wave values. Only check the structural essentials.
 if(!item?.date||!Number.isFinite(Date.parse(String(item.date))))return true;
 const players=Array.isArray(item.players)?item.players:[];
 const waves=Array.isArray(item.waves)?item.waves:[];
 const missingPlayers=players.length<4||players.some(player=>!String(player?.name||"").trim());
 const resultWave=Number(item?.resultWave);
 const teamContest=/TEAM_CONTEST|TEAM[_ -]*CONTEST|バイトチームコンテスト|バチコン/i.test(String(item?.mode||"")+" "+String(item?.type||"")+" "+String(item?.jobType||"")+" "+String(item?.rule||""));
 const maxWaves=teamContest?5:3;
 const expectedWaves=Number.isFinite(resultWave)?(resultWave===0?maxWaves:Math.max(1,Math.min(maxWaves,resultWave))):maxWaves;
 // A failed shift can end before the maximum wave count.
 const missingWaves=waves.length<expectedWaves;
 const missingJobInfo=!String(item.stage||"").trim()||item.resultWave===null||item.resultWave===undefined||!Number.isFinite(resultWave);
 return missingPlayers||missingWaves||missingJobInfo;
}


export function normalizePaintPercent(value){
 if(value===null||value===undefined||value==="")return null;
 const number=Number(value);
 if(!Number.isFinite(number))return null;
 const percent=number>=0&&number<=1?number*100:number;
 return Math.max(0,Math.min(100,percent));
}
