// Service worker: funciona offline. Arquivos do app: rede primeiro (sempre a versão nova quando há internet),
// cache como reserva. Fontes do Google: cache primeiro.
const VERSAO = 'deferida-v5';
const FONTES = 'deferida-fontes';
const APP = [
  './', 'index.html', 'manifest.webmanifest', 'css/app.css',
  'js/app.js', 'js/util.js', 'js/db.js', 'js/store.js', 'js/seed.js', 'js/dominio.js', 'js/ui.js', 'js/charts.js',
  'js/pomodoro.js', 'js/sync.js', 'js/config.js', 'js/tema.js', 'js/data/edital-trf5.js',
  'js/views/inicio.js', 'js/views/estudos.js', 'js/views/revisoes.js', 'js/views/simulados.js',
  'js/views/semana.js', 'js/views/ciclo.js', 'js/views/edital.js', 'js/views/ajustes.js', 'js/views/plano.js',
  'icons/icon-192.png', 'icons/icon-512.png', 'icons/apple-touch-icon.png',
];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(VERSAO).then(c => c.addAll(APP.map(u => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(ks => Promise.all(ks.filter(k => k !== VERSAO && k !== FONTES).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

function redePrimeiro(req) {
  return new Promise(resolve => {
    let pronto = false;
    const doCache = () => caches.match(req, { ignoreSearch: true }).then(r => r || (req.mode === 'navigate' ? caches.match('index.html') : null));
    const t = setTimeout(() => doCache().then(r => { if (r && !pronto) { pronto = true; resolve(r); } }), 4000);
    fetch(req).then(res => {
      clearTimeout(t);
      if (res.ok) { const copia = res.clone(); caches.open(VERSAO).then(c => c.put(req, copia)); }
      if (!pronto) { pronto = true; resolve(res); }
    }).catch(() => {
      clearTimeout(t);
      doCache().then(r => { if (!pronto) { pronto = true; resolve(r || Response.error()); } });
    });
  });
}

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin === location.origin) { e.respondWith(redePrimeiro(req)); return; }
  if (url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com') {
    e.respondWith(caches.open(FONTES).then(async c => {
      const hit = await c.match(req);
      if (hit) return hit;
      const res = await fetch(req);
      if (res.ok || res.type === 'opaque') c.put(req, res.clone());
      return res;
    }));
  }
  // Google (login e Drive): sempre direto na rede
});
