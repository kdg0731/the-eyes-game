// 게임을 기기에 저장해 두고 와이파이 없이 엶. 파일을 고치면 app.js와 여기의 버전 숫자를 함께 올리세요.
const CACHE="the-eyes-v1",SHELL=["./","app.js","engine.js","manifest.json","icon.png"];
self.addEventListener("install",e=>e.waitUntil(caches.open(CACHE).then(c=>c.addAll(SHELL.map(u=>new Request(u,{cache:"reload"})))).then(()=>self.skipWaiting())));
self.addEventListener("activate",e=>e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(n=>n.startsWith("the-eyes-")&&n!==CACHE).map(n=>caches.delete(n)))).then(()=>self.clients.claim())));
self.addEventListener("fetch",e=>{if(e.request.method!=="GET")return;const nav=e.request.mode==="navigate";
 e.respondWith(caches.open(CACHE).then(c=>c.match(nav?"./":e.request)).then(r=>r||fetch(e.request)))});
