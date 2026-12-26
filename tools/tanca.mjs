// Tanca i obre les dades de la família amb una contrasenya. Mateix format que app.js.
//   node tools/tanca.mjs crea            clau nova a partir de obert/ (tots els mòbils hauran de tornar a entrar)
//   node tools/tanca.mjs canvia          contrasenya nova, mateixa clau per dins (els mòbils que ja han entrat segueixen dins)
//   node tools/tanca.mjs obre [fitxers]  desa a obert/ una còpia sense tancar (tot, o només el que es digui)
//   node tools/tanca.mjs tanca           torna a tancar el que hagi canviat a obert/
// La contrasenya es demana, o es llegeix de BOLETUS_CLAU (el robot). Mai no es desa enlloc.
// Fitxer tancat: 12 bytes d'iv + AES-GCM( [1 si va comprimit] + nom + 0 + contingut ). El nom del fitxer és un HMAC: no diu què és.
import {webcrypto as C} from 'node:crypto';
import {readFile, writeFile, mkdir, readdir, rm} from 'node:fs/promises';
import {gzipSync, gunzipSync} from 'node:zlib';
import path from 'node:path';
const S = C.subtle, OBERT = 'obert', T = 'data/t', CLAU = 'data/clau.json', VOLTES = 1000000;
const b64 = b => Buffer.from(b).toString('base64'), u8 = s => new Uint8Array(Buffer.from(s, 'base64')), enc = s => new TextEncoder().encode(s);
const atura = t => { console.error(t); process.exit(1); };

async function demana(q) {
  if (!process.stdin.isTTY) atura('Falta la contrasenya (BOLETUS_CLAU).');
  process.stdout.write(q); process.stdin.setRawMode(true); process.stdin.setEncoding('utf8'); process.stdin.resume(); let t = '';
  return new Promise(ok => process.stdin.on('data', function f(d) { for (const c of d) {
    if (c === '\u0003') process.exit(1);
    if (c === '\r' || c === '\n') { process.stdin.off('data', f); process.stdin.setRawMode(false); process.stdin.pause(); console.log(); return ok(t); }
    if (c === '\u007f' || c === '\b') { if (t) { t = t.slice(0, -1); process.stdout.write('\b \b'); } } else { t += c; process.stdout.write('*'); } } }));
}
async function nova() {
  for (;;) { const a = process.env.BOLETUS_NOVA ?? await demana('Contrasenya nova: ');
    if (a.normalize('NFKC').trim().length < 14) { console.log('Massa curta: com a mínim 14 lletres. Quatre o cinc paraules a l\'atzar van molt bé.'); if (process.env.BOLETUS_NOVA) process.exit(1); continue; }
    if (process.env.BOLETUS_NOVA || a === await demana('Un altre cop:     ')) return a; console.log('No són iguals.'); }
}
const deContra = async (p, sal, voltes) => S.deriveKey({name: 'PBKDF2', hash: 'SHA-256', salt: sal, iterations: voltes}, await S.importKey('raw', enc(p.normalize('NFKC').trim()), 'PBKDF2', false, ['deriveKey']), {name: 'AES-GCM', length: 256}, false, ['encrypt', 'decrypt']);
const claus = async m => ({aes: await S.importKey('raw', m.slice(0, 32), 'AES-GCM', false, ['encrypt', 'decrypt']), nom: await S.importKey('raw', m.slice(32), {name: 'HMAC', hash: 'SHA-256'}, false, ['sign'])});
async function desaClau(m, p, extra) {
  const sal = C.getRandomValues(new Uint8Array(16)), iv = C.getRandomValues(new Uint8Array(12)), c = await S.encrypt({name: 'AES-GCM', iv}, await deContra(p, sal, VOLTES), m);
  await writeFile(CLAU, JSON.stringify({v: 1, sal: b64(sal), voltes: VOLTES, iv: b64(iv), c: b64(c), ...extra}) + '\n');
}
const llegeixClau = () => readFile(CLAU, 'utf8').then(JSON.parse).catch(() => null);
async function mestra(p) {
  const k = await llegeixClau(); if (!k) atura('Encara no hi ha clau: fes "crea".');
  try { return [new Uint8Array(await S.decrypt({name: 'AES-GCM', iv: u8(k.iv)}, await deContra(p, u8(k.sal), k.voltes), u8(k.c))), k]; } catch { atura('Aquesta no és la contrasenya.'); }
}
const VARIA = /^data\/(llocs|diari|rutes)\.json$/, FIXES = /^data\/(fotos|det)\/|^data\/grid\.bin$/;   // el mateix que a app.js
const onEs = async (K, u) => `${T}/${VARIA.test(u) ? 'v' : FIXES.test(u) ? 'f' : 'd'}/` + Buffer.from(await S.sign('HMAC', K.nom, enc(u))).toString('hex').slice(0, 32);
async function tancaB(K, u, cos) {
  const gz = /\.(json|bin)$/.test(u), iv = C.getRandomValues(new Uint8Array(12)), dins = Buffer.concat([Buffer.from([gz ? 1 : 0]), enc(u), Buffer.from([0]), gz ? gzipSync(cos, {level: 9}) : cos]);
  return Buffer.concat([iv, new Uint8Array(await S.encrypt({name: 'AES-GCM', iv}, K.aes, dins))]);
}
async function obreB(K, b) {
  const d = Buffer.from(await S.decrypt({name: 'AES-GCM', iv: b.subarray(0, 12)}, K.aes, b.subarray(12))), z = d.indexOf(0, 1);
  return [d.subarray(1, z).toString(), d[0] ? gunzipSync(d.subarray(z + 1)) : d.subarray(z + 1)];
}
async function arbre(d) { const o = []; for (const e of await readdir(d, {withFileTypes: true, recursive: true}).catch(() => [])) if (e.isFile()) o.push(path.join(e.parentPath, e.name).replaceAll('\\', '/')); return o; }
async function desa(f, b) { await mkdir(path.dirname(f), {recursive: true}); await writeFile(f, b); }
async function tancaTot(K) {
  let n = 0; for (const f of await arbre(OBERT)) { const u = f.slice(OBERT.length + 1), on = await onEs(K, u), cos = await readFile(f), vell = await readFile(on).catch(() => null);
    if (vell && (await obreB(K, vell))[1].equals(cos)) continue; await desa(on, await tancaB(K, u, cos)); n++; }
  return n;
}
async function obreTot(K, quins) {
  if (quins.length) { for (const u of quins) { const [nm, b] = await obreB(K, await readFile(await onEs(K, u))); if (nm !== u) atura('Fitxer canviat de lloc.'); await desa(`${OBERT}/${u}`, b); } return quins.length; }
  const L = await arbre(T); for (const f of L) { const [u, b] = await obreB(K, await readFile(f)); if (!/^data\/[\w./-]+$/.test(u) || u.includes('..') || await onEs(K, u) !== f) atura('Nom estrany dins d\'un fitxer.'); await desa(`${OBERT}/${u}`, b); } return L.length;
}

const [ordre, ...resta] = process.argv.slice(2), vella = async t => process.env.BOLETUS_CLAU ?? demana(t);
if (ordre === 'crea') {
  const k = await llegeixClau();
  // --local: abans de publicar, obert/ d'aquest PC és la còpia bona i no cal la contrasenya d'abans
  if (k && !k.prova && !process.argv.includes('--local')) { console.log('Ja hi ha una contrasenya de debò. Primer es baixa tot amb la d\'ara, perquè no es perdi res.'); const [m] = await mestra(await vella('Contrasenya d\'ara: ')); await obreTot(await claus(m), []); }
  const p = await nova(), m = C.getRandomValues(new Uint8Array(64)), f = `${OBERT}/data/prefs.json`, pr = JSON.parse(await readFile(f, 'utf8'));
  pr.tema = 'boletus-' + Buffer.from(C.getRandomValues(new Uint8Array(12))).toString('hex');   // canal d'avisos nou, impossible d'endevinar
  await writeFile(f, JSON.stringify(pr, null, 1) + '\n'); await rm(T, {recursive: true, force: true});
  await desaClau(m, p, {id: Buffer.from(C.getRandomValues(new Uint8Array(6))).toString('hex'), ...(process.argv.includes('--prova') ? {prova: true} : {})});
  console.log(await tancaTot(await claus(m)), 'fitxers tancats. Contrasenya posada.');
} else if (ordre === 'canvia') { const [m, k] = await mestra(await vella('Contrasenya d\'ara: ')); await desaClau(m, await nova(), {id: k.id}); console.log('Contrasenya canviada.');
} else if (ordre === 'obre') { const [m] = await mestra(await vella('Contrasenya: ')); console.log(await obreTot(await claus(m), resta), 'fitxers oberts a obert/');
} else if (ordre === 'tanca') { const [m] = await mestra(await vella('Contrasenya: ')); console.log(await tancaTot(await claus(m)), 'fitxers tancats');
} else atura('Ordres: crea, canvia, obre, tanca');
