// Boletus sense cobertura.
// - L'app (pàgina, estil i codi) s'obre SEMPRE de la còpia desada, a l'instant. De fons es mira si n'hi ha una de nova:
//   si n'hi ha, es baixa sencera, es canvia de cop i l'app ho diu. No cal pujar cap número de versió.
// - Les dades que canvien (diari, llocs, pluja): la xarxa, però només s'espera uns segons; si no arriba, la còpia.
// - Els colors del mapa i les fotos de l'app: la còpia, i si no hi és, la xarxa.
// - El mapa i la foto de l'ICGC (CC BY 4.0) es desen quan es miren, amb un límit.
// - La foto aèria d'Esri NO es desa mai: la seva llicència no deixa fer-la servir sense connexió.
const APP = 'bol-app-2', DADES = 'bol-dades-2', MAPES = 'bol-mapes-2', FOTOS = 'bol-fotos-2', FONS = 'bol-fons-2', LLETRA = 'bol-lletra-2';
const MEUS = [APP, DADES, MAPES, FOTOS, FONS, LLETRA], MAX_FONS = 1200;
const NUCLI = ['./', 'estil.css', 'app.js', 'vendor/leaflet.js', 'vendor/leaflet.css', 'manifest.webmanifest', 'icons/logo.svg'];
const BASE = ['data/clau.json'];
const EXTRA = ['icons/icon-192.png', 'icons/apple-touch-icon.png', 'data/region.json', 'data/region_rov.json', 'data/rajoles.json', 'data/grid_wx.json'];
const FRESQUES = /\/data\/(t\/v\/[0-9a-f]+|clau\.json|grid_wx\.json)$/;   // data/t: dades tancades amb contrasenya (v: canvien; d: poques vegades; f: mai)

const baixa = u => fetch(u, {cache: 'no-cache'}).then(r => { if (!r.ok) throw new Error(u + ' ' + r.status); return r; });
self.addEventListener('install', e => e.waitUntil((async () => {
  const a = await caches.open(APP), d = await caches.open(DADES);
  // l'app sencera o res; les dades de base també calen
  const [n, b] = await Promise.all([Promise.all(NUCLI.map(baixa)), Promise.all(BASE.map(baixa))]);
  await Promise.all(NUCLI.map((u, i) => a.put(u, n[i]))); await Promise.all(BASE.map((u, i) => d.put(u, b[i])));
  await self.skipWaiting();
})()));
self.addEventListener('activate', e => e.waitUntil((async () => {
  // fora les còpies antigues (a "cb-maps-v1" hi havia fotos d'Esri que no s'hi podien desar)
  for (const k of await caches.keys()) if (!MEUS.includes(k)) await caches.delete(k);
  await self.clients.claim();
  // el que va bé tenir però no és imprescindible, d'un en un i sense aturar res si falla
  (async () => { const d = await caches.open(DADES); for (const u of EXTRA) if (!await d.match(u)) await baixa(u).then(r => d.put(u, r)).catch(() => {}); })();
})()));

// Es compara fitxer a fitxer; només si TOTS han arribat bé es canvia la còpia
let mirant = 0;
async function novaVersio() {
  if (Date.now() - mirant < 60000 || !navigator.onLine) return; mirant = Date.now();
  try {
    const a = await caches.open(APP), rs = await Promise.all(NUCLI.map(baixa));
    const txt = await Promise.all(rs.map(r => r.clone().text())), vell = await Promise.all(NUCLI.map(async u => { const r = await a.match(u); return r ? r.text() : null; }));
    if (txt.every((t, i) => t === vell[i])) return;
    await Promise.all(NUCLI.map((u, i) => a.put(u, rs[i])));
    for (const c of await self.clients.matchAll()) c.postMessage('nova');
  } catch (e) { mirant = 0; }
}
// ho demana la pàgina quan ja està a punt per rebre la resposta
self.addEventListener('message', e => { if (e.data === 'mira') e.waitUntil(novaVersio()); if (e.data && e.data.desa) e.waitUntil(desaTancades(e.data.desa)); });
// Els noms de les dades tancades només els sap la pàgina quan ha entrat: ella diu quines s'han de tenir al mòbil
async function desaTancades(L) {
  for (const u of L) { if (!/^data\/t\/[vdf]\/[0-9a-f]{32}$/.test(u)) continue;
    const c = await caches.open(u.startsWith('data/t/f/') ? FOTOS : DADES); if (!await c.match(u)) await baixa(u).then(r => c.put(u, r)).catch(() => {}); }
}
async function nucli(e, clau) {
  const a = await caches.open(APP), hit = await a.match(clau, {ignoreSearch: true});
  return hit || fetch(e.request);
}
// xarxa amb rellotge: passat el temps, la còpia; la resposta que arribi tard també es desa
async function fresca(e, ms) {
  const c = await caches.open(DADES), hit = await c.match(e.request, {ignoreSearch: true});
  if (hit && !navigator.onLine) return hit;
  const net = fetch(e.request.url, {cache: 'no-cache'}).then(async r => { if (r.ok) await c.put(e.request.url.split('?')[0], r.clone()); return r; });
  e.waitUntil(net.catch(() => {}));
  if (!hit) return net;
  return Promise.race([net.then(r => (r.ok ? r : hit)), new Promise(ok => setTimeout(() => ok(hit), ms))]).catch(() => hit);
}
async function desada(e, nom, {cors = false, refresca = false, max = 0} = {}) {
  const c = await caches.open(nom), hit = await c.match(e.request.url);
  const xarxa = () => fetch(cors ? new Request(e.request.url, {mode: 'cors', credentials: 'omit'}) : refresca ? new Request(e.request.url, {cache: 'no-cache'}) : e.request)
    .then(r => { if (r.ok) { const k = r.clone(); e.waitUntil(c.put(e.request.url, k).then(() => max && retalla(c, max)).catch(() => {})); } return r; });
  if (hit) { if (refresca) e.waitUntil(xarxa().catch(() => {})); return hit; }
  return xarxa();
}
let compte = 0;
async function retalla(c, max) { if (++compte % 40) return; const ks = await c.keys(); for (const k of ks.slice(0, Math.max(0, ks.length - max))) await c.delete(k); }

const ARREL = new URL('./', self.location).href;
self.addEventListener('fetch', e => {
  const {request: q} = e, u = new URL(q.url);
  if (q.method !== 'GET') return;
  if (u.origin === self.location.origin) {
    if (!q.url.startsWith(ARREL)) return;
    const rel = u.href.split(/[?#]/)[0].slice(ARREL.length);
    if (q.mode === 'navigate' && (rel === '' || rel === 'index.html')) return e.respondWith(nucli(e, './'));
    if (NUCLI.includes(rel)) return e.respondWith(nucli(e, rel));
    if (rel.startsWith('tiles/')) return e.respondWith(desada(e, MAPES));
    if (rel.startsWith('data/t/f/')) return e.respondWith(desada(e, FOTOS));
    if (FRESQUES.test(u.pathname)) return e.respondWith(fresca(e, rel.endsWith('grid_wx.json') ? 4000 : 1500));
    if (rel.startsWith('data/') || rel.startsWith('icons/')) return e.respondWith(desada(e, DADES, {refresca: true}));
    return;
  }
  if (u.hostname === 'geoserveis.icgc.cat' && /\.(png|jpe?g)$/.test(u.pathname)) return e.respondWith(desada(e, FONS, {cors: true, max: MAX_FONS}));
  if (u.hostname === 'fonts.googleapis.com' || u.hostname === 'fonts.gstatic.com') return e.respondWith(desada(e, LLETRA, {cors: true}));
  // la resta (Esri, pluja, GitHub…) va directa a la xarxa i no es desa
});
