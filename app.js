(async function(){
const $=s=>document.querySelector(s);
/* ---------- Desar ----------
   Tot és al mòbil. El que no es pot perdre (sortides, rutes, llocs, zones, fotos) es desa dos cops: al localStorage i a la
   base de dades del navegador (IndexedDB). Si una còpia falla o s'omple, es fa servir l'altra; si fallen totes dues, es diu. */
const SEGUR=['visits','rec','recs','extra','zones','qui','amb','cua','cotxe','trets'];
const DB={db:null,
  obre(){return new Promise(res=>{let r;const t=setTimeout(()=>res(null),1500);const fi=v=>{clearTimeout(t);res(v)};
    try{r=indexedDB.open('boletus',1)}catch(e){return fi(null)}
    r.onupgradeneeded=()=>{r.result.createObjectStore('kv');r.result.createObjectStore('fotos',{keyPath:'id'})};
    r.onsuccess=()=>{this.db=r.result;this.db.onversionchange=()=>this.db.close();fi(this.db)};r.onerror=()=>fi(null)})},
  fes(mag,mode,fn){return new Promise((ok,ko)=>{if(!this.db)return ko(new Error('sense base de dades'));
    const t=this.db.transaction(mag,mode),q=fn(t.objectStore(mag));t.oncomplete=()=>ok(q&&q.result);t.onerror=t.onabort=()=>ko(t.error||new Error('no desat'))})},
  posa(k,v){return this.fes('kv','readwrite',o=>o.put({v,t:Date.now()},k))},
  treu(k){return this.fes('kv','readonly',o=>o.get(k))},
  foto(f){return this.fes('fotos','readwrite',o=>o.put(f))},
  fotos(){return this.fes('fotos','readonly',o=>o.getAll())},
  esborraFoto(id){return this.fes('fotos','readwrite',o=>o.delete(id))}};
const lsPosa=(k,v)=>{try{localStorage.setItem('rc3-'+k,JSON.stringify(v));return true}catch(e){return false}};
const store={
  get(k,d){try{const v=localStorage.getItem('rc3-'+k);return v?JSON.parse(v):d}catch(e){return d}},
  set(k,v){let ok=lsPosa(k,v);
    // memòria plena: fora el que es pot tornar a baixar (portades i pluja), i es torna a provar
    if(!ok){try{Object.keys(localStorage).filter(x=>/^rc3-(th|wx-2)/.test(x)).forEach(x=>localStorage.removeItem(x))}catch(e){}ok=lsPosa(k,v)}
    if(!SEGUR.includes(k))return ok;
    if(ok)lsPosa('t-'+k,Date.now());
    DB.posa(k,v).catch(()=>{if(!ok)avis("Aquest mòbil no deixa desar res més. Fes una còpia de seguretat ara (Diari, a baix de tot).",'mal')});
    return ok}};
// En obrir: si una de les dues còpies és més nova o l'altra s'ha perdut, es recupera
async function recupera(){if(!await DB.obre())return;
  for(const k of SEGUR){try{const x=await DB.treu(k),te=localStorage.getItem('rc3-'+k)!=null,t=store.get('t-'+k,0);
    if(x&&(!te||x.t>t+2000))lsPosa(k,x.v)&&lsPosa('t-'+k,x.t);else if(!x&&te)await DB.posa(k,store.get(k,null))}catch(e){}}}
// Missatge curt a baix de la pantalla, amb una acció opcional ("Desfés")
function avis(txt,tipus,accio,fn){let a=document.getElementById('avis');if(!a){document.body.insertAdjacentHTML('beforeend','<div id="avis" class="avis" role="status" aria-live="polite"></div>');a=document.getElementById('avis')}
  a.className='avis '+(tipus||'');a.innerHTML=`<span>${esc(txt)}</span>${accio?`<button>${esc(accio)}</button>`:''}`;a.hidden=false;
  if(accio)a.querySelector('button').onclick=()=>{a.hidden=true;fn()};
  clearTimeout(avis.t);avis.t=setTimeout(()=>{a.hidden=true},tipus==='mal'?15000:accio?8000:4000)}
const DAY=86400000;
const dnum=s=>Math.round(Date.UTC(+s.slice(0,4),+s.slice(5,7)-1,+s.slice(8,10))/DAY);
const dstr=n=>new Date(n*DAY).toISOString().slice(0,10);
const D=n=>new Date(n*DAY);
const fmt=(n,o)=>D(n).toLocaleDateString('ca-ES',Object.assign({day:'numeric',month:'short',timeZone:'UTC'},o||{}));
const wdn=n=>D(n).toLocaleDateString('ca-ES',{weekday:'short',timeZone:'UTC'}).replace('.','');
const _t=new Date();const TODAY=dnum(`${_t.getFullYear()}-${String(_t.getMonth()+1).padStart(2,'0')}-${String(_t.getDate()).padStart(2,'0')}`);
const esc=s=>String(s==null?'':s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));

/* ---------- Dades ---------- */
// amb límit de temps: amb mala cobertura no es queda esperant per sempre (el sw.js torna la còpia desada)
const j=async u=>esPriv(u)?JSON.parse(new TextDecoder().decode(await baixaPriv(u,20000))):tfetch(u,{},20000).then(r=>{if(!r.ok)throw new Error(u);return r.json()});
const tfetch=(u,o,ms)=>{const c=new AbortController(),t=setTimeout(()=>c.abort(),ms);return fetch(u,Object.assign({signal:c.signal},o||{})).finally(()=>clearTimeout(t))};
/* ---------- Contrasenya ----------
   Tot el que és de la família (llocs, diari, fotos, rutes) és a data/t/ tancat amb AES-GCM; ni el nom del fitxer diu què és.
   La contrasenya obre data/clau.json, i d'allà surt la clau de debò, que es queda en aquest mòbil sense poder-se copiar.
   El mateix format el fa servir tools/tanca.mjs. */
const S=window.crypto&&crypto.subtle,enc=t=>new TextEncoder().encode(t),u8=t=>Uint8Array.from(atob(t.replace(/\s/g,'')),c=>c.charCodeAt(0));
const b64=b=>{let o='';for(let i=0;i<b.length;i+=8192)o+=String.fromCharCode.apply(null,b.subarray(i,i+8192));return btoa(o)};
const esPriv=u=>/^data\/((meta|hist|llocs|zones|diari|rutes|prefs)\.json$|grid\.bin$|(fotos|det)\/)/.test(u);
let K=null;
const onEs=async u=>`data/t/${/^data\/(llocs|diari|rutes)\.json$/.test(u)?'v':/^data\/(fotos|det)\/|^data\/grid\.bin$/.test(u)?'f':'d'}/`+[...new Uint8Array(await S.sign('HMAC',K.nom,enc(u)))].slice(0,16).map(x=>x.toString(16).padStart(2,'0')).join('');
const passa=async(b,St)=>new Uint8Array(await new Response(new Blob([b]).stream().pipeThrough(new St('gzip'))).arrayBuffer());
async function obreB(b,u){const d=new Uint8Array(await S.decrypt({name:'AES-GCM',iv:b.subarray(0,12)},K.aes,b.subarray(12))),z=d.indexOf(0,1);
  if(new TextDecoder().decode(d.subarray(1,z))!==u)throw new Error('fitxer canviat');return d[0]?passa(d.subarray(z+1),DecompressionStream):d.subarray(z+1)}
async function tancaB(cos,u){const gz=/\.(json|bin)$/.test(u)&&'CompressionStream' in window;if(gz)cos=await passa(cos,CompressionStream);
  const n=enc(u),d=new Uint8Array(n.length+2+cos.length),iv=crypto.getRandomValues(new Uint8Array(12));d[0]=gz?1:0;d.set(n,1);d.set(cos,n.length+2);
  const c=new Uint8Array(await S.encrypt({name:'AES-GCM',iv},K.aes,d)),o=new Uint8Array(12+c.length);o.set(iv);o.set(c,12);return o}
async function baixaPriv(u,ms){const r=await tfetch(await onEs(u),{},ms);if(!r.ok)throw new Error(u+' '+r.status);return obreB(new Uint8Array(await r.arrayBuffer()),u)}
// Fotos: s'obren quan s'han de veure i es queden a la memòria mentre l'app és oberta
const FURL={};const fotoUrl=u=>FURL[u]||(FURL[u]=baixaPriv(u,60000).then(b=>FURL[u]=URL.createObjectURL(new Blob([b],{type:/png$/.test(u)?'image/png':'image/jpeg'}))).catch(e=>{delete FURL[u];throw e}));
const fsrc=(u,alt)=>!esPriv(u)?`src="${u}"`:typeof FURL[u]==='string'?`src="${FURL[u]}"`:`data-p="${esc(u)}"${alt?` data-p2="${esc(alt)}"`:''}`;
const posaFoto=async im=>{const a=im.dataset.p,b=im.dataset.p2;delete im.dataset.p;try{im.src=await fotoUrl(a).catch(e=>{if(!b)throw e;return fotoUrl(b)})}catch(e){im.classList.add('falta');im.alt='Aquesta foto encara no és al mòbil'}};
const veuFoto=new IntersectionObserver(L=>L.forEach(e=>{if(e.isIntersecting){veuFoto.unobserve(e.target);if(e.target.dataset.p)posaFoto(e.target)}}),{rootMargin:'400px'});
new MutationObserver(L=>L.forEach(m=>m.addedNodes.forEach(n=>{if(n.nodeType!==1)return;if(n.matches('img[data-p]'))veuFoto.observe(n);n.querySelectorAll('img[data-p]').forEach(i=>veuFoto.observe(i))}))).observe(document.body,{childList:true,subtree:true});
const llegeixClau=()=>tfetch('data/clau.json',{cache:'no-cache'},20000).then(r=>{if(!r.ok)throw new Error('clau');return r.json()});
async function provaContra(c,p){
  const pk=await S.deriveKey({name:'PBKDF2',hash:'SHA-256',salt:u8(c.sal),iterations:c.voltes},await S.importKey('raw',enc(p.normalize('NFKC').trim()),'PBKDF2',false,['deriveKey']),{name:'AES-GCM',length:256},false,['decrypt']);
  let m;try{m=new Uint8Array(await S.decrypt({name:'AES-GCM',iv:u8(c.iv)},pk,u8(c.c)))}catch(e){return null}
  const k={id:c.id,aes:await S.importKey('raw',m.slice(0,32),'AES-GCM',false,['encrypt','decrypt']),nom:await S.importKey('raw',m.slice(32),{name:'HMAC',hash:'SHA-256'},false,['sign'])};m.fill(0);return k}
function demanaContra(c){return new Promise(ok=>{document.body.dataset.screen='entra';
  $('#s-llocs').innerHTML=`<form class="entra" id="entf"><h2 class="lead">Només per a la família</h2><p class="sub">Posa la contrasenya. Aquest mòbil la recordarà i no te la tornarà a demanar.</p>
    <label for="entp">Contrasenya</label><div class="entr"><input id="entp" type="password" autocomplete="current-password" autocapitalize="off" autocorrect="off" spellcheck="false" enterkeyhint="go" required aria-describedby="entm"><button type="button" class="btn ghost" id="entv" aria-pressed="false">Mostra</button></div>
    <p class="entm" id="entm" role="alert"></p><button class="btn" id="entb">Entra</button></form>`;
  const i=$('#entp'),b=$('#entb');$('#entv').onclick=()=>{const v=i.type==='password';i.type=v?'text':'password';$('#entv').textContent=v?'Amaga':'Mostra';$('#entv').setAttribute('aria-pressed',v);i.focus()};
  $('#entf').onsubmit=async e=>{e.preventDefault();if(b.disabled)return;b.disabled=true;b.textContent='Obrint…';$('#entm').textContent='';
    const k=await provaContra(c,i.value).catch(()=>null);if(k){K=k;DB.posa('clau',k).catch(()=>{});return ok()}
    b.disabled=false;b.textContent='Entra';$('#entm').textContent='Aquesta no és. Mira-la bé i torna-ho a provar.';i.select()}})}
const sensePantalla=(t,p)=>{document.body.dataset.screen='entra';$('#s-llocs').innerHTML=`<div class="buit"><h2 class="lead">${t}</h2><p class="sub">${p}</p><button class="btn" onclick="location.reload()">Torna-ho a provar</button></div>`};
let META,HIST,PRIV,ZST={},DIARI={},RUTES=[],PREFS={};const G={};
const buit=u=>j(u).catch(()=>null);
const baseDades=async()=>{const[m,h,l,pf,z,d,r]=await Promise.all(['meta','hist','llocs','prefs'].map(x=>j(`data/${x}.json`)).concat(['zones','diari','rutes'].map(x=>buit(`data/${x}.json`))));
  META=m;HIST=h;PRIV=l;PREFS=pf;ZST=z||{};DIARI=d||{};RUTES=r||[]};
if(!S||!('DecompressionStream' in window)){sensePantalla('Aquest navegador és massa vell','Actualitza el navegador del mòbil i torna a obrir Boletus.');return}
await recupera();
try{const x=await DB.treu('clau');K=x&&x.v||null}catch(e){}
try{
  if(K)try{await baseDades()}catch(e){const c=await llegeixClau();if(c.id===K.id)throw e;K=null}   // s'ha canviat tot: cal tornar a entrar
  if(!K){await demanaContra(await llegeixClau());$('#s-llocs').innerHTML='<p class="small">Carregant…</p>';await baseDades()}
  document.body.dataset.screen='llocs'}
catch(e){sensePantalla('No he pogut baixar les dades',"La primera vegada, Boletus s'ha d'obrir amb cobertura. Després ja funciona al bosc.");return}
if(/[#&]k=/.test(location.hash))history.replaceState(null,'',location.pathname+location.search);   // enllaços antics
[G.gw,G.gh]=META.grid;
// Graella fina del terreny (2,2 MB): només es baixa quan cal (tocar el mapa, "Com és la zona", llocs nous)
let gP=null;
function grid(){return gP||(gP=baixaPriv('data/grid.bin',60000).then(b=>{const buf=b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength);const n=G.gw*G.gh;let o=0;const take=(T,b)=>{const a=new T(buf.slice(o,o+n*b));o+=n*b;return a};
  Object.assign(G,{elev:take(Uint16Array,2),slope:take(Uint8Array,1),asp:take(Uint16Array,2),sec:take(Uint8Array,1),cov:take(Uint8Array,1),rock:take(Uint8Array,1),rdesc:take(Int16Array,2)});return G}).catch(e=>{gP=null;throw e}))}
const [[S_,W_],[N_,E_]]=META.bounds;const mY=lat=>Math.log(Math.tan(Math.PI/4+lat*Math.PI/360));
G.w=W_;G.e=E_;G.ny=mY(N_);G.sy=mY(S_);
const forestSet=new Set(META.forest_ids);
const cellOf=(lat,lng)=>{const x=Math.floor((lng-G.w)/(G.e-G.w)*G.gw),y=Math.floor((G.ny-mY(lat))/(G.ny-G.sy)*G.gh);return(x<0||y<0||x>=G.gw||y>=G.gh)?-1:y*G.gw+x};
const cellLL=i=>{const x=i%G.gw,y=Math.floor(i/G.gw);const my=G.ny-(y+.5)/G.gh*(G.ny-G.sy);return[(2*Math.atan(Math.exp(my))-Math.PI/2)*180/Math.PI,G.w+(x+.5)/G.gw*(G.e-G.w)]};
const DIRS=['nord','nord-est','est','sud-est','sud','sud-oest','oest','nord-oest','pla'];
const coverName=k=>{const s=(META.cover_names[k]||'').replace(/^[\d.]+\s*\(\d+\)\s*/,'');
  return /aciculifolis/.test(s)?'pinar':/esclerofil/.test(s)?'alzinar o suredes':/caducifolis/.test(s)?'roureda':/Matollar/.test(s)?'matolls':/Altres conreus llenyosos/.test(s)?'avellaners o fruiters':/conreus|Oliverars|Vinyes/i.test(s)?'conreus':s.toLowerCase()||'sense dades'};
// Arbres que acompanyen les espècies que busquem: roure, alzina, surera i avellaner
const hazelId=META.cover_names.findIndex(n=>/Altres conreus llenyosos/.test(n));
const goodTree=k=>{const s=META.cover_names[k]||'';return /esclerofil|caducifolis/.test(s)||k===hazelId};

/* ---------- Estadística d'una zona ---------- */
function zoneStats(test,box){
  const st={n:0,forest:0,sec:Array(9).fill(0),elev:0,rock:[0,0,0,0]};
  const c0=cellOf(box[1],box[0]),c1=cellOf(box[3],box[2]);
  if(c0<0||c1<0)return Object.assign(st,{pct:Array(9).fill(0),obaga:0,solana:0,outside:true});
  const xs=[c0%G.gw,c1%G.gw],ys=[Math.floor(c0/G.gw),Math.floor(c1/G.gw)];
  const cells=[];
  for(let y=Math.max(0,Math.min(...ys)-1);y<=Math.min(G.gh-1,Math.max(...ys)+1);y++)for(let x=Math.max(0,Math.min(...xs)-1);x<=Math.min(G.gw-1,Math.max(...xs)+1);x++){const i=y*G.gw+x;if(test(cellLL(i)))cells.push(i)}
  const anyF=cells.some(i=>forestSet.has(G.cov[i]));
  for(const i of cells){const f=forestSet.has(G.cov[i]);st.n++;if(f)st.forest++;if(!anyF||f){st.sec[G.sec[i]]++;st.elev+=G.elev[i];st.rock[G.rock[i]]++}}
  const m=st.sec.reduce((a,b)=>a+b,0)||1;st.pct=st.sec.map(v=>v/m);st.elev=Math.round(st.elev/m);
  st.obaga=st.pct[7]+st.pct[0]+st.pct[1];st.solana=st.pct[3]+st.pct[4]+st.pct[5];return st}
const pip=(p,poly)=>{let c=false;for(let i=0,k=poly.length-1;i<poly.length;k=i++){const[yi,xi]=poly[i],[yk,xk]=poly[k];if(((yi>p[0])!==(yk>p[0]))&&(p[1]<(xk-xi)*(p[0]-yi)/(yk-yi)+xi))c=!c}return c};
const polyStats=poly=>{const la=poly.map(p=>p[0]),lo=poly.map(p=>p[1]);return zoneStats(p=>pip(p,poly),[Math.min(...lo),Math.min(...la),Math.max(...lo),Math.max(...la)])};
const circleStats=(lat,lng,r)=>{const k=Math.cos(lat*Math.PI/180),dl=r/111320,dn=r/(111320*k);return zoneStats(([a,b])=>((a-lat)*111320)**2+((b-lng)*111320*k)**2<=r*r,[lng-dn,lat-dl,lng+dn,lat+dl])};

/* ---------- Sortida del sol ---------- */
function madridOffset(n){const y=D(n).getUTCFullYear();const lastSun=m=>{let d=dnum(`${y}-${m}-31`);while(D(d).getUTCDay()!==0)d--;return d};return(n>=lastSun('03')&&n<lastSun('10'))?2:1}
function sunTimes(n,lat,lon){
  const doy=n-dnum(D(n).getUTCFullYear()+'-01-01')+1,g=2*Math.PI/365*(doy-1);
  const eq=229.18*(0.000075+0.001868*Math.cos(g)-0.032077*Math.sin(g)-0.014615*Math.cos(2*g)-0.040849*Math.sin(2*g));
  const de=0.006918-0.399912*Math.cos(g)+0.070257*Math.sin(g)-0.006758*Math.cos(2*g)+0.000907*Math.sin(2*g)-0.002697*Math.cos(3*g)+0.00148*Math.sin(3*g);
  const at=(z,q=1)=>{const ha=Math.acos(Math.cos(z*Math.PI/180)/(Math.cos(lat*Math.PI/180)*Math.cos(de))-Math.tan(lat*Math.PI/180)*Math.tan(de))*180/Math.PI;
    return 720-4*(lon+q*ha)-eq+madridOffset(n)*60};
  const hm=m=>`${Math.floor(m/60)}:${String(Math.floor(m%60)).padStart(2,'0')}`;
  return{sol:hm(at(90.833)),llum:hm(Math.floor(at(96)/5)*5),pon:hm(at(90.833,-1)),fosc:hm(at(96,-1)),ponMin:at(90.833,-1)}}
const ICO={x:'<path d="M6 6l12 12M18 6L6 18"/>',esq:'<path d="M15 5l-7 7 7 7"/>',dre:'<path d="M9 5l7 7-7 7"/>',mes:'<path d="M12 5v14M5 12h14"/>',menys:'<path d="M5 12h14"/>',punts:'<path d="M5 12h.01M12 12h.01M19 12h.01" stroke-width="3.2"/>',
  play:'<path d="M8 5.5v13l10.5-6.5z" fill="currentColor"/>',pausa:'<path d="M8 5v14M16 5v14" stroke-width="3"/>',stop:'<path d="M7 7h10v10H7z" fill="currentColor"/>',avis:'<path d="M12 4L2.8 19.5h18.4zM12 10v4.5M12 17v.1"/>',
  foto:'<path d="M4 8h3.5L9 5.5h6L16.5 8H20v11H4z"/><circle cx="12" cy="13" r="3.4"/>',gent:'<circle cx="9" cy="8.5" r="3.2"/><path d="M3 19c0-3.6 2.6-5.6 6-5.6s6 2 6 5.6M15.5 5.7a3.2 3.2 0 0 1 0 5.6M17.5 13.9c2.2.7 3.5 2.4 3.5 5.1"/>',
  cotxe:'<path d="M4 16v-4l2-5.5h12l2 5.5v4M4 12h16M3.5 16h17v2.5h-3V16M3.5 16v2.5h3V16"/>',lluna:'<path d="M19.5 14.5A8 8 0 0 1 9.5 4.5a8 8 0 1 0 10 10z"/>',mapa:'<path d="M3 6l6-2 6 2 6-2v14l-6 2-6-2-6 2zM9 4v14M15 6v14"/>',cap:'<path d="M4 17h16M8 21h8" /><path d="M7 17a5 5 0 0 1 10 0"/>',sol:'<path d="M3 19h18M7 19a5 5 0 0 1 10 0M12 5v4M4.5 11.5l2.4 2M19.5 11.5l-2.4 2"/>',
  gota:'<path d="M12 3.5s-6 6.6-6 10.7a6 6 0 0 0 12 0C18 10.1 12 3.5 12 3.5z"/>',ok:'<path d="M5 12.5l4.5 4.5L19 7.5"/>',baixa:'<path d="M12 4v11M7.5 11l4.5 4.5L16.5 11M5 20h14"/>',desa:'<path d="M12 15.5V4M7.5 8.5L12 4l4.5 4.5M5 20h14"/>'};
const ico=(k,w)=>`<svg class="ico" width="${w||22}" height="${w||22}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICO[k]}</svg>`;
const sunIcon=`<svg width="38" height="30" viewBox="0 0 38 30" aria-hidden="true" style="flex:none"><path d="M3 26h32" stroke="var(--ink)" stroke-width="2"/><path d="M10 26a9 9 0 0 1 18 0" fill="var(--sun)"/><g stroke="var(--sun)" stroke-width="2.2" stroke-linecap="round"><path d="M19 6v5M8 11l3 3M30 11l-3 3"/></g></svg>`;
const dropSvg=(w,h)=>`<svg width="${w}" height="${h}" viewBox="0 0 20 25" aria-hidden="true"><path d="M10 1C10 1 2 12 2 17a8 8 0 0 0 16 0C18 12 10 1 10 1z" fill="var(--rain)"/></svg>`;

/* ---------- Llocs ---------- */
const SITES=PRIV.sites.concat(store.get('extra',[]));
const spOf=s=>s.sp||['ceps']; // els llocs antics són de ceps
const MINE=()=>SITES.filter(s=>spOf(s).includes(SP));
let zones=store.get('zones',{});
const STBUIT={obaga:0,solana:0,outside:true};
function zonaDe(s){const z=ZST[s.id];   // resum ja fet dels llocs de sempre (tools/build_zones_st.mjs)
  if(!zones[s.id]&&z&&z.lat===s.lat&&z.lng===s.lng)return{kind:'circle',st:z};
  if(!G.sec)return{kind:zones[s.id]?'poly':'circle',st:STBUIT,falta:true};
  return zones[s.id]?{kind:'poly',st:polyStats(zones[s.id])}:{kind:'circle',st:circleStats(s.lat,s.lng,600)}}
SITES.forEach(s=>s.zone=zonaDe(s));
/* Pluja: l'històric ve amb l'app; els últims dies i la previsió es baixen de fons, sense fer esperar la pantalla.
   DADES diu de quin dia són. Si són velles, el que llavors era previsió NO es compta com a pluja caiguda. */
const histStart=dnum(HIST.start);let histEnd=histStart;
HIST.sites.forEach(h=>{let k=h.r.length-1;while(k>0&&h.r[k]==null)k--;histEnd=Math.max(histEnd,histStart+k)});
let WX={},DADES={dia:histEnd,t:0,vell:TODAY-histEnd,error:false,buscant:false};
function posaWX(x){if(x&&x.c){WX=x.c;DADES.dia=dnum(x.d);DADES.t=x.t||0}else{WX={};DADES.dia=histEnd}DADES.vell=TODAY-DADES.dia}
posaWX(store.get('wx-last',null));
try{Object.keys(localStorage).filter(k=>/^rc3-(wx-2|th[a-f]-|thf-)/.test(k)).forEach(k=>localStorage.removeItem(k))}catch(e){}   // còpies velles
const hora=t=>{const d=new Date(t);return d.getHours()+':'+String(d.getMinutes()).padStart(2,'0')};
// "Pluja d'avui a les 9:12", "Pluja d'ahir", "Pluja de fa 6 dies"
function pluTxt(){const v=DADES.vell;if(!DADES.t&&!Object.keys(WX).length)return`L'última pluja que tinc és del ${D(DADES.dia).getUTCDate()} ${D(DADES.dia).toLocaleDateString('ca-ES',{month:'long',timeZone:'UTC'}).replace(/^(?=[aeiou])/,'d’').replace(/^(?!d’)/,'de ')}`;
  return v<=0?`Pluja mirada avui${DADES.t?' a les '+hora(DADES.t):''}`:v===1?`Pluja mirada ahir${DADES.t?' a les '+hora(DADES.t):''}`:`Pluja de fa ${v} dies`}
const NOSE=2;   // amb més de dos dies sense mirar la pluja, l'app no diu "res": diu que no ho sap
async function loadWX(){
  if(DADES.buscant)return false;
  if(DADES.vell<=0&&Date.now()-DADES.t<3*36e5&&SITES.every(s=>WX[s.id]))return false;   // fresca de fa menys de 3 hores
  DADES.buscant=true;DADES.error=false;
  try{
    const q=(base,extra)=>tfetch(`${base}?latitude=${SITES.map(s=>s.lat.toFixed(4)).join(',')}&longitude=${SITES.map(s=>s.lng.toFixed(4)).join(',')}&daily=precipitation_sum,temperature_2m_mean,temperature_2m_min&timezone=Europe%2FMadrid${extra}`,{},25000)
      .then(r=>{if(!r.ok)throw new Error('wx');return r.json()}).then(x=>Array.isArray(x)?x:[x]);
    const gA=histEnd+1,gB=TODAY-93;
    const[live,gap]=await Promise.all([q('https://api.open-meteo.com/v1/forecast','&past_days=92&forecast_days=8'),
      gB>=gA?q('https://historical-forecast-api.open-meteo.com/v1/forecast',`&start_date=${dstr(gA)}&end_date=${dstr(gB)}`):null]);
    if(live.length!==SITES.length||!live[0].daily.precipitation_sum.some(v=>v!=null))throw new Error('wx buida');
    const c={};SITES.forEach((s,i)=>{const o={time:[],r:[],t:[],n:[]};[gap&&gap[i],live[i]].forEach(x=>{if(!x)return;x.daily.time.forEach((d,k)=>{o.time.push(d);o.r.push(x.daily.precipitation_sum[k]);o.t.push(x.daily.temperature_2m_mean[k]);o.n.push(x.daily.temperature_2m_min?x.daily.temperature_2m_min[k]:null)})});c[s.id]=o});
    const x={d:dstr(TODAY),t:Date.now(),c};store.set('wx-last',x);posaWX(x);DADES.buscant=false;return true}
  catch(e){DADES.error=true;DADES.buscant=false;return false}}
function buildSeries(s){
  const h=HIST.sites.find(x=>x.id===s.id),start=histStart;
  const r=h?h.r.map(v=>v==null?null:v/10):[],t=h?h.t.map(v=>v==null?null:v/10):[],mn=h&&h.n?h.n.map(v=>v==null?null:v/10):[];
  const src=WX[s.id],fins=DADES.vell>NOSE?DADES.dia:1e9;   // dades velles: fora la previsió d'aquell dia
  if(src)src.time.forEach((d,k)=>{const n=dnum(d),i=n-start;if(i<0||n>fins||(n<=histEnd&&r[i]!=null))return;r[i]=src.r[k];t[i]=src.t[k];if(src.n&&src.n[k]!=null)mn[i]=src.n[k]});
  s.ser={start,r,t,n:mn,end:start+r.length-1}}
SITES.forEach(buildSeries);
const rainOn=(s,d)=>{const v=s.ser.r[d-s.ser.start];return v==null?null:v};
const tempOn=(s,d)=>{const v=s.ser.t[d-s.ser.start];return v==null?null:v};
const wetTxt=(s,d)=>{const r=rainOn(s,d);return r!=null&&r>=1?`<div class="small" style="color:var(--rain);font-weight:700;margin-top:2px">Es preveuen ${Math.round(r)} litres de pluja: porta impermeable.</div>`:(d<=s.ser.end?'<div class="small" style="margin-top:2px">No es preveu pluja.</div>':'')};

/* ---------- Regla (d'exemple; es pot ajustar a "Com funciona") ---------- */
const RULE0={mm:17,span:2,minT:12,wait:16,before:2,after:2,obagaBonus:1};
/* ---------- Espècies: cada una té la seva regla, els seus spots i el seu diari. La dels ceps no canvia. ---------- */
const SPECIES={
  ceps:{nom:'Ceps',chip:'Ceps i ous de reig',tag:'radar de ceps',u:['cep','ceps'],rule0:RULE0,key:'rule4',region:'data/region.json',vells:'Ceps vells',
    nit:"Els ceps surten de nit: com més d'hora hi aneu, més en trobareu.",
    // força: litres (de "poc" a "prou"), temperatura dels dies de creixement (trapezi), pes de cada mes i cost de cada nit de gelada
    forca:{mm:[10,35],t:[12,16,22,27],mes:{5:.3,6:.4,7:.4,8:.6,9:1,10:1,11:.4,12:.1},gel:.2}},
  // Les altres espècies són de pinar: regles provisionals a partir de guies, boletaires i BoletRadar.cat; s'ajustaran amb el diari
  rov:{nom:'Rovellons',chip:'Rovellons',tag:'radar de rovellons',u:['rovelló','rovellons'],key:'rule-rov2',region:'data/region_rov.json',vells:'Rovellons vells',
    // Rovellons: nota diària a partir de la humitat que guarda la terra (half: vida mitjana en dies, lag: retard, hlo/hhi: l de "gens" i de "de sobra")
    rule0:{half:10,lag:3,hlo:15,hhi:65,mm:25,span:5,minT:10,maxT:20,wait:12,before:4,after:6,obagaBonus:2,months:[9,10,11,12,1]},
    nit:"Com més d'hora hi aneu, menys gent hi haurà passat abans.",
    forca:{mm:[12,45],t:[6,10,16,20],mes:{9:.7,10:1,11:.95,12:.5,1:.2},gel:.1},
    spot:{alt:[80,300,1300,1750],ob:.8},leg:['Àcida: pinetell','Calcària: rovelló'],soil:{calc:'terra calcària, on va bé el rovelló',acid:'terra àcida, més aviat de pinetell'}},
  // Fredolic, llenega negra i camagroc: surten a la mateixa època i als mateixos pinars, i van junts
  hiv:{nom:"Bolets d'hivern",chip:"Bolets d'hivern",tag:"radar de bolets d'hivern",u:['bolet','bolets'],key:'rule-hiv',region:'data/region_rov.json',vells:'Bolets vells',
    rule0:{mm:22,span:4,minT:3,maxT:15,wait:16,before:5,after:8,obagaBonus:2,months:[10,11,12,1,2]},
    nit:"Surten tard i amb fred. Les obagues humides i amb molsa són les millors.",
    forca:{mm:[10,42],t:[-1,3,13,17],mes:{10:.5,11:1,12:.9,1:.5,2:.2},gel:.05},
    spot:{alt:[40,250,1300,1700],ob:1.2},leg:['Àcida: camagroc','Calcària: llenega negra'],soil:{calc:'terra calcària, bona per a la llenega negra',acid:'terra àcida, bona per al camagroc'},
    info:{tipus:[['Fredolic','pinedes; és el que aguanta més el fred i surt fins al febrer.'],['Llenega negra','pinassa i pi blanc en terreny calcari, a poca altura (fins a uns 900 m).'],['Camagroc','pinedes humides amb molsa, sobretot a les obagues; és el que triga més a sortir.']],
      arbre:'Pinedes, sobretot obagues humides.',epoca:"D'octubre a febrer; el millor, novembre i desembre.",alt:'Entre 250 i 1.300 m.',pluja:"22 litres en 4 dies; amb 42 l ja n'hi ha prou.",temp:'Mitjanes de 3 a 13 °C: els agrada el fred humit.',gel:'Aguanten les primeres glaçades.'}}};
const trap=(x,[a,b,c,d])=>x<=a||x>=d?0:x<b?(x-a)/(b-a):x>c?(d-x)/(d-c):1;
// Força d'una tanda: la pluja de tot l'episodi, la mitjana dels dies que creixen i el mes del millor dia
function forca(s,w){const F=SPECIES[SP].forca;let mm=0;
  for(let d=w.t0;d<=Math.min(w.t1+3,TODAY);d++)mm+=rainOn(s,d)||0;
  const fp=Math.pow(Math.min(1,Math.max(0,(mm-F.mm[0])/(F.mm[1]-F.mm[0]))),.85);
  const ft=w.tg==null?.5:trap(w.tg,F.t),fm=F.mes[D(w.peak).getUTCMonth()+1]||0;
  // gelades: nits de -2 °C o menys mentre creixen (només si hi ha la temperatura mínima d'aquells dies)
  let gel=0,gn=0;if(s.ser.n)for(let d=w.t1+1;d<=Math.min(w.t1+RULE.wait-2,TODAY);d++){const v=s.ser.n[d-s.ser.start];if(v!=null){gn++;if(v<=-2)gel++}}
  const fg=gn>=3?1-Math.min(.8,gel*(F.gel||0)):1;
  const v=Math.round(100*fp*ft*fm*fg);
  return{v,mm,fp,ft,fm,fg,gel,gn,nom:v>=60?'bona':v>=35?'normal':'fluixa'}}
const forcaChip=f=>`<span class="fchip f-${f.nom}">${SP==='rov'?'Nota':'Tanda'} ${f.nom} · ${f.v}</span>`;
// La família només busca ceps i rovellons: els bolets d'hivern es continuen calculant, però no surten als selectors
const SHOW=['ceps','rov'];
let SP=SHOW.includes(store.get('sp','ceps'))?store.get('sp','ceps'):'ceps';
const loadRule=()=>Object.assign({},SPECIES[SP].rule0,store.get(SPECIES[SP].key,{}));
let RULE=loadRule();
function evalSite(s){
  const R=RULE,ser=s.ser,out=[],cold=[],bonus=s.zone.st.obaga>=.5?R.obagaBonus:0;
  // només amb pluja que ja ha caigut: la previsió serveix per saber si et mullaràs, no per predir bolets
  const lastReal=Math.min(ser.r.length-1,TODAY-ser.start);
  // cada episodi de pluja compta des del primer dia que passa el llindar; els dies plujosos seguits no l'allarguen
  let last=-99;
  for(let i=R.span-1;i<=lastReal;i++){let sm=0,tt=0,c=0;
    for(let k=0;k<R.span;k++){const v=ser.r[i-k];if(v!=null)sm+=v;const t=ser.t[i-k];if(t!=null){tt+=t;c++}}
    if(sm<R.mm)continue;
    // fora de temporada (si l'espècie en té) la pluja no compta
    if(i-last>5&&!(R.months&&!R.months.includes(D(ser.start+i+R.wait).getUTCMonth()+1))){const t1=ser.start+i,w={t0:t1-R.span+1,t1,peak:t1+R.wait,a:t1+R.wait-R.before,b:t1+R.wait+R.after+bonus,mm:sm};
      // els bolets creixen els dies DESPRÉS de la pluja: si aquells dies fa fred, no surten (encara que plogués amb calor)
      const g=[];for(let k=i+1;k<=i+R.wait-2;k++){const v=ser.t[k];if(v!=null)g.push(v)}
      w.tg=g.length?g.reduce((a,b)=>a+b)/g.length:null;w.prov=g.length<R.wait-2;
      w.hot=R.maxT!=null&&g.length>=3&&w.tg>R.maxT; // algunes espècies (rovellons) no surten si fa massa calor
      if(g.length>=3&&(w.tg<R.minT||w.hot))cold.push(w);else out.push(w)}
    last=i}
  s.colds=cold;s.wins=out;s.cold=cold.find(w=>w.b>=TODAY&&w.t1>=TODAY-20)||null;
  const cur=out.find(w=>w.a<=TODAY&&TODAY<=w.b),next=out.find(w=>w.a>TODAY);
  s.state=cur?'go':next?'soon':'wait';s.win=cur||next||null;
  s.bolet=d=>out.some(w=>d>=w.a&&d<=w.b);
  out.forEach(w=>w.f=forca(s,w));cold.forEach(w=>w.f=forca(s,w));
  s.peak=d=>out.some(w=>w.peak===d)}
/* Rovellons: una nota de 0 a 100 cada dia, no tandes.
   Un índex de humitat: cada dia se suma la pluja nova i la d'abans es va assecant (vida mitjana R.half dies).
   Els rovellons hi responen amb R.lag dies de retard. Nota = humitat × temperatura × època × gelades.
   Dia de rovellons = nota de 35 o més. Ajustat amb dues sortides reals. */
function evalRov(s){
  const R=RULE,F=SPECIES.rov.forca,ser=s.ser,k=Math.pow(.5,1/R.half),N=ser.r.length;
  const lastReal=Math.min(N-1,TODAY-ser.start),nd=TODAY+14-ser.start+1;
  // la pluja que ja ha caigut; a partir d'avui, la humitat només es va assecant (no es compta la pluja prevista)
  const api=new Array(nd);let a=0;for(let i=0;i<nd;i++){a=a*k+(i<=lastReal?(ser.r[i]||0):0);api[i]=a}
  const tmean=i=>{const e=Math.min(i,N-1);let sm=0,c=0;for(let j=Math.max(0,e-9);j<=e;j++){const v=ser.t[j];if(v!=null){sm+=v;c++}}return c?sm/c:null};
  const info=new Array(nd).fill(null);
  for(let i=R.lag;i<nd;i++){const d=ser.start+i,hum=api[i-R.lag];
    const H=Math.pow(Math.min(1,Math.max(0,(hum-R.hlo)/(R.hhi-R.hlo))),.85),tm=tmean(i),T=tm==null?.5:trap(tm,F.t),M=F.mes[D(d).getUTCMonth()+1]||0;
    let gel=0,gn=0;if(ser.n)for(let q=Math.max(0,i-6);q<=Math.min(i,N-1);q++){const v=ser.n[q];if(v!=null){gn++;if(v<=-2)gel++}}
    const G=gn>=3?1-Math.min(.8,gel*(F.gel||0)):1;
    info[i]={v:Math.round(100*H*T*M*G),H,T,M,G,hum,tm,gel,gn}}
  const wins=[],colds=[];let cw=null,cc=null;
  for(let i=0;i<nd;i++){const x=info[i],d=ser.start+i;
    if(x&&x.v>=35){if(!cw||cw.b!==d-1){cw={a:d,b:d,peak:d,x};wins.push(cw)}else{cw.b=d;if(x.v>cw.x.v){cw.peak=d;cw.x=x}}}
    // terra mullada però massa fred o massa calor
    if(x&&x.v<35&&x.M>0&&x.H>=.45&&x.T===0){if(!cc||cc.b!==d-1){let t1=d;for(let q=d;q>=Math.max(0,d-14);q--)if((ser.r[q-ser.start]||0)>=8){t1=q;break}cc={a:d,b:d,peak:d,t1,tg:x.tm,hot:x.tm!=null&&x.tm>(R.maxT||99),f:null};colds.push(cc)}else cc.b=d}}
  wins.forEach(w=>{const x=w.x;w.f={v:x.v,nom:x.v>=75?'bona':x.v>=55?'normal':'fluixa',mm:x.hum,fp:x.H,ft:x.T,fm:x.M,fg:x.G,gel:x.gel,gn:x.gn};w.tg=x.tm;w.t1=w.a-R.lag;w.prov=w.peak>TODAY;w.mm=x.hum});
  s.wins=wins;s.colds=colds;s.cold=colds.find(c=>c.a<=TODAY&&TODAY<=c.b)||null;
  const cur=wins.find(w=>w.a<=TODAY&&TODAY<=w.b),next=wins.find(w=>w.a>TODAY);
  s.state=cur?'go':next?'soon':'wait';s.win=cur||next||null;
  s.sc=d=>info[d-ser.start]||null;s.bolet=d=>{const x=info[d-ser.start];return !!x&&x.v>=35};s.peak=d=>wins.some(w=>w.peak===d)}
/* Només s'ensenyen les tandes que valen la pena (nota MINSHOW o més). Surt de les sortides que tenim, que són poques.
   Les més fluixes no surten ni al calendari ni als avisos ni al mapa: només un missatge que diu que no val la pena. */
const MINSHOW=35;
function keepStrong(s){const all=s.wins,ws=all.filter(w=>w.f.v>=MINSHOW);s.weak=all.find(w=>w.f.v<MINSHOW&&w.b>=TODAY)||null;
  s.wins=ws;s.bolet=d=>ws.some(w=>d>=w.a&&d<=w.b);s.peak=d=>ws.some(w=>w.peak===d);
  const cur=ws.find(w=>w.a<=TODAY&&TODAY<=w.b),next=ws.find(w=>w.a>TODAY);s.state=cur?'go':next?'soon':'wait';s.win=cur||next||null}
function evalAt(s){if(SP==='rov'){evalRov(s);s.weak=null}else{evalSite(s);keepStrong(s)}}
SITES.forEach(evalAt);
window.__boletus={SITES,evalSite,encerts,store,DB,get CUA(){return CUA},get FLOC(){return FLOC},get DADES(){return DADES},get REC(){return REC}}; // per revisar des de la consola
const STATE={go:['s-go','Ara'],soon:['s-soon','Aviat'],wait:['s-wait','Encara no']};
const chip=s=>`<span class="chip ${STATE[s.state][0]}">${STATE[s.state][1]}</span>`;
function what(s){
  if(s.state!=='wait')return whatWin(s)+(s.win.f?' '+forcaChip(s.win.f):'');
  return whatRest(s)}
function whatWin(s){
  if(s.state==='go')return s.win.peak>=TODAY?`Millor dia: <strong>${s.win.peak===TODAY?'avui':wdn(s.win.peak)+' '+fmt(s.win.peak)}</strong> · bolets fins al ${fmt(s.win.b)}`:`Bolets fins al <strong>${wdn(s.win.b)} ${fmt(s.win.b)}</strong>`;
  if(s.state==='soon')return `Millor dia: <strong>${wdn(s.win.peak)} ${fmt(s.win.peak)}</strong> · del ${fmt(s.win.a)} al ${fmt(s.win.b)}${s.win.prov?(RULE.maxT!=null?' · si no fa fred ni calor':' · si no fa fred'):''}`;
}
function whatRest(s){
  if(DADES.vell>NOSE)return `${pluTxt()}: no sé què ha plogut després`;
  if(s.weak)return `Hi ha pluja, però la tanda seria molt fluixa (${s.weak.f.v}/100, cap al ${fmt(s.weak.peak)}): no val la pena`;
  if(s.cold)return `Va ploure el ${fmt(s.cold.t1)}, però després ha fet ${s.cold.hot?'massa calor':'fred'} (${s.cold.tg.toFixed(0)} °C de mitjana): no surten`;
  let t=0;for(let d=TODAY-9;d<=TODAY;d++)t+=rainOn(s,d)||0;return `Només ${Math.round(t)} litres els últims 10 dies`}

/* ---------- Diari ---------- */
// Les sortides de llocs.json són el diari compartit: s'afegeixen a les d'aquest mòbil si encara no hi són
const vKey=v=>v.d+'|'+v.site+'|'+(v.sp||'ceps')+'|'+v.n;
const DEL_REPO=new Set((PRIV.visits||[]).map(vKey));
let propies=store.get('visits',[]).filter(v=>!DEL_REPO.has(vKey(v))),visits=[];
const refaVisits=()=>{visits=(PRIV.visits||[]).concat(propies)};refaVisits();
const saveVisits=()=>{refaVisits();return store.set('visits',propies)};
const ofSp=v=>(v.sp||'ceps')===SP; // les sortides antigues són de ceps
const visitsOn=(s,d)=>visits.filter(v=>v.site===s.id&&ofSp(v)&&dnum(v.d)===d);
const cepTxt=n=>{const[u1,u2]=SPECIES[SP].u;return n==null?(SPECIES[SP].fem?'algunes ':'alguns ')+u2:n===1?'1 '+u1:`${n} ${u2}`};

/* ---------- LLOCS ---------- */
// Una frase gran (què passa als vostres llocs) i a sota la llista: cada lloc amb quan toca i tres setmanes en barres
const wdl=n=>D(n).toLocaleDateString('ca-ES',{weekday:'long',timeZone:'UTC'});
const cap1=t=>t.charAt(0).toUpperCase()+t.slice(1);
// la nota d'un lloc (o d'una casella del mapa) un dia concret, com al calendari; null si és fluixa de tot (<35)
const dayV=(x,d)=>{if(SP==='rov'&&x.sc){const q=x.sc(d);return q&&q.v>=35?q.v:null}if(!x.bolet(d))return null;const w=x.wins.find(w=>d>=w.a&&d<=w.b);return w&&w.f?w.f.v:null};
const nNom=v=>SP==='rov'?(v>=75?'bona':v>=55?'normal':'fluixa'):(v>=60?'bona':v>=35?'normal':'fluixa');
const dayTxt=n=>n===TODAY?'avui':n===TODAY+1?'demà':`${wdn(n)} ${D(n).getUTCDate()}`;
const mesOk=k=>((SPECIES[k].forca.mes||{})[D(TODAY).getUTCMonth()+1]||0)>0;
// quan toca (a la dreta de cada fila) i per què (a sota)
function whenOf(s,k){
  if(s.state==='go')return['ara',s.win.b>TODAY?`fins al ${fmt(s.win.b)}`:'últim dia'];
  if(s.state==='soon')return[dayTxt(s.win.peak),`d'aquí a ${s.win.peak-TODAY} ${s.win.peak-TODAY===1?'dia':'dies'}`];
  return['—',DADES.vell>NOSE?'no ho sé: falta la pluja':s.cold?(s.cold.hot?'massa calor':'massa fred'):s.weak?'tanda molt fluixa':!mesOk(k||SP)?'fora de temporada':'falta aigua']}
function stripHtml(s){let cells='';
  for(let d=TODAY-7;d<=TODAY+13;d++){const r=rainOn(s,d);const sz=r&&r>=2?Math.min(10,4+Math.sqrt(r)*1.2):0;
    const sx=SP==='rov'&&s.sc?s.sc(d):null,wd=!sx&&s.bolet(d)?s.wins.find(w=>d>=w.a&&d<=w.b):null,lv=sx?(sx.v>=35?(sx.v>=75?'s3':sx.v>=55?'s2':'s1'):''):wd?(wd.f.v>=60?'s3':wd.f.v>=35?'s2':'s1'):'';
       cells+=`<i class="${s.peak(d)?'p':s.bolet(d)?'b':''} ${lv} ${d===TODAY?'t':''}">${sz?`<u class="${d>TODAY?'f':''}" style="width:${sz}px;height:${sz}px"></u>`:''}</i>`}
  return `<span class="strip" aria-hidden="true">${cells}</span>`}
// El titular: què passa avui i on. Diu "n'hi pot haver", mai "n'hi ha": la nota parla de condicions, no de bolets vistos
// l'article que toca davant de cada nom
const aLloc=n=>/^Els /.test(n)?'als <em>'+esc(n.slice(4))+'</em>':/^(El|Al) /.test(n)?'al <em>'+esc(n.slice(3))+'</em>':/^(Mas|Bosc|Pinar|Pla|Coll|Camp|Serrat|Puig|Turó|Clot|Racó) /i.test(n)?'al <em>'+esc(n)+'</em>':/^Artiga /.test(n)?"a l'<em>"+esc(n)+'</em>':/^(Zona|Font|Vall|Roca) /i.test(n)?'a la <em>'+esc(n)+'</em>':'a <em>'+esc(n)+'</em>';
// amb la mateixa nota, primer els llocs on ja n'heu trobat, i al final els que sempre han donat zero
const historia=s=>{const v=visits.filter(v=>v.site===s.id&&ofSp(v)&&v.n!=null);return!v.length?0:v.some(x=>x.n>0)?1:-1};
const mai=s=>historia(s)<0?1:0;   // al titular no hi va un lloc on no n'heu trobat mai si n'hi ha un altre
const perNota=(a,b,d)=>(dayV(b,d)||0)-(dayV(a,d)||0)||historia(b)-historia(a);
function leadOf(list){
  const go=list.filter(s=>s.state==='go').sort((a,b)=>mai(a)-mai(b)||perNota(a,b,TODAY));
  const soon=list.filter(s=>s.state==='soon').sort((a,b)=>mai(a)-mai(b)||a.win.peak-b.win.peak||perNota(a,b,a.win.peak));
  const nq=SPECIES[SP].nom.toLowerCase();
  if(go.length){const b=go[0],v=dayV(b,TODAY),p=b.win.peak;return{site:b,day:TODAY,h:nNom(v)==='bona'?`Avui és bon dia de ${nq} ${aLloc(b.name)}`:`Avui hi pot haver ${nq} ${aLloc(b.name)}`,
    s:p>TODAY?`${(dayV(b,p)||0)>v?'Encara millor':'El millor dia,'} ${p===TODAY+1?'demà':wdl(p)}`:b.win.b>TODAY?`Fins ${b.win.b===TODAY+1?'demà':'al '+wdl(b.win.b)+' '+D(b.win.b).getUTCDate()}`:'És l’últim dia'}}
  if(soon.length){const b=soon[0],p=b.win.peak;return{site:b,day:p,h:`${SPECIES[SP].nom}: ${p===TODAY+1?'demà':wdl(p)+' '+D(p).getUTCDate()}, ${aLloc(b.name)}`,
    s:`D'aquí a ${p-TODAY} ${p-TODAY===1?'dia':'dies'}${b.win.prov?(RULE.maxT!=null?', si no fa fred ni calor':', si no fa fred'):''}`}}
  if(DADES.vell>NOSE&&!DADES.error&&navigator.onLine!==false)return{site:null,nose:true,h:'Mirant la pluja…',s:'Un moment.'};
  if(DADES.vell>NOSE)return{site:null,nose:true,h:'No sé què ha plogut',s:`${pluTxt().replace(/\.$/,'')}. Obre l'app un moment amb cobertura i ho miro.`};
  const s0=list[0],nm=SPECIES[SP].nom.toLowerCase(),wk=list.find(x=>x.weak);let t=0;for(let d=TODAY-9;d<=TODAY;d++)t+=rainOn(s0,d)||0;
  if(!mesOk(SP)){const M=SPECIES[SP].forca.mes;let q=1;while(q<12&&!M[(D(TODAY).getUTCMonth()+q)%12+1])q++;
    return{site:null,h:`Ara no és temporada de ${nm}`,s:`Comencen a sortir ${MESDE[(D(TODAY).getUTCMonth()+q)%12]}; els millors mesos són ${Object.keys(M).filter(m=>M[m]>=.9).map(m=>MESOS_C[m]).join(' i ')}.`}}
  return{site:null,h:`Ara no val la pena buscar ${nm}`,s:s0.cold?`Va ploure el ${fmt(s0.cold.t1)}, però després ha fet ${s0.cold.hot?'massa calor':'fred'}.`
    :wk?`Ha plogut, però la tanda seria molt fluixa (${wk.weak.f.v} de 100).`:SP==='rov'?`${Math.round(t)} litres en 10 dies: la terra encara és seca.`:`${Math.round(t)} litres en 10 dies. En calen ${RULE.mm} en ${RULE.span} dies seguits.`}}
const MESDE=['al gener','al febrer','al març','a l’abril','al maig','al juny','al juliol','a l’agost','al setembre','a l’octubre','al novembre','al desembre'];
// els llocs amb nota un dia, del millor al pitjor
const millors=(list,d)=>list.map(s=>[s,dayV(s,d)]).filter(x=>x[1]!=null).sort((a,b)=>b[1]-a[1]||historia(b[0])-historia(a[0]));
const nota=v=>`<b class="nota n-${nNom(v)}">${v}</b>`;
const diaLlarg=d=>d===TODAY?'Avui':d===TODAY+1?'Demà':cap1(wdl(d))+' '+D(d).getUTCDate();

/* ---- On ha plogut: un mapa petit amb els litres per zones (les caselles de grid_wx.json) i els de cada lloc, i de quins dies són ---- */
const PLU={dies:[7,15,30].includes(store.get('pluja'))?store.get('pluja'):15,tot:false,el:null,W:0,H:252};
const ESGLAO=[2,10,20,30,45],BLAU=()=>matchMedia('(prefers-color-scheme:dark)').matches?[[45,82,118],[52,108,164],[78,146,212],[139,192,240],[214,234,253]]:[[190,217,241],[140,187,230],[84,146,209],[37,101,174],[16,56,115]];
const wmx=(lng,k)=>(lng+180)/360*k,wmy=(lat,k)=>{const q=Math.sin(lat*Math.PI/180);return(.5-Math.log((1+q)/(1-q))/(4*Math.PI))*k};
// litres d'un lloc entre dos dies; null si en falten massa per dir-ho
const litres=(s,a,b)=>{let t=0,n=0;for(let d=a;d<=b;d++){const q=rainOn(s,d);if(q!=null){t+=q;n++}}return n>=(b-a+1)*.8?t:null};
function plujaDies(){const g=GSITES&&GSITES[0]&&GSITES[0].ser.end,val=g!=null&&g>=TODAY-3&&GSITES[0].ser.start<=TODAY-PLU.dies,b=val?Math.min(TODAY,g):TODAY;return{val,a:b-PLU.dies+1,b}}
function plujaVista(){const m=MINE(),W=PLU.W,H=PLU.H;let B;
  if(PLU.tot)B=[40.52,.1,42.9,3.35];
  else{const la=m.map(s=>s.lat).sort((a,b)=>a-b)[m.length>>1],lo=m.map(s=>s.lng).sort((a,b)=>a-b)[m.length>>1],p=m.filter(s=>distKm(la,lo,s.lat,s.lng)<70),q=p.length?p:m;
    B=[Math.min(...q.map(s=>s.lat))-.27,Math.min(...q.map(s=>s.lng))-.36,Math.max(...q.map(s=>s.lat))+.27,Math.max(...q.map(s=>s.lng))+.36]}
  // k: píxels de tot el món; el marc que ho encabeix, centrat
  const k=Math.min(W/(wmx(B[3],1)-wmx(B[1],1)),H/(wmy(B[0],1)-wmy(B[2],1))),cx=(wmx(B[1],k)+wmx(B[3],k))/2,cy=(wmy(B[0],k)+wmy(B[2],k))/2;
  return{k,x0:cx-W/2,y0:cy-H/2,xy:(la,lo)=>[wmx(lo,k)-(cx-W/2),wmy(la,k)-(cy-H/2)]}}
function plujaFons(V){const z=Math.max(7,Math.min(13,Math.round(Math.log2(V.k/256)))),n=2**z,t=V.k/n;let o='';
  for(let x=Math.floor(V.x0/t);x*t<V.x0+PLU.W;x++)for(let y=Math.floor(V.y0/t);y*t<V.y0+PLU.H;y++)o+=`<img src="https://geoserveis.icgc.cat/icc_mapesmultibase/noutm/wmts/topogris/GRID3857/${z}/${x}/${y}.png" alt="" onerror="this.remove()" style="left:${(x*t-V.x0).toFixed(1)}px;top:${(y*t-V.y0).toFixed(1)}px;width:${(t+.6).toFixed(1)}px">`;return o}
// Cada punt: mitjana de les caselles del voltant (pes segons la distància). On no n'hi ha cap a menys de 13 km no es pinta res.
function plujaTaca(c,V,P){const q=3,w=Math.ceil(PLU.W/q),h=Math.ceil(PLU.H/q),g=c.getContext('2d'),im=g.createImageData(c.width=w,c.height=h),C=BLAU();
  const km=V.k*Math.cos(41.7*Math.PI/180)**-1/40075;   // píxels per km
  const pts=(P.val?GSITES:[]).concat(P.val?MINE():[]).map(s=>[...V.xy(s.lat,s.lng),litres(s,P.a,P.b)]).filter(p=>p[2]!=null&&p[0]>-16*km&&p[0]<PLU.W+16*km&&p[1]>-16*km&&p[1]<PLU.H+16*km);
  const R2=(13*km)**2,S2=2*(5.5*km)**2;
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){let a=0,b=0,m=1e9;for(const p of pts){const dx=p[0]-x*q,dy=p[1]-y*q,d=dx*dx+dy*dy;if(d<R2){const e=Math.exp(-d/S2);a+=e;b+=e*p[2];if(d<m)m=d}}
    if(!a)continue;const v=b/a;let n=-1;while(n<4&&v>=ESGLAO[n+1])n++;if(n<0)continue;const i=(y*w+x)*4;im.data[i]=C[n][0];im.data[i+1]=C[n][1];im.data[i+2]=C[n][2];im.data[i+3]=255*Math.min(1,(1-m/R2)*3)}
  g.putImageData(im,0,0)}
// Els vostres llocs amb els litres; el bolet hi surt si el dia triat n'hi pot haver. Els noms no es trepitgen: es busca lloc a dalt, a baix o al costat
let midaT=null;
function plujaLlocs(){const el=PLU.el;if(!el||!PLU.V)return;const V=PLU.V,P=plujaDies(),pr=posaDia.ref;midaT=midaT||document.createElement('canvas').getContext('2d');midaT.font='700 13px "Bricolage Grotesque","Segoe UI",sans-serif';
  const dins=MINE().map(s=>({s,p:V.xy(s.lat,s.lng),l:litres(s,P.a,P.b),v:dayV(s,diaSel)})).filter(o=>o.p[0]>4&&o.p[1]>4&&o.p[0]<PLU.W-4&&o.p[1]<PLU.H-4).sort((a,b)=>(b.s===pr)-(a.s===pr)||(b.v||0)-(a.v||0)||(b.l||0)-(a.l||0));
  const ple=dins.map(o=>[o.p[0]-7,o.p[1]-7,14,14]),xoca=(q,j)=>ple.some((o,i)=>i!==j&&q[0]<o[0]+o[2]&&o[0]<q[0]+q[2]&&q[1]<o[1]+o[3]&&o[1]<q[1]+q[3]);let o='';
  dins.forEach((d,j)=>{const lt=d.l==null?'':Math.round(d.l)+' l';let pos=null,nom=true;
    for(nom of[true,false]){const w=(nom?midaT.measureText(d.s.name).width:0)+(lt?midaT.measureText(lt).width+(nom?6:0):0)+(d.v!=null?22:0)+20,x=d.p[0],y=d.p[1];if(!nom&&!lt)break;
      for(const[X,Y]of[[x-w/2,y-38],[x-w/2,y+10],[x+11,y-14],[x-w-11,y-14]]){const q=[Math.max(6,Math.min(PLU.W-w-6,X)),Y,w,28];if(Y<6||Y+28>PLU.H-26||xoca(q,j))continue;pos=q;break}if(pos)break}
    o+=`<i class="plu-p${d.v!=null?' si':''}" style="left:${d.p[0].toFixed(1)}px;top:${d.p[1].toFixed(1)}px"></i>`;
    if(pos){ple.push(pos);o+=`<button class="plu-n" data-open="${d.s.id}" style="left:${pos[0].toFixed(1)}px;top:${(pos[1]-8).toFixed(1)}px" aria-label="${esc(d.s.name)}${lt?', '+Math.round(d.l)+' litres':''}"><span>${d.v!=null?spIcon(18,SP):''}${nom?`<b>${esc(d.s.name)}</b>`:''}${lt?`<em>${lt}</em>`:''}</span></button>`}});
  el.querySelector('.plu-l').innerHTML=o}
function plujaText(P){const s=posaDia.ref||MINE()[0];if(!s)return'';const l=litres(s,P.a,P.b),on=aLloc(s.name).replace(/<\/?em>/g,'');
  if(l==null)return`Encara no sé quant ha plogut ${on}.`;let mx=null;for(let d=P.a;d<=P.b;d++){const r=rainOn(s,d);if(r!=null&&(!mx||r>mx.r))mx={d,r}}
  let f=0;for(let d=TODAY+1;d<=TODAY+7;d++)f+=rainOn(s,d)||0;
  return`${cap1(on)} ${l<1?'no ha plogut':`han caigut ${Math.round(l)} litres${mx&&mx.r>=1?`; el dia que més, ${wdl(mx.d)} ${D(mx.d).getUTCDate()} (${Math.round(mx.r)} l)`:''}`}. ${f>=1?`Els set dies que venen, uns ${Math.round(f)} més.`:'Els set dies que venen no hi ha pluja prevista.'}`}
function pintaPluja(){const h=document.getElementById('plu');if(!h)return;
  if(!PLU.el){PLU.el=document.createElement('div');PLU.el.className='plu-m';PLU.el.style.height=PLU.H+'px';PLU.el.innerHTML='<div class="plu-f"></div><canvas class="plu-c" aria-hidden="true"></canvas><div class="plu-l"></div><button class="plu-z" data-plutot></button><span class="plu-a">© ICGC · Open-Meteo</span>'}
  const el=PLU.el;if(el.parentNode!==h)h.replaceChildren(el);const W=el.clientWidth;if(!W)return;PLU.W=W;
  const P=plujaDies(),V=PLU.V=plujaVista(),kv=[W,V.k,V.x0,V.y0].map(q=>Math.round(q)).join();
  if(PLU.kv!==kv){PLU.kv=kv;el.querySelector('.plu-f').innerHTML=plujaFons(V)}
  plujaTaca(el.querySelector('.plu-c'),V,P);plujaLlocs();el.querySelector('.plu-z').textContent=PLU.tot?'A prop vostre':'Tot Catalunya';
  document.getElementById('pludies').textContent=`del ${D(P.a).getUTCMonth()===D(P.b).getUTCMonth()?D(P.a).getUTCDate():fmt(P.a)} al ${fmt(P.b)}`;
  document.getElementById('plutxt').textContent=plujaText(P)+(GWX&&!P.val?' El mapa de zones no està al dia.':'');
  document.querySelectorAll('[data-plud]').forEach(b=>b.setAttribute('aria-pressed',+b.dataset.plud===PLU.dies))}
const plujaHtml=()=>`<section class="plu" aria-label="On ha plogut"><div class="plu-h"><h2>On ha plogut</h2><span id="pludies"></span></div><div id="plu" style="min-height:${PLU.H}px"></div>
  <div class="plu-e" aria-hidden="true">${['2','10','20','30','45 l'].map((t,i)=>`<i class="b${i}"></i><span>${i===4?'més de ':''}${t}</span>`).join('')}</div>
  <p class="plu-t" id="plutxt"></p><div class="plu-d" role="group" aria-label="Quants dies de pluja">${[7,15,30].map(n=>`<button data-plud="${n}">${n} dies</button>`).join('')}</div></section>`;
addEventListener('resize',()=>{if(screen==='llocs')pintaPluja()});matchMedia('(prefers-color-scheme:dark)').addEventListener('change',()=>{if(screen==='llocs')pintaPluja()});
let diaSel=TODAY;
function posaDia(d){diaSel=d;const el=document.getElementById('sbdia');if(!el)return;
  document.querySelectorAll('[data-dia]').forEach(b=>b.setAttribute('aria-pressed',+b.dataset.dia===diaSel));
  const list=MINE(),m=millors(list,diaSel),ref=posaDia.ref||list[0],r=rainOn(ref,diaSel),t=tempOn(ref,diaSel);
  const dia=diaSel<TODAY?cap1(wdl(diaSel))+' '+fmt(diaSel):diaLlarg(diaSel),aigua=r==null?'':r>=1?`${Math.round(r)} l ${diaSel>TODAY?'previstos':'de pluja'}`:diaSel>TODAY?'sense pluja prevista':'sense pluja';
  el.innerHTML=`<p class="dd-h"><b>${dia}</b><span>${[aigua,t!=null?Math.round(t)+' °C':''].filter(Boolean).join(' · ')}</span></p>
    ${m.length?`<div class="dd-l">${m.slice(0,4).map(([s,v])=>`<button data-open="${s.id}">${nota(v)}${esc(s.name)}</button>`).join('')}</div>`:`<p class="dd-n">${diaSel<TODAY?'Cap lloc amb nota.':DADES.vell>NOSE?'No ho sé: falta la pluja dels últims dies.':'Cap lloc amb prou nota.'}</p>`}`;plujaLlocs()}
const setmana=s=>{let o='';for(let d=TODAY;d<TODAY+7;d++){const q=dayV(s,d),wd=D(d).getUTCDay();o+=`<i class="${q!=null?'n-'+nNom(q):''}${wd===6||wd===0?' we':''}"><u>${d===TODAY?'avui':wdn(d)}</u><b>${q!=null?q:''}</b></i>`}return o};
function filaLloc(s){const[w,why]=whenOf(s),tv=s.state==='go'?dayV(s,TODAY):null,lv=visits.filter(v=>v.site===s.id&&ofSp(v)).sort((a,b)=>b.d.localeCompare(a.d))[0];
  const te=[0,1,2,3,4,5,6].some(k=>dayV(s,TODAY+k)!=null);
  return `<button class="lloc ${s.state}" data-open="${s.id}"><span class="ll-t"><b>${esc(s.name)}</b><span>${s.state==='go'?`${nNom(tv)==='bona'?'Bon dia':'N’hi pot haver'}, ${why}`:s.state==='soon'?`Millor dia: ${w}`:cap1(why)}</span></span>
    ${lv?`<span class="ll-u">${fmt(dnum(lv.d))}<br>${qTxt(SP,lv.n)}</span>`:'<span class="ll-u"></span>'}${te?`<span class="days">${setmana(s)}</span>`:''}</button>`}
function ultima(){const v=visits.slice().sort((a,b)=>b.d.localeCompare(a.d))[0];if(!v)return'';
  const same=visits.filter(x=>x.d===v.d&&x.site===v.site).sort((a,b)=>(b.n||0)-(a.n||0)),x=SITES.find(q=>q.id===v.site),k=v.d+'|'+v.site,f=fotosDe(k)[0],a=ambDe(k),n=TODAY-dnum(v.d);
  const src=f&&(f.id?`src="${f.src}"`:fsrc(f.src.replace('data/fotos/','data/fotos/mini/'),f.src));
  return `<button class="lastout" data-godiari>${f?`<img ${src} alt="" width="72" height="72" loading="lazy">`:''}<span class="lo-t"><b>${same.map(v=>qTxt(v.sp||'ceps',v.n)).join(' i ')}</b><span class="lo-s">${esc(x?x.name:'Sortida')}, ${n<=0?'avui':n===1?'ahir':n<21?`fa ${n} dies`:fmt(dnum(v.d),{year:'numeric'})}${a?` · amb ${esc(a)}`:''}</span></span>${ico('dre',20)}</button>`}
function renderLlocs(){
  const order={go:0,soon:1,wait:2},el=$('#s-llocs');
  const list=MINE().sort((a,b)=>order[a.state]-order[b.state]||perNota(a,b,TODAY)||((a.win&&b.win)?a.win.peak-b.win.peak:0));
  if(!list.length){el.innerHTML=`<div class="intro"><h2 class="lead">Cap lloc de ${SPECIES[SP].nom.toLowerCase()}</h2>
     <p class="sub">Al mapa, toca un número o qualsevol punt i desa'l com a lloc.</p></div><button class="btn" data-gomap>Obre el mapa</button>`;return}
  const L0=leadOf(list),ref=L0.site||list[0],sun=L0.site?sunTimes(L0.day===TODAY?TODAY+1:L0.day,L0.site.lat,L0.site.lng):null;posaDia.ref=ref;
  const wk=[TODAY];for(let d=TODAY+1;wk.length<3&&d<=TODAY+8;d++){const w=D(d).getUTCDay();if(w===6||w===0)wk.push(d)}
  const cap=`<div class="intro"><h2 class="lead">${L0.h}</h2><p class="sub">${L0.s}${sun?`. ${L0.day===TODAY?'Demà':cap1(wdl(L0.day))} el sol surt a les ${sun.sol}`:''}</p></div>`;
  const tria=`<div class="dies" role="group" aria-label="Dies">${wk.map(d=>{const b=millors(list,d)[0];return`<button data-dia="${d}" aria-pressed="false"><span>${diaLlarg(d)}</span>${b?nota(b[1]):'<b class="nota no">res</b>'}</button>`}).join('')}</div>`;
  const peu=`${ultima()}<button class="planbtn" data-goplan><span><b>Boscos nous per al cap de setmana</b><span>On aparcar i què pentinar</span></span>${ico('dre',20)}</button><div class="estat" id="estat" role="status"></div>`;
  const llista=`<div class="llocs">${list.map(filaLloc).join('')}</div>`;
  el.innerHTML=`<div class="va"><div class="va-1">${cap}
      ${tria}${plujaHtml()}<div class="dd" id="sbdia" aria-live="polite"></div></div>
     <div class="va-2"><h2 class="h2">${list.some(s=>s.state!=='wait')?'Els propers set dies':'Els vostres llocs'}</h2>${llista}
      ${list.some(s=>s.state!=='wait')?`<p class="foot"><span>Nota de 0 a 100</span><span><i class="k n-fluixa"></i>fluixa</span><span><i class="k n-normal"></i>normal</span><span><i class="k n-bona"></i>bona</span></p>`:''}${peu}</div></div>`;
  posaDia(diaSel<TODAY||!renderLlocs.fet?(L0.day||TODAY):diaSel);renderLlocs.fet=true;pintaPluja();if(!GWX)gridSites().then(()=>{if(screen==='llocs')pintaPluja()});
  pintaEstat()}

// D'on surt el que es veu: de quan és la pluja, si s'està mirant, i si és massa vella per refiar-se'n
function pintaEstat(){const e=document.getElementById('estat');if(!e)return;const v=DADES.vell,off=navigator.onLine===false,mal=v>NOSE;
  e.className='estat'+(mal?' mal':'');
  e.innerHTML=`${mal?ico('avis',18):ico('gota',18)}<span>${DADES.buscant?'Mirant la pluja…':esc(pluTxt())}${!DADES.buscant&&(off||DADES.error)?` · ${off?'sense connexió':'ara no la puc baixar'}`:''}${mal&&!DADES.buscant?' · les notes poden haver canviat':''}</span>${DADES.buscant||off?'':'<button class="linkbtn" data-refresca>Actualitza</button>'}`}

const AVIS_TEMA=PREFS.tema||'';

/* ---------- DIARI: les sortides, de la més nova a la més antiga, amb fotos i amb qui hi vau anar ----------
   Les fotos i "amb qui" són a data/diari.json i data/fotos/ (tancats amb la contrasenya).
   Des del mòbil es poden pujar amb una clau de GitHub que només es desa en aquell mòbil. */
const qTxt=(k,n)=>{const[u1,u2]=SPECIES[k].u;return n==null?'alguns '+u2:n===0?'cap '+u1:n===1?'1 '+u1:`${n} ${u2}`};
// una sortida per número (les d'aquest mòbil) o per id (també les pujades)
const getRec=v=>v==null?null:/^\d+$/.test(v)?RECS[+v]:(RECS.find(r=>r.id===v)||RUTES.find(r=>r.id===v)||null);
let dEdit=null,ghOpen=false,cuaMsg='';
/* Fotos: primer es desen al mòbil (IndexedDB) i surten de seguida, també sense cobertura. Només si hi ha la clau de GitHub
   s'apunten a la cua per pujar-les; la cua es torna a provar sola quan torna la connexió. Res s'esborra del mòbil fins que
   la foto ja surt al diari publicat. */
let FLOC=[],AMBL=store.get('amb',{}),CUA=store.get('cua',[]);
async function carregaFotos(){try{FLOC=(await DB.fotos())||[]}catch(e){FLOC=[]}
  for(const f of FLOC.slice())if(f.path&&((DIARI[f.key]||{}).fotos||[]).includes(f.path)){FLOC=FLOC.filter(x=>x!==f);DB.esborraFoto(f.id).catch(()=>{})}}
await carregaFotos();
const fotosDe=k=>((DIARI[k]||{}).fotos||[]).map(p=>({src:p})).concat(FLOC.filter(f=>f.key===k).map(f=>({src:f.url,id:f.id,loc:!f.path})));
const ambDe=k=>AMBL[k]!=null?AMBL[k]:(DIARI[k]||{}).amb||'';
const saveCua=()=>store.set('cua',CUA);
const alaCua=op=>{CUA.push(op);saveCua();buidaCua()};
/* GitHub: llegir i escriure fitxers del repositori de l'app */
const GH={repo:'arnausentiscort/boletus',tok:()=>store.get('ghtok',''),
  h(){return{Authorization:'Bearer '+this.tok(),Accept:'application/vnd.github+json'}},
  async url(p){return `https://api.github.com/repos/${this.repo}/contents/${await onEs(p)}`},   // aquí només es pugen coses tancades
  async get(p){const r=await fetch(`${await this.url(p)}?ref=main&t=${Date.now()}`,{headers:this.h(),cache:'no-store'});if(r.status===404)return null;if(!r.ok)throw new Error('GitHub '+r.status);return r.json()},
  async put(p,cos,sha){const r=await fetch(await this.url(p),{method:'PUT',headers:this.h(),body:JSON.stringify(Object.assign({message:'Dades',content:b64(await tancaB(cos,p)),branch:'main'},sha?{sha}:{}))});if(!r.ok)throw new Error('GitHub '+r.status);return r.json()},
  // canvia un JSON del repositori; si algú l'ha tocat alhora, es torna a llegir i es repeteix
  async edit(p,fn){for(let i=0;;i++){const g=await this.get(p),cur=g?JSON.parse(new TextDecoder().decode(await obreB(u8(g.content),p))):null;
    try{return await this.put(p,enc(JSON.stringify(fn(cur),null,1)+'\n'),g&&g.sha)}catch(e){if(i>=2)throw e}}}};
// foto a 1600 px en JPEG: pesa poc i perd les dades amagades (com el GPS)
async function shrink(f){const u=URL.createObjectURL(f);try{const im=await new Promise((ok,ko)=>{const i=new Image();i.onload=()=>ok(i);i.onerror=ko;i.src=u});
  const k=Math.min(1,1600/Math.max(im.naturalWidth,im.naturalHeight)),c=document.createElement('canvas');c.width=Math.round(im.naturalWidth*k);c.height=Math.round(im.naturalHeight*k);
  c.getContext('2d').drawImage(im,0,0,c.width,c.height);return c.toDataURL('image/jpeg',.82)}finally{URL.revokeObjectURL(u)}}
async function addPhotos(key,files){
  const[d,site]=key.split('|');let be=0;
  for(const f of files){try{const url=await shrink(f),x={id:Date.now().toString(36)+Math.random().toString(36).slice(2,6),key,url,t:Date.now(),path:null};
      try{await DB.foto(x);be++}catch(e){avis("La foto es veu, però aquest mòbil no l'ha pogut desar. No l'esborris de la galeria.",'mal')}
      FLOC.push(x);if(GH.tok())CUA.push({t:'foto',id:x.id,key})}
    catch(e){avis("Aquesta foto no s'ha pogut obrir.",'mal')}}
  saveCua();renderDiari();if(be)avis(be===1?'Foto desada al mòbil':`${be} fotos desades al mòbil`);demanaPersistencia();buidaCua()}
function saveAmb(key,txt){AMBL[key]=txt;store.set('amb',AMBL);dEdit=null;
  if(GH.tok()){CUA=CUA.filter(o=>!(o.t==='amb'&&o.key===key));alaCua({t:'amb',key,txt})}renderDiari()}
// Puja el que hi ha pendent, d'un en un. Si falla la connexió, es queda a la cua.
let cuaViva=false;
async function buidaCua(){
  if(cuaViva||!CUA.length||!GH.tok()||navigator.onLine===false)return;cuaViva=true;
  try{while(CUA.length){const o=CUA[0];
      if(o.t==='foto'){const f=FLOC.find(x=>x.id===o.id);
        if(f){const[d,site]=f.key.split('|');
          if(!f.pujada){const p=`data/fotos/${d}-${site}-${f.id}.jpg`;if(!await GH.get(p))await GH.put(p,u8(f.url.split(',')[1]));f.pujada=p;await DB.foto(f).catch(()=>{})}
          await GH.edit('data/diari.json',c=>{c=c||{};const e=c[f.key]=c[f.key]||{fotos:[],amb:''};e.fotos=e.fotos||[];if(!e.fotos.includes(f.pujada))e.fotos.push(f.pujada);return c});
          f.path=f.pujada;await DB.foto(f).catch(()=>{})}}
      else if(o.t==='amb')await GH.edit('data/diari.json',c=>{c=c||{};const e=c[o.key]=c[o.key]||{fotos:[],amb:''};e.amb=o.txt;return c});
      else if(o.t==='visita')await GH.edit('data/llocs.json',d=>{d.visits=d.visits||[];if(!d.visits.some(v=>vKey(v)===vKey(o.v)))d.visits.push(o.v);return d});
      CUA=CUA.filter(x=>x!==o);saveCua()}
    cuaMsg=''}
  catch(e){if(/40[13]/.test(e.message)){store.set('ghtok','');cuaMsg='La clau de GitHub ja no val. Posa-la un altre cop: no s\'ha perdut res.'}else cuaMsg='Es pujarà sol quan hi hagi connexió.'}
  cuaViva=false;if(screen==='diari'&&!dEdit)renderDiari()}
addEventListener('online',()=>buidaCua());
// Es demana al navegador que no esborri les dades de l'app si el mòbil va just de memòria
let persDem=false;function demanaPersistencia(){if(persDem||!navigator.storage||!navigator.storage.persist)return;persDem=true;navigator.storage.persist().catch(()=>{})}
/* Còpia de seguretat: un fitxer amb tot el que només és en aquest mòbil (mai la clau de GitHub) */
async function copiaFes(){
  const c={app:'boletus',v:1,fet:new Date().toISOString(),visits:propies,recs:RECS,extra:store.get('extra',[]),zones,amb:AMBL,qui:store.get('qui',''),fotos:FLOC};
  await comparteix(new File([JSON.stringify(c)],`boletus-copia-${dstr(TODAY)}.json`,{type:'application/json'}),'Còpia de Boletus');store.set('copia',TODAY);if(screen==='diari')renderDiari()}
async function copiaPosa(f){let c;try{c=JSON.parse(await f.text());if(c.app!=='boletus')throw 0}catch(e){avis('Aquest fitxer no és una còpia de Boletus.','mal');return}
  const uneix=(a,b,k)=>{const h=new Set(a.map(k));return a.concat((b||[]).filter(x=>x&&!h.has(k(x))))};
  propies=uneix(propies,c.visits,vKey).filter(v=>!DEL_REPO.has(vKey(v)));saveVisits();RECS=uneix(RECS,c.recs,r=>r.id);saveRec();
  const teExtra=store.get('extra',[]).length;store.set('extra',uneix(store.get('extra',[]),c.extra,x=>x.id));
  zones=Object.assign({},c.zones,zones);store.set('zones',zones);AMBL=Object.assign({},c.amb,AMBL);store.set('amb',AMBL);
  for(const x of uneix(FLOC,c.fotos,x=>x.id).slice(FLOC.length)){if(typeof x.url!=='string'||!x.url.startsWith('data:image/'))continue;FLOC.push(x);await DB.foto(x).catch(()=>{})}
  if(store.get('extra',[]).length!==teExtra){location.reload();return}renderDiari();avis('Còpia recuperada')}
async function comparteix(f,titol){
  if(navigator.canShare&&navigator.canShare({files:[f]})){try{await navigator.share({files:[f],title:titol});return}catch(e){if(e.name==='AbortError')return}}
  const a=document.createElement('a');a.href=URL.createObjectURL(f);a.download=f.name;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),4000)}
function ghCard(){return `<div class="card how" id="ghcard"><h3>Clau per pujar fotos</h3>
   <p class="small">Sense clau, les fotos es queden en aquest mòbil. Amb la clau, es pugen al diari de la família, tancades: <b>només les veu qui té la contrasenya</b>. La clau es queda només en aquest mòbil.</p>
   <ol style="margin:0;padding-left:20px;display:flex;flex-direction:column;gap:5px;font-size:14.5px">
     <li>Obre <a href="https://github.com/settings/personal-access-tokens/new" target="_blank" rel="noopener">aquesta pàgina de GitHub</a> (amb el teu compte).</li>
     <li>Nom: <b>boletus mòbil</b>. Caducitat: la que vulguis.</li>
     <li><b>Repository access</b> → <b>Only select repositories</b> → <b>boletus</b>.</li>
     <li><b>Permissions</b> → <b>Contents</b> → <b>Read and write</b>.</li>
     <li><b>Generate token</b>, copia-la i enganxa-la aquí.</li></ol>
   <form class="namef" id="ghf"><input id="ghi" type="password" autocomplete="off" placeholder="github_pat_…" aria-label="Clau de GitHub" required><button class="btn">Desa</button></form>
   <p class="small" id="ghm"></p></div>`}
// Portada de la sortida: ortofoto de l'ICGC (CC BY 4.0: es pot desar; la d'Esri, no) amb la ruta i els bolets dibuixats (es fa un cop i es desa)
const THB={},dot=(g,x,y,r,c)=>{g.beginPath();g.arc(x,y,r,0,7);g.fillStyle=c;g.fill();g.lineWidth=2.5;g.strokeStyle='#fff';g.stroke()};
async function satThumb(r,W,H){
  const k='thg-'+r.id+'-'+(r.track?r.track.length:0)+'-'+r.pts.length;if(THB[k])return THB[k];const sv=store.get(k,null);if(sv)return THB[k]=sv;
  const pts=(r.track||[]).map(p=>[p[0],p[1]]).concat(r.pts.filter(p=>p.lat!=null).map(p=>[p.lat,p.lng]),r.start?[[r.start.lat,r.start.lng]]:[]);if(!pts.length)return null;
  const dpr=2,CW=W*dpr,CH=H*dpr,px=(la,lo,z)=>{const n=256*2**z,q=Math.sin(la*Math.PI/180);return[(lo+180)/360*n,(.5-Math.log((1+q)/(1-q))/(4*Math.PI))*n]};
  // el zoom més gran on hi cap tot, deixant lloc a baix per a les xifres
  let z=18;for(;z>12;z--){const P=pts.map(p=>px(p[0],p[1],z)),xs=P.map(p=>p[0]),ys=P.map(p=>p[1]);if(Math.max(...xs)-Math.min(...xs)<=CW*.76&&Math.max(...ys)-Math.min(...ys)<=CH*.56)break}
  const P=pts.map(p=>px(p[0],p[1],z)),xs=P.map(p=>p[0]),ys=P.map(p=>p[1]),ox=(Math.min(...xs)+Math.max(...xs))/2-CW/2,oy=(Math.min(...ys)+Math.max(...ys))/2-CH*.43;
  const c=document.createElement('canvas');c.width=CW;c.height=CH;const g=c.getContext('2d'),jobs=[];
  // "?thb": una adreça diferent de la del mapa. Safari, si ja té la tessel·la del mapa desada sense permís CORS, la reutilitza i falla
  for(let ty=Math.floor(oy/256);ty<=Math.floor((oy+CH)/256);ty++)for(let tx=Math.floor(ox/256);tx<=Math.floor((ox+CW)/256);tx++)
    jobs.push(new Promise(res=>{const im=new Image();im.crossOrigin='anonymous';im.onload=()=>{g.drawImage(im,tx*256-ox,ty*256-oy);res(1)};im.onerror=()=>res(0);im.src=`https://geoserveis.icgc.cat/icc_mapesmultibase/noutm/wmts/orto/GRID3857/${z}/${tx}/${ty}.png?thb`}));
  const ok=await Promise.all(jobs);if(ok.filter(Boolean).length<ok.length*.6)return null;     // sense connexió: es queda el dibuix senzill
  g.fillStyle='rgba(6,12,4,.2)';g.fillRect(0,0,CW,CH);
  const L=(la,lo)=>{const q=px(la,lo,z);return[q[0]-ox,q[1]-oy]};g.lineJoin=g.lineCap='round';
  if(r.track){const segs=trkSegs(r.track),line=(col,w,sh)=>{g.shadowColor='rgba(0,0,0,.45)';g.shadowBlur=sh;g.strokeStyle=col;g.lineWidth=w;segs.forEach(sg=>{g.beginPath();sg.forEach((p,i)=>{const[x,y]=L(p[0],p[1]);i?g.lineTo(x,y):g.moveTo(x,y)});g.stroke()});g.shadowBlur=0};
    line('#fff',11,10);line('#2F7BFF',6,0)}
  // bolets: punts petits (els que s'enganxen se separen una mica) i un halo als racons bons; cap número. Escrit amb Gemini (21-11-2026)
  // ajuda per dibuixar punts amb vora i ombra, i colors amb transparència
  const dot=(x,y,rad,col,brd='#fff',bw=2)=>{g.shadowColor='rgba(0,0,0,.5)';g.shadowBlur=bw>3?8:5;g.beginPath();g.arc(x,y,rad,0,Math.PI*2);g.fillStyle=brd;g.fill();g.shadowBlur=0;g.beginPath();g.arc(x,y,rad-bw,0,Math.PI*2);g.fillStyle=col;g.fill()};
  const rgba=(c,a)=>{let h=c.replace('#','');if(h.length===3)h=h[0]+h[0]+h[1]+h[1]+h[2]+h[2];const n=parseInt(h,16);return isNaN(n)?c:`rgba(${n>>16&255},${n>>8&255},${n&255},${a})`};
  // un punt per bolet, en píxels, i grups de racons bons (<40 px)
  const bpts=[];(r.pts||[]).forEach(p=>{if(p.lat==null||p.lng==null)return;const[x,y]=L(p.lat,p.lng),n=p.n||1;for(let i=0;i<n;i++)bpts.push({x,y,sp:p.sp})});
  const hc=[];bpts.forEach(p=>{const c=hc.find(q=>Math.hypot(q.x-p.x,q.y-p.y)<40);if(c){const m=c.pts.length;c.x=(c.x*m+p.x)/(m+1);c.y=(c.y*m+p.y)/(m+1);c.pts.push(p)}else hc.push({x:p.x,y:p.y,pts:[p]})});
  // 1. halos translúcids als racons de 3 o més bolets
  hc.forEach(c=>{const m=c.pts.length;if(m<3)return;const ext=Math.max(...c.pts.map(p=>Math.hypot(p.x-c.x,p.y-c.y)));const hr=Math.min(70,Math.max(30,ext+24+m*1.8)),a=Math.min(.66,.38+m*.025);const cnt={};let sp=c.pts[0].sp,mx=0;c.pts.forEach(p=>{const k=p.sp||'';cnt[k]=(cnt[k]||0)+1;if(cnt[k]>mx){mx=cnt[k];sp=p.sp}});const col=bCol(sp),gr=g.createRadialGradient(c.x,c.y,0,c.x,c.y,hr);gr.addColorStop(0,rgba(col,a));gr.addColorStop(.55,rgba(col,a*.4));gr.addColorStop(1,rgba(col,0));g.fillStyle=gr;g.beginPath();g.arc(c.x,c.y,hr,0,Math.PI*2);g.fill()});
  // 2. inici i final de la ruta
  const s0=r.start||(r.track&&r.track.length?{lat:r.track[0][0],lng:r.track[0][1]}:null);if(s0){const[x,y]=L(s0.lat,s0.lng);dot(x,y,13,'#2E8B4B','#fff',4.5)}
  if(r.track&&r.track.length>2){const e0=r.track[r.track.length-1];if(e0&&e0[0]!=null){const[x,y]=L(e0[0],e0[1]),q=s0?L(s0.lat,s0.lng):null;if(!q||Math.hypot(x-q[0],y-q[1])>34)dot(x,y,8.5,'#fff','#1f2937',2.5)}}
  // 3. punts dels bolets al damunt, separant els que s'encavalquen en anell o espiral
  const oc=[];bpts.forEach(p=>{const c=oc.find(q=>Math.hypot(q.x-p.x,q.y-p.y)<12);if(c){const m=c.pts.length;c.x=(c.x*m+p.x)/(m+1);c.y=(c.y*m+p.y)/(m+1);c.pts.push(p)}else oc.push({x:p.x,y:p.y,pts:[p]})});
  oc.forEach(c=>{const k=c.pts.length;for(let i=k-1;i>=0;i--){let dx=0,dy=0;if(k>1){const rad=k<=5?Math.min(11,4+k*1.4):14*Math.sqrt(i/(k-1)),ang=k<=5?i*Math.PI*2/k-Math.PI/2:i*2.399963;dx=Math.cos(ang)*rad;dy=Math.sin(ang)*rad}dot(c.x+dx,c.y+dy,9,bCol(c.pts[i].sp),'#fff',2.4)}});
  const u=c.toDataURL('image/jpeg',.82);THB[k]=u;
  store.set(k,u);return u}
const ptsCnt=r=>{const c={};r.pts.forEach(p=>{const k=p.nom||p.sp;(c[k]=c[k]||{p,v:0}).v+=(p.n||1)});return Object.values(c).sort((a,b)=>b.v-a.v)};
function renderDiari(){
  const g={};visits.filter(v=>SHOW.includes(v.sp||'ceps')).forEach(v=>{const k=v.d+'|'+v.site;(g[k]=g[k]||{d:v.d,site:v.site,it:[],notes:[]}).it.push(v);if(v.nota)g[k].notes.push(v.nota)});
  // les sortides gravades (d'aquest mòbil i les pujades) s'ajunten amb la targeta del mateix dia; si no n'hi ha, en fan una de nova
  const recs=RECS.filter(r=>r.t1).slice();RUTES.forEach(r=>{if(!recs.some(x=>x.id===r.id))recs.push(r)});
  const dOf=r=>r.d||new Date(r.t0).toLocaleDateString('sv'),used=new Set();
  const near=r=>{const q=r.start||(r.track&&r.track.length?{lat:r.track[0][0],lng:r.track[0][1]}:null);if(!q)return null;let b=null,bd=3;SITES.forEach(x=>{const d=distKm(q.lat,q.lng,x.lat,x.lng);if(d<bd){bd=d;b=x}});return b};
  Object.values(g).forEach(o=>{const r=recs.find(r=>!used.has(r.id)&&dOf(r)===o.d&&(!r.site||r.site===o.site));if(r){o.r=r;used.add(r.id)}});
  recs.filter(r=>!used.has(r.id)).forEach(r=>{const x=near(r),d=dOf(r);g[d+'|'+r.id]={d,site:x?x.id:null,it:[],notes:[],r,key:d+'|'+r.id}});
  const L=Object.values(g).sort((a,b)=>b.d.localeCompare(a.d)||((b.r&&b.r.t0)||0)-((a.r&&a.r.t0)||0));
  const tot=k=>visits.filter(v=>(v.sp||'ceps')===k).reduce((a,v)=>a+(v.n||0),0)+L.filter(o=>o.key).reduce((a,o)=>a+o.r.pts.filter(p=>p.sp===k&&!p.nom).reduce((x,p)=>x+(p.n||1),0),0);
  RECS.forEach(r=>{if(r.track&&!r.dem&&!demTried.has(r.id)){demTried.add(r.id);setTimeout(()=>demFix(r),500)}});   // sense cobertura al bosc: es torna a provar
  const play='<svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true"><path d="M3 1.5v9l7.5-4.5z" fill="currentColor"/></svg>';
  $('#s-diari').innerHTML=`<div class="intro"><h2 class="lead">${L.length} ${L.length===1?'sortida':'sortides'}<span class="lead2">${SHOW.map(k=>qTxt(k,tot(k))).join(' i ')}</span></h2></div>
   ${recCard()}
   ${apuntaCard()}
   <div class="mems">${L.map(o=>{const s=SITES.find(x=>x.id===o.site),dd=D(dnum(o.d)),key=o.key||o.d+'|'+o.site,X={amb:ambDe(key)},F=fotosDe(key),r=o.r||null,local=r&&RECS.some(x=>x.id===r.id);
     const it=o.it.sort((a,b)=>(b.n||0)-(a.n||0)),st=r?recStatsTxt(r):'',ins=r?recInsight(r):'',zero=it.length?!it.some(v=>v.n):!(r&&r.pts.length);
     const cnt=it.length?it.map(v=>`<span>${v.n===0?'':spIcon(30,v.sp||'ceps')}${qTxt(v.sp||'ceps',v.n)}</span>`).join(''):r&&r.pts.length?ptsCnt(r).map(({p,v})=>`<span>${bIcon(p.sp,22)}${v} ${nomN(p,v)}</span>`).join(''):'<span>cap bolet</span>';
     const menu=r?`<details class="more"><summary aria-label="Més opcions">${ico('punts')}</summary><div class="menu">
         ${local?`<button data-recgpx="${r.id}">${r.track?'Canvia la ruta (GPX)':'Afegeix la ruta (GPX)'}</button>`:''}<button data-recsend="${r.id}">Envia el GPX</button>
         ${s?`<button data-open="${s.id}" data-from="diari">Fitxa de ${esc(s.name)}</button>`:''}${local?`<button class="del" data-recdel="${r.id}">Esborra la gravació</button>`:''}</div></details>`:'';
     return `<article class="mem${zero?' zero':''}">
       ${(()=>{const hasR=r&&(r.track||r.pts.some(p=>p.lat!=null));
         if(!hasR)return F.length?`<div class="ph n${Math.min(F.length,4)}">${F.slice(0,4).map((f,i)=>`<img ${fsrc(f.src)} alt="Foto ${i+1} de la sortida" role="button" tabindex="0" loading="lazy" data-zoom="${key}" data-i="${i}">${i===3&&F.length>4?`<span class="more">+${F.length-4}</span>`:''}`).join('')}</div>`:'';
         const T=r.track?trackStats(r.track):null,nb=r.pts.reduce((a,p)=>a+(p.n||1),0);
         const sts=T?[[kmTxt(T.km),'distància'],T.ms!=null?[durTxt(T.ms),'temps']:null,T.up!=null?[`+${T.up} m`,'pujada']:null].filter(Boolean):[[String(nb),nb===1?'bolet':'bolets']];
         return `<div class="media${F.length?' multi':''}"><button class="rthumb" data-rec3d="${r.id}" aria-label="Veure la sortida al mapa"><span class="rthumb-i" data-tid="${r.id}">${routeSvg(r,360,250,false)}</span>
           <span class="rov">${sts.map(([v,l])=>`<span><b>${v}</b>${l}</span>`).join('')}<i class="go">${play}</i></span></button>
           ${F.map((f,i)=>`<img class="mph" ${fsrc(f.src)} alt="Foto ${i+1} de la sortida" role="button" tabindex="0" loading="lazy" data-zoom="${key}" data-i="${i}">`).join('')}</div>`})()}
       <p class="cnt">${zero?'Cap bolet':cnt}</p><h3>${esc(s?s.name:'Sortida')}</h3><p class="qd">${dd.toLocaleDateString('ca-ES',{weekday:'long',day:'numeric',month:'long',year:'numeric',timeZone:'UTC'})}${r?' · '+hm(r.t0)+'–'+hm(r.t1):''}</p>
       ${ins?`<p class="rr-in">${esc(ins)}.</p>`:''}
       ${X.amb&&dEdit!==key?`<p class="amb">Amb ${esc(X.amb)}</p>`:''}
       ${o.notes.length?`<p class="nt">${o.notes.map(esc).join(' ')}</p>`:''}
       ${r&&r.imsg?`<p class="small" style="color:var(--soon)">${esc(r.imsg)}</p>`:''}
       ${dEdit===key?`<form class="namef" data-ambf="${key}"><input value="${esc(X.amb||'')}" maxlength="120" placeholder="Els noms, separats per comes" aria-label="Amb qui hi vau anar"><button class="btn">Desa</button></form>`:''}
       ${(n=>n?`<p class="small nomes">${ico('foto',18)}${n===1?'1 foto':n+' fotos'} només en aquest mòbil${GH.tok()?': es pujaran soles':''}</p>`:'')(F.filter(f=>f.loc).length)}
       <div class="memact"><button class="linkbtn" data-addph="${key}">${ico('foto',18)}Fotos</button>${dEdit===key?'':`<button class="linkbtn" data-ambed="${key}">${ico('gent',18)}Amb qui</button>`}<span class="spacer"></span>${r?menu:s?`<button class="linkbtn" data-open="${s.id}" data-from="diari">${esc(s.name)}</button>`:''}</div></article>`}).join('')||'<p class="sub">Encara no hi ha cap sortida.</p>'}</div>
   ${encertaHtml()}
   ${copiaCard()}
   ${ghOpen?ghCard():''}
   <input type="file" id="phin" accept="image/*" multiple hidden><input type="file" id="copin" accept=".json,application/json" hidden>`;
  $('#copin').onchange=e=>{const f=e.target.files[0];e.target.value='';if(f)copiaPosa(f)};
  $('#s-diari').querySelectorAll('[data-tid]').forEach(el=>{const r=getRec(el.dataset.tid);if(r)satThumb(r,360,250).then(u=>{if(u&&el.isConnected)el.innerHTML=`<img alt="" src="${u}">`})});
  const gf=$('#ghf');if(gf)gf.onsubmit=async ev=>{ev.preventDefault();const t=$('#ghi').value.trim();store.set('ghtok',t);$('#ghm').textContent='Comprovant…';
    try{await GH.get('data/llocs.json');ghOpen=false;FLOC.filter(f=>!f.path&&!CUA.some(o=>o.id===f.id)).forEach(f=>CUA.push({t:'foto',id:f.id,key:f.key}));propies.forEach(v=>{if(!CUA.some(o=>o.v&&vKey(o.v)===vKey(v)))CUA.push({t:'visita',v})});saveCua();renderDiari();buidaCua()}catch(e){store.set('ghtok','');$('#ghm').textContent='Aquesta clau no funciona. Mira que tingui Contents: Read and write al repositori boletus.'}};
  bindRecForm();
  $('#s-diari').querySelectorAll('[data-ambf]').forEach(f=>f.onsubmit=ev=>{ev.preventDefault();saveAmb(f.dataset.ambf,f.querySelector('input').value.trim())});
  const fi=$('#phin');fi.onchange=()=>{const k=fi.dataset.key;if(k&&fi.files.length)addPhotos(k,[...fi.files]);fi.value=''}}
// Apuntar una sortida sense haver gravat res: es tria el lloc i s'obre el formulari
function apuntaCard(){return `<details class="apunta"><summary>${ico('mes',20)}Apunta una sortida sense gravar-la</summary><p class="small">On heu anat? Els dies sense res també s'apunten: són els que més ajuden a afinar.</p>
   <div class="chips">${SITES.filter(s=>SHOW.some(k=>spOf(s).includes(k))).map(s=>`<button class="opt" data-apunta="${s.id}">${esc(s.name)}</button>`).join('')}</div></details>`}
function copiaCard(){const n=CUA.length,loc=propies.length+RECS.length+FLOC.filter(f=>!f.path).length;
  return `<section class="copia"><h2>Que no es perdi res</h2>
   <p>${loc?'El que has apuntat i les fotos noves són en aquest mòbil. Desa’n una còpia al Drive o a Fitxers de tant en tant.':'Aquí encara no hi ha res que només sigui en aquest mòbil.'}${n?` ${n===1?'Hi ha 1 cosa':`Hi ha ${n} coses`} per pujar al diari compartit.`:''}</p>
   ${cuaMsg?`<p class="small">${esc(cuaMsg)}</p>`:''}
   <div class="acts"><button class="btn ghost" data-copiafes>${ico('desa',20)}Desa una còpia</button><button class="btn ghost" data-copiaposa>${ico('baixa',20)}Recupera una còpia</button>${n&&GH.tok()?`<button class="btn ghost" data-cua>Puja-ho ara</button>`:''}</div>
   <button class="linkbtn" data-goclau>${GH.tok()?'Canvia la clau per pujar fotos':'Puja les fotos al diari compartit'}</button></section>`}
function lightbox(key,i){const F=fotosDe(key);if(!F.length)return;let n=i;const abans=document.activeElement;
  const el=document.createElement('div');el.className='lbox';el.setAttribute('role','dialog');el.setAttribute('aria-modal','true');el.setAttribute('aria-label','Fotos de la sortida');
  const tanca=()=>{removeEventListener('keydown',tecla);el.remove();document.body.classList.remove('no-scroll');abans&&abans.focus&&abans.focus()};
  const ves=q=>{const m=n+q;if(m>=0&&m<F.length){n=m;pinta()}};
  const tecla=e=>{if(e.key==='Escape')tanca();else if(e.key==='ArrowRight')ves(1);else if(e.key==='ArrowLeft')ves(-1);else if(e.key==='Tab'){const B=[...el.querySelectorAll('button')],k=B.indexOf(document.activeElement);e.preventDefault();B[(k+(e.shiftKey?-1:1)+B.length)%B.length].focus()}};
  const pinta=()=>{const f=F[n];el.innerHTML=`<img ${fsrc(f.src)} alt="Foto ${n+1} de ${F.length} de la sortida"><button class="lbx" data-lb="x" aria-label="Tanca">${ico('x')}</button>
    ${F.length>1?`<div class="lbn"><button data-lb="-1" aria-label="Anterior" ${n?'':'disabled'}>${ico('esq')}</button><span>${n+1} de ${F.length}</span><button data-lb="1" aria-label="Següent" ${n<F.length-1?'':'disabled'}>${ico('dre')}</button></div>`:''}
    ${f.loc?`<button class="lbd" data-lb="d">Esborra-la del mòbil</button>`:''}`;el.querySelector('.lbx').focus()};
  el.onclick=async ev=>{const b=ev.target.closest('[data-lb]');if(!b){if(ev.target===el)tanca();return}const q=b.dataset.lb;
    if(q==='x')tanca();else if(q==='d'){if(!b.dataset.sure){b.dataset.sure=1;b.textContent='Segur? No es podrà recuperar';return}const f=F[n];FLOC=FLOC.filter(x=>x.id!==f.id);CUA=CUA.filter(o=>o.id!==f.id);saveCua();await DB.esborraFoto(f.id).catch(()=>{});tanca();renderDiari()}else ves(+q)};
  let x0=null;el.addEventListener('touchstart',e=>{x0=e.touches[0].clientX},{passive:true});el.addEventListener('touchend',e=>{if(x0==null)return;const d=e.changedTouches[0].clientX-x0;x0=null;if(Math.abs(d)>50)ves(d<0?1:-1)});
  addEventListener('keydown',tecla);document.body.appendChild(el);document.body.classList.add('no-scroll');pinta()}

/* ---------- TORNA AL COTXE: fletxa, distància i quanta llum queda. Només fa servir el GPS: va sense cobertura ---------- */
let COTXE=store.get('cotxe',null),cW=null,cFix=null,cRumb=null,cBruix=false,cPrev=null,cMsg='';
const cotxePosa=f=>{COTXE={lat:f.lat,lng:f.lng,acc:f.acc,t:Date.now()};store.set('cotxe',COTXE)};
const graus=(a,b,c,d)=>{const t=Math.PI/180,y=Math.sin((d-b)*t)*Math.cos(c*t),x=Math.cos(a*t)*Math.sin(c*t)-Math.sin(a*t)*Math.cos(c*t)*Math.cos((d-b)*t);return(Math.atan2(y,x)/t+360)%360};
const PUNTS8=['al nord','al nord-est','a l’est','al sud-est','al sud','al sud-oest','a l’oest','al nord-oest'];
function bruixola(e){let h=null;if(e.webkitCompassHeading!=null&&e.webkitCompassHeading>=0)h=e.webkitCompassHeading;else if(e.absolute&&e.alpha!=null)h=(360-e.alpha)%360;
  if(h==null)return;const so=(screen_angle()+360)%360;cBruix=true;cRumb=(h+so)%360;if(!bruixola.p){bruixola.p=1;requestAnimationFrame(()=>{bruixola.p=0;cotxeLight()})}}
const screen_angle=()=>(window.screen&&window.screen.orientation&&window.screen.orientation.angle)||0;
async function cotxeObre(){cMsg='';show('cotxe');
  try{if(window.DeviceOrientationEvent&&DeviceOrientationEvent.requestPermission)await DeviceOrientationEvent.requestPermission()}catch(e){}
  addEventListener('deviceorientationabsolute',bruixola);addEventListener('deviceorientation',bruixola);
  if(cW==null&&navigator.geolocation)cW=navigator.geolocation.watchPosition(p=>{const c=p.coords;cFix={lat:c.latitude,lng:c.longitude,acc:Math.round(c.accuracy)};cMsg='';
      // sense brúixola: la direcció surt de caminar uns metres
      if(!cBruix){if(cPrev&&distKm(cPrev.lat,cPrev.lng,cFix.lat,cFix.lng)*1000>Math.max(8,cFix.acc*.7)){cRumb=graus(cPrev.lat,cPrev.lng,cFix.lat,cFix.lng);cPrev=cFix}else if(!cPrev)cPrev=cFix}
      cotxeLight()},err=>{cMsg=err.code===1?'No tinc permís per a la ubicació. Activa-la a Ajustos.':'Buscant el GPS…';cotxeLight()},{enableHighAccuracy:true,maximumAge:2000,timeout:20000})}
function cotxeTanca(){if(cW!=null){navigator.geolocation.clearWatch(cW);cW=null}removeEventListener('deviceorientationabsolute',bruixola);removeEventListener('deviceorientation',bruixola);cBruix=false;cRumb=null;cPrev=null}
function llumTxt(){const p=cFix||COTXE||SITES[0],q=sunTimes(TODAY,p.lat,p.lng),n=new Date(),m=n.getHours()*60+n.getMinutes(),r=Math.floor(q.ponMin-m);
  return r>0?{t:`Queden ${r<60?r+' min':Math.floor(r/60)+' h '+String(r%60).padStart(2,'0')} de sol`,s:`Es pon a les ${q.pon} i a les ${q.fosc} ja és fosc`,poc:r<60}:{t:'Ja s’ha post el sol',s:`Es fa fosc a les ${q.fosc}`,poc:true}}
function renderCotxe(){const el=$('#s-cotxe');
  el.innerHTML=`<button class="back" data-back>${ico('esq',20)}Tornar</button>
   ${COTXE?`<div class="cotxe"><div class="cx-disc" id="cxd"><svg viewBox="0 0 240 240" aria-hidden="true"><circle cx="120" cy="120" r="114" class="cx-r"/><g id="cxn"><path d="M120 14v14" class="cx-n"/><text x="120" y="48" text-anchor="middle">N</text></g><g id="cxf"><path d="M120 40L164 150 120 126 76 150z" class="cx-a"/></g></svg></div>
     <p class="cx-m" id="cxm" aria-live="off">–</p><p class="cx-t" id="cxt"></p><p class="cx-l" id="cxl"></p></div>
     ${REC&&REC.track&&REC.track.length>1?`<div class="cx-map" id="cxmap">${routeSvg(REC,340,150,true)}</div><p class="small">La línia és per on heu vingut. Si el camí recte no és bo, desfeu la ruta.</p>`:''}
     <p class="small">La fletxa va en línia recta: no sap si hi ha un barranc o una tanca. Apuntat ${COTXE.t>Date.now()-864e5?'a les '+hm(COTXE.t):'el '+new Date(COTXE.t).toLocaleDateString('ca-ES',{day:'numeric',month:'long'})}, amb un error de ±${COTXE.acc} m.</p>`
   :`<div class="buit"><h2 class="lead">On has deixat el cotxe?</h2><p class="sub">Toca el botó quan siguis al costat del cotxe. Després, una fletxa et dirà cap a on és i quanta llum queda. Va sense cobertura.</p></div>`}
   <button class="btn ${COTXE?'ghost':''}" data-cotxeaqui>${ico('cotxe')}${COTXE?'He aparcat en un altre lloc: és aquí':'El cotxe és aquí'}</button>`;cotxeLight()}
function cotxeLight(){if(screen!=='cotxe'||!COTXE)return;const q=id=>document.getElementById(id);if(!q('cxm'))return;const l=llumTxt();q('cxl').innerHTML=`<b>${l.t}</b><span>${l.s}</span>`;q('cxl').classList.toggle('poc',l.poc);
  if(!cFix){q('cxm').textContent='…';q('cxt').textContent=cMsg||'Buscant el GPS…';return}
  const m=distKm(cFix.lat,cFix.lng,COTXE.lat,COTXE.lng)*1000,g=graus(cFix.lat,cFix.lng,COTXE.lat,COTXE.lng),prop=m<Math.max(15,cFix.acc);
  q('cxm').textContent=prop?'Ja hi ets':m<1000?Math.round(m/5)*5+' m':km1(m/1000)+' km';
  q('cxd').classList.toggle('prop',prop);const r=cRumb||0,gir=(e,v)=>{const a=+(e.dataset.a||0),d=((v-a)%360+540)%360-180;e.dataset.a=a+d;e.style.transform=`rotate(${a+d}deg)`};gir(q('cxf'),g-r);gir(q('cxn'),-r);
  q('cxt').textContent=cMsg||(prop?`El GPS té un error de ±${cFix.acc} m`:cRumb==null?`És ${PUNTS8[Math.round(g/45)%8]}. Camina uns metres i la fletxa girarà.`:`És ${PUNTS8[Math.round(g/45)%8]} · GPS ±${cFix.acc} m`)}

/* Pantalla negra: el GPS només grava amb la pantalla encesa; en negre gairebé no gasta (pantalles OLED) i no s'hi toca res sense voler */
function negre(){if(document.getElementById('negre'))return;const el=document.createElement('div');el.id='negre';el.setAttribute('role','dialog');el.setAttribute('aria-label','Pantalla negra');
  const pinta=()=>{if(!REC){fi();return}el.innerHTML=`<div style="transform:translate(${Math.round(Math.random()*40-20)}px,${Math.round(Math.random()*120-60)}px)"><b>${clock(Date.now()-REC.t0).replace(/:\d\d$/,m=>REC&&Date.now()-REC.t0<36e5?m:'')}</b><span>${nTot(REC)} ${nTot(REC)===1?'bolet':'bolets'} · gravant</span><span class="tn">Toca dues vegades per tornar</span></div>`};
  const fi=()=>{clearInterval(t);el.remove();document.body.classList.remove('no-scroll')};let u=0;el.onclick=()=>{const n=performance.now();if(n-u<500)fi();u=n};
  el.tabIndex=0;el.onkeydown=e=>{if(e.key==='Escape'||e.key==='Enter')fi()};
  document.body.appendChild(el);document.body.classList.add('no-scroll');pinta();el.focus();const t=setInterval(pinta,20000)}

/* ---------- ENCERTA? Cada sortida del diari contra el que en diu la regla. No canvia la regla: diu quant de fiar és ---------- */
const AJUST=new Set(PREFS.ajust||[]);   // amb aquestes tandes es va fer la regla (o el mínim de 35): encertar-les no prova res
function ambSp(k,fn){const a=SP,b=RULE;SP=k;RULE=Object.assign({},SPECIES[k].rule0);try{return fn()}finally{SP=a;RULE=b}}
function encerts(){const out=[];
  SHOW.forEach(k=>ambSp(k,()=>{const vs=visits.filter(v=>(v.sp||'ceps')===k&&v.n!=null);
    vs.forEach(v=>{const s=SITES.find(x=>x.id===v.site),d=dnum(v.d);if(!s||d<histStart||d>TODAY)return;if(rainOn(s,d)==null||d>DADES.dia)return;
      const x={id:s.id,lat:s.lat,lng:s.lng,zone:s.zone,ser:s.ser};evalAt(x);const nota=dayV(x,d),si=nota!=null,n=v.n;
      out.push({v,s,k,nota,ok:si===(n>0),ajust:AJUST.has(v.d+'|'+v.site+'|'+k)})})}));
  return out.sort((a,b)=>b.v.d.localeCompare(a.v.d))}
function encertaHtml(){const E=encerts();if(!E.length)return'';const N=E.filter(e=>!e.ajust),ok=N.filter(e=>e.ok).length;
  return `<section class="enc"><h2>L'app, encerta?</h2>
   <p class="enc-r">${N.length?`De <b>${N.length}</b> ${N.length===1?'resultat que no coneixia':'resultats que no coneixia'}, n'ha encertat <b>${ok}</b>.`:'Encara no hi ha cap sortida per comprovar-ho.'} ${N.length<25?'Són massa pocs per refiar-se’n: en calen uns 25, i els dies sense res valen tant com els bons.':''}</p>
   <ul class="enc-l">${E.map(e=>`<li><span class="enc-d">${D(dnum(e.v.d)).toLocaleDateString('ca-ES',{day:'2-digit',month:'2-digit',year:'2-digit',timeZone:'UTC'})}</span><span class="enc-s"><b>${esc(e.s.name)}</b><span>${qTxt(e.k,e.v.n)} · ${e.nota!=null?`l'app hi posa ${e.nota}`:'l’app diu que no'}</span></span><span class="enc-v ${e.ajust?'aj':e.ok?'si':'no'}">${e.ajust?'es va fer amb aquesta':e.ok?ico('ok',18)+'encert':ico('x',18)+'error'}</span></li>`).join('')}</ul></section>`}

/* ---------- PLA DEL CAP DE SETMANA: on anar, on aparcar i què pentinar ----------
   El mateix que tools/recomana.py, però al mòbil: es busca el lloc, s'agafen els millors boscos de terreny en el radi,
   se'n baixa la pluja, s'hi passa la regla (amb el retard de muntanya) i, per als 3 millors, on aparcar (OpenStreetMap). */
const wkend=()=>{const w=D(TODAY).getUTCDay();if(w===6)return[TODAY,TODAY+1];if(w===0)return[TODAY];const s=TODAY+(6-w);return[s,s+1]};
let PLAN=Object.assign({q:'Reus',km:40},store.get('pla',{}),{days:wkend(),res:null,msg:'',pt:null,busy:false});
const rumbTxt=(a,b,c,d)=>['nord','nord-est','est','sud-est','sud','sud-oest','oest','nord-oest'][Math.round(((Math.atan2(Math.sin((d-b)*Math.PI/180)*Math.cos(c*Math.PI/180),Math.cos(a*Math.PI/180)*Math.sin(c*Math.PI/180)-Math.sin(a*Math.PI/180)*Math.cos(c*Math.PI/180)*Math.cos((d-b)*Math.PI/180))*180/Math.PI)+360)%360/45)%8];
const REGULADES=[[41.85,42.22,1.20,1.80,'Solsonès: cal el permís de recol·lecció de bolets.'],[41.33,41.40,.99,1.10,"Bosc de Poblet (paratge natural): mira'n les normes abans de collir."]];
async function planGeo(q){
  const g=await j('https://geocoding-api.open-meteo.com/v1/search?'+new URLSearchParams({name:q,count:10,language:'ca',countryCode:'ES'}));
  const r=(g.results||[]).filter(x=>/Catalu|Catalonia/.test(x.admin1||''));const p=(r.length?r:g.results||[])[0];
  if(!p)throw new Error(`No trobo «${q}».`);return{lat:p.latitude,lng:p.longitude,name:p.name}}
const OVERPASS=['https://overpass-api.de/api/interpreter','https://overpass.private.coffee/api/interpreter','https://overpass.kumi.systems/api/interpreter'];
// El centre d'una taca de bosc pot caure en un poble o un camp: es porta al punt de bosc de veritat més proper
// (dins del bosc, no a la vora), amb la màscara de 38 m de l'ICGC
async function snapForest(la,lo){await rajoles();const n=4096,fx=(lo+180)/360*n,fy=(1-Math.asinh(Math.tan(la*Math.PI/180))/Math.PI)/2*n,x=Math.floor(fx),y=Math.floor(fy);
  const d=await new Promise(res=>{const im=new Image();im.onload=()=>{const c=document.createElement('canvas');c.width=c.height=256;const g=c.getContext('2d',{willReadFrequently:true});g.drawImage(im,0,0);res(g.getImageData(0,0,256,256).data)};
    im.onerror=()=>res(null);posaRaj(im,'mask_'+(SP==='ceps'?'ceps':'rov'),12,x,y)});
  if(!d)return null;const px=(fx-x)*256,py=(fy-y)*256,A=(i,j)=>i<0||j<0||i>255||j>255?0:d[(j*256+i)*4+3];let best=null;
  for(let j=0;j<256;j++)for(let i=0;i<256;i++){if(A(i,j)<200)continue;const dd=(i+.5-px)**2+(j+.5-py)**2;if(best&&dd>=best[0])continue;
    let k=0;for(let b=-2;b<=2;b++)for(let a=-2;a<=2;a++)if(A(i+a,j+b)>=200)k++;if(k>=22)best=[dd,i,j]}
  if(!best||best[0]>40*40)return null;
  return{lng:(x+(best[1]+.5)/256)/n*360-180,lat:Math.atan(Math.sinh(Math.PI*(1-2*(y+(best[2]+.5)/256)/n)))*180/Math.PI}}
async function planPark(la,lo){
  const q=`[out:json][timeout:40];(nwr["amenity"="parking"](around:2000,${la},${lo});way["highway"~"^(tertiary|unclassified|residential|service|track)$"]["access"!~"^(private|no)$"]["motor_vehicle"!~"^(private|no)$"](around:1500,${la},${lo}););out center tags geom;`;
  let d=null;for(const u of OVERPASS){try{d=await tfetch(u,{method:'POST',body:new URLSearchParams({data:q})},12000).then(r=>{if(!r.ok)throw 0;return r.json()});break}catch(e){}}
  if(!d||d.remark&&!(d.elements||[]).length)return{error:true};
  let best=null;(d.elements||[]).forEach(e=>{const t=e.tags||{};let c;
    if(t.amenity==='parking'){if(['private','no','customers'].includes(t.access))return;const p=e.center||{lat:e.lat,lon:e.lon};if(p.lat==null)return;
      const k=distKm(la,lo,p.lat,p.lon);c=[k-.6,p.lat,p.lon,'aparcament'+(t.name?` «${t.name}»`:''),k]}
    else{const hw=t.highway;if(hw==='track'&&!['grade1','grade2',undefined].includes(t.tracktype))return;const pts=e.geometry||[];if(!pts.length)return;
      const p=pts.reduce((a,b)=>distKm(la,lo,a.lat,a.lon)<distKm(la,lo,b.lat,b.lon)?a:b),k=distKm(la,lo,p.lat,p.lon),nm=t.name||t.ref||'';
      c=[k+(hw==='track'?.35:0),p.lat,p.lon,(hw==='track'?'pista':hw==='service'?'camí asfaltat':'carretera')+(nm?' '+nm:''),k]}
    if(!best||c[0]<best[0])best=c});
  return best&&{lat:best[1],lng:best[2],que:best[3],km:best[4]}}
async function planNom(la,lo){try{const a=(await tfetch(`https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${la}&lon=${lo}&zoom=14&accept-language=ca`,{},8000).then(r=>r.json())).address||{};
  return a.village||a.town||a.hamlet||a.municipality||a.city||''}catch(e){return''}}
async function planRun(){
  if(PLAN.busy)return;PLAN.busy=true;PLAN.res=null;PLAN.msg='Buscant el lloc…';renderPlan();
  try{
    const P=PLAN.pt||await planGeo(PLAN.q);PLAN.from=P;store.set('pla',{q:PLAN.q,km:PLAN.km});
    PLAN.msg='Mirant els boscos i la pluja…';renderPlan();
    const R=await region(),sc=(SCORE[SP]||SCORE.pinar);
    const Z=R.zones.filter(z=>z.ha>=15&&distKm(P.lat,P.lng,z.lat,z.lng)<=PLAN.km).map(z=>Object.assign({_t:sc(z,0),_km:distKm(P.lat,P.lng,z.lat,z.lng)},z)).sort((a,b)=>b._t-a._t);
    const cand=[];for(const z of Z){if(cand.every(c=>distKm(z.lat,z.lng,c.lat,c.lng)>3))cand.push(z);if(cand.length===30)break}
    if(!cand.length)throw new Error(`No hi ha boscos de ${SPECIES[SP].nom.toLowerCase()} a ${PLAN.km} km.`);
    const fd=Math.min(16,Math.max(...PLAN.days)-TODAY+2);
    const W=await j(`https://api.open-meteo.com/v1/forecast?latitude=${cand.map(z=>z.lat.toFixed(4)).join(',')}&longitude=${cand.map(z=>z.lng.toFixed(4)).join(',')}&daily=precipitation_sum,temperature_2m_mean,temperature_2m_min&past_days=50&forecast_days=${fd}&timezone=Europe%2FMadrid`).then(x=>Array.isArray(x)?x:[x]);
    cand.forEach((z,i)=>{const Dd=W[i].daily,st=dnum(Dd.time[0]);
      const s={id:'pl'+i,lat:z.lat,lng:z.lng,alt:z.alt,zone:{st:{obaga:z.ob}},ser:{start:st,r:Dd.precipitation_sum,t:Dd.temperature_2m_mean,n:Dd.temperature_2m_min,end:st+Dd.time.length-1}};
      evalAt(s);const hit=s.wins.filter(w=>PLAN.days.some(d=>d>=w.a&&d<=w.b));
      z._w=hit.sort((a,b)=>b.f.v-a.f.v)[0]||null;z._dies=z._w?PLAN.days.filter(d=>d>=z._w.a&&d<=z._w.b):[];z._dl=0;
      let r15=0;for(let d=TODAY-14;d<=TODAY;d++)r15+=rainOn(s,d)||0;z._r15=r15;
      z._n=(z._w?z._w.f.v:-1)+4*z._t-z._km/10});
    const top=cand.sort((a,b)=>b._n-a._n).slice(0,3);
    PLAN.msg='Buscant on aparcar…';renderPlan();
    await Promise.all(top.map(async z=>{const sn=await snapForest(z.lat,z.lng);if(sn){z.lat=sn.lat;z.lng=sn.lng}z._p=await planPark(z.lat,z.lng)}));
    for(const z of top){z._nom=await planNom(z.lat,z.lng);z._reg=REGULADES.filter(([s,n,w,e])=>z.lat>=s&&z.lat<=n&&z.lng>=w&&z.lng<=e).map(x=>x[4])}
    PLAN.res=top;PLAN.sp=SP;PLAN.msg=''}
  catch(e){PLAN.msg=e.message&&/No /.test(e.message)?e.message:"No s'ha pogut fer el pla. Cal connexió."}
  PLAN.busy=false;renderPlan()}
function renderPlan(){
  const el=$('#s-plan');if(!el)return;const N=SPECIES[SP].nom.toLowerCase();
  const days=[...Array(7)].map((_,i)=>TODAY+i);
  const res=PLAN.res&&PLAN.sp===SP?PLAN.res:null;
  el.innerHTML=`<button class="back" data-back>${ico('esq',20)}${lastTab==='mapa'?'Mapa':'Llocs'}</button>
   <div class="intro"><h2 class="lead">On anem a buscar ${N}?</h2><p class="sub">Boscos nous a prop d'on diguis, amb la pluja d'aquests dies i on deixar el cotxe.</p></div>
   <form class="namef" id="plf"><input id="plq" value="${esc(PLAN.pt?'On soc ara':PLAN.q)}" placeholder="Reus, Bossòst, Santa Bàrbara…" aria-label="A prop d'on"><button class="btn" ${PLAN.busy?'disabled':''}>Busca</button></form>
   <div class="chips">${days.map(d=>`<button type="button" class="opt" data-pld="${d}" aria-pressed="${PLAN.days.includes(d)}">${d===TODAY?'avui':d===TODAY+1?'demà':wdn(d)+' '+D(d).getUTCDate()}</button>`).join('')}</div>
   <div class="chips">${[20,40,60].map(k=>`<button type="button" class="opt" data-plkm="${k}" aria-pressed="${PLAN.km===k}">${k} km</button>`).join('')}<span class="spacer"></span><button type="button" class="linkbtn" data-plgeo>On soc</button></div>
   ${PLAN.msg?`<p class="sub" ${PLAN.busy?'style="animation:pulse 1.2s infinite"':''}>${esc(PLAN.msg)}</p>`:''}
   ${res?(res.some(z=>z._w)?'':`<p class="sub">Cap bosc té tanda aquests dies. Els millors de terreny, per si de cas:</p>`)+res.map((z,i)=>{const w=z._w,err=z._p&&z._p.error,p=err?null:z._p;
     return `<article class="mem plan">
       <div class="row"><span class="qd">A ${z._km.toFixed(0)} km, cap al ${rumbTxt(PLAN.from.lat,PLAN.from.lng,z.lat,z.lng)}</span><span class="spacer"></span>${w?`<b class="nota n-${w.f.nom}">${w.f.v}</b>`:''}</div>
       <h3>${esc(z._nom||'Bosc')}</h3>
       <p class="nt">${z.ha} ha de ${esc(z.arbre)} · ${z.alt} m · ${Math.round(z.ob*100)}% cara nord · pendent ${z.pend!=null?z.pend+'°':'?'}${(z.emp||0)>=.15?' · costerut':''}</p>
       <p>${w?`Tanda ${w.f.nom} del ${fmt(w.a)} al ${fmt(w.b).replace(/\.$/,'')}${z._dl?` <span class="muted">(+${z._dl} dies per l'altura)</span>`:''}. Hi cau${z._dies.length>1?'en':''} ${z._dies.map(d=>wdl(d)).join(' i ')}.${w.prov?' <span class="muted">La temperatura encara ho pot canviar.</span>':''}`:`Sense tanda aquests dies · ${Math.round(z._r15)} l en 15 dies.`}</p>
       ${p?`<p><b>Aparca:</b> ${esc(p.que)}. <b>Pentina:</b> cap al ${rumbTxt(p.lat,p.lng,z.lat,z.lng)}, ${Math.max(50,Math.round(p.km*1000/10)*10)} m.</p>`:`<p class="muted">${err?"Ara no puc mirar on s'aparca. Torna-ho a provar d'aquí una estona.":'No he trobat on aparcar a OpenStreetMap.'}</p>`}
       ${z._reg.map(t=>`<p class="small" style="color:var(--soon);font-weight:700">${ico('avis',18)} ${esc(t)}</p>`).join('')}
       <div class="acts">${p?`<a class="btn ghost" href="${gmDir(p.lat,p.lng)}" target="_blank" rel="noopener">Aparca aquí</a>`:''}<a class="btn ghost" href="${gmPt(z.lat,z.lng)}" target="_blank" rel="noopener">El bosc</a><button class="btn ghost" data-plmap="${i}">Al mapa</button></div></article>`}).join('')
       +'<p class="foot">Calculat amb la pluja i el terreny: són boscos per provar, no llocs segurs. Mira a Google Maps que la pista no tingui barrera.</p>':''}`;
  $('#plf').onsubmit=ev=>{ev.preventDefault();const v=$('#plq').value.trim();if(v&&v!=='On soc ara'){PLAN.q=v;PLAN.pt=null}if(!PLAN.days.length)PLAN.days=wkend();planRun()}}
function planMap(i){const z=PLAN.res[i],p=z._p&&!z._p.error?z._p:null;L1.moved=true;show('mapa');
  setTimeout(()=>{map.invalidateSize();if(L1.plan)map.removeLayer(L1.plan);L1.plan=L.layerGroup().addTo(map);
    L.circle([z.lat,z.lng],{radius:Math.sqrt(z.ha*1e4/Math.PI),color:'#fff',weight:2.5,dashArray:'6 6',fill:false,interactive:false}).addTo(L1.plan);
    if(p){L.marker([p.lat,p.lng],{icon:L.divIcon({className:'',html:'<div class="parkp">P</div>',iconSize:[26,26],iconAnchor:[13,13]}),interactive:false}).addTo(L1.plan);
      L.polyline([[p.lat,p.lng],[z.lat,z.lng]],{color:'#fff',weight:2,opacity:.8,interactive:false}).addTo(L1.plan)}
    map.fitBounds(L.latLngBounds([[z.lat,z.lng]].concat(p?[[p.lat,p.lng]]:[])).pad(.6),{maxZoom:15})},80)}

/* ---------- SORTIDA EN MARXA: d'on surts i on trobes cada bolet (de qualsevol mena) ----------
   Pantalla "En ruta": temps, quants n'heu trobat, a quina distància sou de l'inici i una graella de bolets.
   Un toc = un bolet apuntat amb la ubicació tan exacta com doni el GPS i l'hora. La ruta es grava amb Strava;
   després s'ajunta tot per l'hora. Es desa només en aquest mòbil i s'envia en GPX. Cada mòbil posa el seu nom. */
// Bolets del bosc: nom i colors del barret (c1, c2) i del peu (s1, s2) per dibuixar-los
const BOLETS=[
  ['ceps','Cep'],['rov','Rovelló'],['oureig','Ou de reig',{c1:'#F57A3C',c2:'#D2401C',s1:'#F2D56B',s2:'#FFF0A8',g:'#F5C94A'}],
  ['rossinyol','Rossinyol',{c1:'#F6C445',c2:'#D99A16',s1:'#F2C552',s2:'#FBE08A',g:'#E7AE2C'}],
  ['camagroc','Camagroc',{c1:'#A88654',c2:'#6E5230',s1:'#E9C451',s2:'#F7DD80',g:'#C9A35A'}],
  ['fredolic','Fredolic',{c1:'#A7ACB3',c2:'#6C727A',s1:'#D9D8D0',s2:'#F2F1EA',g:'#C9C8BF'}],
  ['llenega','Llenega',{c1:'#5B5E66',c2:'#26272C',s1:'#D9D4C8',s2:'#F1EDE2',g:'#8E8A80',hl:.45}],
  ['murgola','Múrgola',{c1:'#8E6A45',c2:'#4E3520',s1:'#E8DCC4',s2:'#F7F0E0',g:'#B8946A',x:'<g fill="none" stroke="#3A2414" stroke-width="1" opacity=".6"><path d="M12 20c4-3 8 2 12-1s8 2 12-1"/><path d="M10 26c5-3 9 2 14-1s9 2 14-1"/></g>'}],
  ['altre','Un altre…',{c1:'#B9C0B0',c2:'#7E857A',s1:'#DADCD4',s2:'#F2F3EE',g:'#C7CBC0'}]];
const BOL=Object.fromEntries(BOLETS.map(([k,n,c])=>[k,{n,c}]));
const OLDN={pinetell:'Pinetell',camasec:'Cama-sec',trompeta:'Trompeta dels morts',llora:'Llora',apagallums:'Apagallums',pebras:'Pebràs',girgola:'Gírgola'};  // ja no surten a la graella
const BCOL={ceps:'#8A5530',rov:'#E2701F'};const bCol=k=>BCOL[k]||(BOL[k]&&BOL[k].c?BOL[k].c.c2:'#7E857A');
// Dibuixos de la pantalla En ruta: cada bolet amb la seva forma (viewBox 0 0 48 48). i = prefix únic dels degradats
const SH='<ellipse cx="24" cy="46.2" rx="12" ry="1.7" fill="#000" opacity=".2"/>';
const lg=(i,a,b,c,v)=>`<linearGradient id="${i}" x1="0" y1="0" x2="${v?0:1}" y2="${v?1:0}"><stop offset="0" stop-color="${a}"/>${c?`<stop offset=".5" stop-color="${b}"/><stop offset="1" stop-color="${c}"/>`:`<stop offset="1" stop-color="${b}"/>`}</linearGradient>`;
const rg=(i,a,b,cx,cy)=>`<radialGradient id="${i}" cx="${cx||.38}" cy="${cy||.3}" r=".8"><stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></radialGradient>`;
const ICONS={
  // Cep: barret de pa torrat, porus crema i peu panxut amb la xarxa
  ceps:i=>`<defs>${rg(i+'c','#A86C3C','#4E2B15')}${lg(i+'s','#DCCBA6','#FBF6EA','#CDB58C')}</defs>${SH}
    <path d="M17 28.5C11.5 33.5 11.8 42 15.8 45.3C19.5 47.6 28.5 47.6 32.2 45.3C36.2 42 36.5 33.5 31 28.5Z" fill="url(#${i}s)"/>
    <g fill="none" stroke="#C9B183" stroke-width=".7" opacity=".9"><path d="M17.5 33l2.6 1.8 2.6-1.8 2.6 1.8 2.6-1.8 2.6 1.8"/><path d="M16.6 36.6l2.8 1.8 2.8-1.8 2.8 1.8 2.8-1.8 2.8 1.8"/></g>
    <path d="M4.5 28.2C4.5 16.5 13.3 9.5 24 9.5S43.5 16.5 43.5 28.2c0 2.3-1.7 3.6-4 3.6h-31c-2.3 0-4-1.3-4-3.6z" fill="url(#${i}c)"/>
    <path d="M6.6 30.2h34.8c-.8 1.2-1.7 1.6-3 1.6H9.6c-1.3 0-2.2-.4-3-1.6z" fill="#E6D9A8"/>
    <path d="M9 20c2.5-5.5 8-8.3 13-8.6" fill="none" stroke="#fff" stroke-opacity=".28" stroke-width="2.4" stroke-linecap="round"/>`,
  // Ou de reig: barret taronja amb el marge estriat, làmines i peu grocs, anell i la volva blanca
  oureig:i=>`<defs>${rg(i+'c','#FF9A4A','#C9310F')}${lg(i+'s','#EBC23C','#FFE781','#E2B52E')}</defs>${SH}
    <path d="M16 41.2c0 6 16 6 16 0-2 1.9-4.8 2.4-8 2.4s-6-.5-8-2.4z" fill="#F4F1EA" stroke="#D9D3C6" stroke-width=".6"/>
    <path d="M20.2 28.6c-.6 5.2-1 9.6-.6 13.4 2.6 1.1 6.2 1.1 8.8 0 .4-3.8 0-8.2-.6-13.4z" fill="url(#${i}s)"/>
    <path d="M18 32.6c3.6 1.6 8.4 1.6 12 0l-.5 2c-3.4 1.3-7.6 1.3-11 0z" fill="#FBE27A" stroke="#D9AE2A" stroke-width=".5"/>
    <path d="M6.5 25.5C6.5 15.2 14.5 8.8 24 8.8s17.5 6.4 17.5 16.7z" fill="url(#${i}c)"/>
    <path d="M6.5 25.5h35c-1 2.4-3.2 3.3-5.6 3.3H12.1c-2.4 0-4.6-.9-5.6-3.3z" fill="#F6CF4C"/>
    <g stroke="#A82A0C" stroke-width=".7" opacity=".55"><path d="M9 23.5l.6 1.8M12 23.7l.4 1.8M15.2 23.9l.3 1.6M32.5 23.9l-.3 1.6M35.8 23.7l-.4 1.8M38.9 23.5l-.6 1.8"/></g>
    <path d="M10.5 18.5c2-5 7-7.6 11.5-7.8" fill="none" stroke="#fff" stroke-opacity=".35" stroke-width="2.4" stroke-linecap="round"/>`,
  // Rossinyol: en forma d'embut, groc d'ou, marge ondulat i plecs que baixen pel peu
  rossinyol:i=>`<defs>${lg(i+'b','#FFD866','#E39A16',0,1)}${rg(i+'t','#F2B227','#FFDB6E',.5,.5)}</defs>${SH}
    <path d="M5.5 15.5c3.6-2.6 9.5-1.6 18.5-2s14.8-1.4 18.5 2c-1.2 4.4-8.6 8.4-13.4 12.6-1.4 4.2-1.2 10.4-.2 16.2-2.6 1.6-7.2 1.6-9.8 0 1-5.8 1.2-12-.2-16.2C14 23.9 6.7 19.9 5.5 15.5z" fill="url(#${i}b)"/>
    <g fill="none" stroke="#C97F0C" stroke-width=".8" opacity=".75" stroke-linecap="round"><path d="M11 19.5c3.5 2.3 7 4.5 9.4 8.4M16.5 20.8c2.2 2 3.8 4.2 5 7.5M24 21.3v7.4M31.5 20.8c-2.2 2-3.8 4.2-5 7.5M37 19.5c-3.5 2.3-7 4.5-9.4 8.4"/></g>
    <path d="M5.5 15.5c2.4-2.5 5.3-1.2 8-2.6 2.6 1.2 5.2-.6 7.8.6 2.6-1.4 5.2.6 7.8-.6 2.8 1.2 5.6-.4 8 .8 2.2-.6 3.6.4 5.4 1.8-3.8 2.6-10.4 3.4-18.5 3.4S9.2 18.1 5.5 15.5z" fill="url(#${i}t)"/>
    <ellipse cx="24" cy="16" rx="7" ry="1.5" fill="#D98E10" opacity=".45"/>`,
  // Camagroc: barret petit i enfonsat, marró, i peu llarg i prim de color taronja
  camagroc:i=>`<defs>${lg(i+'c','#977550','#5A4128',0,1)}${lg(i+'s','#F7C24A','#FFD978','#E4932A')}</defs>${SH}
    <path d="M21.6 22.5c-.8 7.2-2.4 14.6-1 22.4 1.8 1.2 5.2 1.2 7 0 1-7.6-.2-15.2-.9-22.4z" fill="url(#${i}s)"/>
    <path d="M23 27c-.4 5-1.2 10-.6 16" fill="none" stroke="#C97A1A" stroke-width=".8" opacity=".6"/>
    <path d="M8.5 13.5c2.6-2.6 6-1 9.2-2.2 2 .8 4.3-.3 6.3.3 2-.6 4.3.5 6.3-.3 3.2 1.2 6.6-.4 9.2 2.2-2.6 4.6-8.6 7.4-12 9.6h-7c-3.4-2.2-9.4-5-12-9.6z" fill="url(#${i}c)"/>
    <path d="M8.5 13.5c4.6-2.8 26.4-2.8 31 0-4.4 2.2-26.6 2.2-31 0z" fill="#A98A60"/>
    <ellipse cx="24" cy="13.6" rx="3.6" ry="1.1" fill="#3B2A18"/>
    <g fill="none" stroke="#E7B24E" stroke-width=".6" opacity=".7"><path d="M14 17c3 2.4 5.4 4 7.5 5.6M34 17c-3 2.4-5.4 4-7.5 5.6M24 16.5v6"/></g>`,
  // Fredolic: barret gris de feltre amb mugró, fibres fosques, làmines blanques i peu blanc i prim
  fredolic:i=>`<defs>${rg(i+'c','#A9AEB5','#555B63',.5,.25)}${lg(i+'s','#E4E2DA','#FAF9F4','#DAD7CC')}</defs>${SH}
    <path d="M20.9 31.5c-.7 5-.7 9.4 0 13.6 1.8 1.1 4.4 1.1 6.2 0 .7-4.2.7-8.6 0-13.6z" fill="url(#${i}s)"/>
    <path d="M7 28.6c5 1.6 11 2.1 17 2.1s12-.5 17-2.1c-3 3-9.6 4.2-17 4.2S10 31.6 7 28.6z" fill="#EEECE5"/>
    <g stroke="#CFCCC2" stroke-width=".5"><path d="M11 30.3l3 1.5M16 30.9l2 1.4M24 31.2v1.5M32 30.9l-2 1.4M37 30.3l-3 1.5"/></g>
    <path d="M4.8 28C6 19 14 11.8 22 10.6c.8-1 3.2-1 4 0C34 11.8 42 19 43.2 28c-5 1.8-12 2.5-19.2 2.5S9.8 29.8 4.8 28z" fill="url(#${i}c)"/>
    <g fill="none" stroke="#3E434A" stroke-width=".55" opacity=".55" stroke-linecap="round"><path d="M24 12.5v4M19 13.5l-1.6 4M29 13.5l1.6 4M14 16.5l-2.4 3.6M34 16.5l2.4 3.6M10 21.5l-2.6 2.8M38 21.5l2.6 2.8M21.5 18l-.8 3.5M26.5 18l.8 3.5"/></g>`,
  // Llenega: barret fosc i llefiscós, que brilla, làmines blanques i peu clar
  llenega:i=>`<defs>${rg(i+'c','#6A6E77','#16181C')}${lg(i+'s','#D3CFC4','#F5F3ED','#C9C4B8')}</defs>${SH}
    <path d="M19.4 30c-.6 5.6-.6 10.4.4 15 2.4 1.4 6 1.4 8.4 0 1-4.6 1-9.4.4-15z" fill="url(#${i}s)"/>
    <g fill="#A39E92" opacity=".7"><circle cx="21.5" cy="34" r=".6"/><circle cx="25.5" cy="36.5" r=".5"/><circle cx="22.5" cy="39.5" r=".55"/></g>
    <path d="M4.8 26.8C4.8 16.8 13.8 10.6 24 10.6s19.2 6.2 19.2 16.2c0 2-1.8 3.2-3.8 3.2H8.6c-2 0-3.8-1.2-3.8-3.2z" fill="url(#${i}c)"/>
    <path d="M7.4 28.8h33.2c-.7.9-1.6 1.2-2.6 1.2H10c-1 0-1.9-.3-2.6-1.2z" fill="#E6E3DA"/>
    <path d="M10 19.5c2.6-4.8 7.6-7 12.2-7.1" fill="none" stroke="#fff" stroke-opacity=".6" stroke-width="2.6" stroke-linecap="round"/>
    <ellipse cx="31" cy="15.2" rx="2.2" ry="1" fill="#fff" opacity=".45"/>
    <path d="M14 30c.2 1.6.9 2.4 1.5 2.4s1.2-.8 1.3-2.4z" fill="#3A3D44" opacity=".7"/>`,
  // Múrgola: barret cònic d'alvèols marrons i peu blanc i gruixut
  murgola:i=>`<defs>${lg(i+'c','#AE8455','#5A3B20',0,1)}${lg(i+'s','#E6DAC0','#FBF7EE','#DCCDAE')}</defs>${SH}
    <path d="M16.6 29.5c-.8 6-.8 11 .8 15.5 2.8 1.9 10.4 1.9 13.2 0 1.6-4.5 1.6-9.5.8-15.5z" fill="url(#${i}s)"/>
    <path d="M24 5.5c7.6 2 10.4 11 10 21.6-.2 3-3.6 4.4-10 4.4s-9.8-1.4-10-4.4c-.4-10.6 2.4-19.6 10-21.6z" fill="url(#${i}c)"/>
    <g fill="#2E1C0E" opacity=".55"><ellipse cx="20" cy="13" rx="1.7" ry="2.4"/><ellipse cx="26.6" cy="11.5" rx="1.7" ry="2.2"/><ellipse cx="17.6" cy="20" rx="1.8" ry="2.6"/><ellipse cx="23.6" cy="18.6" rx="1.9" ry="2.6"/><ellipse cx="29.8" cy="18.4" rx="1.7" ry="2.5"/><ellipse cx="18.8" cy="27" rx="2" ry="2.2"/><ellipse cx="25" cy="26" rx="2" ry="2.4"/><ellipse cx="31" cy="25.6" rx="1.6" ry="2.2"/></g>
    <g fill="none" stroke="#D2B086" stroke-width=".9" opacity=".7" stroke-linecap="round"><path d="M22 8c-2.2 6-3 13-2.8 22M27 8c1.4 6 2 13 1.4 22M15.8 16.5c5 1.6 11.6 1.6 17 .2M14.6 23.5c6 1.6 13 1.6 19 .2"/></g>`,
  // Un altre: bolet senzill amb un interrogant
  altre:i=>`<defs>${rg(i+'c','#C4CBBB','#79806F')}${lg(i+'s','#D6D8CF','#F4F5F0','#CBCEC3')}</defs>${SH}
    <path d="M18.6 29c-.8 5.6-1 10.6.2 15.8 2.6 1.6 7.8 1.6 10.4 0 1.2-5.2 1-10.2.2-15.8z" fill="url(#${i}s)"/>
    <path d="M4.8 27.5C4.8 16.8 13.4 10 24 10s19.2 6.8 19.2 17.5c0 2-1.6 3-3.6 3H8.4c-2 0-3.6-1-3.6-3z" fill="url(#${i}c)"/>
    <text x="24" y="25.5" text-anchor="middle" font-family="Bricolage Grotesque,system-ui,sans-serif" font-weight="800" font-size="13" fill="#fff" opacity=".95">?</text>`};
let BICN=0;const bIcon=(k,w)=>k==='rov'?rovIcon(w):`<svg width="${w}" height="${w}" viewBox="0 0 48 48" aria-hidden="true">${(ICONS[k]||ICONS.altre)('bi'+(++BICN))}</svg>`;
const bNom=p=>p.nom||(BOL[p.sp]?BOL[p.sp].n:OLDN[p.sp]||(SPECIES[p.sp]?SPECIES[p.sp].nom:'Bolet'));
let REC=store.get('rec',null),RECS=store.get('recs',[]),recMsg='',lastFix=null,altreOpen=false,recW=null,recLast=null,wake=null,wakeWant=store.get('wake',true),wakeMsg='';
const saveRec=()=>{store.set('rec',REC);store.set('recs',RECS)};
// la millor lectura del GPS en uns segons: s'atura quan l'error baixa de "good" metres
function fix(good,ms,onUpd){return new Promise(res=>{if(!navigator.geolocation)return res(null);let best=null,done=false,w=null;
  const fin=()=>{if(done)return;done=true;if(w!=null)navigator.geolocation.clearWatch(w);clearTimeout(t);if(best)lastFix=best;res(best)};
  const t=setTimeout(fin,ms);
  w=navigator.geolocation.watchPosition(p=>{const c=p.coords;if(!best||c.accuracy<best.acc){best={lat:+c.latitude.toFixed(6),lng:+c.longitude.toFixed(6),acc:Math.round(c.accuracy),alt:c.altitude!=null?Math.round(c.altitude):null};onUpd&&onUpd(best)}if(best.acc<=good)fin()},
    ()=>fin(),{enableHighAccuracy:true,maximumAge:0,timeout:ms})})}
const hm=t=>{const d=new Date(t);return d.getHours()+':'+String(d.getMinutes()).padStart(2,'0')};
const durTxt=ms=>{const m=Math.round(ms/60000);return m<60?m+' min':Math.floor(m/60)+' h '+String(m%60).padStart(2,'0')};
const clock=ms=>{const t=Math.max(0,Math.floor(ms/1000)),h=Math.floor(t/3600),m=Math.floor(t/60)%60,ss=String(t%60).padStart(2,'0');return h?`${h}:${String(m).padStart(2,'0')}:${ss}`:`${m}:${ss}`};   // com Strava: m:ss i, passada l'hora, h:mm:ss
// fa quant: "ara mateix", "fa 40 s", "fa 3 min", "fa 1 h 05"
const ago=t=>{const x=Math.max(0,Math.round((Date.now()-t)/1000));if(x<10)return'ara mateix';if(x<60)return`fa ${x} s`;const m=Math.floor(x/60);return m<60?`fa ${m} min`:`fa ${Math.floor(m/60)} h ${String(m%60).padStart(2,'0')}`};
// l'últim bolet apuntat: per saber si el que acabes de trobar ja és a la llista
function lastTxt(){if(!REC||!REC.pts.length)return'Encara cap bolet apuntat';const p=REC.pts.reduce((a,b)=>b.t>a.t?b:a);
  return `Últim: <b>${esc(bNom(p))}${(p.n||1)>1?' ×'+p.n:''}</b> · ${ago(p.t)}${p.acc!=null?' · ±'+p.acc+' m':p.lat==null?' · buscant GPS…':''}`}
setInterval(()=>{if(REC&&screen==='ruta'){const e=document.getElementById('rs-time');if(e)e.textContent=clock(Date.now()-REC.t0);const l=document.getElementById('rs-last');if(l)l.innerHTML=lastTxt()}},1000);
function flashLast(){const l=document.getElementById('rs-last');if(l){l.classList.remove('flash');void l.offsetWidth;l.classList.add('flash')}}
const nTot=r=>r.pts.reduce((a,p)=>a+(p.n||1),0);
/* La ruta es grava sola: el GPS va continu mentre l'app és oberta (un punt cada 5 m com a mínim). El navegador només deixa el GPS amb l'app al davant i la pantalla encesa. */
function recWatchStart(){
  if(recW!=null||!REC||!navigator.geolocation)return;
  recW=navigator.geolocation.watchPosition(p=>{
    const c=p.coords,fx={lat:+c.latitude.toFixed(6),lng:+c.longitude.toFixed(6),acc:Math.round(c.accuracy),alt:c.altitude!=null?Math.round(c.altitude):null,t:p.timestamp||Date.now()};
    lastFix=fx;recLast=fx;if(!REC)return;
    if(/^No tinc permís|^Buscant el GPS/.test(recMsg))recMsg='';   // ja hi ha GPS: fora l'avís d'abans
    if(fx.acc>35){ruLight();return}              // lectura dolenta: no entra a la ruta
    const tr=REC.track||(REC.track=[]),l=tr[tr.length-1];
    if(l){const dm=distKm(l[0],l[1],fx.lat,fx.lng)*1000;
      if(dm<Math.max(5,fx.acc*.6)&&fx.t-l[3]<60e3){ruLight();return}   // quiet: no s'afegeix soroll
      if(dm>500&&fx.t-l[3]<20e3){ruLight();return}                     // salt impossible: s'ignora
      REC.km=(REC.km||0)+dm/1000}
    tr.push([fx.lat,fx.lng,fx.alt,fx.t]);if(tr.length%3===0)saveRec();ruLight()},
    err=>{recMsg=err&&err.code===1?"No tinc permís per a la ubicació: activa-la a Ajustos.":'Buscant el GPS…';ruLight()},
    {enableHighAccuracy:true,maximumAge:0,timeout:30000})}
function recWatchStop(){if(recW!=null&&navigator.geolocation)navigator.geolocation.clearWatch(recW);recW=null}
async function wakeSet(on){
  try{if(on){if(!navigator.wakeLock){wakeMsg="Aquest mòbil no deixa mantenir la pantalla encesa: posa el bloqueig automàtic a «Mai» mentre busques.";return}
      if(!wake){wake=await navigator.wakeLock.request('screen');wake.addEventListener('release',()=>{wake=null;ruLight()});wakeMsg=''}}
    else if(wake){const w=wake;wake=null;await w.release()}}
  catch(e){wake=null;wakeMsg="No s'ha pogut mantenir la pantalla encesa: posa el bloqueig automàtic a «Mai» mentre busques."}
  ruLight()}
// si l'app torna al davant (després de bloquejar el mòbil, per exemple), es torna a engegar el GPS i la pantalla encesa
document.addEventListener('visibilitychange',()=>{if(!REC)return;if(document.visibilityState==='visible'){recWatchStop();recWatchStart();wakeSet(wakeWant)}else saveRec()});
addEventListener('pagehide',()=>{if(REC)saveRec()});
function routeSvg(r,W,H,live){
  const tr=r.track||[],bp=r.pts.filter(p=>p.lat!=null),all=tr.map(p=>[p[0],p[1]]).concat(bp.map(p=>[p.lat,p.lng]),r.start?[[r.start.lat,r.start.lng]]:[]);
  if(!all.length)return `<div class="rmap empty" style="height:${H}px"><span>${live?'Buscant el GPS…':'Sense ruta'}</span></div>`;
  const k=Math.cos(all[0][0]*Math.PI/180);let x0=1e9,x1=-1e9,y0=1e9,y1=-1e9;all.forEach(([la,lo])=>{const x=lo*k,y=-la;x0=Math.min(x0,x);x1=Math.max(x1,x);y0=Math.min(y0,y);y1=Math.max(y1,y)});
  const m=3e-4;if(x1-x0<m){const c=(x0+x1)/2;x0=c-m/2;x1=c+m/2}if(y1-y0<m){const c=(y0+y1)/2;y0=c-m/2;y1=c+m/2}   // com a mínim uns 30 m
  const pd=9,sc=Math.min((W-2*pd)/(x1-x0),(H-2*pd)/(y1-y0)),ox=(W-(x1-x0)*sc)/2,oy=(H-(y1-y0)*sc)/2,P=(la,lo)=>[((lo*k-x0)*sc+ox).toFixed(1),((-la-y0)*sc+oy).toFixed(1)];
  const st=Math.max(1,Math.round(tr.length/400));let d='';tr.forEach((p,i)=>{if(i%st&&i!==tr.length-1)return;const[x,y]=P(p[0],p[1]),gap=i&&p[3]&&tr[i-st]&&tr[i-st][3]&&p[3]-tr[i-st][3]>120e3;d+=(!d||gap?'M':'L')+x+' '+y});
  const s0=r.start?P(r.start.lat,r.start.lng):tr.length?P(tr[0][0],tr[0][1]):null,last=live&&tr.length?P(tr[tr.length-1][0],tr[tr.length-1][1]):null;
  return `<svg class="rmap" viewBox="0 0 ${W} ${H}" width="100%" height="${H}" role="img" aria-label="Ruta">${d?`<path d="${d}" fill="none" stroke="var(--rain)" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>`:''}
    ${s0?`<circle cx="${s0[0]}" cy="${s0[1]}" r="5" fill="#2E8B4B" stroke="var(--surface)" stroke-width="2"/>`:''}
    ${bp.map(p=>{const[x,y]=P(p.lat,p.lng);return `<circle cx="${x}" cy="${y}" r="4.5" fill="${bCol(p.sp)}" stroke="var(--surface)" stroke-width="1.5"/>`}).join('')}
    ${last?`<circle cx="${last[0]}" cy="${last[1]}" r="9" fill="var(--rain)" opacity=".25"><animate attributeName="r" values="6;11;6" dur="2s" repeatCount="indefinite"/></circle><circle cx="${last[0]}" cy="${last[1]}" r="4.5" fill="var(--rain)" stroke="var(--surface)" stroke-width="2"/>`:''}</svg>`}
let mapT=0,kmT=0;
// actualitza només els números de la pantalla En ruta, sense refer-la (si no, es perdrien els tocs als botons)
function ruLight(){if(!REC||screen!=='ruta')return;const q=id=>document.getElementById(id);if(!q('rs-time'))return;
  q('rs-time').textContent=clock(Date.now()-REC.t0);q('rs-n').textContent=nTot(REC);
  if(Date.now()-kmT>3000){kmT=Date.now();REC.kmS=trackKm(REC.track)}const kk=REC.kmS!=null?REC.kmS:REC.km;
  q('rs-km').textContent=kk?(kk<1?Math.round(kk*1000)+' m':kmTxt(kk)):'—';q('rs-gps').textContent=lastFix?'±'+lastFix.acc+' m':'—';q('rs-msg').textContent=recMsg;
  if(q('rs-map')&&Date.now()-mapT>3000){mapT=Date.now();q('rs-map').innerHTML=routeSvg(REC,130,92,true)}
  q('rs-wk').textContent=!wakeWant?"Si la pantalla s'apaga, la ruta es talla.":(wakeMsg&&!wake?wakeMsg:"La ruta es grava mentre l'app és oberta.");q('rs-wk').classList.toggle('warn',!!(wakeWant&&wakeMsg&&!wake))}
// l'altura del GPS del mòbil salta molt: en acabar, se'n treu del mapa del relleu (Open-Meteo)
async function demFix(r){const tr=r.track;if(!tr||tr.length<2)return;
  const n=Math.min(100,tr.length),idx=[...Array(n)].map((_,i)=>Math.round(i*(tr.length-1)/Math.max(1,n-1)));
  try{const d=await fetch(`https://api.open-meteo.com/v1/elevation?latitude=${idx.map(i=>tr[i][0]).join(',')}&longitude=${idx.map(i=>tr[i][1]).join(',')}`).then(x=>x.json());const el=d.elevation;if(!el||el.length!==n)return;
    for(let k=0;k<n-1;k++){const a=idx[k],b=idx[k+1];for(let i=a;i<=b;i++){const f=b===a?0:(i-a)/(b-a);tr[i][2]=Math.round(el[k]+(el[k+1]-el[k])*f)}}
    r.dem=true;saveRec();if(screen==='diari')renderDiari()}catch(e){}}
async function recStart(who){
  store.set('qui',who);REC={id:'r'+Date.now().toString(36),who,t0:Date.now(),start:null,pts:[],track:[],km:0};saveRec();recMsg='Mirant on ets…';recWatchStart();wakeSet(wakeWant);demanaPersistencia();show('ruta');
  const id=REC.id,f=await fix(10,20000,b=>{recMsg=`Afinant l'inici… ±${b.acc} m`;paintRec()});
  if(REC&&REC.id===id){REC.start=f;saveRec();if(f)cotxePosa(f);recMsg=f?`Inici apuntat · ±${f.acc} m`:"No s'ha pogut saber on ets: l'inici queda sense punt.";paintRec()}}
async function recBolet(sp,nom){
  if(!REC)return;const p={t:Date.now(),sp,n:1,lat:null,lng:null,acc:null};if(nom)p.nom=nom;REC.pts.push(p);saveRec();const n=bNom(p);
  if(navigator.vibrate)navigator.vibrate(40);
  const rc=recLast&&Date.now()-recLast.t<15e3&&recLast.acc<=20?recLast:null;       // el GPS continu ja sap on ets: no cal esperar
  if(rc){Object.assign(p,{lat:rc.lat,lng:rc.lng,acc:rc.acc,alt:rc.alt});saveRec();recMsg='';renderRuta();flashLast();return}
  recMsg=`${n}: mirant on ets…`;renderRuta();flashLast();
  const f=await fix(8,15000,b=>{recMsg=`${n}: afinant… ±${b.acc} m`;paintRec()});
  if(f)Object.assign(p,f);saveRec();recMsg=f?`${n} apuntat · ±${f.acc} m`:`${n} sense GPS (s'ha apuntat l'hora)`;if(screen==='ruta')renderRuta();else paintRec()}
function recEnd(){if(!REC)return;REC.t1=Date.now();recWatchStop();wakeSet(false);const r=REC;if(!r.track||r.track.length<2)delete r.track;delete r.km;
  RECS.unshift(r);REC=null;recMsg='';saveRec();paintRec();show('diari');if(r.track)demFix(r)}
function renderRuta(){
  const el=$('#s-ruta');if(!el)return;
  if(!REC){el.innerHTML=`<div class="intro"><h2 class="lead">Cap sortida en marxa</h2></div>${recCard()}`;bindRecForm();return}
  const keepV=$('#altn')?$('#altn').value:'';const cnt={};REC.pts.forEach(p=>{cnt[p.sp]=(cnt[p.sp]||0)+(p.n||1)});
  const ref=lastFix||REC.start,dk=REC.start&&ref&&ref!==REC.start?distKm(REC.start.lat,REC.start.lng,ref.lat,ref.lng):null;
  const last=REC.pts.map((p,i)=>[p,i]).slice(-5).reverse();
  el.innerHTML=`<div class="ruta-top">
     <p class="qd"><i class="recdot"></i>En marxa des de les ${hm(REC.t0)}${REC.who?' · '+esc(REC.who):''}</p>
     <div class="rtop-row"><div class="bigtime mono" id="rs-time">${clock(Date.now()-REC.t0)}</div><div class="rmini" id="rs-map">${routeSvg(REC,130,92,true)}</div></div>
     <div class="rstats"><span><b id="rs-n">${nTot(REC)}</b>bolets</span><span><b id="rs-km">${(k=>k?(k<1?Math.round(k*1000)+' m':kmTxt(k)):'—')(REC.kmS!=null?REC.kmS:REC.km)}</b>recorregut</span><span><b id="rs-gps">${lastFix?'±'+lastFix.acc+' m':'—'}</b>GPS</span></div>
     <p class="rlast" id="rs-last">${lastTxt()}</p>
     <p class="rmsg" id="rs-msg" aria-live="polite">${esc(recMsg)}</p></div>
   <div class="wakeline"><button class="opt" data-wake aria-pressed="${wakeWant}">Pantalla encesa</button><span class="small${wakeWant&&wakeMsg&&!wake?' warn':''}" id="rs-wk">${esc(!wakeWant?"Si la pantalla s'apaga, la ruta es talla.":(wakeMsg&&!wake?wakeMsg:"La ruta es grava mentre l'app és oberta."))}</span></div>
   <p class="segl">Què has trobat?</p>
   ${altreOpen?`<form class="namef" id="altf"><input id="altn" placeholder="Quin bolet?" aria-label="Quin bolet" maxlength="40" required><button class="btn">Apunta</button></form>`:''}
   <div class="bgrid">${BOLETS.map(([k,n])=>`<button class="bbtn" data-bol="${k}">${cnt[k]?`<i class="bc">${cnt[k]}</i>`:''}${bIcon(k,40)}<span>${n}</span></button>`).join('')}</div>
   ${last.length?`<p class="segl">Els últims</p><div class="list">${last.map(([p,i])=>`<div class="lrow">${bIcon(p.sp,26)}<span class="ln"><b>${esc(bNom(p))}${(p.n||1)>1?` ×${p.n}`:''}</b><span>${hm(p.t)} · ${p.acc!=null?'±'+p.acc+' m':p.lat==null?'buscant GPS…':''}</span></span>
       <button class="lbtn" data-boln="${i}" aria-label="Un més aquí">+1</button><button class="lbtn x" data-boldel="${i}" aria-label="Esborra">${ico('x',20)}</button></div>`).join('')}</div>`:''}
   <div class="acts ruta-a"><button class="btn ghost" data-gocotxe>${ico('cotxe')}Torna al cotxe</button><button class="btn ghost" data-recmapnow>${ico('mapa')}Mapa</button><button class="btn ghost" data-negre>${ico('lluna')}Pantalla negra</button><button class="btn recendbig" data-recend>Acaba la sortida</button></div>
   <button class="linkbtn" data-recdiscard style="align-self:center">Descarta la sortida (sense desar-la)</button>`;
  const af=$('#altf');if(af){$('#altn').value=keepV;$('#altn').focus();af.onsubmit=ev=>{ev.preventDefault();const v=$('#altn').value.trim();$('#altn').blur();altreOpen=false;if(v)recBolet('altre',v);else renderRuta()}}}
function paintRec(){
  if(screen==='ruta'&&REC)ruLight();   // només els números: refer la pantalla faria perdre els tocs
  let b=$('#recbar');
  if(!REC||screen==='ruta'){if(b)b.hidden=true;return}
  if(!b){document.body.insertAdjacentHTML('beforeend','<button class="recbar" id="recbar" data-goruta></button>');b=$('#recbar')}
  b.hidden=false;b.innerHTML=`<span class="rect"><b><i class="recdot"></i>En marxa · ${durTxt(Date.now()-REC.t0)}</b><span>${nTot(REC)} ${nTot(REC)===1?'bolet':'bolets'}${recMsg?' · '+esc(recMsg):''}</span></span><span class="rgo">${spIcon(24)}Apunta</span>`}
setInterval(()=>{if(REC)paintRec()},15000);
const trkSegs=tr=>{const o=[];let c=[];tr.forEach((p,i)=>{if(i&&p[3]&&tr[i-1][3]&&p[3]-tr[i-1][3]>120e3){o.push(c);c=[]}c.push(p)});o.push(c);return o};   // una pausa de més de 2 min parteix la ruta
function gpx(r){const w=(p,n,d)=>p&&p.lat!=null?`\n <wpt lat="${p.lat}" lon="${p.lng}">${p.alt!=null?`<ele>${p.alt}</ele>`:''}<time>${new Date(p.t).toISOString()}</time><name>${esc(n)}</name><desc>${esc(d)}</desc></wpt>`:'';
  return `<?xml version="1.0" encoding="UTF-8"?>\n<gpx version="1.1" creator="Boletus" xmlns="http://www.topografix.com/GPX/1/1">\n <metadata><name>Sortida de ${esc(r.who||'')} · ${new Date(r.t0).toISOString().slice(0,10)}</name><time>${new Date(r.t0).toISOString()}</time></metadata>`
    +w(r.start&&Object.assign({t:r.t0},r.start),'Inici',r.start?`±${r.start.acc} m`:'')+r.pts.map((p,i)=>w(p,`${i+1}. ${bNom(p)}${(p.n||1)>1?' ×'+p.n:''}`,`±${p.acc} m`)).join('')+(r.track?`\n <trk><name>Ruta</name>${trkSegs(r.track).map(sg=>`<trkseg>${sg.map(p=>`<trkpt lat="${p[0]}" lon="${p[1]}">${p[2]!=null?`<ele>${p[2]}</ele>`:''}${p[3]?`<time>${new Date(p[3]).toISOString()}</time>`:''}</trkpt>`).join('')}</trkseg>`).join('')}</trk>`:'')+`\n</gpx>\n`}
async function recShare(r){
  const name=`boletus-${new Date(r.t0).toISOString().slice(0,10)}-${(r.who||'sortida').toLowerCase().replace(/[^a-z0-9]+/g,'-')}.gpx`,f=new File([gpx(r)],name,{type:'application/gpx+xml'});
  await comparteix(f,'Sortida Boletus')}
const PLUR={ceps:'ceps',rov:'rovellons',oureig:'ous de reig',rossinyol:'rossinyols',camagroc:'camagrocs',fredolic:'fredolics',llenega:'llenegues',murgola:'múrgoles'};
const nomN=(p,v)=>v===1||p.nom||!PLUR[p.sp]?bNom(p).toLowerCase():PLUR[p.sp];   // "1 rovelló", "23 rovellons"
function recSum(r){const c={};r.pts.forEach(p=>{const k=p.nom||p.sp;(c[k]=c[k]||{p,v:0}).v+=(p.n||1)});return Object.values(c).sort((a,b)=>b.v-a.v).map(({p,v})=>`${v} ${nomN(p,v)}`).join(', ')||'cap bolet'}
/* La ruta la grava Strava (o una altra app) i aquí s'hi afegeix el GPX: es veu al mapa amb els bolets, i amb km, temps i desnivell */
function parseGpx(txt){
  const x=new DOMParser().parseFromString(txt,'application/xml');if(x.getElementsByTagName('parsererror').length)throw new Error('format');
  let nodes=[...x.getElementsByTagName('trkpt')];if(!nodes.length)nodes=[...x.getElementsByTagName('rtept')];
  const pts=[];nodes.forEach(n=>{const la=+n.getAttribute('lat'),lo=+n.getAttribute('lon');if(!isFinite(la)||!isFinite(lo))return;
    const e=n.getElementsByTagName('ele')[0],t=n.getElementsByTagName('time')[0];pts.push([la,lo,e&&isFinite(+e.textContent)?Math.round(+e.textContent):null,t&&isFinite(Date.parse(t.textContent))?Date.parse(t.textContent):null])});
  if(pts.length<2)throw new Error('buit');
  const out=[pts[0]];for(let i=1;i<pts.length-1;i++){const l=out[out.length-1];if(distKm(l[0],l[1],pts[i][0],pts[i][1])*1000>=6)out.push(pts[i])}out.push(pts[pts.length-1]);  // un punt cada 6 m com a mínim
  return out.map(p=>[+p[0].toFixed(5),+p[1].toFixed(5),p[2],p[3]])}
function cumKm(tr){const gap=i=>i>0&&tr[i][3]&&tr[i-1][3]&&tr[i][3]-tr[i-1][3]>120e3;
  const S=tr.map((p,i)=>{let la=p[0],lo=p[1],c=1;for(let j=i-1;j>=Math.max(0,i-2)&&!gap(j+1);j--){la+=tr[j][0];lo+=tr[j][1];c++}for(let j=i+1;j<=Math.min(tr.length-1,i+2)&&!gap(j);j++){la+=tr[j][0];lo+=tr[j][1];c++}return[la/c,lo/c]});
  const cum=[0];for(let i=1;i<tr.length;i++)cum.push(cum[i-1]+(gap(i)?distKm(tr[i-1][0],tr[i-1][1],tr[i][0],tr[i][1]):distKm(S[i-1][0],S[i-1][1],S[i][0],S[i][1])));return cum}
const trackKm=tr=>tr&&tr.length>1?cumKm(tr)[tr.length-1]:0;
function trackStats(tr){let km=trackKm(tr),up=0,down=0,ref=null;
  // l'altura del GPS salta uns metres: s'aplana una mica i només compten els canvis de 3 m o més
  const el=tr.map(p=>p[2]),sm=el.map((v,i)=>{if(v==null)return null;let sx=0,c=0;for(let j=Math.max(0,i-2);j<=Math.min(el.length-1,i+2);j++)if(el[j]!=null){sx+=el[j];c++}return sx/c});
  sm.forEach(v=>{if(v==null)return;if(ref==null){ref=v;return}if(v>=ref+3){up+=v-ref;ref=v}else if(v<=ref-3){down+=ref-v;ref=v}});
  const t0=tr.find(p=>p[3]!=null),t1=[...tr].reverse().find(p=>p[3]!=null),has=el.some(v=>v!=null);
  return{km,up:has?Math.round(up):null,down:has?Math.round(down):null,ms:t0&&t1?t1[3]-t0[3]:null}}
function recAnalyze(r){
  const tr=r.track||[],cum=tr.length>1?cumKm(tr):[0];
  const F=r.pts.filter(p=>p.lat!=null).map(p=>{let bi=-1,bd=1e9;tr.forEach((q,i)=>{const d=distKm(q[0],q[1],p.lat,p.lng);if(d<bd){bd=d;bi=i}});
    return{p,km:bi>=0&&bd<.15?cum[bi]:null,ele:bi>=0&&bd<.15&&tr[bi][2]!=null?tr[bi][2]:p.alt}});
  // racons bons: bolets a menys de 20 m l'un de l'altre (amb la sortida real del 14-11 surten tres racons: 10, 4 i 3)
  const n=F.length,seen=new Array(n).fill(false),gs=[],cnt=g=>g.reduce((a,x)=>a+(F[x].p.n||1),0);
  for(let i=0;i<n;i++){if(seen[i])continue;const g=[i];seen[i]=true;for(let q=0;q<g.length;q++)for(let j=0;j<n;j++)if(!seen[j]&&distKm(F[g[q]].p.lat,F[g[q]].p.lng,F[j].p.lat,F[j].p.lng)<=.02){seen[j]=true;g.push(j)}gs.push(g)}
  const spot=g=>{const la=g.reduce((a,x)=>a+F[x].p.lat,0)/g.length,lo=g.reduce((a,x)=>a+F[x].p.lng,0)/g.length,el=g.map(x=>F[x].ele).filter(v=>v!=null),ts=g.map(x=>F[x].p.t);
    return{lat:la,lng:lo,rad:Math.max(12,...g.map(x=>distKm(la,lo,F[x].p.lat,F[x].p.lng)*1000))+8,n:cnt(g),t0:Math.min(...ts),t1:Math.max(...ts),emin:el.length?Math.round(Math.min(...el)):null,emax:el.length?Math.round(Math.max(...el)):null}};
  const spots=gs.filter(g=>cnt(g)>=3).sort((a,b)=>cnt(b)-cnt(a)).slice(0,3).map(spot);
  const zone=spots[0]||(gs.length&&cnt(gs.sort((a,b)=>cnt(b)-cnt(a))[0])>=2?spot(gs[0]):null);
  const byT=F.slice().sort((a,b)=>a.p.t-b.p.t),first=byT[0]||null,last=byT[byT.length-1]||null;
  return{F,cum,zone,spots,first,last,total:r.pts.reduce((a,p)=>a+(p.n||1),0)}}
const km1=k=>k.toFixed(1).replace('.',',');
const altTxt=z=>z.emin!=null?`, a ${z.emin===z.emax?z.emin:z.emin+'–'+z.emax} m d'altura`:'';
function recInsight(r,A){A=A||recAnalyze(r);const o=[];
  const sp1=A.F.length&&A.F.every(f=>f.p.sp===A.F[0].p.sp&&!f.p.nom)?A.F[0].p:null;
  if(A.first&&A.last&&A.total>1&&A.last.p.t-A.first.p.t>=120e3)o.push(`${A.total} ${sp1?nomN(sp1,A.total):'bolets'} en ${durTxt(A.last.p.t-A.first.p.t)} (de ${hm(A.first.p.t)} a ${hm(A.last.p.t)})`);
  if(A.first){const m=A.first.km!=null?A.first.km*1000:r.start?distKm(r.start.lat,r.start.lng,A.first.p.lat,A.first.p.lng)*1000:null;
    if(m!=null)o.push(`el primer, a ${m<1000?Math.round(m/10)*10+' m':km1(m/1000)+' km'} de l'inici`)}
  const z=A.zone;
  if(z&&z.n<A.total)o.push(`el millor racó: ${z.n} en ${Math.round(z.rad*2/5)*5} m${z.t1-z.t0>60e3?` (${hm(z.t0)}–${hm(z.t1)})`:''}${altTxt(z)}${A.spots.length>1?`; i ${A.spots.length-1} ${A.spots.length===2?'racó':'racons'} més`:''}`);
  else if(z)o.push(`tots en ${Math.round(z.rad*2/5)*5} m${altTxt(z)}`);
  return o.join('; ')}
function perfil(tr,A){const el=tr.map(p=>p[2]);if(!el.some(v=>v!=null))return'';const xs=A&&A.cum&&A.cum.length===tr.length?A.cum:cumKm(tr),d=xs[xs.length-1];
  const vs=el.map((v,i)=>v==null?null:[xs[i],v]).filter(Boolean),st=Math.max(1,Math.round(vs.length/160)),q=vs.filter((_,i)=>i%st===0||i===vs.length-1);
  const mn=Math.min(...q.map(p=>p[1])),mx=Math.max(...q.map(p=>p[1])),W=300,H=44,sx=W/(d||1),sy=(H-6)/((mx-mn)||1);
  const pts=q.map(p=>`${(p[0]*sx).toFixed(1)},${(H-3-(p[1]-mn)*sy).toFixed(1)}`).join(' ');
  const dots=A?A.F.filter(f=>f.km!=null&&f.ele!=null).map(f=>`<span class="pfd" style="left:${(f.km/(d||1)*100).toFixed(1)}%;top:${((H-3-(Math.min(mx,Math.max(mn,f.ele))-mn)*sy)/H*100).toFixed(1)}%;background:${bCol(f.p.sp)}"></span>`).join(''):'';
  return `<div class="pfw"><svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" style="width:100%;height:44px;display:block" aria-hidden="true"><polygon points="0,${H} ${pts} ${W},${H}" fill="#8A5530" opacity=".22"/><polyline points="${pts}" fill="none" stroke="#8A5530" stroke-width="1.8" vector-effect="non-scaling-stroke"/></svg>${dots}</div><span class="rr-pf"><span>${Math.round(mn)} m</span><span>${dots?'els punts són els bolets':''}</span><span>${Math.round(mx)} m</span></span>`}
const kmTxt=k=>k.toFixed(k<10?1:0).replace('.',',')+' km';
function recStatsTxt(r){if(!r.track)return'';const t=trackStats(r.track);return [kmTxt(t.km),t.ms!=null?durTxt(t.ms):null,t.up!=null?`+${t.up} m`:null,t.down>=1?`−${t.down} m`:null].filter(Boolean).join(' · ')}
async function recImport(i,file){
  const r=RECS.find(x=>x.id===i)||RECS[+i];if(!r||!file)return;
  try{const tr=parseGpx(await file.text());r.track=tr;
    if(!r.start)r.start={lat:tr[0][0],lng:tr[0][1],acc:15,alt:tr[0][2]};
    // els bolets que no van agafar GPS es posen a la ruta segons l'hora (si la ruta té hores)
    let put=0;const timed=tr.filter(q=>q[3]!=null);
    r.pts.forEach(p=>{if(p.lat!=null||!timed.length)return;let b=null;timed.forEach(q=>{const d=Math.abs(q[3]-p.t);if(!b||d<b.d)b={d,q}});if(b&&b.d<=10*60e3){p.lat=b.q[0];p.lng=b.q[1];p.alt=b.q[2];p.acc=15;p.deRuta=true;put++}});
    const t0=timed.length?timed[0][3]:null,t1=timed.length?timed[timed.length-1][3]:null,fora=r.pts.length&&timed.length&&!r.pts.some(p=>p.t>=t0-10*60e3&&p.t<=t1+10*60e3);
    r.imsg=(fora?"Compte: les hores de la ruta no coincideixen amb les dels bolets, potser és d'un altre dia. ":'')+(put?`${put} ${put===1?'bolet':'bolets'} sense GPS ${put===1?"s'ha posat":"s'han posat"} a la ruta per l'hora. `:'');
    saveRec()}
  catch(e){r.imsg="No s'ha pogut llegir aquest fitxer. Ha de ser un GPX (la ruta d'Strava, Wikiloc, Komoot…)."}
  if(screen==='diari')renderDiari();else if(screen==='ruta')renderRuta()}
const demTried=new Set();
function recCard(){const qui=store.get('qui','');
  return `<div class="card recc">${REC?`<h3 class="h3">Sortida en marxa des de les ${hm(REC.t0)}</h3><button class="btn" data-goruta>Obre la pantalla de ruta</button>`
    :`<h3 class="h3">Sortim a buscar</h3><p>L'app grava per on aneu i on surt cada bolet.</p>
     <form class="namef" id="recf">${qui?`<input id="recwho" type="hidden" value="${esc(qui)}"><button class="btn" style="flex:1">Comença</button>`:`<input id="recwho" value="" placeholder="Qui ets?" aria-label="Qui ets" autocomplete="given-name" maxlength="30" required><button class="btn">Comença</button>`}</form>
     <div class="recl"><button class="linkbtn" data-gocotxe>${ico('cotxe',20)}Torna al cotxe</button>${qui?`<button class="linkbtn" type="button" data-quireset>No soc ${esc(qui)}</button>`:''}</div>`}
     <details class="small"><summary>Com va, bateria i Strava</summary><ol class="steps"><li>Toca <b>Comença</b>. L'app grava la ruta amb el GPS mentre sigui oberta.</li><li>Cada cop que trobis un bolet, toca'l.</li><li>Quan acabis, toca <b>Acaba</b>.</li></ol>
       <p><b>Bateria.</b> El mòbil no deixa gravar amb la pantalla apagada: si el bloqueges o canvies d'app, la ruta es talla. Per gastar poc, toca <b>Pantalla negra</b>: continua gravant i a la butxaca no s'hi toca res sense voler.</p>
       <p><b>Strava, Wikiloc o Komoot.</b> Si t'estimes més gravar-hi, apunta els bolets aquí i, després, obre el menú dels tres punts de la sortida i toca <b>Afegeix la ruta (GPX)</b>. Strava només exporta el GPX des de strava.com.</p></details></div>
   <input type="file" id="gpxin" hidden>`}
function bindRecForm(){const rf=$('#recf');if(rf)rf.onsubmit=ev=>{ev.preventDefault();recStart($('#recwho').value.trim()||'Jo')};
  const gi=$('#gpxin');if(gi)gi.onchange=()=>{const f=gi.files[0],i=gi.dataset.i;gi.value='';if(f)recImport(i,f)}}
function recMode(on){if(!map)return;const K=['topo','towns','bosc','prob','cares','acid','spots','llocs','siteimg'];
  if(on&&!L1.recOn){L1.recOn=K.filter(k=>L1[k]&&L1[k]._map);L1.recOn.forEach(k=>map.removeLayer(L1[k]));const c=L1.orto&&L1.orto.getContainer();if(c)c.classList.remove('gris');$('#s-mapa .mapbox').classList.add('recmode')}
  else if(!on&&L1.recOn){L1.recOn.forEach(k=>L1[k].addTo(map));L1.recOn=null;const c=L1.orto&&L1.orto.getContainer();if(c)c.classList.add('gris');if(L1.rec){map.removeLayer(L1.rec);L1.rec=null}$('#s-mapa .mapbox').classList.remove('recmode')}}
function recMap(r){L1.moved=true;show('mapa');
  setTimeout(()=>{map.invalidateSize();if(L1.rec)map.removeLayer(L1.rec);recMode(true);L1.rec=L.layerGroup().addTo(map);const all=[];
    if(r.track&&r.track.length){const sg=trkSegs(r.track);sg.forEach((c,k)=>{const ll=c.map(p=>[p[0],p[1]]);ll.forEach(x=>all.push(x));
        L.polyline(ll,{color:'#fff',weight:7,opacity:.9,interactive:false}).addTo(L1.rec);L.polyline(ll,{color:'#2F67A6',weight:4,interactive:false}).addTo(L1.rec);
        if(k){const a=sg[k-1][sg[k-1].length-1],b=c[0];L.polyline([[a[0],a[1]],[b[0],b[1]]],{color:'#2F67A6',weight:3,dashArray:'4 8',opacity:.8,interactive:false}).addTo(L1.rec)}});   // pausa (mòbil bloquejat): línia discontínua
      const e=[r.track[r.track.length-1][0],r.track[r.track.length-1][1]];L.marker(e,{icon:L.divIcon({className:'',html:`<div class="parkp" style="background:#3E2410">${ico('stop',14)}</div>`,iconSize:[26,26],iconAnchor:[13,13]}),interactive:false}).addTo(L1.rec)}
    if(r.start){all.push([r.start.lat,r.start.lng]);L.marker([r.start.lat,r.start.lng],{icon:L.divIcon({className:'',html:`<div class="parkp" style="background:#2E8B4B">${ico('play',14)}</div>`,iconSize:[26,26],iconAnchor:[13,13]}),interactive:false}).addTo(L1.rec)}
    const A=recAnalyze(r),fb=[];
    (A.spots.length?A.spots:A.zone?[A.zone]:[]).forEach((z,k)=>L.circle([z.lat,z.lng],{radius:z.rad,color:'#C79A6A',weight:k?1.5:2.5,dashArray:'5 6',fillColor:'#C79A6A',fillOpacity:k?.1:.22,interactive:false}).addTo(L1.rec));
    // els bolets a menys de 12 m es dibuixen junts (si no, s'amunteguen): una marca amb el total
    const grp=[];A.F.slice().sort((x,y)=>x.p.t-y.p.t).forEach(f=>{const g=grp.find(g=>distKm(g[0].p.lat,g[0].p.lng,f.p.lat,f.p.lng)<=.012);g?g.push(f):grp.push([f])});
    grp.forEach(g=>{const f0=g[0],tot=g.reduce((a,f)=>a+(f.p.n||1),0),cs={};g.forEach(f=>{cs[f.p.sp]=(cs[f.p.sp]||0)+(f.p.n||1)});
      const main=Object.entries(cs).sort((a,b)=>b[1]-a[1])[0][0],la=g.reduce((a,f)=>a+f.p.lat,0)/g.length,lo=g.reduce((a,f)=>a+f.p.lng,0)/g.length;
      all.push([la,lo]);fb.push([la,lo]);
      const lbl=g.length===1?String(r.pts.indexOf(f0.p)+1):'×'+tot;
      L.marker([la,lo],{icon:L.divIcon({className:'',html:`<div class="spotn${g.length>1?' grp':''}" style="background:${bCol(main)}">${lbl}</div>`,iconSize:[28,28],iconAnchor:[14,14]})})
       .on('click',ev=>{L.DomEvent.stopPropagation(ev);const names=Object.entries(cs).map(([k,v])=>`${bNom(g.find(f=>f.p.sp===k).p)}${v>1?' ×'+v:''}`).join(', ');
         const t0=g[0].p.t,t1=g[g.length-1].p.t,ele=f0.ele;
         $('#mapcard').innerHTML=`<strong style="font-family:var(--f-display);font-size:18px">${esc(names)}</strong>
           <p>${hm(t0)}${t1-t0>60e3?'–'+hm(t1):''}${f0.km!=null?` · al km ${km1(f0.km)} de la ruta`:''}${ele!=null?` · ${Math.round(ele)} m d'altura`:''}</p>
           <p class="small">GPS ±${Math.min(...g.map(f=>f.p.acc||99))} m${g.some(f=>f.p.deRuta)?" · algun posat a la ruta per l'hora":''}</p>
           <div class="recfb"><a class="opt" href="${gmDir(la,lo)}" target="_blank" rel="noopener">Com arribar-hi</a><button class="opt" data-recfocus="bolets">Bolets</button><button class="opt" data-recfocus="tot">Tot</button></div>`}).addTo(L1.rec)});
    L1.recB={bolets:fb.length?L.latLngBounds(fb).pad(fb.length>1?.06:0):null,tot:all.length?L.latLngBounds(all).pad(.2):null,zona:A.zone,r};
    const st=recStatsTxt(r),ins=recInsight(r,A);
    $('#mapcard').innerHTML=`<strong style="font-family:var(--f-display);font-size:17px">${A.total} ${A.total===1?'bolet':'bolets'}${st?` · <span class="muted" style="font-size:14px">${esc(st)}</span>`:''}</strong>${ins?`<p class="small">${esc(ins)}.</p>`:''}
      <div class="recfb">${r.track?`<button class="opt d3" data-rec3d="${r.id}">Veure en 3D</button>`:''}${fb.length?'<button class="opt" data-recfocus="bolets">Bolets</button>':''}<button class="opt" data-recfocus="tot">Tot</button>${A.zone?`<button class="opt" data-addhere="${A.zone.lat.toFixed(6)},${A.zone.lng.toFixed(6)}">Desa la zona</button>`:''}</div>`;
    const B=L1.recB.bolets&&fb.length>1?L1.recB.bolets:L1.recB.tot;setTimeout(()=>recFit(B),30)},80)}
// enfoca deixant lloc a la targeta de sota, que no tapi els bolets
function recFit(B){if(!B)return;const ch=($('#mapcard')||{}).offsetHeight||0;map.fitBounds(B,{maxZoom:18,paddingTopLeft:[20,20],paddingBottomRight:[20,ch+16]})}


/* ---------- 3D: la sortida sobre la foto de satèl·lit i el relleu (MapLibre; només es baixa quan s'obre) ---------- */
let mlP=null,v3=null;
function loadML(){return mlP||(mlP=new Promise((ok,ko)=>{const l=document.createElement('link');l.rel='stylesheet';l.href='https://unpkg.com/maplibre-gl@4.7.1/dist/maplibre-gl.css';l.integrity='sha384-MinO0mNliZ3vwppuPOUnGa+iq619pfMhLVUXfC4LHwSCvF9H+6P/KO4Q7qBOYV5V';l.crossOrigin='anonymous';document.head.appendChild(l);
  const x=document.createElement('script');x.src='https://unpkg.com/maplibre-gl@4.7.1/dist/maplibre-gl.js';x.integrity='sha384-SYKAG6cglRMN0RVvhNeBY0r3FYKNOJtznwA0v7B5Vp9tr31xAHsZC0DqkQ/pZDmj';x.crossOrigin='anonymous';x.onload=()=>ok(window.maplibregl);x.onerror=()=>{mlP=null;ko(new Error('ml'))};document.head.appendChild(x)}))}
function close3D(){if(!v3)return;cancelAnimationFrame(v3.raf);try{v3.m.remove()}catch(e){}v3.el.remove();v3=null;document.body.classList.remove('no-scroll')}
async function open3D(r){
  close3D();const A=recAnalyze(r),st=recStatsTxt(r);
  const el=document.createElement('div');el.className='v3d';
  el.innerHTML=`<div class="m" id="m3d"></div><div class="bar"><button class="x" data-v3close aria-label="Tanca">${ico('x')}</button><div class="t"><b>${A.total} ${(A.F.length&&A.F.every(f=>f.p.sp===A.F[0].p.sp&&!f.p.nom))?nomN(A.F[0].p,A.total):A.total===1?'bolet':'bolets'}${r.who?' · '+esc(r.who):''}</b><span>${new Date(r.t0).toLocaleDateString('ca-ES',{weekday:'short',day:'numeric',month:'short'})}${st?' · '+esc(st):''}</span>${(t=>t?`<span class="in">${esc(t)}.</span>`:'')(recInsight(r,A))}</div></div>
    <div class="msg" id="m3msg">Carregant el relleu…</div>
    <div class="bot"><button data-v3fly>${ico('play',18)}Reviu la sortida</button><button data-v3view>Des de dalt</button></div>`;
  document.body.appendChild(el);document.body.classList.add('no-scroll');v3={el,r,raf:0};
  let ML;try{ML=await loadML()}catch(e){close3D();recMap(r);return}   // sense connexió per al 3D: el mapa de sempre
  if(!v3||v3.r!==r)return;
  const tr=r.track,sg=trkSegs(tr),ll=tr.map(p=>[p[1],p[0]]),b=ll.reduce((B,c)=>B.extend(c),new ML.LngLatBounds(ll[0],ll[0]));
  const m=new ML.Map({container:'m3d',attributionControl:{compact:true},maxPitch:80,
    style:{version:8,sources:{sat:{type:'raster',tiles:['https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}'],tileSize:256,maxzoom:18,attribution:'Esri, Maxar, Earthstar Geographics'},
      dem:{type:'raster-dem',tiles:['https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png'],encoding:'terrarium',tileSize:256,maxzoom:15,attribution:'Terrain Tiles'}},
      layers:[{id:'sat',type:'raster',source:'sat'}],terrain:{source:'dem',exaggeration:1.5}},
    bounds:b,fitBoundsOptions:{padding:60},pitch:60,bearing:-15});
  v3.m=m;
  // encuadre amb la mida real de la pantalla (mòbil o ordinador), deixant lloc a la barra de dalt i als botons de baix
  const fit=(dur,top)=>{m.resize();m.fitBounds(b,{padding:{top:110,bottom:110,left:50,right:50},pitch:top?0:55,bearing:top?0:-15,duration:dur||0,maxZoom:18})};v3.fit=fit;
  m.on('load',()=>{const msg=$('#m3msg');if(msg)msg.remove();fit();
    m.addSource('ruta',{type:'geojson',data:{type:'Feature',geometry:{type:'MultiLineString',coordinates:sg.map(c=>c.map(p=>[p[1],p[0]]))}}});
    m.addLayer({id:'ruta-v',type:'line',source:'ruta',layout:{'line-join':'round','line-cap':'round'},paint:{'line-color':'#fff','line-width':7,'line-opacity':.9}});
    m.addLayer({id:'ruta',type:'line',source:'ruta',layout:{'line-join':'round','line-cap':'round'},paint:{'line-color':'#3D8BFF','line-width':4}});
    const mk=(html,lng,lat,pop)=>{const d=document.createElement('div');d.innerHTML=html;const x=new ML.Marker({element:d.firstChild}).setLngLat([lng,lat]);if(pop)x.setPopup(new ML.Popup({offset:18,closeButton:false}).setHTML(pop));x.addTo(m);return x};v3.G=[];
    if(r.start)mk(`<div class="parkp" style="background:#2E8B4B">${ico('play',14)}</div>`,r.start.lng,r.start.lat);
    mk(`<div class="parkp" style="background:#3E2410">${ico('stop',14)}</div>`,ll[ll.length-1][0],ll[ll.length-1][1]);
    // bolets: els que són a menys de 12 m van junts
    const grp=[];A.F.slice().sort((x,y)=>x.p.t-y.p.t).forEach(f=>{const g=grp.find(g=>distKm(g[0].p.lat,g[0].p.lng,f.p.lat,f.p.lng)<=.012);g?g.push(f):grp.push([f])});
    grp.forEach(g=>{const tot=g.reduce((a,f)=>a+(f.p.n||1),0),cs={};g.forEach(f=>{cs[f.p.sp]=(cs[f.p.sp]||0)+(f.p.n||1)});const main=Object.entries(cs).sort((a,b)=>b[1]-a[1])[0][0];
      const la=g.reduce((a,f)=>a+f.p.lat,0)/g.length,lo=g.reduce((a,f)=>a+f.p.lng,0)/g.length,names=Object.entries(cs).map(([k,v])=>`${esc(bNom(g.find(f=>f.p.sp===k).p))}${v>1?' ×'+v:''}`).join(', ');
      const lab=`<b>${names}</b><br>${hm(g[0].p.t)}${g[0].ele!=null?' · '+Math.round(g[0].ele)+' m':''}`;
      const x=mk(`<div class="spotn${g.length>1?' grp':''}" style="background:${bCol(main)}">${g.length>1?'×'+tot:r.pts.indexOf(g[0].p)+1}</div>`,lo,la,lab);
      // on és a la ruta: el punt de la ruta a l'hora del bolet (o el més a prop, si la ruta no té hores)
      let ix=tr.findIndex(q=>q[3]&&q[3]>=g[0].p.t);if(ix<0){let bd=1e9;tr.forEach((q,i)=>{const d=distKm(q[0],q[1],la,lo);if(d<bd){bd=d;ix=i}})}
      v3.G.push({x,ix,lab,lng:lo,lat:la})});v3.G.sort((a,b)=>a.ix-b.ix)});
  // Reviu la sortida: la càmera queda quieta, la ruta es va dibuixant amb un punt on éreu, i a cada bolet s'atura i diu quin era
  const cum=cumKm(tr),tot=cum[cum.length-1]||0,segI=[];{let a0=0;for(let i=1;i<=tr.length;i++)if(i===tr.length||(tr[i][3]&&tr[i-1][3]&&tr[i][3]-tr[i-1][3]>120e3)){segI.push([a0,i-1]);a0=i}}
  const upTo=(i,f)=>{const L=[];for(const[a0,b0]of segI){if(a0>i)break;const c=[];for(let k=a0;k<=Math.min(b0,i);k++)c.push([tr[k][1],tr[k][0]]);
      if(i<b0&&f>0)c.push([tr[i][1]+(tr[i+1][1]-tr[i][1])*f,tr[i][0]+(tr[i+1][0]-tr[i][0])*f]);if(c.length>1)L.push(c)}return{type:'Feature',geometry:{type:'MultiLineString',coordinates:L}}};
  const btn=on=>{const x=v3&&v3.el.querySelector('[data-v3fly]');if(x)x.innerHTML=on?ico('pausa',18)+'Atura':ico('play',18)+'Reviu la sortida'};
  const stop=()=>{if(!v3)return;cancelAnimationFrame(v3.raf);v3.raf=0;btn(false);if(v3.pop){v3.pop.remove();v3.pop=null}if(v3.head){v3.head.remove();v3.head=null}
    if(m.getSource('ruta'))m.getSource('ruta').setData(upTo(tr.length-1,0));(v3.G||[]).forEach(g=>g.x.getElement().style.visibility='')};
  v3.stop=stop;
  v3.fly=()=>{if(v3.raf){stop();return}if(!m.getSource('ruta')||!tot)return;btn(true);
    (v3.G||[]).forEach(g=>g.x.getElement().style.visibility='hidden');m.getSource('ruta').setData(upTo(0,0));
    const hd=document.createElement('div');hd.className='headdot';v3.head=new ML.Marker({element:hd}).setLngLat([tr[0][1],tr[0][0]]).addTo(m);
    const D=Math.max(10000,Math.min(22000,8000+tot*6000));let d=0,i=0,gi=0,last=performance.now(),wait=0;
    const step=now=>{if(!v3||!v3.raf)return;
      if(now<wait){v3.raf=requestAnimationFrame(step);return}
      if(v3.pop&&now>=wait&&wait){v3.pop.remove();v3.pop=null;wait=0;last=now}
      d=Math.min(tot,d+tot*(now-last)/D);last=now;while(i<tr.length-1&&cum[i+1]<=d)i++;
      const f=i<tr.length-1?(d-cum[i])/((cum[i+1]-cum[i])||1):0;m.getSource('ruta').setData(upTo(i,f));
      const pos=i<tr.length-1?[tr[i][1]+(tr[i+1][1]-tr[i][1])*f,tr[i][0]+(tr[i+1][0]-tr[i][0])*f]:[tr[i][1],tr[i][0]];v3.head.setLngLat(pos);
      const G=v3.G||[];if(gi<G.length&&i>=G[gi].ix){const g=G[gi++],el=g.x.getElement();el.style.visibility='';el.classList.remove('pop');void el.offsetWidth;el.classList.add('pop');
        v3.pop=new ML.Popup({offset:20,closeButton:false,closeOnClick:false}).setLngLat([g.lng,g.lat]).setHTML(g.lab).addTo(m);wait=now+1100}
      if(d>=tot&&gi>=G.length&&!wait){v3.raf=0;setTimeout(stop,1200);return}
      v3.raf=requestAnimationFrame(step)};
    v3.raf=requestAnimationFrame(step)};
}
document.addEventListener('click',e=>{if(!v3)return;
  if(e.target.closest('[data-v3close]')){close3D();return}
  if(e.target.closest('[data-v3fly]')){v3.fly&&v3.fly();return}
  const vv=e.target.closest('[data-v3view]');if(vv&&v3.m){v3.top=!v3.top;vv.textContent=v3.top?'En 3D':'Des de dalt';v3.fit&&v3.fit(1100,v3.top)}});

/* ---------- FITXA ---------- */
let cur=null,calOff=0,selDay=null,form=null;
function openSite(id,from){cur=SITES.find(s=>s.id===id);calOff=0;selDay=TODAY;form=null;cur.from=from||'llocs';renderFitxa();show('fitxa')}
function dayNote(s,d){
  const r=rainOn(s,d),vs=visitsOn(s,d),w=s.wins.find(w=>d>=w.a&&d<=w.b);const parts=[];
  if(r!=null&&r>=1)parts.push(`${d>TODAY?'Previstos':'Van caure'} <strong>${Math.round(r)} litres</strong>.`);
  const tt=tempOn(s,d);if(tt!=null)parts.push(`${d>TODAY?'Temperatura prevista':'Temperatura mitjana'}: <strong>${Math.round(tt)} °C</strong>.`);
  const why=w=>`Va ploure ${Math.round(w.mm)} litres el ${fmt(w.t1)}; mentre creixien (del ${fmt(w.t1+1)} al ${fmt(w.t1+RULE.wait-2)}) la mitjana ${w.prov?'de moment és':'va ser'} de <strong>${w.tg==null?'?':w.tg.toFixed(1).replace('.',',')} °C</strong>`;
  const lim=RULE.maxT!=null?`entre ${RULE.minT} i ${RULE.maxT} °C`:`més de ${RULE.minT} °C`;
  if(SP==='rov'){const x=s.sc&&s.sc(d);
    if(x&&x.v>0)parts.push((w?(w.peak===d?'<strong>El millor dia.</strong> ':'<strong>Dia de rovellons.</strong> '):'')+`Nota <strong>${x.v}/100</strong>: la terra guarda l'equivalent a ${Math.round(x.hum)} litres de pluja${x.tm!=null?` i fa ${x.tm.toFixed(1).replace('.',',')} °C de mitjana`:''}.${d>TODAY?' <span class="muted">(Si no plou més.)</span>':''}`);
  }else if(w)parts.push((w.peak===d?'<strong>El dia més probable.</strong>':'<strong>Dia de bolets.</strong>')+` ${why(w)} (calen ${lim})${w.prov?'; encara falten dies per saber-ho segur':''}. Tanda ${w.f.nom} (${w.f.v}/100).`);
  const cw=SP!=='rov'&&!w&&s.colds.find(c=>d>=c.a&&d<=c.b);
  if(cw)parts.push(`<strong>Hauria estat dia de bolets, però no.</strong> ${why(cw)}: ${cw.hot?'massa calor':'massa fred'} (calen ${lim}).`);
  vs.forEach(v=>parts.push(`Hi vau anar: <strong>${cepTxt(v.n)}</strong>${v.h?' a les '+esc(v.h):''}.${v.nota?' '+esc(v.nota):''}`));
  if(!parts.length)parts.push(d>TODAY+7?'Encara no hi ha previsió de pluja per a aquest dia.':'Ni pluja ni bolets.');
  return `<strong>${wdn(d)} ${fmt(d,{year:D(d).getUTCFullYear()!==2026?'numeric':undefined})}</strong> · ${parts.join(' ')}`}
function calendar(s){
  const mon=d=>d-((D(d).getUTCDay()+6)%7);
  const start=mon(TODAY-14)+calOff*28,end=start+41;
  const title=calOff===0?'Aquest mes':`${fmt(start,{year:'numeric'})} – ${fmt(end,{year:'numeric'})}`;
  let h=`<div class="cal-head"><button data-cal="-1" aria-label="Setmanes anteriors">${ico('esq',20)}</button><h3>${title}</h3><button data-cal="1" aria-label="Setmanes següents" ${calOff>=0?'disabled':''}>${ico('dre',20)}</button></div><div class="cal">`;
  ['dl','dt','dc','dj','dv','ds','dg'].forEach(w=>h+=`<span class="wd">${w}</span>`);
  for(let d=start;d<=end;d++){const r=rainOn(s,d),vs=visitsOn(s,d),b=s.bolet(d);
    const tt=tempOn(s,d),cw=!b&&s.colds.some(w=>d>=w.a&&d<=w.b);
    const tc=tt==null?'':tt<RULE.minT?'cold':RULE.maxT!=null&&tt>RULE.maxT?'hot':'';
    const sx=SP==='rov'&&s.sc?s.sc(d):null,wd=!sx&&b?s.wins.find(w=>d>=w.a&&d<=w.b):null,lv=sx?(sx.v>=35?(sx.v>=75?'s3':sx.v>=55?'s2':'s1'):''):wd?(wd.f.v>=60?'s3':wd.f.v>=35?'s2':'s1'):'';
    const cls=['day',b?'bol':'',lv,sx&&sx.v>0?'hs':'',cw?'cx':'',s.peak(d)?'top':'',d===TODAY?'today':'',d===selDay?'sel':'',d>s.ser.end&&!b?'out':''].join(' ');
    const ds=r&&r>=1?Math.min(18,7+Math.sqrt(r)*1.7):0;
    const cnt=vs.length?(vs.reduce((a,v)=>a+(v.n||0),0)||'·'):'';
    h+=`<button class="${cls}" data-day="${d}" aria-label="${fmt(d)}"><span class="n">${D(d).getUTCDate()}</span>${sx&&sx.v>0?`<span class="sc ${sx.v>=35?'':'lo'}">${sx.v}</span>`:''}${tt!=null?`<span class="tm ${tc} ${d>TODAY?'f':''}">${Math.round(tt)}°</span>`:''}
      ${vs.length?`<span class="c">${cnt}</span>`:''}
      ${ds?`<span class="drop ${d>TODAY?'f':''}">${dropSvg(ds*.8,ds)}<span>${Math.round(r)}</span></span>`:''}</button>`}
  return h+'</div>'}
function forcaCard(w){const f=w.f,F=SPECIES[SP].forca,pc=x=>Math.round(x*100);
  const MES=['gener','febrer','març','abril','maig','juny','juliol','agost','setembre','octubre','novembre','desembre'];
  const tt=w.tg==null?'encara sense dades':`${w.tg.toFixed(1).replace('.',',')} °C${w.prov?' fins ara':''}`;
  const tmsg=w.tg==null?'':w.tg<F.t[1]?'fresc':w.tg>F.t[2]?'calorós':'ideal';
  const row=(l,x,d)=>`<div class="fbar"><span>${l}</span><i><b style="width:${pc(x)}%"></b></i><span class="small">${d}</span></div>`;
  return `<div class="card"><h3 class="h3">D'on surt la nota</h3>
   ${row(SP==='rov'?'Humitat':'Pluja',f.fp,SP==='rov'?`${Math.round(f.mm)} l a la terra`:`${Math.round(f.mm)} l`)}
   ${row('Temperatura',f.ft,`${tt}${tmsg?' · '+tmsg:''}`)}
   ${row('Època',f.fm,MES[D(w.peak).getUTCMonth()])}
   ${f.gn>=3?row('Gelades',f.fg,f.gel?`${f.gel} ${f.gel===1?'nit':'nits'} de gelada`:'cap nit de gelada'):''}
   ${SP==='rov'?`<p class="small">De 0 a 100 el millor dia: la humitat que guarda la terra (la pluja dels últims dies, que es va assecant; amb ${RULE.hhi} l ja n'hi ha de sobra), la temperatura (millor entre ${F.t[1]} i ${F.t[2]} °C) i si és bona època.${f.gn>=3?' Cada nit de gelada resta punts.':''} ${w.prov?'Si plou, la nota pot pujar; si fa fred, baixar.':''}</p></div>`:''}
   ${SP==='rov'?'':`<p class="small">De 0 a 100: la pluja de tot l'episodi (amb ${F.mm[1]} l o més ja n'hi ha prou), la temperatura mitjana mentre creixen (millor entre ${F.t[1]} i ${F.t[2]} °C) i si és bona època${f.gn>=3?'. Cada nit de gelada (a −2 °C o menys) resta punts':''}. ${w.prov?'Encara falten dies de temperatura: pot canviar.':''}</p></div>`}`}
function renderFitxa(){
  const s=cur,st=s.zone.st;
  const nextGo=s.state==='go'?TODAY+1:s.state==='soon'?s.win.a:null;const sun=nextGo?sunTimes(nextGo,s.lat,s.lng):null;
  const mine=visits.filter(v=>v.site===s.id&&ofSp(v)).sort((a,b)=>b.d.localeCompare(a.d));
  $('#s-fitxa').innerHTML=`
   <button class="back" data-back>${ico('esq',20)}${s.from==='mapa'?'Mapa':s.from==='diari'?'Diari':'Llocs'}</button>
   <div class="fxg"><div class="fxa"><div class="fx"><div><h2 class="lead">${esc(s.name)}</h2>${s.muni?`<p class="sub">${esc(s.muni)}</p>`:''}</div>${(v=>v!=null?`<b class="fx-n n-${nNom(v)}">${v}<span>${nNom(v)}</span></b>`:'')(s.state==='go'?dayV(s,TODAY):s.state==='soon'?s.win.f.v:null)}</div>
   <p class="fx-q">${s.state!=='wait'?whatWin(s):whatRest(s)}</p>
   ${sun?`<p class="fx-s">${ico('sol',24)}<span>${nextGo===TODAY+1?'Demà':cap1(wdl(nextGo))+' '+D(nextGo).getUTCDate()} el sol surt a les <b>${sun.sol}</b></span></p>${wetTxt(s,nextGo)}`:''}
   <div class="acts"><a class="btn ghost" href="${gmDir(s.lat,s.lng)}" target="_blank" rel="noopener">${ico('cotxe')}Com arribar-hi</a><button class="btn ghost" data-showmap>${ico('mapa')}Al mapa</button></div>
   <div class="card">${calendar(s)}
     <div class="daynote" id="daynote" aria-live="polite">${dayNote(s,selDay)}</div>
     <details class="mes"><summary>Què vol dir cada color</summary><div class="legend"><span><i class="sw" style="background:var(--ntop)"></i>Millor dia</span><span><i class="sw n-fluixa"></i>Fluixa</span><span><i class="sw n-normal"></i>Normal</span><span><i class="sw n-bona"></i>Bona</span><span>${dropSvg(10,13)}Litres de pluja</span><span style="opacity:.6">${dropSvg(10,13)}Previstos</span><span><i class="sw" style="background:var(--cep);border-radius:50%"></i>${SPECIES[SP].nom} trobats</span><span><b class="mono" style="font-size:11px">17°</b>Temperatura mitjana</span><span><b class="tcold">9°</b>Massa fred</span><span><i class="sw" style="box-shadow:inset 0 0 0 1.5px #5B9BE0;background:repeating-linear-gradient(135deg,rgba(91,155,224,.25) 0 3px,transparent 3px 6px)"></i>Hi hauria hagut bolets, però ha fet fred</span></div></details>
   </div>
   ${form?formHtml():`<button class="btn" data-newvisit>${ico('mes',20)}Apunta una sortida</button>`}
   </div><div class="fxa">${s.win&&s.win.f?forcaCard(s.win):''}
   <div class="card">
     <h3 class="h3">Com és la zona</h3>
     <div id="zonadet" style="display:flex;flex-direction:column;gap:10px"><p class="small">Analitzant la zona…</p></div>
     <p class="small">${s.lat.toFixed(5)}, ${s.lng.toFixed(5)}${s.zone.kind==='circle'?'. Si busqueu en un tros concret, marqueu-lo des del mapa i es mirarà només aquell.':''}</p>
   </div>
   ${s.id.startsWith('x')?`<button class="btn ghost" data-delsite="${s.id}" style="align-self:flex-start">Esborrar aquest lloc</button>`:''}
   ${mine.length?`<div class="card"><h3 class="h3">Sortides aquí</h3>${mine.map(v=>`<div class="visit"><span class="mono">${D(dnum(v.d)).toLocaleDateString('ca-ES',{day:'2-digit',month:'2-digit',year:'2-digit',timeZone:'UTC'})}</span><span><strong>${cepTxt(v.n)}</strong>${v.h?' · '+esc(v.h):''}${v.est&&v.est.length?' · '+v.est.map(esc).join(', '):''}${v.nota?'<br><span class="small">'+esc(v.nota)+'</span>':''}</span>${propies.includes(v)?`<button class="iconbtn" data-delvis="${esc(vKey(v))}" aria-label="Esborra aquesta sortida">${ico('x',18)}</button>`:''}</div>`).join('')}</div>`:''}</div></div>`;
  bindForm();zoneDetail(s).then(D=>{const el=$('#zonadet');if(el)el.innerHTML=detailHtml(D)})}
function formHtml(){
  return `<div class="card sheet">
   <strong class="h3">Apunta la sortida</strong>
   <div><label for="fdate">Dia</label><input type="date" id="fdate" value="${form.d}" max="${dstr(TODAY)}"></div>
   <div><p class="lab">${SPECIES[SP].quants||'Quants'} ${SPECIES[SP].u[1]}?</p><div class="stepper"><button type="button" data-step="-1" aria-label="Menys">−</button><output id="fn" aria-live="polite">${form.n}</output><button type="button" data-step="1" aria-label="Més">+</button></div></div>
   <div><label for="fh">A quina hora hi heu arribat?</label><input type="time" id="fh" value="${form.h}"></div>
   <div><p class="lab">Com estava el bosc?</p><div class="chips" role="group" aria-label="Com estava el bosc">${['Sec','Humit','Molt mullat','Ja hi havia gent',SPECIES[SP].vells].map(e=>`<button type="button" class="opt" data-est="${e}" aria-pressed="${form.est.includes(e)}">${e}</button>`).join('')}</div></div>
   <div><label for="fnota">Nota</label><textarea id="fnota" rows="2">${esc(form.nota)}</textarea></div>
   <div class="row"><button class="btn" data-save style="flex:1">Desa</button><button class="btn ghost" data-cancel>Cancel·la</button></div></div>`}
function bindForm(){
  if(!form)return;
  $('#s-fitxa').querySelectorAll('[data-step]').forEach(b=>b.onclick=()=>{form.n=Math.max(0,form.n+ +b.dataset.step);$('#fn').textContent=form.n});
  $('#s-fitxa').querySelectorAll('[data-est]').forEach(b=>b.onclick=()=>{const e=b.dataset.est;form.est=form.est.includes(e)?form.est.filter(x=>x!==e):[...form.est,e];b.setAttribute('aria-pressed',form.est.includes(e))})}

/* ---------- MAPA ---------- */
let map,L1={},pins={},tap=null,sim=null,drawing=null,drawPts=[],drawMarks=[],drawLine=null,zoneLayers={};
// Zones de bolets de Catalunya per anar-hi d'un toc
const CASES=PREFS.cases||[];
const ZONES=[...CASES.map(c=>[`Casa ${c.qui} (${c.nom})`,c.lat,c.lng,11]),['Muntanyes de Prades',41.33,1.02,11],['Montsant i Priorat',41.27,0.85,11],['Ports de Tortosa-Beseit',40.80,0.30,11],
  ['Montseny',41.77,2.40,11],['Montnegre i Corredor',41.66,2.58,11],['Collserola',41.43,2.10,12],['Guilleries',41.95,2.45,11],['Garrotxa',42.18,2.50,11],
  ['Berguedà',42.12,1.85,10],['Solsonès',42.00,1.50,10],['Cadí-Moixeró',42.28,1.70,11],['Pallars',42.40,1.05,10],["Vall d'Aran",42.72,0.85,10]];
function sheetInit(){
  const mc=$('#mapcard');
  new MutationObserver(()=>{const open=!!mc.textContent.trim();mc.classList.toggle('open',open);mc.closest('.mapbox').classList.toggle('has-sheet',open);
    if(open&&!mc.querySelector('.mclose'))mc.insertAdjacentHTML('afterbegin',`<button class="mclose" data-mclose aria-label="Tanca">${ico('x',20)}</button>`)}).observe(mc,{childList:true});
  const mk=$('#s-mapa .mapkey'),lb=$('#s-mapa [data-lg]');lb.onclick=()=>{mk.hidden=!mk.hidden;lb.setAttribute('aria-expanded',!mk.hidden)};mk.onclick=()=>{mk.hidden=true;lb.setAttribute('aria-expanded','false')};
  $('#goto').onchange=e=>{const z=ZONES[+e.target.value];if(!z)return;L1.moved=true;map.setView([z[1],z[2]],z[3]);$('#s-mapa .laypanel').hidden=true;$('[data-capes]').setAttribute('aria-expanded','false');e.target.value=''}}
function buildMap(){
  $('#s-mapa').innerHTML=`
   <div class="mapbox"><div id="map" aria-label="Mapa de la zona"></div>
     <p class="mstat" id="mstat" role="status" hidden></p>
     <button class="lgbtn" data-lg aria-expanded="false">Llegenda</button>
     <div class="mapkey" hidden><span id="k-cares"><i class="sw" style="background:var(--obaga)"></i>Cara nord</span><span id="k-cares2"><i class="sw" style="background:var(--solana)"></i>Cara sud</span><span id="k-acid"><i class="sw" style="background:transparent;outline:2.5px solid #8A3FC0;outline-offset:-2px"></i><b id="k-acid-t" style="font-weight:inherit">Terra àcida</b></span><span id="k-calc"><i class="sw" style="background:#EEEAE2"></i><b id="k-calc-t" style="font-weight:inherit">Calcària (no)</b></span><span id="k-bosc"><i class="sw" style="background:rgba(22,26,20,.6)"></i>No és bosc</span><span id="k-bosc2"><i class="sw" style="background:transparent;outline:2.5px solid #28C85A;outline-offset:-2px"></i>Vora del bosc</span><span id="k-prob"><i class="sw" style="background:linear-gradient(90deg,#EADFD0,#C79A6A,#8A5530,#3E2410);border-radius:4px"></i><b id="k-prob-t" style="font-weight:inherit">Tanda: fluixa → bona</b></span><span class="k-tip">Mantén premut un punt per saber què hi ha</span><span id="k-spots"><i class="sw" style="background:#C9A21E;border-radius:50%;outline:2px solid #fff"></i>10 millors del que veus</span></div>
     <div class="mapctl">
       <button class="rbtn" data-onsoc aria-label="On soc"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><circle cx="12" cy="12" r="7"/><circle cx="12" cy="12" r="2.2" fill="currentColor"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3"/></svg></button>
       <button class="rbtn" data-capes aria-expanded="false" aria-label="Capes i zones"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M12 3l9 5-9 5-9-5z"/><path d="M3 13l9 5 9-5"/></svg></button>
     </div>
     <div class="laypanel" hidden>
       <div class="lp-h"><strong>Què es veu</strong><button class="lp-x" data-capes aria-label="Tanca"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg></button></div>
       <div class="mview" role="radiogroup" aria-label="Què vols veure"><button role="radio" data-view="ara" aria-checked="true">Bolets ara</button><button role="radio" data-view="terra" aria-checked="false">Terreny</button><button role="radio" data-view="foto" aria-checked="false">Foto</button></div>
       <div class="lp-g">
       <button class="opt" data-lay="bosc" aria-pressed="true">És bosc?</button>
       <button class="opt" data-lay="prob" aria-pressed="true">Bolets ara</button>
       <button class="opt" data-lay="llocs" aria-pressed="true">Els meus llocs</button>
       <button class="opt" data-lay="spots" aria-pressed="true">10 millors</button>
       <button class="opt" data-lay="cares" aria-pressed="true">Cara nord / sud</button>
       <button class="opt" data-lay="acid" aria-pressed="true">Terra àcida</button>
       <button class="opt" data-lay="orto" aria-pressed="true">Foto aèria</button></div>
       <label for="goto">Ves a una zona</label>
       <select id="goto"><option value="">Tria…</option>${ZONES.map(([n],i)=>`<option value="${i}">${n}</option>`).join('')}</select>
     </div>
     <div class="card msheet" id="mapcard"></div></div>
   <p class="maphint"></p>`;
  map=L.map('map',{zoomControl:false,zoomAnimation:true,fadeAnimation:true,markerZoomAnimation:true,bounceAtZoomLimits:false,wheelPxPerZoomLevel:90,minZoom:8,maxZoom:18,maxBounds:[[40.3,-.2],[43.1,3.6]],maxBoundsViscosity:1});
  window.__map=map; // per poder-lo revisar des de la consola
  L.control.zoom({position:'bottomleft'}).addTo(map);
  map.attributionControl.setPrefix(false).addAttribution('© ICGC (CC BY 4.0) · Esri, Maxar · Open-Meteo · Terrain Tiles · © <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>');
  // Fons en directe de l'ICGC (tota Catalunya, nítid a qualsevol zoom) + obaga/solana calculada
  map.createPane('obsolP').style.zIndex=250;const tp=map.createPane('topoP');tp.style.zIndex=300;tp.style.mixBlendMode='multiply';tp.style.pointerEvents='none';
  const ICGC='https://geoserveis.icgc.cat/icc_mapesmultibase/noutm/wmts/';
  // Foto aèria d'Esri: cobreix també el mar (la de l'ICGC s'acaba a la costa i deixa quadres blancs)
  L1.orto=L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',{maxZoom:18,className:'gris',keepBuffer:4,updateWhenZooming:false}).addTo(map);
  map.createPane('acidP').style.zIndex=270;
  // Capes de colors en rajoles: el mòbil només carrega el tros que mira
  const BLANK='data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';
  const CAPA=L.TileLayer.extend({getTileUrl(c){return hiHa(this.options.nom,this._getZoomForUrl(),c.x,c.y)?L.TileLayer.prototype.getTileUrl.call(this,c):BLANK}}),capa=(n,o)=>new CAPA(`tiles/${n}/{z}/{x}/{y}.png`,Object.assign({nom:n},o));
  Promise.all([region(),rajoles()]).then(([R])=>{const o={minZoom:8,maxZoom:18,maxNativeZoom:12,bounds:R.bounds,errorTileUrl:BLANK,keepBuffer:4};
    if(!map.getPane('boscP')){map.createPane('boscP').style.zIndex=280}
    L1.bosc=capa('bosc',Object.assign({pane:'boscP'},o));
    L1.cares=capa('cares',Object.assign({pane:'obsolP',opacity:.85},o));L1.acid=capa('acid',Object.assign({pane:'acidP'},o));
    drawSpots(R);
    // Pobles de referència i les dues cases
    const TOWNS=[...CASES.map(c=>[c.nom,c.lat,c.lng,2,c.qui]),...[['Torredembarra',41.1462,1.3960,0],['Reus',41.1561,1.1069,1]].filter(t=>!CASES.some(c=>c.nom===t[0])),['Tarragona',41.1189,1.2445,1],['Valls',41.2861,1.2497,0],['Cambrils',41.0667,1.0597,0],['Montblanc',41.3759,1.1626,0],['Falset',41.1450,0.8197,0],['El Vendrell',41.2188,1.5349,0],['Alforja',41.2100,0.9751,0],['Prades',41.3093,0.9887,0]];
    if(!map.getPane('labels')){const lp=map.createPane('labels');lp.style.zIndex=590;lp.style.pointerEvents='none'}
    L1.towns=L.layerGroup().addTo(map);
    const homeSvg='<svg width="12" height="12" viewBox="0 0 24 24" aria-hidden="true"><path d="M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z" fill="#fff"/></svg>';
    const drawTowns=()=>{L1.towns.clearLayers();const zm=map.getZoom();TOWNS.forEach(([n,la,lo,lv,qui])=>{if(lv===0&&zm<11||lv===1&&zm<10)return;
      const html=lv===2?`<div class="casa" title="${n}">${homeSvg}</div>`:`<div class="town ${lv?'big':''}">${n}</div>`;
      L.marker([la,lo],{pane:'labels',interactive:false,keyboard:false,icon:L.divIcon({className:'',html,iconSize:lv===2?[20,20]:[160,22],iconAnchor:lv===2?[10,10]:[80,11]})}).addTo(L1.towns)})};
    drawTowns();map.on('zoomend',drawTowns);
    const on=Object.assign({prob:true,bosc:true,llocs:true},store.get('capes',{cares:true,acid:true,spots:true}));L1.prob=L.layerGroup();if(!L1.llocs)L1.llocs=L.layerGroup();['bosc','prob','cares','acid','spots','llocs'].forEach(k=>{const b=$('#s-mapa').querySelector(`[data-lay=${k}]`);b.setAttribute('aria-pressed',!!on[k]);if(on[k])L1[k].addTo(map);legendSync()});drawProb();mapView('ara')});   // el mapa sempre s'obre ensenyant on hi ha bolets ara
  L1.topo=L.tileLayer(ICGC+'topogris/GRID3857/{z}/{x}/{y}.png',{maxZoom:18,pane:'topoP',keepBuffer:4,updateWhenZooming:false}).addTo(map);
  map.on('moveend',()=>{clearTimeout(L1.mv);L1.mv=setTimeout(()=>{if(L1.spots)region().then(drawSpots)},250)});
  L1.fit=()=>map.fitBounds(L.latLngBounds(SITES.map(s=>[s.lat,s.lng]).concat(CASES.slice(-1).map(c=>[c.lat,c.lng]))),{padding:[50,60],maxZoom:15});L1.fit();
  drawPins();
  $('#s-mapa').querySelectorAll('[data-lay]').forEach(b=>b.onclick=()=>{const k=b.dataset.lay,on=b.getAttribute('aria-pressed')!=='true';b.setAttribute('aria-pressed',on);
    if(!L1[k])return;on?L1[k].addTo(map):map.removeLayer(L1[k]);if(k!=='orto'){const c=store.get('capes',{cares:true,acid:true,spots:true});c[k]=on;store.set('capes',c)}legendSync();syncSiteImg()});
    L1.homeLayer=null;
  $('#s-mapa').querySelectorAll('[data-view]').forEach(b=>b.onclick=()=>{if(L1.recOn){recMode(false);$('#mapcard').innerHTML=''}mapView(b.dataset.view)});
  map.on('click',e=>{const mk=$('#s-mapa .mapkey');if(mk&&!mk.hidden){mk.hidden=true;$('#s-mapa [data-lg]').setAttribute('aria-expanded','false');return}const pn=$('#s-mapa .laypanel');if(pn&&!pn.hidden){pn.hidden=true;document.querySelectorAll('[data-capes]').forEach(b=>b.setAttribute('aria-expanded','false'));return}
    if(drawing){onMapClick(e);return}const mc=$('#mapcard');if(mc&&mc.textContent.trim()){mc.innerHTML='';if(tap){map.removeLayer(tap);tap=null}}});
  map.on('contextmenu',e=>{if(e.originalEvent&&e.originalEvent.preventDefault)e.originalEvent.preventDefault();if(navigator.vibrate)navigator.vibrate(15);onMapClick(e)});   // mantenir premut
  const zl=()=>{map.getContainer().classList.toggle('zlab',map.getZoom()>=15);map.getContainer().classList.toggle('znum',map.getZoom()>=10)};map.on('zoomend',zl);zl();map.on('zoomend',probFade);sheetInit();new MutationObserver(paintIcgc).observe($('#mapcard'),{childList:true})}
// Vistes: "Bolets ara" (és bosc + on n'hi ha + spots), "Terreny" (cares i terra + spots) i "Només foto"
const VIEWS={ara:{bosc:1,prob:1,spots:0,cares:0,acid:0},terra:{bosc:1,prob:0,spots:0,cares:1,acid:1},   // els 10 millors, apagats: molesten en moure's (es poden encendre a Capes)
  foto:{bosc:0,prob:0,spots:0,cares:0,acid:0}};
function mapView(v){if(!VIEWS[v])v='ara';store.set('vista',v);
  const ab=$('#s-mapa').querySelector('[data-lay=acid]');if(ab)ab.hidden=SP!=='ceps';   // als rovellons la roca no hi compta
  Object.entries(Object.assign({},VIEWS[v],SP==='ceps'?{}:{acid:0})).forEach(([k,on])=>{const b=$('#s-mapa').querySelector(`[data-lay=${k}]`);if(b&&(b.getAttribute('aria-pressed')==='true')!==!!on)b.click()});
  $('#s-mapa').querySelectorAll('[data-view]').forEach(b=>b.setAttribute('aria-checked',b.dataset.view===v));
  const h=$('.maphint');if(h)h.innerHTML=v==='ara'?`Color només on hi ha ${SP==='ceps'?'roures, alzines o avellaners en terra àcida':'pinar'}: del beix (fluixa) al marró fosc (bona), segons la nota d'avui.`
    :v==='terra'?'<b class="t-obaga">Blau</b>, cara nord. <b class="t-solana">Taronja</b>, cara sud. '+(SP==='ceps'?'Vora lila, terra àcida: la que volen els ceps.':'Els rovellons volen pinar i cara nord, que guarda la humitat.')
    :'Toca qualsevol punt per saber què hi ha.'}
function legendSync(){if($('#k-prob-t'))$('#k-prob-t').textContent="Nota d'avui: fluixa → bona";if($('#k-acid-t')){const lg=SPECIES[SP].leg||['Terra àcida','Calcària (no)'];$('#k-acid-t').textContent=lg[0];$('#k-calc-t').textContent=lg[1]}const on=k=>L1[k]&&L1[k]._map;$('#k-cares').hidden=$('#k-cares2').hidden=!on('cares');$('#k-acid').hidden=$('#k-calc').hidden=!on('acid');$('#k-spots').hidden=!on('spots');$('#k-prob').hidden=!on('prob');$('#k-bosc').hidden=$('#k-bosc2').hidden=!on('bosc')}
/* ---------- On hi ha bolets ara, a tot Catalunya ----------
   data/grid_wx.json (es fa cada matí) té la pluja i la temperatura d'unes caselles d'11 km on hi ha boscos.
   A cada casella s'hi passa la mateixa regla i la mateixa força que als vostres llocs. */
// Quines rajoles existeixen: les que no hi són no es demanen (menys dades al bosc)
let RAJ=null,rajP=null;const rajoles=()=>rajP||(rajP=j('data/rajoles.json').then(r=>{RAJ=r}).catch(()=>{rajP=null}));
const hiHa=(l,z,x,y)=>{if(!RAJ)return true;const r=((RAJ[l]||{})[z]||{})[x];if(!r)return false;for(let i=0;i<r.length;i+=2)if(y>=r[i]&&y<=r[i+1])return true;return false};
const posaRaj=(im,l,z,x,y)=>{if(hiHa(l,z,x,y))im.src=`tiles/${l}/${z}/${x}/${y}.png`;else setTimeout(()=>im.onerror(),0)};
let GWX=null,GSITES=null,GEV=[];
// A dalt del mapa, només quan cal: colors vells, sense dades, sense connexió, o que avui no n'hi ha enlloc
function mapaEstat(){const e=document.getElementById('mstat');if(!e)return;const off=navigator.onLine===false,v=GWX?TODAY-dnum(GWX.made):null,ara=store.get('vista','ara')==='ara';
  const t=off&&!GWX?'Sense connexió i sense dades de pluja':!GWX?'No he pogut baixar la pluja de Catalunya':v>1?`Colors de fa ${v} dies: el robot no ha pogut mirar la pluja${off?' o no tens connexió':''}`:ara&&!GEV.some(s=>s._tv>0)?`Avui, cap bosc amb prou nota de ${SPECIES[SP].nom.toLowerCase()}`:off?'Sense connexió: només es veu el mapa que ja has mirat':'';
  e.textContent=t;e.hidden=!t}
addEventListener('offline',()=>mapaEstat());addEventListener('online',()=>{if(mapBuilt)(GWX?mapaEstat():drawProb())});
async function gridSites(){
  if(!GWX){try{GWX=await j('data/grid_wx.json')}catch(e){mapaEstat();return[]}}
  if(!GSITES){const st=GWX.start?dnum(GWX.start):0,f=a=>a.map(v=>v==null?null:v/10);
    GSITES=GWX.c.map(([lat,lng,ob,sp,r,t,n,alt],i)=>{const R=f(r);return{id:'g'+i,lat,lng,sp,alt,zone:{st:{obaga:ob}},ser:{start:st,r:R,t:f(t),n:f(n),end:st+R.length-1}}})}
  return GSITES}
async function drawProb(){
  if(!L1.prob)return;await rajoles();const G=await gridSites();L1.prob.clearLayers();
  const want=SP==='ceps'?'ceps':'pin',msk=SP==='ceps'?'ceps':'rov';GEV=G.filter(g=>g.sp.includes(want));GEV.forEach(evalAt);
  // El color és la nota d'AVUI de cada casella (la mateixa que surt a la llista de llocs i al calendari), no la del millor dia de la tanda.
  // Entren totes les caselles (0 si avui no hi ha res) perquè el color s'esvaeixi cap on no n'hi ha.
  GEV.forEach(s=>{s._tv=dayV(s,TODAY)||0});const live=GEV;mapaEstat();if(!live.some(s=>s._tv>0))return;
  const hiT=SP==='ceps'?60:75,midT=SP==='ceps'?35:55;  // com al calendari: groc fluixa, taronja normal, vermell bona
  if(!map.getPane('probP')){const pp=map.createPane('probP');pp.style.zIndex=282;pp.style.pointerEvents='none'}
  // Cada rajola: el color de les caselles del voltant, retallat amb la màscara del bosc que toca (pinar o bosc de ceps)
  // Cada rajola: un valor continu per a cada punt (pesos gaussians de les caselles a menys de 15 km, en km: no depèn del zoom),
  // pintat amb els tres marrons i retallat amb la màscara del bosc. Escrit amb Gemini (20-11-2026)
  const PL=L.GridLayer.extend({createTile(c,done){
  const t=document.createElement('canvas');t.width=t.height=256;
  const g=t.getContext('2d'),z=c.z,o=c.scaleBy(L.point(256,256));
  // Caselles dins la rajola + 17 km de marge (15 km de radi + 2 px de solapament)
  const nw=map.unproject(o,z),se=map.unproject(o.add([256,256]),z);
  const dLat=17/111.32,dLng=17/(111.32*Math.cos(nw.lat*Math.PI/180));
  const cand=[];
  for(const s of live){
    if(s.lat>=se.lat-dLat&&s.lat<=nw.lat+dLat&&s.lng>=nw.lng-dLng&&s.lng<=se.lng+dLng)
      cand.push({lat:s.lat,lng:s.lng,v:s._tv});
  }
  if(!cand.length){setTimeout(()=>done(null,t));return t}

  // Graella 64x64 (+1 px per banda per soldar vores entre rajoles)
  const N=64,P=1,S=N+2*P,step=256/N;
  const lats=new Float64Array(S),lngs=new Float64Array(S);
  for(let i=0;i<S;i++){
    const off=(i-P+.5)*step;
    lats[i]=map.unproject([o.x,o.y+off],z).lat;
    lngs[i]=map.unproject([o.x+off,o.y],z).lng;
  }

  const oc=document.createElement('canvas');oc.width=oc.height=S;
  const og=oc.getContext('2d'),img=og.createImageData(S,S),px=img.data;
  const C0=[240,226,200],C1=[199,154,106],C2=[138,85,48],C3=[62,36,16];   // beix, normal, bona, millor (com al calendari)
  let any=false;

  for(let iy=0;iy<S;iy++){
    const lat=lats[iy];
    for(let ix=0;ix<S;ix++){
      const lng=lngs[ix];
      let wSum=0,wVal=0;
      for(let k=0;k<cand.length;k++){
        const s=cand[k];
        if(Math.abs(lat-s.lat)>.14||Math.abs(lng-s.lng)>.2)continue;
        const d=distKm(lat,lng,s.lat,s.lng);
        if(d>15)continue;
        const w=Math.exp(-d*d/50); // sigma = 5 km -> 2*sigma^2 = 50
        wSum+=w;wVal+=w*s.v;
      }
      if(wSum<.01)continue;
      // nota mitjana d'aquest punt (0-100) -> posició en l'escala de colors; com més nota, més color i més intens
      const v=wVal/wSum,u=v<midT?.4*v/midT:v<hiT?.4+.35*(v-midT)/(hiT-midT):.75+.25*Math.min(1,(v-hiT)/(100-hiT));
      const a=Math.min(1,wSum)*Math.min(1,v/12)*(.55+.45*u)*255+.5|0;
      if(!a)continue;
      any=true;
      const st=[[0,C0],[.4,C1],[.75,C2],[1,C3]];let q=1;while(q<3&&u>st[q][0])q++;
      const[u0,cA]=st[q-1],[u1,cB]=st[q],f=Math.max(0,Math.min(1,(u-u0)/(u1-u0)));
      const r=cA[0]+(cB[0]-cA[0])*f,gr=cA[1]+(cB[1]-cA[1])*f,b=cA[2]+(cB[2]-cA[2])*f;
      const p=(iy*S+ix)*4;
      px[p]=r+.5|0;px[p+1]=gr+.5|0;px[p+2]=b+.5|0;px[p+3]=a;
    }
  }
  if(!any){setTimeout(()=>done(null,t));return t}

  // Escalat suau a 256x256 retallant el marge d'1 px
  og.putImageData(img,0,0);
  g.imageSmoothingEnabled=true;g.imageSmoothingQuality='high';
  g.drawImage(oc,P,P,N,N,0,0,256,256);

  // Màscara de bosc suavitzada (evita esglaons en ampliar més enllà del zoom 12)
  const mz=Math.min(z,12),k=2**(z-mz),mx=Math.floor(c.x/k),my=Math.floor(c.y/k),im=new Image();
  im.onload=()=>{
    g.globalCompositeOperation='destination-in';
    g.imageSmoothingEnabled=true;g.imageSmoothingQuality='high';
    const sw=256/k;
    g.drawImage(im,(c.x-mx*k)*sw,(c.y-my*k)*sw,sw,sw,0,0,256,256);
    done(null,t);
  };
  im.onerror=()=>{g.clearRect(0,0,256,256);done(null,t)};
  posaRaj(im,'mask_'+msk,mz,mx,my);
  return t;
}});
  L1.prob.addLayer(new PL({pane:'probP',minZoom:8,maxZoom:18,keepBuffer:2,updateWhenZooming:false}));probFade()}
// el color ja només és dins del bosc: de prop es fa una mica transparent perquè es vegi la foto
function probFade(){const p=map.getPane('probP');if(p)p.style.opacity=.8;
  // les dades del bosc són quadres de 30 m: de prop es difuminen una mica perquè no facin esglaons
  const z=map.getZoom(),bl=z<=12?0:Math.min(4,(z-12)*1.1);['probP','boscP'].forEach(n=>{const q=map.getPane(n);if(q)q.style.filter=bl?`blur(${bl.toFixed(1)}px)`:''})}   // la mateixa a tots els zooms: el color no canvia en ampliar
// Què diu la casella més propera d'un punt del mapa
function probHere(la,lo){
  if(!GEV.length)return'';let best=null,bd=1e9;GEV.forEach(s=>{const d=distKm(la,lo,s.lat,s.lng);if(d<bd){bd=d;best=s}});
  if(!best||bd>12)return'';const s=best,N=SPECIES[SP].nom.toLowerCase();
  const t=s._tv>0?`<b style="color:var(--go)">Avui, nota ${nNom(s._tv)} (${s._tv}) per aquí</b>`
    :s.state==='soon'?`<b style="color:var(--soon)">Aviat:</b> millor dia ${wdn(s.win.peak)} ${fmt(s.win.peak)}`
    :s.cold?`Va ploure, però després ha fet ${s.cold.hot?'massa calor':'fred'}: no surten`:'Per aquí encara falta aigua';
  return `<p class="small" style="margin:2px 0 6px">${t}</p>`}
window.__gev=()=>GEV;
/* És bosc? El mapa ho pinta amb el Mapa de cobertes de l'ICGC; en tocar un punt, es torna a preguntar a l'ICGC (1 m) per contrastar-ho */
let ICQ={h:''};
function icgcNom(c){
  const clar=/clars/i.test(c)?' clar':'';
  if(/aciculif/i.test(c))return['go',`Sí, és bosc${clar}: pinar o altres coníferes`];
  if(/esclerof/i.test(c))return['go',`Sí, és bosc${clar}: alzines o suros`];
  if(/caducif/i.test(c))return['go',`Sí, és bosc${clar}: roures, faigs o castanyers`];
  if(/^bosc|ribera/i.test(c))return['go','Sí, és bosc'];
  if(/matollar/i.test(c))return['soon','Matollar: no és bosc, potser amb algun pi'];
  return['no','No és bosc: '+c.charAt(0).toLowerCase()+c.slice(1)]}
// Pregunta a l'ICGC quina coberta hi ha en aquest punt (si és bosc, de quin tipus)
function icgcQuery(la,lo){
  const x=lo*20037508.34/180,y=Math.log(Math.tan(Math.PI/4+la*Math.PI/360))*6378137,d=3;
  return fetch(`https://geoserveis.icgc.cat/servei/catalunya/cobertes-sol/wms?SERVICE=WMS&VERSION=1.3.0&REQUEST=GetFeatureInfo&LAYERS=cobertes_2023&QUERY_LAYERS=cobertes_2023&CRS=EPSG:3857&BBOX=${x-d},${y-d},${x+d},${y+d}&WIDTH=3&HEIGHT=3&I=1&J=1&INFO_FORMAT=text/plain&STYLES=`)
    .then(r=>r.arrayBuffer()).then(b=>{let t;try{t=new TextDecoder('utf-8',{fatal:true}).decode(b)}catch(e){t=new TextDecoder('windows-1252').decode(b)}
      const m=t.match(/class = '(.*)'\s*$/m);if(!m)return"L'ICGC no té dades d'aquest punt.";
      const c=m[1].replace(/^[\d.]+\s*\(\d+\)\s*/,'').trim(),[k,txt]=icgcNom(c);
      return `<b style="color:${k==='go'?'var(--go)':k==='soon'?'var(--soon)':'var(--ink)'}">${esc(txt)}</b> <span class="muted">· ICGC</span>`})
    .catch(()=>"No s'ha pogut preguntar a l'ICGC.")}
function icgcAt(la,lo){
  ICQ={h:"Comprovant a l'ICGC si és bosc…"};const q=ICQ;paintIcgc();
  icgcQuery(la,lo).then(h=>{if(ICQ===q){ICQ.h=h;paintIcgc()}})}
function paintIcgc(){document.querySelectorAll('#mapcard [data-icgc]').forEach(e=>{if(e.innerHTML!==ICQ.h)e.innerHTML=ICQ.h})}
let TOP=[];
// Els 10 millors spots de l'espècie triada (cada espècie té les seves zones i la seva puntuació)
// (km: distància a casa; ara 0, perquè els spots són els del tros de mapa que mires)
const SCORE={
  ceps:(z,km)=>3*z.bo+z.acida+Math.min(z.ha,150)/150+Math.max(0,1-Math.abs(z.alt-450)/350)+(z.ob>=.3?.8:0)-(z.arbre==='avellaners'?1:0)-km/20-2*(z.emp||0)-Math.max(0,(z.pend||0)-18)/7,
  // espècies de pinar: mida, altura (trapezi de cada espècie), obaga, terra i pendent
  pinar:(z,km)=>{const S=SPECIES[SP].spot;return Math.min(z.ha,150)/150+1.2*trap(z.alt,S.alt)+(S.ob>=1?S.ob*z.ob:(z.ob>=.3?S.ob:0))+(S.calc?S.calc*z.calc:0)-km/20-2*(z.emp||0)-Math.max(0,(z.pend||0)-18)/7}};
function drawSpots(R){
  const on=L1.spots?!!L1.spots._map:store.get('capes',{cares:true,acid:true,spots:true}).spots;
  if(L1.spots)map.removeLayer(L1.spots);
  L1.spots=L.layerGroup();
  // tota Catalunya: es puntuen totes les zones una vegada per espècie i es mostren les 10 millors del que es veu
  R.sc=R.sc||{};if(!R.sc[SP])R.sc[SP]=R.zones.map(z=>(SCORE[SP]||SCORE.pinar)(z,0));const sc=R.sc[SP],vb=map.getBounds().pad(.02);
  const cand=R.zones.map((z,i)=>Object.assign({i,_s:sc[i]},z)).filter(z=>z.ha>=15&&vb.contains([z.lat,z.lng])).sort((a,b)=>b._s-a._s);
  TOP=[];for(const z of cand){if(MINE().some(t=>distKm(t.lat,t.lng,z.lat,z.lng)<1.5))continue;// els llocs propis ja els coneixeu
    if(TOP.every(b=>distKm(b.lat,b.lng,z.lat,z.lng)>3))TOP.push(z);if(TOP.length===10)break}
  TOP.forEach((z,n)=>{const col=z.ob>=.45?'#3468C8':z.so>=.45?'#E88430':'#C9A21E';
    L.marker([z.lat,z.lng],{icon:L.divIcon({className:'',html:`<div class="spotn" style="background:${col}">${n+1}</div>`,iconSize:[28,28],iconAnchor:[14,14]})})
     .on('click',ev=>{L.DomEvent.stopPropagation(ev);spotCard(z.i,n+1)}).addTo(L1.spots)});
  if(on)L1.spots.addTo(map);if(typeof legendSync==='function'&&$('#k-spots'))legendSync()}
function spotCard(i,n){const z=REG.zones[i],H=PREFS.home,km=distKm(H.lat,H.lng,z.lat,z.lng);
  const why=SP!=='ceps'?[`pinar de ${z.ha} ha`,z.ob>=.3?`${Math.round(z.ob*100)}% cara nord, que guarda la humitat`:`poca cara nord: s'asseca abans`,`${z.alt} m d'altura`]:[z.acida>=.9?'terra àcida':'terra àcida en part',z.bo>=.3?`${Math.round(z.bo*100)}% roure, alzina o avellaner`:`bosc de ${z.arbre}`,z.ob>=.3?`${Math.round(z.ob*100)}% cara nord, que guarda la humitat`:`poca cara nord: s'asseca abans`,Math.abs(z.alt-450)<150?`${z.alt} m, com el vostre lloc bo`:`${z.alt} m d'altura`];
  if(z.pend!=null)why.push(z.emp>=.25?`força costerut (${Math.round(z.emp*100)}% amb més de 25°)`:z.pend<=12?"terreny suau, s'hi camina bé":'pendent normal');
  if(tap)map.removeLayer(tap);tap=L.marker([z.lat,z.lng],{icon:L.divIcon({className:'',html:'<div class="tapmark"></div>',iconSize:[14,14],iconAnchor:[7,7]}),interactive:false}).addTo(map);
  $('#mapcard').innerHTML=`<div class="row"><strong style="font-family:var(--f-display);font-size:20px">Possible spot ${n?'nº '+n:''}</strong><span class="spacer"></span><span class="small">a ${km.toFixed(0)} km de ${esc(H.nom)}</span></div>
   ${tagsHtml(z.ob>=.45?0:z.so>=.45?4:8,SP!=='ceps'?(z.calc>=.5?2:z.acida>=.5?1:3):z.acida>=.5?1:3)}
   <p>${z.ha} ha de ${z.arbre} · <span class="mono">${z.alt} m</span> · ${Math.round(z.ob*100)}% cara nord, ${Math.round(z.so*100)}% cara sud</p>
   ${z.pend!=null?`<p><strong>Pendent</strong> mitjà <span class="mono">${z.pend}°</span>${z.emp>=.05?` · <span class="mono">${Math.round(z.emp*100)}%</span> massa costerut (més de 25°)`:' · gairebé res massa costerut'}</p>`:''}
   <p class="small">Per què surt: ${why.join(' · ')}. És un lloc per provar, no un lloc segur.</p>
   <div class="row"><a class="btn ghost" href="${gmDir(z.lat,z.lng)}" target="_blank" rel="noopener">Com arribar-hi</a><button class="btn ghost" data-zadd="${i}">Afegir als meus llocs</button></div>`;
  setTimeout(()=>$('#mapcard').scrollIntoView({behavior:'smooth',block:'nearest'}),50)}
// Dades de tota la zona per al punt tocat: R = cara, G = roca, B = arbre
// Dades de tota Catalunya per rajoles z11 (R = cara×28, G = roca×80, B = arbre×40): només es baixa el tros que cal
let RINFO=null;const INFOZ=11,INFOT={};
const t11x=lng=>(lng+180)/360*2**INFOZ,t11y=lat=>(1-Math.asinh(Math.tan(lat*Math.PI/180))/Math.PI)/2*2**INFOZ;
function infoTile(x,y){const k=x+'/'+y;
  if(!(k in INFOT))INFOT[k]=new Promise(res=>{const im=new Image();
    im.onload=()=>{const c=document.createElement('canvas');c.width=c.height=256;const g=c.getContext('2d',{willReadFrequently:true});g.drawImage(im,0,0);res(g.getImageData(0,0,256,256).data)};
    im.onerror=()=>res(null);rajoles().then(()=>posaRaj(im,'info',INFOZ,x,y))});
  return INFOT[k]}
async function regInfo(lat,lng){
  const fx=t11x(lng),fy=t11y(lat),x=Math.floor(fx),y=Math.floor(fy),d=await infoTile(x,y);if(!d)return null;
  const k=(Math.floor((fy-y)*256)*256+Math.floor((fx-x)*256))*4;return{sec:Math.round(d[k]/28),rock:Math.round(d[k+1]/80),tree:Math.round(d[k+2]/40)}}
function tagsHtml(sec,rock){
  const r=SP!=='ceps'?'':rock===1||rock===3?'<span class="tag2 t-acid">Terra àcida: bona</span>':rock===2?'<span class="tag2 t-calc">Terra calcària: no</span>':'<span class="tag2 t-unk">Roca sense dades</span>';
  const f=[7,0,1].includes(sec)?'<span class="tag2 t-ob">Cara nord</span>':[3,4,5].includes(sec)?'<span class="tag2 t-so">Cara sud</span>':sec===8?'<span class="tag2 t-pla">Pla</span>':`<span class="tag2 t-pla">Mira a l'${DIRS[sec]}</span>`;
  return `<div class="tags">${r}${f}</div>`}
const CEP_SVG=`<svg width="46" height="46" viewBox="0 0 48 48" aria-hidden="true">
 <defs><linearGradient id="pcap" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#8A5530"/><stop offset=".6" stop-color="#5A3219"/><stop offset="1" stop-color="#3A1F10"/></linearGradient>
 <linearGradient id="pstem" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#E6D8B8"/><stop offset=".5" stop-color="#FBF5E8"/><stop offset="1" stop-color="#D9C79F"/></linearGradient>
 <linearGradient id="pa" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#F57A3C"/><stop offset="1" stop-color="#D2401C"/></linearGradient><linearGradient id="pe" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#E2DBCB"/><stop offset=".42" stop-color="#FFFDF8"/><stop offset="1" stop-color="#CFC6B2"/></linearGradient></defs>
 <g transform="translate(8.5 0)">
 <g stroke="#fff" stroke-width="1.4" paint-order="stroke" stroke-linejoin="round">
  <path d="M13.5 31 C11.5 37 11.5 42 14 45 C17 47.3 25.5 47.3 28.5 45 C31 42 31 37 29 31Z" fill="url(#pstem)"/>
  <path d="M3.5 29.5 C3.5 18 12.5 10.5 21 10.5 C29.5 10.5 38.5 18 38.5 29.5 C38.5 31.8 36.8 33 34.5 33 H7.5 C5.2 33 3.5 31.8 3.5 29.5Z" fill="url(#pcap)"/>
 </g>
 <path d="M5.5 31.2 H36.5 C35.6 32.5 34.8 33 33.5 33 H8.5 C7.2 33 6.4 32.5 5.5 31.2Z" fill="#D9C98F"/>
 <g fill="none" stroke="#C9B48A" stroke-width=".8"><path d="M15 36 l3 2 3-2 3 2 3-2"/><path d="M14.5 40 l3.2 2 3.3-2 3.3 2 3.2-2"/></g>
 <ellipse cx="14.5" cy="18" rx="6" ry="2.8" transform="rotate(-28 14.5 18)" fill="#fff" opacity=".22"/>
 </g>
 <g transform="translate(-30.82 0.64) scale(0.986)"><g stroke="#fff" stroke-width="1.42" paint-order="stroke" stroke-linejoin="round"><path d="M33.4 39 C33.4 30.6 46.6 30.6 46.6 39Z" fill="url(#pa)"/><path d="M33.1 38.4 C32.8 44 35.6 47.4 40 47.4 C44.4 47.4 47.2 44 46.9 38.4 L45.2 40.2 L43.6 38.2 L41.8 40.4 L40 38.3 L38.2 40.4 L36.4 38.2 L34.8 40.2 Z" fill="url(#pe)"/></g><ellipse cx="43.4" cy="34.2" rx="2" ry=".9" transform="rotate(25 43.4 34.2)" fill="#fff" opacity=".35"/></g>
</svg>`;
// Rovelló vist una mica des de dalt: barret taronja amb anells i el centre enfonsat, làmines, peu curt amb clotets i una taca verda
function rovBody(id,stroke){const st=stroke?' stroke="#fff" stroke-width="1.4" paint-order="stroke" stroke-linejoin="round"':'';
  return `<defs><radialGradient id="${id}c" cx=".5" cy=".42" r=".62"><stop offset="0" stop-color="#B9480F"/><stop offset=".3" stop-color="#EE8530"/><stop offset=".85" stop-color="#F29440"/><stop offset="1" stop-color="#D9661F"/></radialGradient>
   <linearGradient id="${id}s" x1="0" x2="1"><stop offset="0" stop-color="#E38B42"/><stop offset=".5" stop-color="#F8BE7E"/><stop offset="1" stop-color="#D2762F"/></linearGradient></defs>
   <g${st}><path d="M17 27 C16.5 34 16 39 17.5 43.5 C19.5 45.6 28.5 45.6 30.5 43.5 C32 39 31.5 34 31 27Z" fill="url(#${id}s)"/>
   <path d="M3.6 21.5 C7.5 31 18 33.8 24 33.8 C30 33.8 40.5 31 44.4 21.5Z" fill="#F5A85C"/>
   <ellipse cx="24" cy="21" rx="20.6" ry="8.6" fill="url(#${id}c)"/></g>
   <g stroke="#D06E26" stroke-width=".75" opacity=".85"><path d="M9 26.5 L18.5 31.6 M14.5 29 L21.3 32.8 M39 26.5 L29.5 31.6 M33.5 29 L26.7 32.8 M24 30.4 V33.6"/></g>
   <g fill="none" stroke="#9E3D0D" stroke-opacity=".5" stroke-width="1.15"><ellipse cx="24" cy="21.3" rx="15.6" ry="6.3"/><ellipse cx="24" cy="21.6" rx="10.4" ry="4.2"/></g>
   <ellipse cx="24" cy="21.8" rx="5.2" ry="2.1" fill="#8E340A" opacity=".55"/>
   <ellipse cx="34.5" cy="18.4" rx="3.3" ry="1.4" fill="#5E7F3A" opacity=".6"/>
   <ellipse cx="14.5" cy="17.3" rx="5.8" ry="1.7" fill="#fff" opacity=".28"/>
   <g fill="#C2621F" opacity=".75"><ellipse cx="21" cy="36.2" rx="1.4" ry="1.8"/><ellipse cx="27.2" cy="39.4" rx="1.2" ry="1.6"/><ellipse cx="22.6" cy="41.6" rx="1" ry="1.3"/></g>`}
// Bolet genèric (barret rodó i peu), amb els colors de cada espècie
function capBody(id,o,stroke){const st=stroke?' stroke="#fff" stroke-width="1.4" paint-order="stroke" stroke-linejoin="round"':'';
  return `<defs><linearGradient id="${id}c" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${o.c1}"/><stop offset="1" stop-color="${o.c2}"/></linearGradient>
   <linearGradient id="${id}s" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="${o.s1}"/><stop offset=".5" stop-color="${o.s2}"/><stop offset="1" stop-color="${o.s1}"/></linearGradient></defs>
   <g${st}><path d="M18 27 C17 34 16.6 40 18.4 44.4 C20.6 46.6 27.4 46.6 29.6 44.4 C31.4 40 31 34 30 27Z" fill="url(#${id}s)"/>
   <path d="M4 28 C4 16 13 8.5 24 8.5 C35 8.5 44 16 44 28 C44 30.6 42 32 39.5 32 H8.5 C6 32 4 30.6 4 28Z" fill="url(#${id}c)"/></g>
   <path d="M6 30 H42 C41 31.4 40.2 32 38.8 32 H9.2 C7.8 32 7 31.4 6 30Z" fill="${o.g}"/>
   <ellipse cx="16" cy="16.5" rx="6.4" ry="2.8" transform="rotate(-28 16 16.5)" fill="#fff" opacity="${o.hl||.3}"/>${o.x||''}`}
const CAPS={
  hiv:{c1:'#A5B0BB',c2:'#5F6C7B',s1:'#DAD8CB',s2:'#F4F2E8',g:'#D9D6C2',x:'<g fill="#fff" opacity=".28"><ellipse cx="30" cy="15" rx="2.2" ry="1"/><ellipse cx="34" cy="20" rx="1.8" ry=".9"/></g>'},};
const capSvg=(k,w,id,stroke)=>`<svg width="${w}" height="${w}" viewBox="0 6 48 42" aria-hidden="true">${capBody(id,CAPS[k],stroke)}</svg>`;
const ROV_SVG=`<svg width="46" height="46" viewBox="0 0 48 48" aria-hidden="true">${rovBody('pr',true)}</svg>`;
let ROVN=0;const rovIcon=(w,id)=>`<svg width="${w}" height="${w}" viewBox="2 8 44 40" aria-hidden="true">${rovBody(id||'ri'+(++ROVN),false)}</svg>`;
let CEPN=0;
// cada icona amb els seus id: si no, quan la primera està amagada (display:none) els degradats no es pinten
const cepIcon=w=>{const id='ce'+(++CEPN);return `<svg width="${w}" height="${w}" viewBox="0 6 48 42" aria-hidden="true">${CEP_SVG.replace(/^<svg[^>]*>/,'').replace(/<\/svg>$/,'').replace(/stroke="#fff" stroke-width="1.4"/g,'stroke="none"').replace(/id="p(cap|stem|a|e)"/g,`id="${id}$1"`).replace(/url\(#p(cap|stem|a|e)\)/g,`url(#${id}$1)`)}</svg>`};
let ICN=0;const spIcon=(w,sp)=>{const k=sp||SP;return k==='rov'?rovIcon(w):CAPS[k]?capSvg(k,w,'ic'+k+(++ICN),false):cepIcon(w)};
const spPin=k=>k==='rov'?ROV_SVG:CAPS[k]?`<svg width="46" height="46" viewBox="0 2 48 46" aria-hidden="true">${capBody('pin'+k,CAPS[k],true)}</svg>`:CEP_SVG;
const COLS={nord:[52,104,200],sud:[232,132,48],eo:[214,186,64],pla:[150,150,140]};
const faceOf=sec=>[7,0,1].includes(sec)?'nord':[3,4,5].includes(sec)?'sud':sec===8?'pla':'eo';
const REGCOV=['ni bosc ni matolls','pinar','alzinar o suredes','roureda','matolls','avellaners'];
function srcLocal(){return{w:G.gw,h:G.gh,b:META.bounds,local:true,at(x,y){const i=y*G.gw+x;return{sec:G.sec[i],rock:G.rock[i],cov:coverName(G.cov[i]),rname:G.rdesc[i]>=0?META.rock_names[G.rdesc[i]]:'',elev:G.elev[i],slope:G.slope[i]}}}}
// Tros de les dades de Catalunya que cobreix una zona (per a "Com és la zona" dels llocs sense detall de 5 m)
async function srcReg(la0,la1,lo0,lo1){
  const xa=Math.floor(t11x(lo0)),xb=Math.floor(t11x(lo1)),ya=Math.floor(t11y(la1)),yb=Math.floor(t11y(la0));
  const w=(xb-xa+1)*256,h=(yb-ya+1)*256,data=new Uint8ClampedArray(w*h*4);let any=false;
  for(let i=0;i<data.length;i+=4)data[i]=224;   // sense dades = pla
  for(let y=ya;y<=yb;y++)for(let x=xa;x<=xb;x++){const t=await infoTile(x,y);if(!t)continue;any=true;
    for(let r=0;r<256;r++)data.set(t.subarray(r*1024,(r+1)*1024),(((y-ya)*256+r)*w+(x-xa)*256)*4)}
  if(!any)return null;
  const tl=v=>v/2**INFOZ*360-180,tla=v=>Math.atan(Math.sinh(Math.PI*(1-2*v/2**INFOZ)))*180/Math.PI;
  return{w,h,b:[[tla(yb+1),tl(xa)],[tla(ya),tl(xb+1)]],local:false,
    at(x,y){const k=(y*w+x)*4;return{sec:Math.round(data[k]/28),rock:Math.round(data[k+1]/80),cov:REGCOV[Math.round(data[k+2]/40)]||'altres',rname:'',elev:null,slope:null}}}}
// Detall de 5 m (relleu de l'IGN) al voltant dels vostres llocs
const DET5={};
async function srcDet(id){
  if(id in DET5)return DET5[id];
  try{const m=await j(`data/det/${id}.json`);const im=await new Promise((ok,ko)=>{const i=new Image();i.onload=()=>ok(i);i.onerror=ko;fotoUrl(`data/det/${id}.png`).then(u=>{i.src=u},ko)});
    const c=document.createElement('canvas');c.width=im.width;c.height=im.height;const x=c.getContext('2d',{willReadFrequently:true});x.drawImage(im,0,0);
    const data=x.getImageData(0,0,c.width,c.height).data;
    DET5[id]={w:c.width,h:c.height,b:m.bounds,lin:true,local:true,det:true,
      at(px,py,la,lo){const k=(py*this.w+px)*4;const ci=cellOf(la,lo);
        return{sec:Math.round(data[k]/28),slope:data[k+1],elev:data[k+2]+m.emin,
          rock:ci>=0?G.rock[ci]:0,cov:ci>=0?coverName(G.cov[ci]):'',rname:ci>=0&&G.rdesc[ci]>=0?META.rock_names[G.rdesc[ci]]:''}}}}
  catch(e){DET5[id]=null}
  return DET5[id]}
const DETCACHE={};
async function zoneDetail(s){
  if(cellOf(s.lat,s.lng)>=0&&!G.sec){try{await grid()}catch(e){return null}}
  const key=s.id+JSON.stringify(zones[s.id]||0);if(DETCACHE[key])return DETCACHE[key];
  const poly=zones[s.id],k=Math.cos(s.lat*Math.PI/180);
  const test=poly?(p=>pip(p,poly)):(([a,b])=>((a-s.lat)*111320)**2+((b-s.lng)*111320*k)**2<=600*600);
  let la0,la1,lo0,lo1;
  if(poly){la0=Math.min(...poly.map(p=>p[0]));la1=Math.max(...poly.map(p=>p[0]));lo0=Math.min(...poly.map(p=>p[1]));lo1=Math.max(...poly.map(p=>p[1]))}
  else{const dl=600/111320,dn=600/(111320*k);la0=s.lat-dl;la1=s.lat+dl;lo0=s.lng-dn;lo1=s.lng+dn}
  const det=await srcDet(s.id);const inDet=det&&la0>=det.b[0][0]&&la1<=det.b[1][0]&&lo0>=det.b[0][1]&&lo1<=det.b[1][1];
  const src=inDet?det:(cellOf(la0,lo0)>=0&&cellOf(la1,lo1)>=0)?srcLocal():await srcReg(la0,la1,lo0,lo1);if(!src)return null;
  const[[S,W],[N,E]]=src.b,X=x=>(x-W)/(E-W)*src.w,Y=y=>src.lin?(N-y)/(N-S)*src.h:(mY(N)-mY(y))/(mY(N)-mY(S))*src.h;
  const latOf=y=>src.lin?N-y/src.h*(N-S):(2*Math.atan(Math.exp(mY(N)-y/src.h*(mY(N)-mY(S))))-Math.PI/2)*180/Math.PI,lngOf=x=>W+x/src.w*(E-W);
  const x0=Math.max(0,Math.floor(X(lo0))),x1=Math.min(src.w-1,Math.ceil(X(lo1))),y0=Math.max(0,Math.floor(Y(la1))),y1=Math.min(src.h-1,Math.ceil(Y(la0)));
  if(x1<x0||y1<y0)return null;
  const cv=document.createElement('canvas');cv.width=x1-x0+1;cv.height=y1-y0+1;const cx=cv.getContext('2d');const im=cx.createImageData(cv.width,cv.height);
  const D={n:0,face:{nord:0,sud:0,eo:0,pla:0},cov:{},rk:[0,0,0,0],rock:{},emin:1e9,emax:-1e9,esum:0,ssum:0,local:src.local,poly:!!poly};
  for(let y=y0;y<=y1;y++)for(let x=x0;x<=x1;x++){
    const pla=latOf(y+.5),plo=lngOf(x+.5);if(!test([pla,plo]))continue;const c=src.at(x,y,pla,plo),f=faceOf(c.sec);
    D.n++;D.face[f]++;D.cov[c.cov]=(D.cov[c.cov]||0)+1;D.rk[c.rock]++;if(c.rname)D.rock[c.rname]=(D.rock[c.rname]||0)+1;
    if(c.elev!=null){D.emin=Math.min(D.emin,c.elev);D.emax=Math.max(D.emax,c.elev);D.esum+=c.elev;D.ssum+=c.slope}
    im.data.set([...COLS[f],f==='pla'?70:190],((y-y0)*cv.width+(x-x0))*4)}
  cx.putImageData(im,0,0);D.url=cv.toDataURL();D.bounds=[[latOf(y1+1),lngOf(x0)],[latOf(y0),lngOf(x1+1)]];D.det=!!src.det;
  return DETCACHE[key]=D}
function detailHtml(D){
  if(!D||!D.n)return '<p class="small">No tinc el terreny d\'aquesta zona. Si no hi ha cobertura, torna-ho a mirar quan n\'hi hagi.</p>';
  const pc=v=>Math.round(v/D.n*100);
  const bar=(l,v,c)=>`<div><span>${l}</span><span class="mono">${pc(v)}%</span><i><b style="width:${pc(v)}%;background:${c}"></b></i></div>`;
  const covs=Object.entries(D.cov).sort((a,b)=>b[1]-a[1]).filter(([k,v])=>k&&v/D.n>=.03).slice(0,5);
  const rocks=Object.entries(D.rock).sort((a,b)=>b[1]-a[1]).filter(([,v])=>v/D.n>=.05).slice(0,3);
  const acid=D.rk[1]+D.rk[3];
  delete D.cov[''];
  return `<p class="small">${D.poly?'La zona que heu marcat':'Cercle de 600 m al voltant del punt'}: tot el terreny, sigui bosc o no.${D.det?' Relleu de l’IGN cada 5 m.':''}</p>
   <strong>Cares</strong>
   <div class="bars">${bar('Cara nord (humida)',D.face.nord,'var(--obaga)')}${bar('Cara sud (seca)',D.face.sud,'var(--solana)')}${bar('Est o oest',D.face.eo,'#D6BA40')}${bar('Pla',D.face.pla,'#969690')}</div>
   ${covs.length?`<strong>Què hi ha</strong>
   <div class="bars">${covs.map(([n,v])=>bar(n.charAt(0).toUpperCase()+n.slice(1),v,'var(--moss)')).join('')}</div>`:''}
   ${SP==='ceps'?`   <strong>Terra</strong>
   <div class="tags">${acid?`<span class="tag2 t-acid">Àcida ${pc(acid)}%</span>`:''}${D.rk[2]?`<span class="tag2 t-calc">Calcària ${pc(D.rk[2])}%</span>`:''}${D.rk[0]&&pc(D.rk[0])>=5?`<span class="tag2 t-unk">Sense dades ${pc(D.rk[0])}%</span>`:''}</div>
   ${rocks.length?`<p class="small">Roca: ${rocks.map(([n,v])=>`${esc(n)} (${pc(v)}%)`).join(' · ')}</p>`:''}`:''}
   ${D.local&&D.emax>0?`<p><strong>Altura</strong> de <span class="mono">${D.emin}</span> a <span class="mono">${D.emax}</span> m (mitjana <span class="mono">${Math.round(D.esum/D.n)}</span> m) · pendent mitjà <span class="mono">${Math.round(D.ssum/D.n)}°</span></p>`:''}`}
const siteImg={};
// Els vostres llocs al mapa: un punt petit (verd ara, ambre aviat, gris encara no). El nom només surt de molt a prop.
// Tot va en una capa que es pot amagar ("Els meus llocs" a Capes). El relleu de colors de cada lloc només surt a la vista Terreny.
function drawPins(){
  if(!L1.llocs)L1.llocs=L.layerGroup();if(!L1.siteimg)L1.siteimg=L.layerGroup();
  L1.llocs.clearLayers();L1.siteimg.clearLayers();Object.keys(pins).forEach(k=>delete pins[k]);
  const col={go:'#2E8B4B',soon:'#C88A12',wait:'#8A9086'};
  if(!map.getPane('siteP'))map.createPane('siteP').style.zIndex=285;
  MINE().forEach(s=>{
    (zones[s.id]?L.polygon(zones[s.id],{color:'#fff',weight:1.2,opacity:.55,fill:false,interactive:false})
      :L.circle([s.lat,s.lng],{radius:600,color:'#fff',weight:1.2,opacity:.45,dashArray:'3 6',fill:false,interactive:false})).addTo(L1.llocs);
    pins[s.id]=L.marker([s.lat,s.lng],{icon:L.divIcon({className:'',html:`<div class="mpinw" title="${esc(s.name)}">${(v=>v!=null?`<b class="mpn n-${nNom(v)}">${v}</b>`:'')(dayV(s,TODAY))}<div class="mpin" style="--c:${col[s.state]}"><em>${esc(s.name)}</em></div></div>`,iconSize:[28,28],iconAnchor:[14,14]})})
      .on('click',e=>{L.DomEvent.stopPropagation(e);pinCard(s)}).addTo(L1.llocs)});
  syncSiteImg()}
function syncSiteImg(){if(!L1.siteimg||!map)return;const on=L1.cares&&L1.cares._map&&L1.llocs&&L1.llocs._map;
  if(on&&!L1.siteimg.getLayers().length)MINE().forEach(s=>zoneDetail(s).then(D=>{if(D)L.imageOverlay(D.url,D.bounds,{pane:'siteP',opacity:.85,className:'siteimg'}).addTo(L1.siteimg)}));   // el relleu fi només es baixa si es mira el Terreny
  on?L1.siteimg.addTo(map):map.removeLayer(L1.siteimg)}
function pinCard(s){setTimeout(()=>$('#mapcard').scrollIntoView({behavior:'smooth',block:'nearest'}),50);
  $('#mapcard').innerHTML=`<div class="row"><strong style="font-family:var(--f-display);font-size:20px">${esc(s.name)}</strong><span class="spacer"></span>${chip(s)}<span class="lloc-x"></span></div>
   <p>${s.state==='wait'?what(s):whatWin(s)}${(v=>v!=null?` Avui, nota <b>${v}</b>.`:'')(dayV(s,TODAY))}</p><p class="small">${s.zone.st.outside?esc(s.muni||''):`${Math.round(s.zone.st.obaga*100)}% cara nord · ${Math.round(s.zone.st.solana*100)}% cara sud`}</p>
   <div class="row"><button class="btn" data-open="${s.id}" data-from="mapa" style="flex:1">Obrir</button><a class="btn ghost" href="${gmDir(s.lat,s.lng)}" target="_blank" rel="noopener">Com arribar-hi</a></div>
   <div class="row"><span class="coords">${s.lat.toFixed(5)}, ${s.lng.toFixed(5)}</span><span class="spacer"></span><button class="btn ghost" data-draw="${s.id}">Marcar on busquem</button></div>`}
const gmDir=(a,b)=>`https://www.google.com/maps/dir/?api=1&destination=${a.toFixed(6)},${b.toFixed(6)}`;
const gmPt=(a,b)=>`https://www.google.com/maps/search/?api=1&query=${a.toFixed(6)},${b.toFixed(6)}`;
function onMapClick(e){
  if(drawing){drawPts.push([e.latlng.lat,e.latlng.lng]);drawMarks.push(L.marker(e.latlng,{icon:L.divIcon({className:'',html:'<div class="vtx"></div>',iconSize:[12,12],iconAnchor:[6,6]}),interactive:false}).addTo(map));
    if(drawLine)map.removeLayer(drawLine);drawLine=L.polyline(drawPts,{color:'#7A2E8E',weight:3}).addTo(map);$('#dfin').disabled=drawPts.length<3;return}
  let i=cellOf(e.latlng.lat,e.latlng.lng);if(i>=0&&!G.sec){i=-1;const t0=e.latlng;grid().then(()=>{if(tap&&tap.getLatLng().equals(t0)&&$('#mapcard').textContent.trim())onMapClick(e)}).catch(()=>{})}   // el detall fi arriba després
  setTimeout(()=>$('#mapcard').scrollIntoView({behavior:'smooth',block:'nearest'}),50);
  if(tap)map.removeLayer(tap);tap=L.marker(e.latlng,{icon:L.divIcon({className:'',html:'<div class="tapmark"></div>',iconSize:[14,14],iconAnchor:[7,7]}),interactive:false}).addTo(map);
  icgcAt(e.latlng.lat,e.latlng.lng);
  const tools=`<p class="small icgc" data-icgc></p>`+probHere(e.latlng.lat,e.latlng.lng)+`<div class="row"><span class="coords">${e.latlng.lat.toFixed(5)}, ${e.latlng.lng.toFixed(5)}</span><span class="spacer"></span><a class="btn ghost" href="${gmPt(e.latlng.lat,e.latlng.lng)}" target="_blank" rel="noopener">Google Maps</a><button class="btn ghost" data-addhere="${e.latlng.lat.toFixed(6)},${e.latlng.lng.toFixed(6)}">Afegir lloc</button></div>`;
  if(i<0){$('#mapcard').innerHTML=`<strong>Aquí</strong><p class="small">Mirant…</p>${tools}`;
    regInfo(e.latlng.lat,e.latlng.lng).then(ri=>{if(!ri){$('#mapcard').innerHTML=`<strong>Aquí</strong><p class="small">Fora de Catalunya o al mar: aquí no tinc roca ni cares, però la pluja sí que funciona.</p>${tools}`;return}
      const ar=['','pinar','alzinar o suredes','roureda','matolls','avellaners'][ri.tree]||'ni bosc ni matolls';
      $('#mapcard').innerHTML=`<strong>Aquí</strong>${tagsHtml(ri.sec,ri.rock)}<p>${ar}</p>${SP!=='ceps'?(ri.tree===1?`<p class="small" style="color:var(--go);font-weight:700">Pinar: bon lloc per a ${SPECIES[SP].nom.toLowerCase()}.</p>`:''):ri.tree&&(ri.rock===1||ri.rock===3)&&ri.tree!==1?'<p class="small" style="color:var(--go);font-weight:700">Bon lloc: arbres i terreny àcid com els que volen aquestes espècies.</p>':''}${tools}`});return}
  // a prop dels vostres llocs, la cara surt del relleu de 5 m
  let secD=null;for(const d of Object.values(DET5)){if(!d)continue;const[[S5,W5],[N5,E5]]=d.b;const la=e.latlng.lat,lo=e.latlng.lng;if(la>S5&&la<N5&&lo>W5&&lo<E5){const px=Math.floor((lo-W5)/(E5-W5)*d.w),py=Math.floor((N5-la)/(N5-S5)*d.h);secD=d.at(px,py,la,lo).sec;break}}
  const sec=secD!=null?secD:G.sec[i],face=sec===8?'terreny pla':[7,0,1].includes(sec)?'<b class="t-obaga">obaga</b>':[3,4,5].includes(sec)?'<b class="t-solana">solana</b>':`mira a l'${DIRS[sec]}`;
  const rk=['sense dades','àcida','calcària','barrejada'][G.rock[i]];
  const fit=goodTree(G.cov[i])&&(G.rock[i]===1||G.rock[i]===3);
  const rdn=G.rdesc[i]>=0?META.rock_names[G.rdesc[i]]:'';
  $('#mapcard').innerHTML=`<strong>Aquí</strong>${tagsHtml(sec,G.rock[i])}<p>${coverName(G.cov[i])} · <span class="mono">${G.elev[i]} m</span></p>${rdn?`<p class="small">Roca: ${esc(rdn)}</p>`:''}${SP!=='ceps'?(coverName(G.cov[i])==='pinar'?`<p class="small" style="color:var(--go);font-weight:700">Pinar: bon lloc per a ${SPECIES[SP].nom.toLowerCase()}.</p>`:''):fit?'<p class="small" style="color:var(--go);font-weight:700">Bon lloc: arbres i terreny àcid com els que volen aquestes espècies.</p>':''}${tools}`}
function startDraw(id){
  drawing=id;drawPts=[];if(tap){map.removeLayer(tap);tap=null}
  $('#mapcard').innerHTML=`<strong>Marca on busqueu a ${esc(SITES.find(s=>s.id===id).name)}</strong><p class="small">Toca el mapa al voltant de la zona (mínim 3 punts).</p>
   <div class="row"><button class="btn" id="dfin" disabled style="flex:1">Fet</button><button class="btn ghost" id="dcan">Cancel·la</button></div>`;
  const end=()=>{drawing=null;drawMarks.forEach(m=>map.removeLayer(m));drawMarks=[];if(drawLine)map.removeLayer(drawLine);drawLine=null};
  $('#dcan').onclick=()=>{end();$('#mapcard').innerHTML=''};
  $('#dfin').onclick=async()=>{const s=SITES.find(x=>x.id===drawing);zones[s.id]=drawPts.slice();store.set('zones',zones);end();
    try{await grid()}catch(e){}s.zone=zonaDe(s);evalAt(s);drawPins();pinCard(s)}}
let REG=null;const REGS={};
async function region(){const k=SPECIES[SP].region;if(!REGS[k]){try{REGS[k]=await j(k)}catch(e){REGS[k]={zones:[],bounds:META.bounds}}}return REG=REGS[k]}
/* ---------- Distàncies i rumbs ---------- */
const DIR8=['N','NE','E','SE','S','SO','O','NO'];
function distKm(a,b,c,d){const R=6371,t=x=>x*Math.PI/180,dl=t(c-a),dn=t(d-b);const h=Math.sin(dl/2)**2+Math.cos(t(a))*Math.cos(t(c))*Math.sin(dn/2)**2;return 2*R*Math.asin(Math.sqrt(h))}
function bearing(a,b,c,d){const t=x=>x*Math.PI/180;const y=Math.sin(t(d-b))*Math.cos(t(c)),x=Math.cos(t(a))*Math.sin(t(c))-Math.sin(t(a))*Math.cos(t(c))*Math.cos(t(d-b));return DIR8[Math.round(((Math.atan2(y,x)*180/Math.PI)+360)%360/45)%8]}
/* ---------- COM FUNCIONA ---------- */
const ROV_QUE=`<div class="card how"><h3>Què busquem</h3>
     <ul><li><strong>Rovelló</strong> (<em>Lactarius sanguifluus</em> i <em>L. vinosus</em>): làtex vermell vinós.</li><li><strong>Pinetell</strong> (<em>Lactarius deliciosus</em>): làtex taronja.</li></ul>
     <p>Viuen sempre amb pins: sense pins no n'hi ha. El rovelló prefereix terra calcària i el pinetell, terra àcida, però tots dos surten en molts terrenys. Per això el mapa busca pinars, sigui quina sigui la roca.</p></div>`;
function rovRecerca(){return `<div class="card how"><h3>Què diu la recerca</h3>
     <p><strong>Quanta pluja?</strong> Una pluja seguida, no una tempesta sola sobre terra seca: uns <strong>20–30 litres en pocs dies</strong>.</p>
     <p><strong>Quina temperatura?</strong> Són de tardor i volen temperatures suaus: de <strong>10 a 20 °C</strong>, millor cap als 12–15 °C. Si la tardor ve massa calorosa, s'aturen encara que hagi plogut, i després de la primera setmana de glaçades la collita cau.</p>
     <p><strong>Quants dies tarden?</strong> Els primers, <strong>8–15 dies</strong> després de la pluja. Cada tanda dura unes dues setmanes, i si torna a ploure sense glaçar, en surt una altra.</p>
     <p><strong>Quan?</strong> De setembre a desembre, sobretot d'octubre a novembre. Les obagues comencen abans.</p>
     <p class="small">Xifres de guies i de boletaires; estudis amb números exactes n'hi ha pocs. Aquesta regla encara no està provada amb sortides vostres: apunteu-les al diari.</p></div>
   ${rovDies()}`}
const MESOS_C=['','gener','febrer','març','abril','maig','juny','juliol','agost','setembre','octubre','novembre','desembre'];
const mesosTxt=ms=>{const o=[...ms].sort((a,b)=>(a<7?a+12:a)-(b<7?b+12:b));return `de ${MESOS_C[o[0]]} a ${MESOS_C[o[o.length-1]]}`};
// Rovellons: la nota diària
function rovDies(){const R=RULE;
  return `<div class="card how"><h3>Nota dels rovellons</h3>
     <p>Els rovellons no surten en una tanda curta: mentre la terra guarda la humitat, en van sortint durant setmanes. Per això, cada dia té una <strong>nota de 0 a 100</strong>:</p>
     <ul><li><strong>Humitat</strong>: se suma la pluja de cada dia i la d'abans es va assecant (a la meitat cada ${R.half} dies). Amb ${R.hlo} l o menys no és res; amb ${R.hhi} l o més ja n'hi ha de sobra.</li>
     <li>Compta la humitat de fa <strong>${R.lag} dies</strong>, que és el que triguen a sortir.</li>
     <li><strong>Temperatura</strong> mitjana dels últims 10 dies: de 10 a 16 °C és ideal; per sota de 6 o per sobre de 20 °C, res.</li>
     <li><strong>Època</strong>: de setembre a gener, el millor d'octubre i novembre. I les nits de gelada resten punts.</li></ul>
     <p><strong>Dia de rovellons</strong> és un dia de 35 o més. Els colors són els del mapa, de més clar a més fosc: <strong>beix</strong> (35–54, fluixa), <strong style="color:#A9784A">marró mitjà</strong> (55–74, normal) i <strong style="color:#8A5530">marró fosc</strong> (75 o més, bona).</p>
     <p class="small">Ajustat amb dues sortides reals. Són poques: apunteu-ne més, també les de zero. No es compta la pluja prevista: només la que ja ha caigut.</p></div>`}
// Regla de les altres espècies, amb els números de cada una
function diesCard(){const R=RULE,N=SPECIES[SP].u[1];
  return `<div class="card how"><h3>Dies de ${N}</h3>
     <ul><li>Si en ${R.span} dies seguits cauen ${R.mm} litres o més, ${mesosTxt(R.months)}…</li>
     <li>…i els dies després de la pluja la mitjana està entre ${R.minT} i ${R.maxT} °C (és quan creixen)…</li>
     <li>…el <strong>millor dia</strong> és ${R.wait} dies després, i hi ha ${N} del dia ${R.wait-R.before} al ${R.wait+R.after}.</li>
     <li>Si el bosc és sobretot obaga, ${R.obagaBonus} dies més al final.</li></ul>
     <p class="small">Regla provisional: encara no l'hem provada amb sortides vostres. Apunteu-les al diari, també les de zero, i es podrà ajustar.</p></div>`}
function genQue(){const S=SPECIES[SP],I=S.info;
  return `<div class="card how"><h3>Què busquem: ${S.nom.toLowerCase()}</h3>
     ${I.tipus?`<p>Aquí van junts tres bolets de pinar que surten a la mateixa època i amb el mateix temps:</p><ul>${I.tipus.map(([n,d])=>`<li><strong>${n}</strong>: ${d}</li>`).join('')}</ul>`:''}
     <ul><li><strong>On:</strong> ${I.arbre}</li><li><strong>Quan:</strong> ${I.epoca}</li><li><strong>Altura:</strong> ${I.alt}</li><li><strong>Pluja:</strong> ${I.pluja}</li><li><strong>Temperatura:</strong> ${I.temp}</li><li><strong>Gelades:</strong> ${I.gel}</li></ul>
     <p class="small">Fitxa orientativa feta amb dades de guies i de BoletRadar.cat. Cap bolet es menja sense identificar-lo bé: davant del dubte, no el collis.</p></div>`}
const genRecerca=()=>diesCard();
function renderCom(){
  $('#s-com').innerHTML=`
   <button class="back" data-back>${ico('esq',20)}Tornar</button>
   <h2 class="lead">Com ho sap, i fins on te’n pots refiar</h2>
   <div class="segur">${ico('avis',22)}<p><b>L'app no identifica bolets ni diu si se'n poden menjar.</b> Només calcula quan i on és més probable que n'hi hagi. Davant de qualsevol dubte, no te'l mengis: ensenya'l a algú que en sàpiga.</p></div>
   ${encertaHtml()}
   ${SP==='ceps'?`   <div class="card how"><h3>Què busquem</h3>
     <ul><li><strong>Cep negre</strong> (<em>Boletus aereus</em>)</li><li><strong>Cep d'estiu</strong> (<em>Boletus aestivalis</em>)</li><li><strong>Ou de reig</strong> (<em>Amanita caesarea</em>)</li></ul>
     <p>Són espècies termòfiles, de calor. Surten en terrenys àcids (granit, pissarra, gresos), amb roures, alzines, alzines sureres i avellaners. Per això el mapa mira la roca i el tipus d'arbre.</p></div>`:SP==='rov'?ROV_QUE:genQue()}
   <div class="card how"><h3>Avisos</h3><p>Cada matí es mira la pluja dels vostres llocs. Quan n'ha caigut prou arriba un avís al mòbil, i un altre el dia abans del millor dia. Només de ceps i rovellons.</p>
     <ol style="margin:0;padding-left:20px;display:flex;flex-direction:column;gap:6px">
       <li>Instal·la <strong>ntfy</strong>: <a href="https://play.google.com/store/apps/details?id=io.heckel.ntfy" target="_blank" rel="noopener">Android</a> · <a href="https://apps.apple.com/app/ntfy/id1625396347" target="_blank" rel="noopener">iPhone</a></li>
       <li>Toca <strong>+</strong> i escriu <span class="mono" style="color:var(--ink)">${AVIS_TEMA}</span> <button class="btn ghost" data-copytema>Copia</button></li>
       <li>Subscriu-t'hi i deixa que t'enviï notificacions.</li></ol></div>
   <div class="card how"><h3>Obaga i solana</h3>
     <p>A partir d'un model del relleu, per a cada punt miro cap a on baixa el terreny. Si baixa cap al nord (nord, nord-est o nord-oest) és <b class="t-obaga">obaga</b>, i si baixa cap al sud, <b class="t-solana">solana</b>. Només ho pinto on el mapa de l'ICGC diu que hi ha bosc.</p></div>
   ${SP==='ceps'?`   <div class="card how"><h3>Què diu la recerca</h3>
     <p><strong>Quanta pluja?</strong> Perquè es "moguin" calen uns <strong>15–25 litres en 2–5 dies</strong>. Millor si el terra ja estava humit d'una pluja anterior: per amarar-lo bé, 40–100 litres en una o dues setmanes. Una ruixada d'estiu sola no n'hi ha prou.</p>
     <p><strong>Quina temperatura?</strong> Són espècies de calor. Surten després d'un període càlid, sovint quan una tempesta freda cau sobre terra calenta. Ideal: nits per sobre de 10–12 °C i dies entre 18 i 24 °C. Amb màximes de més de 28–30 °C s'aturen, i amb màximes de menys de 10 °C no creixen. Les vostres dues sortides bones (2022 i 2026) van tenir una mitjana d'uns 18 °C.</p>
     <p><strong>Quants dies tarden a sortir?</strong></p>
     <ul><li>Cep negre: 7–10 dies després d'una pluja forta.</li><li>Ceps en general: 10–15 dies després de la pluja més forta.</li><li>Ou de reig: 15–22 dies.</li><li>Les vostres sortides: 11 dies (2026) i 16–17 dies (2022).</li></ul>
     <p><strong>Quant duren?</strong> Cada cep passa de botó a adult en 3–7 dies (2–3 si fa calor i humitat) i al cap d'una setmana ja es fa malbé. Amb calor, els cucs i els llimacs se'l mengen abans. La tanda sencera d'una pluja dura uns 10–15 dies.</p>
     <p class="small">La majoria d'aquestes xifres són de boletaires experts i de guies italianes i espanyoles. Estudis científics amb números exactes per a aquestes espècies n'hi ha molt pocs. Per això el vostre diari és tan important.</p></div>
   <div class="card how"><h3>Dies de bolets</h3>
     <p>Regla provisional, feta expressament perquè encerti les dues sortides bones que coneixem (25 d'octubre de 2022 i 17 d'octubre de 2026). Que les encerti no demostra res: caldrà veure què fa amb les pròximes.</p>
     <ul><li>Si en ${RULE.span} dies seguits cauen ${RULE.mm} litres o més…</li>
     <li>…i els dies <strong>després</strong> de la pluja la temperatura mitjana passa de ${RULE.minT} °C (és quan creixen: si fa fred, no surten, encara que plogués amb calor)…</li>
     <li>…el <strong>millor dia</strong> és ${RULE.wait} dies després del primer dia que es passa el llindar, i hi ha bolets del dia ${RULE.wait-RULE.before} al ${RULE.wait+RULE.after}.</li>
     <li>Si el bosc és sobretot obaga, ${RULE.obagaBonus} dia més al final.</li></ul>
     <p><strong>Per què 5 dies i no 10?</strong> Les dues bones sortides que coneixem, totes dues al mateix lloc, van ser 15 dies (2026) i 17 dies (2022) després de la primera pluja forta. La mitjana és 16. La recerca diu el mateix: els ceps surten sobretot 13–15 dies després de la pluja més forta, i cada cep és bo pocs dies abans de fer-se malbé. Per això la finestra és 16 ± 2 dies: cobreix tot el que hem vist amb un dia de marge per banda i passa d'uns 40 dies possibles per temporada a uns 18.</p></div>`:SP==='rov'?rovRecerca():genRecerca()}
   <div class="card how"${SP==='rov'?' hidden':''}><h3>Com de bona és la tanda</h3>
     <p>Els dies de color diuen <strong>quan</strong>. La nota (de 0 a 100) diu si les condicions són bones; <strong>no diu quants en trobareu</strong>: el dia de la nota 100 en vau collir 8, i el de la nota 46, 20. Es fa amb aquestes coses:</p>
     <ul><li><strong>Pluja</strong> de tot l'episodi: amb ${SPECIES[SP].forca.mm[0]} l no n'hi ha gaire; amb ${SPECIES[SP].forca.mm[1]} l o més, ja n'hi ha prou.</li>
     <li><strong>Temperatura</strong> mitjana mentre creixen: ideal entre ${SPECIES[SP].forca.t[1]} i ${SPECIES[SP].forca.t[2]} °C; per sota de ${SPECIES[SP].forca.t[0]} o per sobre de ${SPECIES[SP].forca.t[3]} °C, res.</li>
     <li><strong>Època</strong>: cada mes té el seu pes (els millors: ${Object.entries(SPECIES[SP].forca.mes).filter(([,v])=>v>=.9).map(([m])=>MESOS_C[m]).join(' i ')}).</li>
     <li><strong>Gelades</strong>: cada nit a −2 °C o menys mentre creixen resta punts (si es tenen les temperatures mínimes d'aquells dies).</li></ul>
     <p><strong>Bona</strong> (60 o més), <strong>normal</strong> (35–59) o <strong>fluixa</strong> (menys de 35). Les fluixes no s'ensenyen: el 31 d'octubre de 2026, amb 24, no hi havia ceps.${SP==='ceps'?` Amb les vostres sortides: la tanda del 2 d'octubre (8 ceps) treu 100, la del 2022 (20 ceps) 46, i la del 18 d'octubre (0 ceps el 31) només 24, perquè va créixer amb 14 °C i ja de novembre.`:' Encara no hi ha sortides de rovellons per comprovar-ho.'}</p></div>
   <div class="card how"><h3>D'on surt la pluja</h3>
     <p>Pluja estimada per a cada lloc, de models d'alta resolució (d'1 a 3 km), via Open-Meteo. Cada cop que obres l'app es baixen els últims dies i la previsió de 7 dies. Sense connexió es fa servir l'última que tenies, i si té més de dos dies l'app t'ho diu. És pluja calculada, no mesurada al bosc: pot fallar força en una tempesta petita, i si falla la pluja, falla la nota. Al calendari de cada lloc pots tirar enrere fins al 2016 per veure si la regla hauria encertat.</p></div>
   <div class="card how"><h3>Ajustar la regla</h3>
     <p class="small">Mou els números i mira als calendaris si els dies de color coincideixen amb els dies que vau trobar ${SPECIES[SP].u[1]}.</p>
     ${(SP==='rov'?[['half','Vida mitjana de la humitat','dies',3,20],['lag','Retard entre la pluja i els rovellons','dies',0,10],['hlo','Humitat que no és res','l',5,40],['hhi','Humitat que ja és de sobra','l',30,120]]:[['mm','Pluja mínima','l',10,80],['span','En quants dies','dies',1,7],['minT','Temperatura mínima després de la pluja','°C',0,22],...(RULE.maxT!=null?[['maxT','Temperatura màxima després de la pluja','°C',8,28]]:[]),['wait','Millor dia (dies després de la pluja)','dies',5,30],['before','Marge abans','dies',0,7],['after','Marge després','dies',0,10],['obagaBonus','Dies extra si és obaga','dies',0,6]])
       .map(([k,l,u,a,b])=>`<div class="slider"><label for="r-${k}">${l}</label><output id="o-${k}">${RULE[k]} ${u}</output><input type="range" id="r-${k}" data-k="${k}" data-u="${u}" min="${a}" max="${b}" value="${RULE[k]}"></div>`).join('')}
     <button class="btn ghost" id="rreset" style="align-self:flex-start">Tornar a la regla provisional</button></div>`;
  document.querySelectorAll('#s-com .card.how').forEach(c=>{const h=c.querySelector('h3'),d=document.createElement('details');d.className='how';d.hidden=c.hidden;d.innerHTML='<summary></summary><div class="how-c"></div>';d.firstChild.append(h);d.lastChild.append(...c.childNodes);c.replaceWith(d)});
  $('#s-com').querySelectorAll('input[data-k]').forEach(inp=>inp.oninput=()=>{RULE[inp.dataset.k]=+inp.value;$('#o-'+inp.dataset.k).textContent=inp.value+' '+inp.dataset.u;store.set(SPECIES[SP].key,RULE);SITES.forEach(evalAt)});
  $('#rreset').onclick=()=>{store.set(SPECIES[SP].key,{});RULE=loadRule();SITES.forEach(evalAt);renderCom()}}

/* ---------- Navegació ---------- */
let mapBuilt=false,lastTab='llocs',screen='llocs';
// El mapa ocupa tot el que queda entre a dalt i les pestanyes: així arrossegar mou el mapa, no la pàgina
function mapFill(){const m=$('#map');if(!m||screen!=='mapa')return;const tb=document.querySelector('.tabs'),bx=m.closest('.mapbox');
  if(bx)bx.style.bottom=(tb?tb.offsetHeight:0)+'px';m.style.height='100%';window.scrollTo(0,0);if(map)map.invalidateSize()}
window.addEventListener('resize',()=>{clearTimeout(mapFill.t);mapFill.t=setTimeout(mapFill,120)});
function show(t){
  if(!show.torna&&history.state&&(history.state.s!==t||(t==='fitxa'&&history.state.id!==cur.id)))history.pushState({s:t,id:t==='fitxa'?cur.id:null,from:t==='fitxa'?cur.from:null},'');
  screen=t;document.body.dataset.screen=t;
  if(t!=='ruta'){const rr=$('#s-ruta');if(rr)rr.innerHTML=''}
  if(t!=='mapa'&&typeof L1!=='undefined'&&L1.recOn){recMode(false);const mc=$('#mapcard');if(mc)mc.innerHTML=''}
  wakeSet(!!REC&&wakeWant);   // la pantalla En ruta no es deixa amagada (duplicaria botons)
  document.querySelectorAll('.screen').forEach(s=>s.hidden=s.id!=='s-'+t);
  if(t==='llocs'||t==='mapa'||t==='diari'){lastTab=t;document.querySelectorAll('.tabs button').forEach(b=>b.dataset.t===t?b.setAttribute('aria-current','page'):b.removeAttribute('aria-current'))}
  if(t==='llocs')renderLlocs();
  if(t==='diari')renderDiari();
  if(t==='mapa'){const first=!mapBuilt;if(!mapBuilt){buildMap();mapBuilt=true}else drawPins();setTimeout(()=>{mapFill();if(first&&!L1.moved)L1.fit()},30)}
  if(t==='com')renderCom();
  if(t==='plan')renderPlan();
  if(t==='ruta')renderRuta();
  if(t==='cotxe')renderCotxe();else if(cW!=null)cotxeTanca();
  paintRec();
  window.scrollTo(0,0)}
function setSpecies(k){
  if(!SPECIES[k])return;SP=k;store.set('sp',k);RULE=loadRule();SITES.forEach(evalAt);form=null;
  document.querySelectorAll('[data-sp]').forEach(b=>b.setAttribute('aria-pressed',b.dataset.sp===k));
  document.documentElement.dataset.species=k;
  if(mapBuilt)drawPins();
  if(mapBuilt){if(tap){map.removeLayer(tap);tap=null}$('#mapcard').innerHTML='';region().then(drawSpots);drawProb();if(L1.acid)mapView(store.get('vista','ara'))}
  if(screen==='fitxa')renderFitxa();else show(screen)}
$('#spsw').innerHTML=SHOW.map(k=>`<button data-sp="${k}" aria-pressed="${k===SP}">${spIcon(22,k)}${SPECIES[k].nom}</button>`).join('');
setSpecies(SP);
// En obrir: si del bolet triat no n'hi ha i de l'altre sí, s'ensenya l'altre
function triaBolet(){const has=()=>MINE().some(x=>x.state!=='wait'),o0=SP;if(!has()){for(const k of SHOW){if(k===o0)continue;setSpecies(k);if(has())break}if(!has())setSpecies(o0)}}
triaBolet();
document.addEventListener('click',e=>{
  document.querySelectorAll('details.more[open]').forEach(d=>{if(!d.contains(e.target))d.removeAttribute('open')});   // el menú ⋯ es tanca en tocar fora
  const spb=e.target.closest('[data-sp]');if(spb){setSpecies(spb.dataset.sp);return}
  const os=e.target.closest('[data-onsoc]');if(os){if(!navigator.geolocation){$('#mapcard').innerHTML='<p>Aquest mòbil no deixa saber on ets.</p>';return}os.classList.add('busy');
    navigator.geolocation.getCurrentPosition(p=>{const ll=[p.coords.latitude,p.coords.longitude];os.classList.remove('busy');L1.moved=true;map.setView(ll,12);
      if(L1.me)map.removeLayer(L1.me);L1.me=L.circleMarker(ll,{radius:8,color:'#fff',weight:3,fillColor:'#2F67A6',fillOpacity:1}).addTo(map)},
      ()=>{os.classList.remove('busy');$('#mapcard').innerHTML="<p>No s'ha pogut saber on ets. Mira que el mòbil deixi fer servir la ubicació.</p>"},{enableHighAccuracy:true,timeout:15000});return}
  if(e.target.closest('[data-mclose]')){$('#mapcard').innerHTML='';if(tap){map.removeLayer(tap);tap=null}if(L1.recOn)recMode(false);return}
  const r3=e.target.closest('[data-rec3d]');if(r3){const r=getRec(r3.dataset.rec3d);if(r)(r.track?open3D(r):recMap(r));return}
  const cp=e.target.closest('[data-capes]');if(cp){const pn=$('#s-mapa .laypanel');pn.hidden=!pn.hidden;document.querySelectorAll('[data-capes]').forEach(b=>b.setAttribute('aria-expanded',!pn.hidden));return}
  if(e.target.closest('[data-gomap]')){show('mapa');return}
  if(e.target.closest('[data-godiari]')){show('diari');return}
  if(e.target.closest('[data-quireset]')){store.set('qui','');renderDiari();return}
  const t=e.target.closest('.tabs button');if(t){show(t.dataset.t);return}
  if(e.target.closest('#howbtn')){show('com');return}
  if(e.target.closest('[data-goplan]')){show('plan');return}
  const bo=e.target.closest('[data-bol]');if(bo){if(bo.dataset.bol==='altre'){altreOpen=!altreOpen;renderRuta()}else recBolet(bo.dataset.bol);return}
  const bn=e.target.closest('[data-boln]');if(bn&&REC){const p=REC.pts[+bn.dataset.boln];p.n=(p.n||1)+1;saveRec();recMsg=`${bNom(p)} ×${p.n}`;renderRuta();return}
  const bd=e.target.closest('[data-boldel]');if(bd&&REC){const[p]=REC.pts.splice(+bd.dataset.boldel,1);saveRec();recMsg=`Esborrat: ${bNom(p)}`;renderRuta();return}
  if(e.target.closest('[data-goruta]')){show('ruta');return}
  if(e.target.closest('[data-gocotxe]')){cotxeObre();return}
  if(e.target.closest('[data-negre]')){negre();return}
  const ca=e.target.closest('[data-cotxeaqui]');if(ca){ca.disabled=true;ca.textContent='Mirant on ets…';fix(10,20000).then(f=>{if(f){cotxePosa(f);cFix=f;avis('Cotxe apuntat · ±'+f.acc+' m')}else avis("No s'ha pogut saber on ets. Mira que el mòbil deixi fer servir la ubicació.",'mal');if(screen==='cotxe')renderCotxe()});return}
  const pq=e.target.closest('[data-plud]');if(pq){PLU.dies=+pq.dataset.plud;store.set('pluja',PLU.dies);pintaPluja();return}
  if(e.target.closest('[data-plutot]')){PLU.tot=!PLU.tot;pintaPluja();return}
  const di=e.target.closest('[data-dia]');if(di){posaDia(+di.dataset.dia);return}
  const au=e.target.closest('[data-apunta]');if(au){const s=SITES.find(x=>x.id===au.dataset.apunta);if(!spOf(s).includes(SP))setSpecies(spOf(s).find(k=>SHOW.includes(k)));const now=new Date();openSite(s.id,'diari');form={d:dstr(TODAY),n:0,h:'',est:[],nota:''};renderFitxa();$('#s-fitxa .sheet').scrollIntoView({block:'start'});return}
  if(e.target.closest('[data-copiafes]')){copiaFes();return}
  if(e.target.closest('[data-copiaposa]')){$('#copin').click();return}
  if(e.target.closest('[data-goclau]')){ghOpen=!ghOpen;renderDiari();if(ghOpen)$('#ghcard').scrollIntoView({block:'center'});return}
  if(e.target.closest('[data-cua]')){buidaCua();return}
  if(e.target.closest('[data-refresca]')){refresca(true);return}
  if(e.target.closest('[data-wake]')){wakeWant=!wakeWant;store.set('wake',wakeWant);wakeMsg='';e.target.closest('[data-wake]').setAttribute('aria-pressed',wakeWant);wakeSet(wakeWant);return}
  if(e.target.closest('[data-recmapnow]')){if(REC)recMap(REC);return}
  const re=e.target.closest('[data-recend]');if(re){if(re.dataset.sure){recEnd()}else{re.dataset.sure='1';re.textContent='Segur?';setTimeout(()=>{if(re.isConnected){delete re.dataset.sure;re.textContent='Acaba'}},4000)}return}
  const rg=e.target.closest('[data-recgpx]');if(rg){const gi=$('#gpxin');if(gi){gi.dataset.i=rg.dataset.recgpx;gi.click()}return}
  const rd=e.target.closest('[data-recdel]');if(rd){rd.closest('details')&&rd.closest('details').setAttribute('open','');if(rd.dataset.sure){const k=RECS.findIndex(x=>x.id===rd.dataset.recdel);if(k>=0)RECS.splice(k,1);saveRec();if(screen==='diari')renderDiari();else renderRuta()}else{rd.dataset.sure='1';rd.textContent='Segur?';rd.style.color='var(--soon)';setTimeout(()=>{if(rd.isConnected){delete rd.dataset.sure;rd.textContent='Esborra';rd.style.color=''}},4000)}return}
  const rx=e.target.closest('[data-recdiscard]');if(rx){if(rx.dataset.sure){REC=null;recMsg='';saveRec();paintRec();show('diari')}else{rx.dataset.sure='1';rx.textContent="Segur? Es perden els bolets d'aquesta sortida";setTimeout(()=>{if(rx.isConnected){delete rx.dataset.sure;rx.textContent='Descarta la sortida (sense desar-la)'}},4000)}return}
  const rf=e.target.closest('[data-recfocus]');if(rf&&L1.recB){recFit(L1.recB[rf.dataset.recfocus]);return}
  const rm=e.target.closest('[data-recmap]');if(rm){const r=getRec(rm.dataset.recmap);if(r)recMap(r);return}
  const rs=e.target.closest('[data-recsend]');if(rs){const r=getRec(rs.dataset.recsend);if(r)recShare(r);return}
  const pd=e.target.closest('[data-pld]');if(pd){const d=+pd.dataset.pld;PLAN.days=PLAN.days.includes(d)?PLAN.days.filter(x=>x!==d):[...PLAN.days,d].sort();renderPlan();return}
  const pk=e.target.closest('[data-plkm]');if(pk){PLAN.km=+pk.dataset.plkm;renderPlan();return}
  if(e.target.closest('[data-plgeo]')){if(!navigator.geolocation){PLAN.msg='Aquest mòbil no deixa saber on ets.';renderPlan();return}PLAN.msg='Buscant on ets…';renderPlan();
    navigator.geolocation.getCurrentPosition(p=>{PLAN.pt={lat:p.coords.latitude,lng:p.coords.longitude,name:'on ets'};PLAN.msg='';planRun()},()=>{PLAN.msg="No s'ha pogut saber on ets.";renderPlan()},{enableHighAccuracy:false,timeout:15000});return}
  const pm=e.target.closest('[data-plmap]');if(pm){planMap(+pm.dataset.plmap);return}
  const zf=e.target.closest('[data-zoom]');if(zf){lightbox(zf.dataset.zoom,+zf.dataset.i);return}
  const ap=e.target.closest('[data-addph]');if(ap){const fi=$('#phin');fi.dataset.key=ap.dataset.addph;fi.click();return}
  const ae=e.target.closest('[data-ambed]');if(ae){dEdit=ae.dataset.ambed;renderDiari();const i=$('[data-ambf] input');if(i)i.focus();return}
  const o=e.target.closest('[data-open]');if(o){openSite(o.dataset.open,o.dataset.from);return}
  if(e.target.closest('[data-back]')){show(screen==='fitxa'?cur.from:screen==='cotxe'&&REC?'ruta':lastTab);return}
  const dy=e.target.closest('[data-day]');if(dy){selDay=+dy.dataset.day;$('#s-fitxa').querySelectorAll('.day.sel').forEach(x=>x.classList.remove('sel'));dy.classList.add('sel');$('#daynote').innerHTML=dayNote(cur,selDay);return}
  const cb=e.target.closest('[data-cal]');if(cb&&!cb.disabled){calOff=Math.min(0,calOff+ +cb.dataset.cal);renderFitxa();return}
  if(e.target.closest('[data-newvisit]')){const now=new Date();form={d:dstr(TODAY),n:0,h:`${String(now.getHours()).padStart(2,'0')}:${String(now.getMinutes()).padStart(2,'0')}`,est:[],nota:''};renderFitxa();return}
  if(e.target.closest('[data-cancel]')){form=null;renderFitxa();return}
  if(e.target.closest('[data-save]')){const nv={d:$('#fdate').value||dstr(TODAY),site:cur.id,sp:SP,n:form.n,h:$('#fh').value,est:form.est,nota:$('#fnota').value.trim()};propies.push(nv);const be=saveVisits();demanaPersistencia();
    if(GH.tok())alaCua({t:'visita',v:nv});if(be)avis('Sortida desada');form=null;renderFitxa();return}
  const dv=e.target.closest('[data-delvis]');if(dv){const k=propies.findIndex(v=>vKey(v)===dv.dataset.delvis);if(k<0)return;const v=propies.splice(k,1)[0],cua0=CUA;CUA=CUA.filter(o=>!(o.v&&vKey(o.v)===vKey(v)));saveCua();saveVisits();renderFitxa();
    avis('Sortida esborrada','','Desfés',()=>{propies.push(v);CUA=cua0;saveCua();saveVisits();if(screen==='fitxa')renderFitxa()});return}
  if(e.target.closest('[data-showmap]')){const s=cur;L1.moved=true;show('mapa');setTimeout(()=>{map.invalidateSize();map.setView([s.lat,s.lng],15);pinCard(s)},60);return}
  const ah=e.target.closest('[data-addhere]');if(ah){const[la,lo]=ah.dataset.addhere.split(',').map(Number);
    $('#mapcard').innerHTML=`<strong>Lloc nou</strong><form id="addf" class="sheet"><div><label for="addn">Nom</label><input id="addn" maxlength="40" required style="font:inherit;color:var(--ink);background:var(--surface2);border:1px solid var(--line);border-radius:10px;padding:9px;width:100%;box-sizing:border-box"></div><button class="btn">Desa el lloc</button></form><p class="small">Es guarda en aquest mòbil.</p>`;
    $('#addn').focus();$('#addf').onsubmit=ev=>{ev.preventDefault();const ex=store.get('extra',[]);ex.push({sp:[SP],id:'x'+Date.now().toString(36),name:$('#addn').value.trim()||'Lloc nou',muni:'',lat:la,lng:lo});store.set('extra',ex);store.set('obre','llocs');location.reload()};return}
  const dl=e.target.closest('[data-delsite]');if(dl){if(dl.dataset.sure){store.set('extra',store.get('extra',[]).filter(x=>x.id!==dl.dataset.delsite));location.reload()}else{dl.dataset.sure='1';dl.textContent='Toca un altre cop per esborrar-lo'}return}
  const ct=e.target.closest('[data-copytema]');if(ct){(navigator.clipboard?navigator.clipboard.writeText(AVIS_TEMA):Promise.reject()).then(()=>{ct.textContent='Copiat'}).catch(()=>{ct.textContent=AVIS_TEMA});return}
  const za=e.target.closest('[data-zadd]');if(za){const z=REG.zones[+za.dataset.zadd];const H=PREFS.home;const ex=store.get('extra',[]);
    ex.push({sp:[SP],id:'x'+Date.now().toString(36),name:`Zona a ${distKm(H.lat,H.lng,z.lat,z.lng).toFixed(0)} km (${bearing(H.lat,H.lng,z.lat,z.lng)})`,muni:'',lat:z.lat,lng:z.lng});store.set('extra',ex);store.set('obre','llocs');location.reload();return}
  const dr=e.target.closest('[data-draw]');if(dr){const s=SITES.find(x=>x.id===dr.dataset.draw);map.setView([s.lat,s.lng],15);startDraw(s.id);return}
});
// La pluja es baixa de fons. En arribar, es refan les notes sense moure la pantalla ni tocar cap formulari a mig fer.
async function refresca(aMa){const prim=!DADES.t;if(aMa)DADES.t=0;const p=loadWX();if(screen==='llocs')pintaEstat();const nou=await p;
  if(nou){SITES.forEach(buildSeries);SITES.forEach(evalAt);if(prim&&!aMa)triaBolet();if(screen==='llocs')renderLlocs();else if(screen==='fitxa'&&!form){const y=scrollY;renderFitxa();scrollTo(0,y)}else if(screen==='mapa')drawPins()}
  else if(screen==='llocs'){if(DADES.error&&DADES.vell>NOSE)renderLlocs();else pintaEstat()}
  if(aMa)avis(nou?'Pluja al dia':"No s'ha pogut baixar la pluja. Mira la connexió.",nou?'':'mal')}
history.replaceState({s:'llocs'},'');
// La llum del fons va d'esquerra a dreta amb les hores, com el sol
const llum=()=>{const d=new Date();document.documentElement.style.setProperty('--llum-x',((d.getHours()+d.getMinutes()/60)/24*100).toFixed(1)+'%')};llum();setInterval(llum,6e5);
addEventListener('popstate',e=>{const o=document.querySelector('.lbox [data-lb=x],.v3d .x');if(o||document.getElementById('negre')){if(o)o.click();else document.getElementById('negre').remove(),document.body.classList.remove('no-scroll');history.pushState(e.state?{s:screen,id:cur&&cur.id,from:cur&&cur.from}:null,'');return}
  const h=e.state;if(!h)return;show.torna=true;try{if(h.s==='fitxa'){const x=SITES.find(q=>q.id===h.id);if(x)openSite(x.id,h.from);else show('llocs')}else if(h.s==='cotxe')cotxeObre();else show(h.s)}finally{show.torna=false}});
addEventListener('keydown',e=>{if((e.key==='Enter'||e.key===' ')&&e.target.matches&&e.target.matches('[role=button]')){e.preventDefault();e.target.click()}});
show('llocs');if(REC)recWatchStart();paintRec();refresca();buidaCua();
if(SITES.some(s=>s.zone.falta))grid().then(()=>{SITES.forEach(s=>{if(s.zone.falta)s.zone=zonaDe(s)});SITES.forEach(evalAt);if(screen==='llocs')renderLlocs()}).catch(()=>{});
// L'app es queda oberta dies: en tornar-hi, si ha canviat el dia es refà tot; si no, es mira si hi ha pluja nova
const avuiDebo=()=>{const d=new Date();return dnum(`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`)};
function desperta(){if(document.visibilityState!=='visible')return;llum();if(avuiDebo()!==TODAY&&!REC&&!form&&!dEdit){location.reload();return}refresca();buidaCua();miraVersio();miraClau()}
document.addEventListener('visibilitychange',desperta);addEventListener('online',()=>refresca());addEventListener('pageshow',e=>{if(e.persisted)desperta()});
if('serviceWorker' in navigator){navigator.serviceWorker.register('sw.js').catch(()=>{});
  // versió nova ja baixada: s'ofereix, no s'imposa (podries estar gravant)
  navigator.serviceWorker.addEventListener('message',e=>{if(e.data==='nova'&&!REC)avis('Hi ha una versió nova de l’app','','Obre-la',()=>location.reload())});
  setTimeout(miraVersio,1500);
  // les dades tancades també es deixen al mòbil per al bosc (se'n desa la còpia tancada)
  navigator.serviceWorker.ready.then(async r=>r.active.postMessage({desa:await Promise.all(['meta','hist','llocs','prefs','zones','diari','rutes'].map(x=>onEs(`data/${x}.json`)).concat(onEs('data/grid.bin')))})).catch(()=>{})}
// Si algú ha posat una clau nova del tot, aquest mòbil només té dades velles: ho diu i torna a demanar la contrasenya
async function miraClau(){if(navigator.onLine===false||REC)return;try{const c=await llegeixClau();if(c.id===K.id||REC)return;
  avis('La família ha canviat la contrasenya','mal','Entra',async()=>{await DB.fes('kv','readwrite',o=>o.delete('clau')).catch(()=>{});location.reload()})}catch(e){}}
setTimeout(miraClau,2500);
function miraVersio(){const c=navigator.serviceWorker&&navigator.serviceWorker.controller;if(c&&navigator.onLine!==false)c.postMessage('mira')}
})();
