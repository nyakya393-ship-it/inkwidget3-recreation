import test from "node:test";
import assert from "node:assert/strict";
import {deflateRawSync} from "node:zlib";
import {readHoragaiBayBackup} from "../src/horagai-import.js";

const encoder=new TextEncoder();
const crcTable=(()=>{const table=new Uint32Array(256);for(let n=0;n<256;n++){let c=n;for(let k=0;k<8;k++)c=(c&1)?(0xedb88320^(c>>>1)):(c>>>1);table[n]=c>>>0;}return table;})();
function crc32(bytes){let c=0xffffffff;for(const b of bytes)c=crcTable[(c^b)&255]^(c>>>8);return(c^0xffffffff)>>>0;}
function zipFile(entries,method=8,dataDescriptor=false){
 const locals=[],centrals=[];let offset=0;
 for(const entry of entries){
  const name=encoder.encode(entry.name),body=entry.value instanceof Uint8Array?entry.value:encoder.encode(JSON.stringify(entry.value)),packed=method===8?deflateRawSync(body):body,crc=crc32(body);
  const descriptor=dataDescriptor?new Uint8Array(16):new Uint8Array(0);
  if(dataDescriptor){const dv=new DataView(descriptor.buffer);dv.setUint32(0,0x08074b50,true);dv.setUint32(4,crc,true);dv.setUint32(8,packed.length,true);dv.setUint32(12,body.length,true);}
  const local=new Uint8Array(30+name.length+packed.length+descriptor.length),lv=new DataView(local.buffer);
  lv.setUint32(0,0x04034b50,true);lv.setUint16(4,20,true);lv.setUint16(6,dataDescriptor?8:0,true);lv.setUint16(8,method,true);lv.setUint32(14,dataDescriptor?0:crc,true);lv.setUint32(18,dataDescriptor?0:packed.length,true);lv.setUint32(22,dataDescriptor?0:body.length,true);lv.setUint16(26,name.length,true);lv.setUint16(28,0,true);local.set(name,30);local.set(packed,30+name.length);local.set(descriptor,30+name.length+packed.length);locals.push(local);
  const central=new Uint8Array(46+name.length),cv=new DataView(central.buffer);
  cv.setUint32(0,0x02014b50,true);cv.setUint16(4,20,true);cv.setUint16(6,20,true);cv.setUint16(8,dataDescriptor?8:0,true);cv.setUint16(10,method,true);cv.setUint32(16,crc,true);cv.setUint32(20,packed.length,true);cv.setUint32(24,body.length,true);cv.setUint16(28,name.length,true);cv.setUint16(30,0,true);cv.setUint16(32,0,true);cv.setUint16(34,0,true);cv.setUint32(38,0,true);cv.setUint32(42,offset,true);central.set(name,46);centrals.push(central);offset+=local.length;
 }
 const centralSize=centrals.reduce((sum,item)=>sum+item.length,0),end=new Uint8Array(22),ev=new DataView(end.buffer);
 ev.setUint32(0,0x06054b50,true);ev.setUint16(8,entries.length,true);ev.setUint16(10,entries.length,true);ev.setUint32(12,centralSize,true);ev.setUint32(16,offset,true);ev.setUint16(20,0,true);
 return new Blob([...locals,...centrals,end],{type:"application/zip"});
}
const battle={vsHistoryDetail:{id:"battle-test-id",vsRule:{rule:"TURF_WAR",name:"ナワバリバトル"},vsMode:{mode:"REGULAR",id:"VnNNb2RlLTE="},playedTime:"2026-01-01T00:00:00Z",judgement:"WIN",myTeam:{players:[{name:"自分",isMyself:true,weapon:{id:"weapon-a",name:"ブキA"}}],result:{score:1,paintRatio:50}},otherTeams:[{players:[{name:"相手",weapon:{id:"weapon-b",name:"ブキB"}}],result:{score:1,paintRatio:50}}],vsStage:{name:"テストステージ"}}};
const coop={coopHistoryDetail:{id:"coop-test-id",playedTime:"2026-01-02T00:00:00Z",rule:"REGULAR",coopStage:{name:"テストバイトステージ"},myResult:{player:{name:"自分"},goldenDeliverCount:3,deliverCount:2,rescueCount:1},memberResults:[{player:{name:"仲間1"}},{player:{name:"仲間2"}},{player:{name:"仲間3"}}],waveResults:[{waveNumber:1,deliverNorm:5,teamDeliverCount:6,waterLevel:1}],resultWave:0}};
test("Horagai Bay ZIP maps battle and Salmon Run records and ignores macOS sidecars",async()=>{
 const file=zipFile([{name:"battles/1.json",value:battle},{name:"battles/duplicate.json",value:battle},{name:"coops/1.json",value:coop},{name:"__MACOSX/battles/._1.json",value:{ignored:true}}]);
 Object.defineProperty(file,"name",{value:"horagai-sample.zip"});
 const progress=[];
 const result=await readHoragaiBayBackup(file,value=>progress.push(value));
 assert.equal(result.recognized,true);
 assert.equal(result.battles.length,1);
 assert.equal(result.jobs.length,1);
 assert.equal(result.battles[0].id,"battle-test-id");
 assert.equal(result.jobs[0].id,"coop-test-id");
 assert.ok(result.battleDetails["battle-test-id"].vsHistoryDetail);
 assert.ok(result.coopDetails["coop-test-id"].coopHistoryDetail);
 assert.equal(result.sourceFiles,3);
 assert.ok(progress.length>0);
});
test("native InkWidget3 ZIP manifest is not mistaken for a Horagai Bay backup",async()=>{
 const file=zipFile([{name:"manifest.json",value:{format:"InkWidget3Accounts",version:1,accounts:[]}}]);
 Object.defineProperty(file,"name",{value:"native-backup.zip"});
 assert.deepEqual(await readHoragaiBayBackup(file),{recognized:false});
});
test("Horagai Bay ZIP decompression is capped by the declared uncompressed size",async()=>{
 const file=zipFile([{name:"battles/1.json",value:battle}]);
 Object.defineProperty(file,"name",{value:"oversized-output.zip"});
 const bytes=new Uint8Array(await file.arrayBuffer());
 const centralOffset=bytes.findIndex((_,i)=>i+4<=bytes.length&&bytes[i]===0x50&&bytes[i+1]===0x4b&&bytes[i+2]===0x01&&bytes[i+3]===0x02);
 assert.notEqual(centralOffset,-1);
 new DataView(bytes.buffer).setUint32(centralOffset+24,1,true);
 const corrupt=new Blob([bytes],{type:"application/zip"});
 Object.defineProperty(corrupt,"name",{value:"oversized-output.zip"});
 await assert.rejects(()=>readHoragaiBayBackup(corrupt),/JSON検証/);
});
test("Horagai Bay ZIP entries are CRC-checked before JSON import",async()=>{
 const file=zipFile([{name:"battles/1.json",value:battle}]);
 Object.defineProperty(file,"name",{value:"corrupt.zip"});
 const bytes=new Uint8Array(await file.arrayBuffer());
 bytes[30+encoder.encode("battles/1.json").length]^=1;
 const corrupt=new Blob([bytes],{type:"application/zip"});
 Object.defineProperty(corrupt,"name",{value:"corrupt.zip"});
 await assert.rejects(()=>readHoragaiBayBackup(corrupt),/JSON検証/);
});

test("Horagai import can stage each unique record while keeping raw details out of the result",async()=>{
 const file=zipFile([{name:"battles/1.json",value:battle},{name:"battles/duplicate.json",value:battle},{name:"coops/1.json",value:coop}]);
 Object.defineProperty(file,"name",{value:"horagai-staged.zip"});
 const staged=[];
 const result=await readHoragaiBayBackup(file,()=>{},async row=>staged.push(row));
 assert.equal(result.recognized,true);
 assert.equal(result.staged,true);
 assert.equal(result.battles.length,0);
 assert.equal(result.jobs.length,0);
 assert.deepEqual(result.battleDetails,{});
 assert.deepEqual(result.coopDetails,{});
 assert.equal(staged.length,2);
 assert.equal(staged.filter(row=>row.kind==="battle").length,1);
 assert.equal(staged.filter(row=>row.kind==="salmon").length,1);
 assert.ok(staged.every(row=>row.detail&&row.summary.id===row.id));
});

test("Horagai ZIP imports multiple nested JSON files with data descriptors",async()=>{
 const file=zipFile([
  {name:"backup/battles/one.json",value:battle},
  {name:"backup/battles/two.json",value:{vsHistoryDetail:{...battle.vsHistoryDetail,id:"battle-test-id-2"}}},
  {name:"backup/coops/one.json",value:coop},
  {name:"__MACOSX/backup/._metadata.json",value:{ignored:true}}
 ],8,true);
 Object.defineProperty(file,"name",{value:"multi-file-horagai.zip"});
 const result=await readHoragaiBayBackup(file);
 assert.equal(result.recognized,true);
 assert.equal(result.battles.length,2);
 assert.equal(result.jobs.length,1);
 assert.equal(result.sourceFiles,3);
});

test("a non-native manifest does not prevent Horagai JSON files from being imported",async()=>{
 const file=zipFile([
  {name:"manifest.json",value:{format:"HoragaiBayBackup",version:1}},
  {name:"a/one.json",value:battle},
  {name:"coops/one.json",value:coop}
 ]);
 Object.defineProperty(file,"name",{value:"manifest-horagai.zip"});
 const result=await readHoragaiBayBackup(file);
 assert.equal(result.recognized,true);
 assert.equal(result.battles.length,1);
 assert.equal(result.jobs.length,1);
});

test("streamed Horagai imports do not retain thousands of summaries in the parser result",async()=>{
 const entries=Array.from({length:3000},(_,index)=>({
  name:(index%2===0?"battles/":"coops/")+index+".json",
  value:index%2===0
   ?{vsHistoryDetail:{...battle.vsHistoryDetail,id:"battle-"+index}}
   :{coopHistoryDetail:{...coop.coopHistoryDetail,id:"coop-"+index}}
 }));
 const file=zipFile(entries,0);
 Object.defineProperty(file,"name",{value:"large-streamed-horagai.zip"});
 let received=0;
 const result=await readHoragaiBayBackup(file,()=>{},async()=>{received++;});
 assert.equal(result.recognized,true);
 assert.equal(received,3000);
 assert.equal(result.battles.length,0);
 assert.equal(result.jobs.length,0);
 assert.deepEqual(result.battleDetails,{});
 assert.deepEqual(result.coopDetails,{});
});

test("Horagai import recursively reads JSON files inside nested ZIP archives",async()=>{
 const inner=zipFile([
  {name:"deeper/battles/inside-one.json",value:battle},
  {name:"deeper/coops/inside-two.json",value:coop}
 ],8,true);
 const innerBytes=new Uint8Array(await inner.arrayBuffer());
 const outer=zipFile([
  {name:"root/battles/outside.json",value:{vsHistoryDetail:{...battle.vsHistoryDetail,id:"battle-outside"}}},
  {name:"archives/inner-backup.zip",value:innerBytes}
 ]);
 Object.defineProperty(outer,"name",{value:"nested-horagai.zip"});
 const result=await readHoragaiBayBackup(outer);
 assert.equal(result.recognized,true);
 assert.equal(result.battles.length,2);
 assert.equal(result.jobs.length,1);
 assert.equal(result.sourceFiles,3);
 assert.equal(result.archives,2);
});
