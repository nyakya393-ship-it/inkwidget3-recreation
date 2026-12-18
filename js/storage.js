const NAME="inkwidget3-local",VERSION=2,STORE="records";
let opening;
function db(){
 if(!opening)opening=new Promise((ok,no)=>{
  const r=indexedDB.open(NAME,VERSION);
  r.onupgradeneeded=()=>{
   const d=r.result,tx=r.transaction;
   if(!d.objectStoreNames.contains(STORE))d.createObjectStore(STORE);
   if(d.objectStoreNames.contains("kv")){
    const cursorRequest=tx.objectStore("kv").openCursor();
    cursorRequest.onsuccess=()=>{
     const cursor=cursorRequest.result;
     if(cursor){tx.objectStore(STORE).put(cursor.value,cursor.key);cursor.continue();}
    };
   }
  };
  r.onsuccess=()=>{r.result.onversionchange=()=>r.result.close();ok(r.result)};
  r.onerror=()=>no(r.error);
  r.onblocked=()=>no(new Error("IndexedDB upgrade blocked"));
 });
 return opening;
}
export async function getValue(k,f=null){
 try{const d=await db();return await new Promise((ok,no)=>{const r=d.transaction(STORE).objectStore(STORE).get(k);r.onsuccess=()=>ok(r.result??f);r.onerror=()=>no(r.error)})}
 catch{return f}
}
export async function setValue(k,v){
 const d=await db();return new Promise((ok,no)=>{const t=d.transaction(STORE,"readwrite");t.objectStore(STORE).put(v,k);t.oncomplete=()=>ok(true);t.onerror=()=>no(t.error);t.onabort=()=>no(t.error||new Error("保存を完了できませんでした"))})
}
export async function exportAll(){
 const d=await db();return new Promise((ok,no)=>{const r=d.transaction(STORE).objectStore(STORE).getAllKeys();r.onsuccess=async()=>{try{const data={};for(const k of r.result)data[k]=await getValue(k);ok({format:"inkwidget3-backup",version:1,createdAt:new Date().toISOString(),data})}catch(e){no(e)}};r.onerror=()=>no(r.error)})
}
export async function importBackup(p){
 if(!p||p.format!=="inkwidget3-backup"||!p.data)throw Error("対応していないバックアップ形式です");
 for(const [k,v] of Object.entries(p.data))if(!/token|secret|password/i.test(k))await setValue(k,v)
}
