const CACHE="inkwidget3-shell-v337",IMAGE_CACHE="inkwidget3-images-v1",FONT_CACHE="inkwidget3-fonts-v1";
const FILES=["./","./index.html","./manifest.webmanifest","./css/base.css","./css/schedule.css","./css/features.css","./js/app.js","./js/features.js","./js/hero-stage-catalog.js","./js/schedule.js","./assets/icon.svg","./assets/icon-180.png","./assets/fonts/Splatoon2-common.9b5b67c4 (1).otf","./assets/fonts/Splatoon1-common.63115abb.otf","./assets/fonts/Splatoon1JP-hiragana-katakana.f22d0d26.otf","./assets/fonts/Splatoon1JP-level1.3f19244c.otf","./assets/fonts/Splatoon2JP-hiragana-katakana.0ae63426.otf","./assets/fonts/Kurokane-Kanji.otf","./js/sync-utils.js","./src/splatnet.js","./src/horagai-import.js","./src/sync-utils.js","./src/local-db.js","./assets/battle/mode-icons.svg","./assets/battle/regular.svg","./assets/battle/anarchy.svg","./assets/battle/xmatch.svg","./assets/battle/event.svg","./assets/battle/fest.svg","./assets/battle/private.svg","./assets/battle/tricolor-signal.png","./assets/battle/turf-war.png","./assets/battle/splat-zones.png","./assets/battle/tower-control.png","./assets/battle/rainmaker.png","./assets/battle/clam-blitz.png","./assets/battle/turf-war.png","./assets/battle/splat-zones.png","./assets/battle/tower-control.png","./assets/battle/rainmaker.png","./assets/battle/tricolor.png","./assets/salmon-run/regular.png","./assets/salmon-run/big-run.png","./assets/salmon-run/team-contest.png","./assets/battle/tricolor.png","./assets/salmon-run/golden-egg.png","./assets/salmon-run/power-egg.png","./assets/salmon-run/rescue.png","./assets/salmon-run/death.png"];
self.addEventListener("install",e=>e.waitUntil(caches.open(CACHE).then(c=>c.addAll(FILES)).then(()=>self.skipWaiting())));
self.addEventListener("activate",e=>e.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith("inkwidget3-shell-")&&k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
self.addEventListener("fetch",e=>{
 const req=e.request,url=new URL(req.url);
 if(req.method!=="GET")return;
 if(req.destination==="image"){
  e.respondWith(caches.open(IMAGE_CACHE).then(async cache=>{
   const cached=await cache.match(req);if(cached)return cached;
   try{const response=await fetch(req);if(response.ok||response.type==="opaque")cache.put(req,response.clone()).catch(()=>{});return response;}
   catch{const fallback=await cache.match(req);return fallback||new Response("",{status:504,statusText:"Image unavailable"});}
  }));return;
 }
 if(url.hostname==="fonts.googleapis.com"||url.hostname==="fonts.gstatic.com"){
  e.respondWith(caches.open(FONT_CACHE).then(async cache=>{
   const cached=await cache.match(req);if(cached)return cached;
   try{const response=await fetch(req);if(response.ok)cache.put(req,response.clone()).catch(()=>{});return response;}
   catch{const fallback=await cache.match(req);return fallback||new Response("",{status:504,statusText:"Font unavailable"});}
  }));return;
 }
 if(url.origin!==location.origin||url.pathname.startsWith("/api/"))return;
 e.respondWith(fetch(req).then(r=>{if(r.ok)caches.open(CACHE).then(c=>c.put(req,r.clone()));return r;}).catch(()=>caches.match(req,{ignoreSearch:true}).then(r=>r||caches.match("./index.html"))));
});