// Copia local de la app para que abra sin internet.
// La versión la pone el despliegue (GitHub Actions) en cada publicación:
// si cambia, el navegador instala la copia nueva y la app se recarga en un momento seguro.
var VERSION = '__BUILD__';
var CACHE = 'ddparfums-app-' + VERSION;
var APP = ['./', './index.html', './icon.svg'];

self.addEventListener('install', function (e) {
  // La versión nueva toma el control en cuanto se descarga; la página decide cuándo recargar.
  // cache:'reload' evita guardar una copia vieja que el navegador tenga en su caché HTTP.
  self.skipWaiting();
  e.waitUntil(caches.open(CACHE).then(function (c) {
    return Promise.all(APP.map(function (u) { return c.add(new Request(u, { cache: 'reload' })); }));
  }));
});

self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (ks) {
    return Promise.all(ks.filter(function (k) { return k.indexOf('ddparfums-app-') === 0 && k !== CACHE; })
      .map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});

self.addEventListener('fetch', function (e) {
  var req = e.request;
  if (req.method !== 'GET') return;
  var url = new URL(req.url);
  if (url.origin !== self.location.origin) return; // Supabase y fotos: siempre por la red
  var scope = new URL(self.registration.scope);
  var isApp = url.pathname === scope.pathname || url.pathname === scope.pathname + 'index.html';
  if (!isApp) return; // marca.html y otros archivos no pasan por aquí
  e.respondWith(caches.open(CACHE).then(function (c) {
    return c.match(scope.pathname + 'index.html').then(function (hit) {
      if (hit) return hit;
      return fetch(req).then(function (res) {
        if (res.ok) c.put(scope.pathname + 'index.html', res.clone());
        return res;
      });
    });
  }));
});
