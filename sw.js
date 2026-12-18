/**
 * BizBirizMuhammediyiz - service worker
 * Uygulama kabugunu ve arama indeksini onbellege alir; PDF/video GitHub
 * Releases'ten (Worker uzerinden, Range ile) akar, bu yuzden onlara dokunmaz.
 */
const SURUM = "bbm-v15";
const KABUK = ["/", "/manifest.webmanifest"];

self.addEventListener("install", (olay) => {
  self.skipWaiting();
  olay.waitUntil(
    caches
      .open(SURUM)
      .then((c) => c.addAll(KABUK))
      .catch(() => undefined),
  );
});

self.addEventListener("activate", (olay) => {
  olay.waitUntil(
    (async () => {
      const adlar = await caches.keys();
      await Promise.all(adlar.filter((a) => a !== SURUM).map((a) => caches.delete(a)));
      await self.clients.claim();
    })(),
  );
});

async function onbellekten(req) {
  const c = await caches.open(SURUM);
  return (await c.match(req)) || null;
}

async function onceCache(req) {
  const varOlan = await onbellekten(req);
  if (varOlan) return varOlan;
  try {
    const yanit = await fetch(req);
    if (yanit && yanit.ok) {
      const c = await caches.open(SURUM);
      c.put(req, yanit.clone());
    }
    return yanit;
  } catch {
    return varOlan || Response.error();
  }
}

// Onbellekten hemen don, arka planda guncelle (arama indeksi icin)
async function tazeTut(req, olay) {
  const c = await caches.open(SURUM);
  const varOlan = await c.match(req);
  const guncelle = fetch(req)
    .then((yanit) => {
      if (yanit && yanit.ok) c.put(req, yanit.clone());
      return yanit;
    })
    .catch(() => null);

  if (varOlan) {
    olay.waitUntil(guncelle);
    return varOlan;
  }
  return (await guncelle) || Response.error();
}

async function onceAg(req, yedekYol) {
  try {
    const yanit = await fetch(req);
    if (yanit && yanit.ok) {
      const c = await caches.open(SURUM);
      c.put(req, yanit.clone());
    }
    return yanit;
  } catch {
    return (await onbellekten(req)) || (yedekYol ? await onbellekten(yedekYol) : null) || Response.error();
  }
}

self.addEventListener("fetch", (olay) => {
  const req = olay.request;
  if (req.method !== "GET") return;

  const url = new URL(req.url);
  // Medya (R2 / yerel sunucu) service worker'a takilmasin.
  if (url.origin !== self.location.origin) return;

  // Buyuk medya (PDF/video/ses): service worker'a hic takilmasin.
  // Tarayici kendi Range/onbellek yonetimini yapsin; 100 MB'lik videoyu
  // Cache API'ye yazmaya calismak hem gereksiz hem de 206 yanitlarinda hataya yol acar.
  if (
    url.pathname.startsWith("/video/") ||
    url.pathname.startsWith("/ses/") ||
    url.pathname.startsWith("/pdf/")
  ) {
    return;
  }

  // Sayfa gecisleri: once ag, cevrimdisiysa onbellekteki kabuk.
  if (req.mode === "navigate") {
    olay.respondWith(onceAg(req, "/"));
    return;
  }

  // Arama indeksi: onbellekten hemen don, arka planda tazele.
  if (url.pathname.startsWith("/idx/")) {
    olay.respondWith(tazeTut(req, olay));
    return;
  }

  // Derlenmis varliklar ve gorseller: once onbellek.
  if (
    url.pathname.startsWith("/assets/") ||
    /\.(png|jpe?g|svg|webmanifest|ico)$/i.test(url.pathname)
  ) {
    olay.respondWith(onceCache(req));
    return;
  }

  // Geri kalan ayni-koken istekler: once ag.
  olay.respondWith(onceAg(req));
});
