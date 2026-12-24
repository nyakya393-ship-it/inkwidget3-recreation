const API_BASE="https://nxapi-znca-api.fancy.org.uk/api/znca/",AUTH_TOKEN_URL="https://nxapi-auth.fancy.org.uk/api/oauth/token",API_SCOPE="ca:gf ca:er ca:dr",CLIENT_COMPAT_VERSION="d8fAZDPzwimzQ7c6",PROJECT_AGENT="ConchBay/2.4.0",NA_CLIENT_ID="71b963c1b7b6d119",ZNC_URL="https://api-lp1.znc.srv.nintendo.net",PLATFORM="Android",PLATFORM_VERSION="11";
const providerTokens=new Map(),providerLocks=new Map(),splatnetSessions=new Map(),splatnetSessionLocks=new Map();
function decodeBase64(v){const s=String(v).replace(/-/g,"+").replace(/_/g,"/"),b=atob(s+"=".repeat((4-s.length%4)%4));return Uint8Array.from(b,c=>c.charCodeAt(0));}
function encodeBase64(bytes){let s="";for(const b of bytes)s+=String.fromCharCode(b);return btoa(s);}
async function readJson(r){try{return await r.json();}catch{return null;}}
function unwrapDecryptedResponse(value){
 if(!value||typeof value!=="object"||!("data" in value))return value;
 const payload=value.data;
 if(payload&&typeof payload==="object")return payload;
 if(typeof payload==="string"){
  try{return JSON.parse(payload);}catch{return value;}
 }
 return value;
}
function apiHeaders(token,version){const h=new Headers({"Accept":"application/json","User-Agent":PROJECT_AGENT,"X-znca-Client-Version":CLIENT_COMPAT_VERSION});if(token)h.set("Authorization","Bearer "+token);if(version){h.set("X-znca-Platform",PLATFORM);h.set("X-znca-Version",version);}return h;}
async function requestClientToken(env,refreshToken=null){
 if(!env.NXAPI_AUTH_CLIENT_ID)throw Error("nxapi_client_credentials_not_configured");
 const body=new URLSearchParams();body.set("client_id",env.NXAPI_AUTH_CLIENT_ID);
 if(refreshToken){body.set("grant_type","refresh_token");body.set("refresh_token",refreshToken);}
 else{body.set("grant_type","client_credentials");body.set("scope",API_SCOPE);}
 let r;
 try{
  r=await fetch(AUTH_TOKEN_URL,{method:"POST",headers:{"Accept":"application/json","Content-Type":"application/x-www-form-urlencoded","User-Agent":PROJECT_AGENT},body,signal:AbortSignal.timeout(12000)});
 }catch(error){
  console.error("[nxapi-auth] token request failed",{
   stage:refreshToken?"refresh_token":"client_credentials",
   failure:error?.name==="TimeoutError"||error?.name==="AbortError"?"timeout":"network_error"
  });
  throw Error("nxapi_auth_unavailable");
 }
 const d=await readJson(r);
 if(!r.ok||typeof d?.access_token!=="string"){
  const safeProviderError=new Set(["invalid_grant","invalid_client","invalid_request","unauthorized_client","unsupported_grant_type","invalid_scope","temporarily_unavailable","server_error"]).has(d?.error)?d.error:"unrecognized";
  console.error("[nxapi-auth] token response rejected",{
   stage:refreshToken?"refresh_token":"client_credentials",
   httpStatus:r.status,
   contentType:r.headers.get("Content-Type")||"unknown",
   jsonParsed:d!==null,
   providerError:safeProviderError,
   accessTokenPresent:typeof d?.access_token==="string"
  });
  throw Error(d?.error==="invalid_grant"?"nxapi_refresh_invalid_grant":d?.error==="invalid_client"?"nxapi_client_credentials_rejected":"nxapi_auth_unavailable");
 }
 return{accessToken:d.access_token,refreshToken:typeof d.refresh_token==="string"?d.refresh_token:refreshToken,expiresAt:Date.now()+Math.max(30,Number(d.expires_in)||300)*1000};
}
async function getClientToken(env,key,force=false){const cached=providerTokens.get(key);if(!force&&cached&&cached.expiresAt>Date.now()+15000)return cached;const lock=providerLocks.get(key);if(lock)return lock;const pending=(async()=>{let next;if(cached?.refreshToken){try{next=await requestClientToken(env,cached.refreshToken);}catch(e){if(e.message!=="nxapi_refresh_invalid_grant")throw e;}}if(!next)next=await requestClientToken(env);providerTokens.set(key,next);return next;})();providerLocks.set(key,pending);try{return await pending;}finally{providerLocks.delete(key);}}
async function apiFetch(env,key,path,init,version=null,options={}){
 let t=await getClientToken(env,key);
 const timeoutMs=options.timeoutMs??15000,retries=options.retries??0;
 const send=x=>{
  const h=apiHeaders(x.accessToken,version);
  new Headers(init.headers||{}).forEach((v,k)=>h.set(k,v));
  return fetch(new URL(path,API_BASE),{...init,headers:h,signal:init.signal||AbortSignal.timeout(timeoutMs)});
 };
 let r=null,attemptsUsed=0;
 for(let attempt=0;attempt<=retries;attempt++){
  attemptsUsed=attempt+1;
  try{
   r=await send(t);
   if(r.status===401){
    const d=await readJson(r.clone());
    if(d?.error==="invalid_token"){
     t=await getClientToken(env,key,true);
     r=await send(t);
    }
   }
  }catch(error){
   if(attempt<retries){await new Promise(resolve=>setTimeout(resolve,500*(attempt+1)));continue;}
   console.error("[nxapi-auth] API request failed",{
    stage:path,
    attempts:attemptsUsed,
    failure:error?.name==="TimeoutError"||error?.name==="AbortError"?"timeout":"network_error"
   });
   throw Error("nxapi_auth_unavailable");
  }
  if(r.ok)break;
  if(attempt<retries&&r.status>=500){
   await new Promise(resolve=>setTimeout(resolve,500*(attempt+1)));
   continue;
  }
  break;
 }
 if(!r||!r.ok){
  const d=r?await readJson(r.clone()):null;
  const providerError=new Set(["service_unavailable","rate_limit","unsupported_version","insufficient_scope","invalid_token","invalid_request","unauthorized"]).has(d?.error)?d.error:"unrecognized";
  const retryAfterRaw=r?.headers.get("Retry-After")||null;
  let retryAfterSeconds=null,retryAt=null;
  if(retryAfterRaw){
   const seconds=Number(retryAfterRaw);
   const retryTime=Number.isFinite(seconds)&&retryAfterRaw.trim()!==""?Date.now()+Math.max(0,seconds)*1000:Date.parse(retryAfterRaw);
   if(Number.isFinite(retryTime)){
    retryAt=new Date(retryTime).toISOString();
    retryAfterSeconds=Math.max(0,Math.ceil((retryTime-Date.now())/1000));
   }
  }
  console.error("[nxapi-auth] API response rejected",{
   stage:path,
   attempts:attemptsUsed,
   httpStatus:r?.status??0,
   contentType:r?.headers.get("Content-Type")||"unknown",
   jsonParsed:d!==null,
   providerError,
   retryAfter:retryAfterRaw??"not-provided",
   retryAfterSeconds,
   retryAt:retryAt??"not-provided",
   rateLimitRemaining:r?.headers.get("X-RateLimit-Remaining")??"not-provided",
   rateLimitReset:r?.headers.get("X-RateLimit-Reset")??"not-provided",
   responseHeaderNames:r?Array.from(r.headers.keys()).sort():[]
  });
  throw Error(d?.error==="service_unavailable"?"nxapi_service_unavailable":d?.error==="rate_limit"?"nxapi_rate_limited":d?.error==="unsupported_version"?"nxapi_version_unsupported":d?.error==="insufficient_scope"?"nxapi_scope_missing":"nxapi_api_request_failed");
 }
 return r;
}
async function getNintendoToken(sessionToken){const r=await fetch("https://accounts.nintendo.com/connect/1.0.0/api/token",{method:"POST",headers:{"Content-Type":"application/json","Accept":"application/json","User-Agent":"Dalvik/2.1.0 (Linux; U; Android 11; sdk_gphone_arm64 Build/RSR1.210722.013.A6)"},body:JSON.stringify({client_id:NA_CLIENT_ID,session_token:sessionToken,grant_type:"urn:ietf:params:oauth:grant-type:jwt-bearer-session-token"}),signal:AbortSignal.timeout(15000)});const d=await readJson(r);if(!r.ok||typeof d?.id_token!=="string"||typeof d?.access_token!=="string")throw Error("nintendo_account_token_exchange_failed");return d;}
async function getNintendoUser(accessToken){const r=await fetch("https://api.accounts.nintendo.com/2.0.0/users/me",{headers:{"Accept-Language":"en-US","User-Agent":"NASDKAPI; Android","Content-Type":"application/json","Accept":"application/json","Authorization":"Bearer "+accessToken},signal:AbortSignal.timeout(15000)});const d=await readJson(r);if(!r.ok||typeof d?.id!=="string"||typeof d?.language!=="string"||typeof d?.country!=="string")throw Error("nintendo_account_profile_failed");return d;}
async function getZncaVersion(){
 const r=await fetch(new URL("config",API_BASE),{headers:{"User-Agent":PROJECT_AGENT},signal:AbortSignal.timeout(10000)});
 const data=await readJson(r);
 if(!r.ok||typeof data?.nso_version!=="string"||!/^[0-9]+\.[0-9]+\.[0-9]+$/.test(data.nso_version))throw Error("nxapi_version_unavailable");
 return data.nso_version;
}
async function coralLogin(env,key,idToken,user,version){const endpoint=ZNC_URL+"/v4/Account/Login",parameter={naIdToken:idToken,language:user.language,timestamp:0,requestId:"",f:""};const fRes=await apiFetch(env,key,"f",{method:"POST",headers:{"Content-Type":"application/json","Accept":"application/json"},body:JSON.stringify({hash_method:1,token:idToken,na_id:user.id,encrypt_token_request:{url:endpoint,parameter}})},version,{timeoutMs:60000,retries:2});const f=await readJson(fRes);if(typeof f?.encrypted_token_request!=="string")throw Error("nxapi_f_generation_failed");const encrypted=decodeBase64(f.encrypted_token_request);const coralRes=await fetch(endpoint,{method:"POST",headers:{"X-Platform":PLATFORM,"X-ProductVersion":version,"Content-Type":"application/octet-stream","Accept":"application/octet-stream,application/json","User-Agent":"com.nintendo.znca/"+version+"("+PLATFORM+"/"+PLATFORM_VERSION+")"},body:encrypted,signal:AbortSignal.timeout(20000)});if(!coralRes.ok)throw Error("coral_account_login_failed");const type=coralRes.headers.get("Content-Type")||"";const binary=new Uint8Array(await coralRes.arrayBuffer());const decrypted=await apiFetch(env,key,"decrypt-response",{method:"POST",headers:{"Content-Type":"application/json; charset=utf-8","Accept":"application/json"},body:JSON.stringify({data:encodeBase64(binary)})},version,{timeoutMs:60000,retries:2});let result;try{result=unwrapDecryptedResponse(await decrypted.json());}catch{throw Error("coral_response_decryption_failed");}const credential=result?.result?.webApiServerCredential;const coralUserId=result?.result?.user?.id;if(typeof credential?.accessToken!=="string"||!coralUserId){console.error("[coral-auth] Account/Login response shape rejected",{httpStatus:coralRes.status,contentType:type||"unknown",topLevelKeys:result&&typeof result==="object"?Object.keys(result).slice(0,20):[],resultKeys:result?.result&&typeof result.result==="object"?Object.keys(result.result).slice(0,20):[],credentialPresent:!!credential,accessTokenPresent:typeof credential?.accessToken==="string",userPresent:!!result?.result?.user,coralUserIdPresent:!!coralUserId,statusValue:result?.status??null});throw Error("coral_account_login_rejected");}return{accessToken:credential.accessToken,expiresIn:Number(credential.expiresIn)||7200,coralUserId:String(coralUserId),nickname:String(result.result.user?.nickname??result.result.naUser?.nickname??""),iconUri:typeof result.result.user?.iconUri==="string"?result.result.user.iconUri:null,naUserId:user.id};}
export function clearSplatNetSession(key){
 const session=splatnetSessions.get(key);if(session){session.bulletToken="";session.webServiceToken="";}
 splatnetSessions.delete(key);splatnetSessionLocks.delete(key);
}
export function clearZncaClientToken(key){
 const provider=providerTokens.get(key);if(provider){provider.accessToken="";provider.refreshToken="";}
 providerTokens.delete(key);providerLocks.delete(key);
 clearSplatNetSession(key);
}
export async function loginCoralWithSessionToken(env,key,sessionToken){
 if(!env.NXAPI_AUTH_CLIENT_ID)throw Error("nxapi_client_credentials_not_configured");
 const na=await getNintendoToken(sessionToken);
 try{const user=await getNintendoUser(na.access_token),version=await getZncaVersion(env,key);return await coralLogin(env,key,na.id_token,user,version);}
 finally{na.id_token="";na.access_token="";}
}

let splatnetConfigCache=null,splatnetConfigExpiresAt=0;
async function getSplatnetConfig(){
 if(splatnetConfigCache&&splatnetConfigExpiresAt>Date.now())return splatnetConfigCache;
 let appVer=null,lastStatus=0;
 try{
  const r=await fetch("https://cdn.jsdelivr.net/gh/nintendoapis/nintendo-app-versions/data/splatnet3-app.json",{headers:{"Accept":"application/json","User-Agent":PROJECT_AGENT},signal:AbortSignal.timeout(12000)});
  lastStatus=r.status;
  const d=await readJson(r);
  if(r.ok&&typeof d?.web_app_ver==="string"&&d.web_app_ver.trim())appVer=d.web_app_ver.trim();
 }catch{}
 if(!appVer){
  try{
   const r=await fetch("https://raw.githubusercontent.com/samuelthomas2774/nxapi/main/resources/common/remote-config.json",{headers:{"Accept":"application/json","User-Agent":PROJECT_AGENT},signal:AbortSignal.timeout(12000)});
   lastStatus=r.status;
   const d=await readJson(r);
   if(r.ok&&typeof d?.coral_gws_splatnet3?.app_ver==="string"&&d.coral_gws_splatnet3.app_ver.trim())appVer=d.coral_gws_splatnet3.app_ver.trim();
  }catch{}
 }
 if(!appVer){
  console.error("[splatnet] app version lookup failed",{httpStatus:lastStatus});
  throw Error("splatnet_config_unavailable");
 }
 splatnetConfigCache={app_ver:appVer};splatnetConfigExpiresAt=Date.now()+3600000;return splatnetConfigCache;
}
async function getSplatnetWebServiceToken(env,key,coralToken,coralUserId,naId,zncaVersion){
 const endpoint=ZNC_URL+"/v4/Game/GetWebServiceToken",parameter={id:4834290508791808,registrationToken:"",timestamp:0,requestId:"",f:""};
 const fRes=await apiFetch(env,key,"f",{method:"POST",headers:{"Content-Type":"application/json","Accept":"application/json"},body:JSON.stringify({hash_method:2,token:coralToken,na_id:naId,coral_user_id:coralUserId,encrypt_token_request:{url:endpoint,parameter}})},zncaVersion,{timeoutMs:60000,retries:2});
 const f=await readJson(fRes);
 if(typeof f?.encrypted_token_request!=="string")throw Error("nxapi_webservice_f_failed");
 const encrypted=decodeBase64(f.encrypted_token_request);
 const r=await fetch(endpoint,{method:"POST",headers:{"X-Platform":PLATFORM,"X-ProductVersion":zncaVersion,"Content-Type":"application/octet-stream","Accept":"application/octet-stream,application/json","User-Agent":"com.nintendo.znca/"+zncaVersion+"("+PLATFORM+"/"+PLATFORM_VERSION+")","Authorization":"Bearer "+coralToken,"Accept-Language":"en-GB","Pragma":"no-cache","Cache-Control":"no-cache"},body:encrypted,signal:AbortSignal.timeout(20000)});
 if(!r.ok)throw Error("coral_webservice_token_failed");
 const binary=new Uint8Array(await r.arrayBuffer());
 const dec=await apiFetch(env,key,"decrypt-response",{method:"POST",headers:{"Content-Type":"application/json; charset=utf-8","Accept":"application/json"},body:JSON.stringify({data:encodeBase64(binary)})},zncaVersion,{timeoutMs:60000,retries:2});
 let data;try{data=unwrapDecryptedResponse(await dec.json());}catch{throw Error("coral_webservice_response_decryption_failed");}
 if(data?.status!==0||typeof data?.result?.accessToken!=="string")throw Error("coral_webservice_token_rejected");
 return data.result;
}
async function getBulletToken(webserviceToken,user,config){
 const version=config.app_ver||config.version+"-"+String(config.revision||"").slice(0,8);
 const language=["de-DE","en-GB","en-US","es-ES","es-MX","fr-CA","fr-FR","it-IT","ja-JP","ko-KR","nl-NL","ru-RU","zh-CN","zh-TW"].includes(user.language)?user.language:"en-GB";
 const origin="https://api.lp1.av5ja.srv.nintendo.net";
 const referer=origin+"/?"+new URLSearchParams({lang:language,na_country:user.country,na_lang:user.language}).toString();
 const r=await fetch(origin+"/api/bullet_tokens",{method:"POST",headers:{
  "Accept":"*/*","Accept-Encoding":"gzip, deflate","Accept-Language":language,
  "Content-Type":"application/json","Cookie":"_gtoken="+webserviceToken.accessToken+"; _dnt=1",
  "Origin":origin,"Referer":referer,"Sec-Fetch-Dest":"empty","Sec-Fetch-Mode":"cors","Sec-Fetch-Site":"same-origin",
  "User-Agent":"Mozilla/5.0 (Linux; Android 11; sdk_gphone_arm64 Build/RSR1.210722.013.A6; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/91.0.4472.114 Mobile Safari/537.36",
  "X-NACOUNTRY":user.country,"X-Requested-With":"com.nintendo.znca","X-Web-View-Ver":version
 },body:"",signal:AbortSignal.timeout(15000)});
 const token=await readJson(r);
 if(!r.ok||typeof token?.bulletToken!=="string")throw Error(r.status===401?"splatnet_webservice_token_invalid":r.status===429?"splatnet_rate_limited":"splatnet_bullet_token_failed");
 return{bulletToken:token.bulletToken,language:token.lang||language,country:user.country,version,expiresAt:Date.now()+2*60*60*1000};
}
export async function loginSplatNet3WithSession(env,key,sessionToken,coralToken,coralUserId,naId){
 if(!coralToken||!coralUserId||!naId)throw Error("coral_auth_required");
 const cached=splatnetSessions.get(key);
 if(cached&&cached.expiresAt>Date.now()+60000)return {...cached};
 if(cached){cached.bulletToken="";cached.webServiceToken="";splatnetSessions.delete(key);}
 const pending=splatnetSessionLocks.get(key);
 if(pending)return {...await pending};
 const task=(async()=>{
  const na=await getNintendoToken(sessionToken);
  try{
   const user=await getNintendoUser(na.access_token),zncaVersion=await getZncaVersion(env,key);
   const webservice=await getSplatnetWebServiceToken(env,key,coralToken,coralUserId,naId,zncaVersion);
   try{
    const config=await getSplatnetConfig();
    const bullet=await getBulletToken(webservice,user,config);
    const webServiceExpiresAt=Date.now()+Math.max(60,Number(webservice.expiresIn)||7200)*1000;
    const expiresAt=Math.min(Number(bullet.expiresAt)||webServiceExpiresAt,webServiceExpiresAt);
    const session={...bullet,webServiceToken:webservice.accessToken,expiresAt};
    splatnetSessions.set(key,session);
    return session;
   }finally{webservice.accessToken="";}
  }finally{na.id_token="";na.access_token="";}
 })();
 splatnetSessionLocks.set(key,task);
 try{return {...await task};}
 finally{if(splatnetSessionLocks.get(key)===task)splatnetSessionLocks.delete(key);}
}
