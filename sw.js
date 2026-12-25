const CACHE="inkwidget3-shell-v150",IMAGE_CACHE="inkwidget3-images-v1",FONT_CACHE="inkwidget3-fonts-v1";
const FILES=["./","./index.html","./manifest.webmanifest","./css/base.css","./js/app.js","./assets/icon.svg","./js/sync-utils.js","./src/splatnet.js","./src/sync-utils.js","./assets/mode-icons.svg","./assets/regular.svg","./assets/anarchy.svg","./assets/xmatch.svg","./assets/event.svg","./assets/fest.svg","./assets/private.svg","./assets/salmon-run/golden-egg.png","./assets/salmon-run/power-egg.png","./assets/salmon-run/bronze-scale.png","./assets/salmon-run/silver-scale.png","./assets/salmon-run/gold-scale.png","./assets/salmon-run/boss-gauge.png"];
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