const CACHE_NAME = "expense-tracker-v5";
const APP_SHELL = ["./","./index.html","./styles.css","./app.js","./firebase-config.js","./manifest.webmanifest","./icons/icon-192.png","./icons/icon-512.png"];
self.addEventListener("install",event=>{event.waitUntil(caches.open(CACHE_NAME).then(cache=>cache.addAll(APP_SHELL)));self.skipWaiting();});
self.addEventListener("activate",event=>{event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k!==CACHE_NAME).map(k=>caches.delete(k)))));self.clients.claim();});
self.addEventListener("fetch",event=>{
  if(event.request.method!=="GET")return;
  const url=new URL(event.request.url);
  const refreshFirst=url.origin===location.origin&&["/index.html","/firebase-config.js","/app.js","/styles.css"].some(path=>url.pathname.endsWith(path));
  event.respondWith((async()=>{
    const cached=await caches.match(event.request);
    if(cached&&!refreshFirst)return cached;
    try{
      const response=await fetch(event.request);
      if(response&&response.status===200&&url.origin===location.origin){const copy=response.clone();caches.open(CACHE_NAME).then(cache=>cache.put(event.request,copy));}
      return response;
    }catch(error){return cached||caches.match("./index.html");}
  })());
});
