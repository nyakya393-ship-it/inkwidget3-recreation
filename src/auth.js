import { clearZncaClientToken, clearSplatNetSession, loginCoralWithSessionToken, loginSplatNet3WithSession } from "./znca.js";
import { fetchSplatnetDetails, fetchSplatnetSummaries, fetchSplatnetFeature } from "./splatnet.js";
const NA_CLIENT_ID = "71b963c1b7b6d119";
const NA_REDIRECT_URI = "npf71b963c1b7b6d119://auth";
const NA_SCOPE = "openid user user.birthday user.mii user.screenName";
const FLOW_COOKIE = "iw3_auth_flow";
const SESSION_COOKIE = "iw3_auth_session";
const encoder = new TextEncoder();

function response(data, status = 200, extraHeaders = {}) {
  const headers = new Headers({
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff"
  });
  for (const [key, value] of Object.entries(extraHeaders)) headers.set(key, value);
  return new Response(JSON.stringify(data), { status, headers });
}
function sameOriginPost(request, url) {
  const fetchSite = request.headers.get("Sec-Fetch-Site");
  return request.method === "POST" && request.headers.get("Origin") === url.origin &&
    (!fetchSite || fetchSite === "same-origin");
}
function readCookie(request, name) {
  for (const part of (request.headers.get("Cookie") || "").split(";")) {
    const i = part.indexOf("=");
    if (i > 0 && part.slice(0, i).trim() === name) return part.slice(i + 1).trim();
  }
  return null;
}
function cookie(name, value, maxAge) {
  return name + "=" + value + "; Path=/api/auth; HttpOnly; Secure; SameSite=Lax; Max-Age=" + maxAge;
}
function randomToken(bytes = 32) {
  return [...crypto.getRandomValues(new Uint8Array(bytes))].map(x => x.toString(16).padStart(2, "0")).join("");
}
function base64url(bytes) {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/=/g, "").replace(/\+/g, "-").replace(/\//g, "_");
}
async function digest(value) {
  return base64url(new Uint8Array(await crypto.subtle.digest("SHA-256", encoder.encode(value))));
}
function encryptionKey(env) {
  if (typeof env.AUTH_ENCRYPTION_KEY !== "string") return null;
  try {
    const raw = Uint8Array.from(atob(env.AUTH_ENCRYPTION_KEY), c => c.charCodeAt(0));
    if (raw.length !== 32) return null;
    return crypto.subtle.importKey("raw", raw, "AES-GCM", false, ["encrypt", "decrypt"]);
  } catch { return null; }
}
async function encryptSecret(env, value, purpose) {
  const keyPromise = encryptionKey(env);
  if (!keyPromise) throw new Error("encryption_not_configured");
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const encrypted = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv, additionalData: encoder.encode("inkwidget3:" + purpose) },
    await keyPromise, encoder.encode(value)
  );
  const combined = new Uint8Array(iv.length + encrypted.byteLength);
  combined.set(iv);
  combined.set(new Uint8Array(encrypted), iv.length);
  return base64url(combined);
}
function decodeBase64url(value) {
  const normalized = value.replace(/-/g, "+").replace(/_/g, "/");
  return Uint8Array.from(atob(normalized + "=".repeat((4 - normalized.length % 4) % 4)), c => c.charCodeAt(0));
}
async function decryptSecret(env, value, purpose) {
  const keyPromise = encryptionKey(env);
  if (!keyPromise) throw new Error("encryption_not_configured");
  const raw = decodeBase64url(value);
  const plain = await crypto.subtle.decrypt(
    { name: "AES-GCM", iv: raw.slice(0, 12), additionalData: encoder.encode("inkwidget3:" + purpose) },
    await keyPromise, raw.slice(12)
  );
  return new TextDecoder().decode(plain);
}
function decodeJwtExpiry(token) {
  try {
    const part = token.split(".")[1];
    const payload = JSON.parse(new TextDecoder().decode(decodeBase64url(part)));
    return Number.isFinite(payload.exp) ? payload.exp * 1000 : Date.now() + 7 * 86400000;
  } catch { return Date.now() + 7 * 86400000; }
}
async function databaseReady(env) {
  if (!env.DB) return false;
  try {
    await env.DB.prepare("SELECT flow_id_hash FROM auth_flows LIMIT 1").first();
    await env.DB.prepare("SELECT session_id_hash, coral_access_token_ciphertext, splatnet_bullet_token_ciphertext FROM auth_sessions LIMIT 1").first();
    return true;
  } catch { return false; }
}
async function authStatus(request, env) {
  const keyReady = !!(await encryptionKey(env));
  const dbReady = await databaseReady(env);
  const sessionId = readCookie(request, SESSION_COOKIE);
  let authenticated = false, coralAuthenticated = false, splatnetAuthenticated = false;
  if (sessionId && dbReady && keyReady && /^[a-f0-9]{64}$/.test(sessionId)) {
    try {
      const idHash = await digest(sessionId);
      const row = await env.DB.prepare("SELECT token_ciphertext, expires_at, coral_access_token_ciphertext, coral_expires_at, splatnet_bullet_token_ciphertext, splatnet_expires_at FROM auth_sessions WHERE session_id_hash = ?").bind(idHash).first();
      if (row && Number(row.expires_at) > Date.now()) {
        let storedToken = await decryptSecret(env, row.token_ciphertext, "session:" + idHash);
        authenticated = typeof storedToken === "string" && storedToken.length > 20; storedToken = "";
        if (authenticated && row.coral_access_token_ciphertext && Number(row.coral_expires_at) > Date.now()) {
          let coralToken = await decryptSecret(env, row.coral_access_token_ciphertext, "coral:" + idHash);
          coralAuthenticated = typeof coralToken === "string" && coralToken.length > 20; coralToken = "";
        }
        splatnetAuthenticated = authenticated && !!row.splatnet_bullet_token_ciphertext;
      }
    } catch { authenticated = false; coralAuthenticated = false; splatnetAuthenticated = false; }
  }
  const nxapiConfigured = typeof env.NXAPI_AUTH_CLIENT_ID === "string" && env.NXAPI_AUTH_CLIENT_ID.length > 0;
  return response({ok:true,provider:"Nintendo Account",authenticated,coralAuthenticated,splatnetAuthenticated,nxapiConfigured,coralCanStart:authenticated&&nxapiConfigured&&dbReady&&keyReady,splatnetCanStart:coralAuthenticated&&nxapiConfigured&&dbReady&&keyReady,canStart:keyReady&&dbReady,reason:!keyReady?"encryption_key_missing":!dbReady?"auth_database_not_migrated":authenticated?"authenticated":"ready",gameDataAvailable:splatnetAuthenticated});
}
async function startAuth(request, env, url) {
  if (!sameOriginPost(request, url)) return response({ ok: false, error: "same_origin_post_required" }, 403);
  if (!await databaseReady(env) || !await encryptionKey(env)) return response({ ok: false, error: "auth_storage_not_configured" }, 503);
  const flowId = randomToken(), state = randomToken(36), verifier = randomToken(32);
  const challenge = base64url(new Uint8Array(await crypto.subtle.digest("SHA-256", encoder.encode(verifier))));
  const flowIdHash = await digest(flowId), stateHash = await digest(state);
  const verifierCiphertext = await encryptSecret(env, verifier, "pkce:" + flowIdHash);
  const expiresAt = Date.now() + 10 * 60 * 1000;
  await env.DB.prepare(
    "INSERT INTO auth_flows (flow_id_hash, state_hash, verifier_ciphertext, expires_at, created_at) VALUES (?, ?, ?, ?, ?)"
  ).bind(flowIdHash, stateHash, verifierCiphertext, expiresAt, Date.now()).run();
  const params = new URLSearchParams({
    state, redirect_uri: NA_REDIRECT_URI, client_id: NA_CLIENT_ID, scope: NA_SCOPE,
    response_type: "session_token_code", session_token_code_challenge: challenge,
    session_token_code_challenge_method: "S256", theme: "login_form"
  });
  return response({ ok: true, authUrl: "https://accounts.nintendo.com/connect/1.0.0/authorize?" + params, expiresIn: 600 },
    200, { "Set-Cookie": cookie(FLOW_COOKIE, flowId, 600) });
}
async function completeAuth(request, env, url) {
  if (!sameOriginPost(request, url)) return response({ ok: false, error: "same_origin_post_required" }, 403);
  if (!await databaseReady(env) || !await encryptionKey(env)) return response({ ok: false, error: "auth_storage_not_configured" }, 503);
  const flowId = readCookie(request, FLOW_COOKIE);
  if (!flowId || !/^[a-f0-9]{64}$/.test(flowId)) return response({ ok: false, error: "auth_flow_missing_or_expired" }, 400);
  let body;
  try {
    if (Number(request.headers.get("Content-Length") || 0) > 12000) return response({ ok: false, error: "request_too_large" }, 413);
    body = await request.json();
  } catch { return response({ ok: false, error: "invalid_request" }, 400); }
  if (typeof body?.returnUrl !== "string" || body.returnUrl.length > 10000) return response({ ok: false, error: "return_url_required" }, 400);
  let callback;
  try { callback = new URL(body.returnUrl.trim()); }
  catch { return response({ ok: false, error: "return_url_invalid" }, 400); }
  if (callback.protocol !== "npf71b963c1b7b6d119:" || callback.hostname !== "auth" ||
      callback.username || callback.password || callback.port || callback.pathname) {
    return response({ ok: false, error: "return_url_not_nintendo_callback" }, 400);
  }
  const flowIdHash = await digest(flowId);
  const flow = await env.DB.prepare(
    "SELECT state_hash, verifier_ciphertext, expires_at FROM auth_flows WHERE flow_id_hash = ?"
  ).bind(flowIdHash).first();
  if (!flow || Number(flow.expires_at) < Date.now()) {
    await env.DB.prepare("DELETE FROM auth_flows WHERE flow_id_hash = ?").bind(flowIdHash).run();
    return response({ ok: false, error: "auth_flow_expired" }, 400, { "Set-Cookie": cookie(FLOW_COOKIE, "", 0) });
  }
  // nxapi's Nintendo callback flow places parameters in the URL fragment
  // (the copied "Select this person" link), not in the query string.
  // Accept query parameters only as a compatibility fallback for callback variants.
  const callbackParams = new URLSearchParams(
    callback.hash.length > 1 ? callback.hash.slice(1) : callback.search.slice(1)
  );
  const returnedState = callbackParams.get("state");
  if (!returnedState || await digest(returnedState) !== flow.state_hash) return response({ ok: false, error: "auth_state_mismatch" }, 400);
  if (callbackParams.has("error")) {
    await env.DB.prepare("DELETE FROM auth_flows WHERE flow_id_hash = ?").bind(flowIdHash).run();
    return response({ ok: false, error: "nintendo_login_cancelled" }, 400, { "Set-Cookie": cookie(FLOW_COOKIE, "", 0) });
  }
  const code = callbackParams.get("session_token_code");
  if (!code || code.length > 4096) return response({ ok: false, error: "session_token_code_missing" }, 400);
  let verifier;
  try { verifier = await decryptSecret(env, flow.verifier_ciphertext, "pkce:" + flowIdHash); }
  catch { return response({ ok: false, error: "auth_flow_decryption_failed" }, 503); }
  let exchange;
  try {
    exchange = await fetch("https://accounts.nintendo.com/connect/1.0.0/api/session_token", {
      method: "POST",
      headers: { "Accept": "application/json", "Content-Type": "application/x-www-form-urlencoded", "User-Agent": "NASDKAPI; Android" },
      body: new URLSearchParams({ client_id: NA_CLIENT_ID, session_token_code: code, session_token_code_verifier: verifier }),
      signal: AbortSignal.timeout(15000)
    });
  } catch {
    verifier = "";
    return response({ ok: false, error: "nintendo_exchange_unreachable" }, 502);
  }
  verifier = "";
  let tokenData;
  try { tokenData = await exchange.json(); } catch { tokenData = null; }
  if (!exchange.ok || typeof tokenData?.session_token !== "string" || !tokenData.session_token) {
    tokenData = null;
    await env.DB.prepare("DELETE FROM auth_flows WHERE flow_id_hash = ?").bind(flowIdHash).run();
    return response({ ok: false, error: "nintendo_session_exchange_rejected" }, 400, { "Set-Cookie": cookie(FLOW_COOKIE, "", 0) });
  }
  let sessionToken = tokenData.session_token;
  tokenData.session_token = "";
  tokenData = null;
  try {
    const ciphertext = await encryptSecret(env, sessionToken, "session:" + flowIdHash);
    const expiresAt = decodeJwtExpiry(sessionToken);
    await env.DB.prepare(
      "INSERT INTO auth_sessions (session_id_hash, token_ciphertext, expires_at, created_at, updated_at) VALUES (?, ?, ?, ?, ?) ON CONFLICT(session_id_hash) DO UPDATE SET token_ciphertext = excluded.token_ciphertext, expires_at = excluded.expires_at, updated_at = excluded.updated_at"
    ).bind(flowIdHash, ciphertext, expiresAt, Date.now(), Date.now()).run();
    await env.DB.prepare("DELETE FROM auth_flows WHERE flow_id_hash = ?").bind(flowIdHash).run();
  } catch {
    sessionToken = "";
    await env.DB.prepare("DELETE FROM auth_flows WHERE flow_id_hash = ?").bind(flowIdHash).run().catch(() => {});
    return response({ ok: false, error: "session_storage_failed" }, 503, { "Set-Cookie": cookie(FLOW_COOKIE, "", 0) });
  }
  sessionToken = "";
  return response({
    ok: true, authenticated: true, gameDataAvailable: false,
    message: "Nintendo Account認証が完了しました。ゲームデータ取得は次の実装段階です。"
  }, 200, { "Set-Cookie": cookie(SESSION_COOKIE, flowId, 60 * 60 * 24 * 30) });
}
async function startCoralAuth(request,env,url){
 if(!sameOriginPost(request,url))return response({ok:false,error:"same_origin_post_required"},403);
 if(!await databaseReady(env)||!await encryptionKey(env))return response({ok:false,error:"auth_storage_not_configured"},503);
 const sessionId=readCookie(request,SESSION_COOKIE);
 if(!sessionId||!/^[a-f0-9]{64}$/.test(sessionId))return response({ok:false,error:"nintendo_session_missing"},401);
 const sessionHash=await digest(sessionId),row=await env.DB.prepare("SELECT token_ciphertext,expires_at FROM auth_sessions WHERE session_id_hash = ?").bind(sessionHash).first();
 if(!row||Number(row.expires_at)<=Date.now())return response({ok:false,error:"nintendo_session_expired"},401);
 let sessionToken="",coral=null;
 try{
  sessionToken=await decryptSecret(env,row.token_ciphertext,"session:"+sessionHash);
  coral=await loginCoralWithSessionToken(env,sessionHash,sessionToken);
  const encrypted=await encryptSecret(env,coral.accessToken,"coral:"+sessionHash);
  await env.DB.prepare("UPDATE auth_sessions SET coral_access_token_ciphertext=?,coral_expires_at=?,coral_user_id=?,nintendo_user_id=?,updated_at=? WHERE session_id_hash=?").bind(encrypted,Date.now()+Math.max(60,coral.expiresIn)*1000,coral.coralUserId,coral.naUserId,Date.now(),sessionHash).run();
  return response({ok:true,coralAuthenticated:true,player:{name:coral.nickname,icon:coral.iconUri}});
 }catch(error){
  const allowed=new Set(["nxapi_client_credentials_not_configured","nxapi_client_credentials_rejected","nxapi_service_unavailable","nxapi_rate_limited","nxapi_version_unsupported","nxapi_scope_missing","nxapi_api_request_failed","nxapi_auth_unavailable","nxapi_refresh_invalid_grant","nxapi_version_unavailable","nxapi_f_generation_failed","nxapi_request_encryption_failed","nintendo_account_token_exchange_failed","nintendo_account_profile_failed","coral_account_login_failed","coral_response_decryption_failed","coral_account_login_rejected"]);
  return response({ok:false,error:allowed.has(error?.message)?error.message:"coral_auth_failed"},502);
 }finally{sessionToken="";if(coral)coral.accessToken="";}
}
async function startSplatnetAuth(request,env,url){
 if(!sameOriginPost(request,url))return response({ok:false,error:"same_origin_post_required"},403);
 if(!await databaseReady(env)||!await encryptionKey(env))return response({ok:false,error:"auth_storage_not_configured"},503);
 const sessionId=readCookie(request,SESSION_COOKIE);if(!sessionId||!/^[a-f0-9]{64}$/.test(sessionId))return response({ok:false,error:"nintendo_session_missing"},401);
 const hash=await digest(sessionId),row=await env.DB.prepare("SELECT token_ciphertext,expires_at,coral_access_token_ciphertext,coral_expires_at,coral_user_id,nintendo_user_id FROM auth_sessions WHERE session_id_hash = ?").bind(hash).first();
 if(!row||Number(row.expires_at)<=Date.now())return response({ok:false,error:"nintendo_session_expired"},401);
 if(!row.coral_access_token_ciphertext||Number(row.coral_expires_at)<=Date.now())return response({ok:false,error:"coral_auth_required"},401);
 let sessionToken="",coralToken="",bullet=null;
 try{
  sessionToken=await decryptSecret(env,row.token_ciphertext,"session:"+hash);
  coralToken=await decryptSecret(env,row.coral_access_token_ciphertext,"coral:"+hash);
  bullet=await loginSplatNet3WithSession(env,hash,sessionToken,coralToken,String(row.coral_user_id||""),String(row.nintendo_user_id||""));
  const encrypted=await encryptSecret(env,bullet.bulletToken,"splatnet:"+hash);
  await env.DB.prepare("UPDATE auth_sessions SET splatnet_bullet_token_ciphertext=?,splatnet_expires_at=?,splatnet_version=?,splatnet_language=?,splatnet_country=?,updated_at=? WHERE session_id_hash=?").bind(encrypted,bullet.expiresAt,bullet.version,bullet.language,bullet.country,Date.now(),hash).run();
  return response({ok:true,splatnetAuthenticated:true});
 }catch(error){
  const allowed=new Set(["coral_auth_required","nxapi_client_credentials_not_configured","nxapi_client_credentials_rejected","nxapi_service_unavailable","nxapi_rate_limited","nxapi_version_unsupported","nxapi_scope_missing","nxapi_api_request_failed","nxapi_auth_unavailable","nxapi_refresh_invalid_grant","nxapi_version_unavailable","nxapi_webservice_f_failed","nxapi_webservice_encrypt_failed","coral_webservice_token_failed","coral_webservice_response_decryption_failed","coral_webservice_token_rejected","splatnet_config_unavailable","splatnet_webservice_page_failed","splatnet_webservice_token_invalid","splatnet_rate_limited","splatnet_bullet_token_failed","nintendo_account_token_exchange_failed","nintendo_account_profile_failed"]);
  return response({ok:false,error:allowed.has(error?.message)?error.message:"splatnet_auth_failed"},502);
 }finally{sessionToken="";coralToken="";if(bullet){bullet.bulletToken="";bullet.webServiceToken="";}}
}
async function syncSplatnet(request,env,url){
 if(request.method!=="POST"||!sameOriginPost(request,url))return response({ok:false,error:"same_origin_post_required"},403);
 if(!await databaseReady(env)||!await encryptionKey(env))return response({ok:false,error:"auth_storage_not_configured"},503);
 let body={};
 try{
  const raw=await request.text();
  if(raw.length>20000)return response({ok:false,error:"request_too_large"},413);
  body=raw?JSON.parse(raw):{};
 }catch{return response({ok:false,error:"invalid_request"},400);}
 const phase=body.phase||"start";
 const supportedFeatures=new Set(["weaponRecords","stageRecords","ownedGear","catalog","festRecords","albumPhotos","heroRecord","playerRecords","challengeJourney","savedOutfits","salmonEvents","xRanking","eventRanking"]);
 if(!["start","details","feature","photo"].includes(phase))return response({ok:false,error:"splatnet_sync_phase_invalid"},400);
 if(phase==="feature"&&(!supportedFeatures.has(body.feature)))return response({ok:false,error:"splatnet_feature_invalid"},400);
 if(phase==="photo"){
  if(typeof body.url!=="string"||body.url.length>2048)return response({ok:false,error:"splatnet_photo_url_invalid"},400);
  try{
   const photoUrl=new URL(body.url);
   if(photoUrl.protocol!=="https:"||photoUrl.username||photoUrl.password||!(photoUrl.hostname==="nintendo.net"||photoUrl.hostname.endsWith(".nintendo.net")||photoUrl.hostname==="nintendo.com"||photoUrl.hostname.endsWith(".nintendo.com")))return response({ok:false,error:"splatnet_photo_url_invalid"},400);
  }catch{return response({ok:false,error:"splatnet_photo_url_invalid"},400);}
 }
 if(phase==="details"){
  if(!["battle","coop"].includes(body.kind)||!Array.isArray(body.items)||body.items.length<1||body.items.length>10)
   return response({ok:false,error:"splatnet_sync_batch_invalid"},400);
  for(const item of body.items){
   if(!item||typeof item.id!=="string"||!item.id||item.id.length>512||
      (body.kind==="battle"&&(typeof item.modeId!=="string"||item.modeId.length>128)))
    return response({ok:false,error:"splatnet_sync_batch_invalid"},400);
  }
 }
 const sessionId=readCookie(request,SESSION_COOKIE);
 if(!sessionId||!/^[a-f0-9]{64}$/.test(sessionId))return response({ok:false,error:"nintendo_session_missing"},401);
 const hash=await digest(sessionId);
 const row=await env.DB.prepare("SELECT token_ciphertext,expires_at,coral_access_token_ciphertext,coral_expires_at,coral_user_id,nintendo_user_id,splatnet_bullet_token_ciphertext,splatnet_expires_at,splatnet_version,splatnet_language,splatnet_country FROM auth_sessions WHERE session_id_hash=?").bind(hash).first();
 if(!row||Number(row.expires_at)<=Date.now())return response({ok:false,error:"nintendo_session_expired"},401);
 let sessionToken="",coralToken="",bulletToken="",webServiceToken="",coralRecord=null,fresh=null,ctx=null;
 let version=row.splatnet_version||"8.0.0",language=row.splatnet_language||"ja-JP",country=row.splatnet_country||"JP";
 try{
  sessionToken=await decryptSecret(env,row.token_ciphertext,"session:"+hash);
  if(!row.coral_access_token_ciphertext||Number(row.coral_expires_at)<=Date.now()){
   coralRecord=await loginCoralWithSessionToken(env,hash,sessionToken);
   coralToken=coralRecord.accessToken;
   const encryptedCoral=await encryptSecret(env,coralToken,"coral:"+hash);
   await env.DB.prepare("UPDATE auth_sessions SET coral_access_token_ciphertext=?,coral_expires_at=?,coral_user_id=?,nintendo_user_id=?,updated_at=? WHERE session_id_hash=?")
    .bind(encryptedCoral,Date.now()+Math.max(60,coralRecord.expiresIn)*1000,coralRecord.coralUserId,coralRecord.naUserId,Date.now(),hash).run();
  }else{
   coralToken=await decryptSecret(env,row.coral_access_token_ciphertext,"coral:"+hash);
  }
  fresh=await loginSplatNet3WithSession(env,hash,sessionToken,coralToken,String(coralRecord?.coralUserId||row.coral_user_id||""),String(coralRecord?.naUserId||row.nintendo_user_id||""));
  bulletToken=fresh.bulletToken;
  webServiceToken=fresh.webServiceToken;
  version=fresh.version;language=fresh.language;country=fresh.country;
  if(!bulletToken||!webServiceToken)throw Error("splatnet_tokens_missing");
  const encryptedBullet=await encryptSecret(env,bulletToken,"splatnet:"+hash);
  await env.DB.prepare("UPDATE auth_sessions SET splatnet_bullet_token_ciphertext=?,splatnet_expires_at=?,splatnet_version=?,splatnet_language=?,splatnet_country=?,updated_at=? WHERE session_id_hash=?")
   .bind(encryptedBullet,fresh.expiresAt,version,language,country,Date.now(),hash).run();
  ctx={bulletToken,webServiceToken,version,language,country,nickname:coralRecord?.nickname||"",icon:coralRecord?.iconUri||""};
  if(phase==="start"){
   const data=await fetchSplatnetSummaries(ctx);
   return response({ok:true,data,partial:data.partial||null,syncedAt:new Date().toISOString()});
  }
  if(phase==="feature"){
   const data=await fetchSplatnetFeature(ctx,body.feature);
   return response({ok:true,data,syncedAt:new Date().toISOString()});
  }
  if(phase==="photo"){
   const target=new URL(body.url);
   const headers={"Accept":"image/avif,image/webp,image/apng,image/*,*/*;q=0.8","User-Agent":"Mozilla/5.0 (Linux; Android 14; Pixel 7a) AppleWebKit/537.36 Chrome/120 Mobile Safari/537.36","Authorization":"Bearer "+bulletToken,"Cookie":"_gtoken="+webServiceToken+"; _dnt=1","Origin":"https://api.lp1.av5ja.srv.nintendo.net","Referer":"https://api.lp1.av5ja.srv.nintendo.net/"};
   let upstream;
   try{upstream=await fetch(target.toString(),{headers,redirect:"follow",signal:AbortSignal.timeout(20000)});}catch{throw Error("splatnet_photo_fetch_failed");}
   if(!upstream.ok)throw Error("splatnet_photo_fetch_failed");
   let finalUrl;try{finalUrl=new URL(upstream.url||target.toString());}catch{throw Error("splatnet_photo_fetch_failed");}
   if(!(finalUrl.hostname==="nintendo.net"||finalUrl.hostname.endsWith(".nintendo.net")||finalUrl.hostname==="nintendo.com"||finalUrl.hostname.endsWith(".nintendo.com")))throw Error("splatnet_photo_fetch_failed");
   const contentType=upstream.headers.get("Content-Type")||"";
   const contentLength=Number(upstream.headers.get("Content-Length")||0);
   if(!contentType.toLowerCase().startsWith("image/")||(contentLength>20*1024*1024))throw Error("splatnet_photo_fetch_failed");
   const bytes=await upstream.arrayBuffer();
   if(bytes.byteLength>20*1024*1024)throw Error("splatnet_photo_fetch_failed");
   return new Response(bytes,{status:200,headers:{"Content-Type":contentType,"Cache-Control":"no-store","X-Content-Type-Options":"nosniff"}});
  }
  const details=await fetchSplatnetDetails(ctx,body.kind,body.items);
  return response({ok:true,details,syncedAt:new Date().toISOString()});
 }catch(error){
  if(error?.message==="splatnet_token_invalid")clearSplatNetSession(hash);
  const allowed=new Set(["splatnet_tokens_missing","splatnet_sync_phase_invalid","splatnet_sync_batch_invalid","splatnet_sync_kind_invalid","splatnet_feature_invalid","splatnet_photo_fetch_failed","splatnet_token_invalid","splatnet_rate_limited","splatnet_data_unavailable","splatnet_battle_history_unavailable","splatnet_query_failed","splatnet_query_rejected","splatnet_auth_refresh_failed","nintendo_session_expired","coral_auth_required","nxapi_client_credentials_not_configured","nxapi_client_credentials_rejected","nxapi_service_unavailable","nxapi_rate_limited","nxapi_version_unsupported","nxapi_scope_missing","nxapi_api_request_failed","nxapi_auth_unavailable","nxapi_refresh_invalid_grant","nxapi_version_unavailable","nxapi_webservice_f_failed","nxapi_webservice_encrypt_failed","coral_webservice_token_failed","coral_webservice_response_decryption_failed","coral_webservice_token_rejected","splatnet_config_unavailable","splatnet_webservice_page_failed","splatnet_webservice_token_invalid","splatnet_bullet_token_failed","nintendo_account_token_exchange_failed","nintendo_account_profile_failed"]);
  const code=typeof error?.message==="string"&&/^splatnet_query_http_\d{3}_[A-Z0-9_]{1,60}$/.test(error.message)?error.message:(allowed.has(error?.message)?error.message:"splatnet_sync_failed");
  return response({ok:false,error:code},502);
 }finally{
  sessionToken="";coralToken="";bulletToken="";webServiceToken="";
  if(coralRecord)coralRecord.accessToken="";
  if(fresh){fresh.bulletToken="";fresh.webServiceToken="";}
  if(ctx){ctx.bulletToken="";ctx.webServiceToken="";}
 }
}
async function logout(request, env, url) {
  if (!sameOriginPost(request, url)) return response({ ok: false, error: "same_origin_post_required" }, 403);
  const sessionId = readCookie(request, SESSION_COOKIE);
  if (sessionId && /^[a-f0-9]{64}$/.test(sessionId) && env.DB) {
    const sessionHash = await digest(sessionId);
    clearZncaClientToken(sessionHash);
    await env.DB.prepare("DELETE FROM auth_sessions WHERE session_id_hash = ?").bind(sessionHash).run();
  }
  return response({ ok: true }, 200, { "Set-Cookie": cookie(SESSION_COOKIE, "", 0) });
}
export async function handleAuthRequest(request, env, url) {
  if (!url.pathname.startsWith("/api/auth/")) return null;
  if (url.pathname === "/api/auth/status" && request.method === "GET") return authStatus(request, env);
  if (url.pathname === "/api/auth/start" && request.method === "POST") return startAuth(request, env, url);
  if (url.pathname === "/api/auth/complete" && request.method === "POST") return completeAuth(request, env, url);
  if (url.pathname === "/api/auth/coral" && request.method === "POST") return startCoralAuth(request, env, url);
  if (url.pathname === "/api/auth/splatnet" && request.method === "POST") return startSplatnetAuth(request, env, url);
  if (url.pathname === "/api/auth/sync" && request.method === "POST") return syncSplatnet(request, env, url);
  if (url.pathname === "/api/auth/logout" && request.method === "POST") return logout(request, env, url);
  return response({ ok: false, error: "not_found" }, 404);
}
