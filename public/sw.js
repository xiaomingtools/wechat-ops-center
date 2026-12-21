/* PWA Service Worker · 网络优先，离线兜底
   设计原则（守 V6.1 冻结 + 不编造数据）：
   - 业务数据（/api/app、/data/appdata.json）一律 network-first，绝不缓存脏数据到离线；
     离线时回退到已缓存的上一次 appdata.json 并在 UI 层标注「离线快照」。
   - 静态壳（html/css/js/manifest/icons）cache-first + 网络回退，保证断网也能打开界面。
   - 不缓存任何图片资产（看板图量大，避免脏缓存）。
*/
const VERSION = "v6-20261221-cloud-health";
const STATIC = ["./", "index.html", "base.css", "tokens.css", "components.js", "template-storage.js", "data-loader.js", "shell.js", "manifest.webmanifest", "icons/icon-192.png", "icons/icon-512.png", "icons/apple-touch-icon-180.png"];
const DATA_CACHE = "pwa-data-" + VERSION;
const STATIC_CACHE = "pwa-static-" + VERSION;
const DATA_KEYS = ["/api/app", "/data/appdata.json"];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(STATIC_CACHE).then((c) => c.addAll(STATIC)).catch(() => {}));
  self.skipWaiting();
});
self.addEventListener("activate", (e) => {
  e.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(keys.filter((k) => !k.startsWith("pwa-static-") && !k.startsWith("pwa-data-")).map((k) => caches.delete(k)));
      await self.clients.claim();
    })()
  );
});
self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  const isData = DATA_KEYS.some((k) => url.pathname.endsWith(k) || url.pathname === k);
  const isNavigation = url.origin === self.location.origin && (req.mode === "navigate" || /\.html$/.test(url.pathname));
  const isStatic = url.origin === self.location.origin && !isData;
  if (isData) {
    // 网络优先；成功后更新缓存；失败用上次缓存兜底（UI 标注离线快照）
    e.respondWith(
      (async () => {
        const c = await caches.open(DATA_CACHE);
        try {
          const net = await fetch(req);
          if (net.ok) c.put(req, net.clone());
          return net;
        } catch (err) {
          const hit = await c.match(req);
          if (hit) return hit;
          return new Response(JSON.stringify({ __offline: true, error: "offline" }), {
            status: 503,
            headers: { "Content-Type": "application/json" },
          });
        }
      })()
    );
    return;
  }
  // HTML always attempts the network first so refresh can receive a new live release.
  if (isNavigation) {
    e.respondWith((async () => {
      const c = await caches.open(STATIC_CACHE);
      try { const net = await fetch(req); if (net.ok) c.put(req, net.clone()); return net; }
      catch (err) { return await c.match(req) || new Response("offline", {status:503}); }
    })());
    return;
  }
  if (isStatic) {
    e.respondWith(
      (async () => {
        const c = await caches.open(STATIC_CACHE);
        const hit = await c.match(req);
        if (hit) return hit;
        try {
          const net = await fetch(req);
          if (net.ok && url.origin === self.location.origin) c.put(req, net.clone());
          return net;
        } catch (err) {
          return hit || new Response("offline", { status: 503 });
        }
      })()
    );
    return;
  }
});
