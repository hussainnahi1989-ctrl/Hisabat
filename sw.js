/* حسابات المدارس الأهلية — العمل دون إنترنت والتحديث عن بعد
   • الصفحة تُفتح فوراً من النسخة المحفوظة، وتُجلب أحدث نسخة في الخلفية.
   • عند رفع index.html جديد يصل التحديث تلقائياً. لا حاجة لتعديل هذا الملف.
   • لا يمس البيانات ولا التفعيل ولا ذاكرة التطبيقات الأخرى على نفس الموقع. */
const CACHE = 'hisabat-v1';
const PAGE = './index.html';
const CORE = ['./manifest.json', './icon-192.png', './icon-512.png', './xlsx.full.min.js'];
const FONT_HOSTS = ['fonts.googleapis.com', 'fonts.gstatic.com'];
/* لا نحفظ صفحة ناقصة أو صفحة دخول شبكة Wi-Fi بدل البرنامج */
const isApp = t => t.includes("nibras_finance_v1") && t.trimEnd().endsWith('</html>');

function savePage(cache, text){
  return cache.put(PAGE, new Response(text, {headers:{'Content-Type':'text/html; charset=utf-8'}}));
}
async function fetchPage(){
  const res = await fetch(PAGE, {cache:'no-store'});
  if(!res.ok) throw new Error('http ' + res.status);
  const text = await res.text();
  if(!isApp(text)) throw new Error('not the app');
  return text;
}
async function tell(type, only){
  const list = only ? [only] : await self.clients.matchAll({type:'window'});
  list.forEach(c => { if(c.url.startsWith(self.registration.scope)) c.postMessage({type}); });
}
let busy = null;
function update(manualClient){
  if(!busy) busy = (async () => {
    const cache = await caches.open(CACHE);
    const old = await cache.match(PAGE);
    const text = await fetchPage();
    if(old && (await old.text()) === text) return false;
    await savePage(cache, text);
    await Promise.all(CORE.map(u => fetch(u, {cache:'no-cache'}).then(r => r.ok && cache.put(u, r)).catch(() => {})));
    return !!old;
  })().finally(() => { busy = null; });
  return busy.then(
    isNew => isNew ? tell('update-ready') : manualClient && tell('no-update', manualClient),
    () => manualClient && tell('update-failed', manualClient));
}
self.addEventListener('install', e => {
  self.skipWaiting();
  e.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    await Promise.all(CORE.map(u => cache.add(new Request(u, {cache:'reload'})).catch(() => {})));
    try { await savePage(cache, await fetchPage()); } catch(err) {}
  })());
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(ks => Promise.all(ks.filter(k => k.startsWith('hisabat-') && k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});
self.addEventListener('message', e => {
  if(e.data && e.data.type === 'check-update') e.waitUntil(update(e.data.manual ? e.source : null));
});
self.addEventListener('fetch', e => {
  const req = e.request;
  if(req.method !== 'GET') return;
  const url = new URL(req.url);
  const mine = url.href.startsWith(self.registration.scope);
  if(!mine && !FONT_HOSTS.includes(url.hostname)) return;   // التفعيل وغيره: مباشرة إلى الشبكة
  if(mine && req.mode === 'navigate'){
    if(!/\/(index\.html)?$/.test(url.pathname)) return;
    e.respondWith((async () => {
      const cache = await caches.open(CACHE);
      const hit = await cache.match(PAGE);
      if(hit){ e.waitUntil(update()); return hit; }
      return fetch(req);
    })());
    return;
  }
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const hit = await cache.match(req);
    if(hit) return hit;
    const res = await fetch(req);
    if(res.ok || res.type === 'opaque') cache.put(req, res.clone()).catch(() => {});
    return res;
  })());
});
