import {mapHoragaiBattleDetail,mapHoragaiCoopDetail} from "./splatnet.js";

const MAX_ARCHIVE_BYTES=1024*1024*1024;
const MAX_TOTAL_UNCOMPRESSED=1024*1024*1024;
const MAX_ENTRY_BYTES=32*1024*1024;
const MAX_COMPRESSED_ENTRY_BYTES=64*1024*1024;
const MAX_ENTRIES=20000;
const decoder=new TextDecoder();
const crcTable=(()=>{const table=new Uint32Array(256);for(let n=0;n<256;n++){let c=n;for(let k=0;k<8;k++)c=(c&1)?(0xedb88320^(c>>>1)):(c>>>1);table[n]=c>>>0;}return table;})();
function crc32(bytes){let c=0xffffffff;for(const b of bytes)c=crcTable[(c^b)&255]^(c>>>8);return(c^0xffffffff)>>>0;}
function safeName(name){const path=name?.endsWith("/")?name.slice(0,-1):name;return !!path&&!path.startsWith("/")&&!path.includes("\\")&&!path.split("/").some(x=>x===".."||x==="")&&!/^[A-Za-z]:/.test(path);}
async function directory(file){
 if(file.size>MAX_ARCHIVE_BYTES)throw Error("ZIPファイルが1GBを超えています");
 const tailStart=Math.max(0,file.size-65557),tail=new Uint8Array(await file.slice(tailStart).arrayBuffer()),tv=new DataView(tail.buffer);let end=-1;
 for(let i=tail.length-22;i>=Math.max(0,tail.length-65557);i--)if(tv.getUint32(i,true)===0x06054b50){end=i;break;}
 if(end<0)throw Error("ZIP形式を確認できません");
 const disk=tv.getUint16(end+4,true),centralDisk=tv.getUint16(end+6,true),diskCount=tv.getUint16(end+8,true),count=tv.getUint16(end+10,true),size=tv.getUint32(end+12,true),offset=tv.getUint32(end+16,true),comment=tv.getUint16(end+20,true);
 if(disk||centralDisk||diskCount!==count)throw Error("複数ディスク形式には対応していません");
 if(count===0xffff||size===0xffffffff||offset===0xffffffff)throw Error("ZIP64形式には現在対応していません");
 if(count>MAX_ENTRIES||size>64*1024*1024||offset+size>file.size||end+22+comment>tail.length+tailStart)throw Error("ZIP目録が不正です");
 const bytes=new Uint8Array(await file.slice(offset,offset+size).arrayBuffer()),v=new DataView(bytes.buffer),entries=[],seen=new Set();let p=0,total=0;
 for(let i=0;i<count;i++){
  if(p+46>bytes.length||v.getUint32(p,true)!==0x02014b50)throw Error("ZIP目録が壊れています");
  const flags=v.getUint16(p+8,true),method=v.getUint16(p+10,true),crc=v.getUint32(p+16,true),compressedSize=v.getUint32(p+20,true),uncompressedSize=v.getUint32(p+24,true),nl=v.getUint16(p+28,true),el=v.getUint16(p+30,true),cl=v.getUint16(p+32,true),startDisk=v.getUint16(p+34,true),localOffset=v.getUint32(p+42,true);
  if(p+46+nl+el+cl>bytes.length)throw Error("ZIP目録が不正です");
  const name=decoder.decode(bytes.subarray(p+46,p+46+nl));p+=46+nl+el+cl;
  if(!safeName(name)||seen.has(name))throw Error("ZIP内のファイル名が不正または重複しています");seen.add(name);
  if(flags&1)throw Error("暗号化ZIPには対応していません");
  if(startDisk||compressedSize===0xffffffff||uncompressedSize===0xffffffff||localOffset===0xffffffff)throw Error("未対応のZIP形式です");
  if(method!==0&&method!==8)throw Error("未対応のZIP圧縮方式です");
  if(uncompressedSize>MAX_ENTRY_BYTES||compressedSize>MAX_COMPRESSED_ENTRY_BYTES||(total+=uncompressedSize)>MAX_TOTAL_UNCOMPRESSED)throw Error("ZIP内のファイルサイズが上限を超えています");
  if(name.startsWith("__MACOSX/")||name.endsWith("/")||!name.toLowerCase().endsWith(".json"))continue;
  entries.push({name,flags,method,crc,compressedSize,uncompressedSize,localOffset});
 }
 return entries;
}
async function readEntryBytes(file,entry){
 const headBytes=await file.slice(entry.localOffset,entry.localOffset+30).arrayBuffer(),head=new DataView(headBytes);
 if(head.byteLength!==30||head.getUint32(0,true)!==0x04034b50)throw Error("ZIP内のファイルヘッダーが壊れています");
 if(head.getUint16(6,true)!==entry.flags||head.getUint16(8,true)!==entry.method)throw Error("ZIPヘッダーが一致しません");
 const nameLength=head.getUint16(26,true),extraLength=head.getUint16(28,true),nameBytes=new Uint8Array(await file.slice(entry.localOffset+30,entry.localOffset+30+nameLength).arrayBuffer());
 if(decoder.decode(nameBytes)!==entry.name)throw Error("ZIPヘッダーが一致しません");
 const start=entry.localOffset+30+nameLength+extraLength,end=start+entry.compressedSize;
 if(end>file.size)throw Error("ZIP内のデータ範囲が不正です");
 const packed=await file.slice(start,end).arrayBuffer();let bytes;
 if(entry.method===0)bytes=new Uint8Array(packed);
 else{
  if(typeof DecompressionStream==="undefined")throw Error("このブラウザーは圧縮ZIPの展開に対応していません");
  const reader=new Blob([packed]).stream().pipeThrough(new DecompressionStream("deflate-raw")).getReader();
  bytes=new Uint8Array(entry.uncompressedSize);let offset=0;
  try{
   while(true){
    const part=await reader.read();if(part.done)break;
    if(offset+part.value.length>bytes.length){await reader.cancel();throw Error("ZIP内のファイル検証に失敗しました");}
    bytes.set(part.value,offset);offset+=part.value.length;
   }
  }catch{throw Error("ZIP内のファイル検証に失敗しました");}
  if(offset!==bytes.length)throw Error("ZIP内のファイル検証に失敗しました");
 }
 if(bytes.length!==entry.uncompressedSize||crc32(bytes)!==entry.crc)throw Error("ZIP内のファイル検証に失敗しました");
 return bytes;
}
async function readEntry(file,entry){return JSON.parse(decoder.decode(await readEntryBytes(file,entry)));}
export async function readHoragaiBayBackup(file,onProgress=()=>{},onRecord=null){
 if(!file||!file.name?.toLowerCase().endsWith(".zip"))return null;
 const battles=new Map(),coops=new Map(),battleRows=[],jobRows=[],seenBattles=new Set(),seenCoops=new Set();
 let processed=0,recognized=0,skipped=0,sourceFiles=0,archiveCount=0,totalUncompressed=0;
 const MAX_NESTED_ARCHIVES=100,MAX_NESTING_DEPTH=8;
 async function scanArchive(archive,depth=0){
  if(depth>MAX_NESTING_DEPTH)throw Error("ZIPの入れ子が深すぎます（最大8階層）");
  if(++archiveCount>MAX_NESTED_ARCHIVES)throw Error("ZIPファイルの数が上限を超えています");
  const entries=await directory(archive);
  const manifest=entries.find(entry=>entry.name.toLowerCase()==="manifest.json");
  if(manifest){
   const metadata=await readEntry(archive,manifest);
   if(metadata?.format==="InkWidget3Accounts")return;
  }
  for(const entry of entries){
   const lower=entry.name.toLowerCase();
   if(lower.endsWith(".zip")){
    const nestedBytes=await readEntryBytes(archive,entry);
    const nested=new File([nestedBytes],entry.name.split("/").pop()||"nested.zip",{type:"application/zip"});
    await scanArchive(nested,depth+1);
    continue;
   }
   if(!lower.endsWith(".json"))continue;
   totalUncompressed+=entry.uncompressedSize;
   if(totalUncompressed>MAX_TOTAL_UNCOMPRESSED)throw Error("ZIP全体の展開サイズが上限を超えています");
   const payload=await readEntry(archive,entry);
   if(payload?.vsHistoryDetail&&typeof payload.vsHistoryDetail==="object"){
    const mapped=mapHoragaiBattleDetail(payload);
    if(mapped?.id){
     recognized++;const id=String(mapped.id);
     if(onRecord){if(!seenBattles.has(id)){seenBattles.add(id);const{detailPayload,...summary}=mapped;await onRecord({kind:"battle",id,summary,detail:detailPayload});}}
     else if(!battles.has(id)){const{detailPayload,...summary}=mapped;battles.set(id,{summary,raw:detailPayload});}
    }else skipped++;
   }else if(payload?.coopHistoryDetail&&typeof payload.coopHistoryDetail==="object"){
    const mapped=mapHoragaiCoopDetail(payload);
    if(mapped?.id){
     recognized++;const id=String(mapped.id);
     if(onRecord){if(!seenCoops.has(id)){seenCoops.add(id);const{detailPayload,...summary}=mapped;await onRecord({kind:"salmon",id,summary,detail:detailPayload});}}
     else if(!coops.has(id)){const{detailPayload,...summary}=mapped;coops.set(id,{summary,raw:detailPayload});}
    }else skipped++;
   }else skipped++;
   processed++;sourceFiles++;
   if(processed%10===0)onProgress({done:processed,total:Math.max(processed,entries.length),stage:"ZIP内のファイルを検査・変換しています"});
  }
 }
 await scanArchive(file);
 if(!recognized)return{recognized:false};
 const battleDetails={},coopDetails={};
 if(!onRecord){
  for(const[id,value]of battles){battleRows.push(value.summary);battleDetails[id]=value.raw;}
  for(const[id,value]of coops){jobRows.push(value.summary);coopDetails[id]=value.raw;}
 }
 const byDate=(a,b)=>String(b.date||"").localeCompare(String(a.date||""));
 battleRows.sort(byDate);jobRows.sort(byDate);
 onProgress({done:processed,total:processed,stage:"ZIP内のデータを読み込みました"});
 return{recognized:true,battles:battleRows,jobs:jobRows,battleDetails,coopDetails,sourceFiles,skipped,staged:!!onRecord,archives:archiveCount};
}
