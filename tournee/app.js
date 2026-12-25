{
const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const APERCU = !!window.claude || /claude/.test(location.hostname) || /[?&]apercu/.test(location.search);
const IGN = 'https://data.geopf.fr', CLE = 'kb-tournee-1';
const uid = () => Math.random().toString(36).slice(2, 9);
const jour = (d = new Date()) => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
const eur = (n, k = 0) => n.toLocaleString('fr-FR', { minimumFractionDigits: k, maximumFractionDigits: k }) + ' €';
const num = v => { const n = parseFloat(String(v).replace(',', '.')); return isFinite(n) ? n : 0; };
const hm = s => { s = Math.round(s / 60) * 60; s = ((s % 86400) + 86400) % 86400; return String(Math.floor(s / 3600)).padStart(2, '0') + ':' + String(Math.floor(s % 3600 / 60)).padStart(2, '0'); };
const duree = s => { const m = Math.round(s / 60); return m < 60 ? m + ' min' : Math.floor(m / 60) + ' h ' + String(m % 60).padStart(2, '0'); };
const sec = () => { const d = new Date(); return d.getHours() * 3600 + d.getMinutes() * 60 + d.getSeconds(); };
const pl = (n, m) => n + ' ' + m + (n > 1 ? 's' : '');
const MOTIFS = ['Absent', 'Mis en relais', 'Refusé', 'Fermé', 'Adresse introuvable', 'Pas eu le temps'];

const REG = { veh: { t: 'fourgon', h: 2.6, l: 2.1, L: 6, p: 3.5 }, sansPeage: false, sansAuto: false, sansChemin: true, coteClient: false, depart: null, pauseH: '', pauseMin: 0, retour: 'depot', heure: '08:30', service: 3, gps: 'kb', tomtom: '', equipe: '', secteur: '', coefTemps: 100, conso: 9, gazole: 1.9, frais: 0, quai: 60, mode: 'jour', tarif: 400, objectif: 230, sms: 'Bonjour, votre livreur : je passe vers {heure}. Si vous êtes absent, répondez à ce message.' };
const neuve = () => ({ id: uid(), date: jour(), stops: [], legs: null, optimisee: false, demarree: null, heure: null, avant: null, gain: null, kmPlus: 0 });
let S = { reg: { ...REG }, t: neuve(), hist: [], memo: {} };
try { const x = JSON.parse(localStorage.getItem(CLE)); if (x && x.t) S = { ...S, ...x, reg: { ...REG, ...x.reg } }; if (S.reg.equipe === undefined || !S.v2) { S.reg.gps = 'kb'; S.v2 = 1; } if (S.reg.sms === 'Bonjour, KB Transport : je passe vous livrer vers {heure}. Si vous êtes absent, répondez à ce message.') S.reg.sms = REG.sms; } catch {}
let plein = false;
const garde = () => { try { localStorage.setItem(CLE, JSON.stringify(S)); plein = false; } catch { if (!plein && !APERCU) toast('Mémoire du téléphone pleine : la tournée ne s\'enregistre plus'); plein = true; } };
const T = () => S.t, R = () => S.reg;
const aFaire = () => T().stops.filter(s => s.st === 'todo');
const pos = s => ({ lat: s.lat, lon: s.lon });
let moi = null, vue = 'T';

// ---------- Trajets ----------
const cache = new Map();
const cle = (a, b) => a.lon.toFixed(5) + ',' + a.lat.toFixed(5) + '>' + b.lon.toFixed(5) + ',' + b.lat.toFixed(5);
(T().legs || []).forEach(l => cache.set(l.k, l));
let calage = 1;
const vit = () => (Nav.VEH[R().veh?.t] || Nav.VEH.fourgon).v;
function recale() { const r = []; for (const l of cache.values()) if (l.e > 60) r.push(l.t / l.e); if (r.length > 4) { r.sort((a, b) => a - b); calage = Math.min(2, Math.max(.6, r[r.length >> 1])); } }
function leg(a, b) { if (a.lat == null || b.lat == null) return { d: 0, t: 0, est: true }; const v = cache.get(cle(a, b)); if (v) return v; const e = Calc.estime(a, b); return { d: e.d, t: e.t * calage, est: true }; }
const origine = () => { const ici = T().ici, d = T().stops.filter(s => s.st !== 'todo' && s.at && s.lat != null).sort((a, b) => a.at - b.at).pop(); return T().demarree && ici && (!d || ici.at > d.at) ? { lat: ici.lat, lon: ici.lon } : T().demarree && d ? pos(d) : R().depart; };
const arrivee = () => R().retour === 'depot' ? R().depart : null;

function simplifie(P, tol = 6) { // Douglas-Peucker : garde la forme de la route à quelques mètres près
  if (P.length < 3) return P; const kx = 111320 * Math.cos(P[0][1] * Math.PI / 180), g = new Uint8Array(P.length); g[0] = g[P.length - 1] = 1; const pile = [[0, P.length - 1]];
  while (pile.length) { const [a, b] = pile.pop(); let m = 0, k = -1; const ax = P[a][0] * kx, ay = P[a][1] * 111320, dx = P[b][0] * kx - ax, dy = P[b][1] * 111320 - ay, n = dx * dx + dy * dy; for (let i = a + 1; i < b; i++) { const x = P[i][0] * kx - ax, y = P[i][1] * 111320 - ay, t = n ? Math.max(0, Math.min(1, (x * dx + y * dy) / n)) : 0, d = Math.hypot(x - t * dx, y - t * dy); if (d > m) { m = d; k = i; } } if (m > tol) { g[k] = 1; pile.push([a, k], [k, b]); } }
  return P.filter((_, i) => g[i]);
}
async function route(pts) { // jusqu'à 17 points par appel
  const f = p => p.lon.toFixed(6) + ',' + p.lat.toFixed(6);
  const u = `${IGN}/navigation/itineraire?resource=bdtopo-osrm&profile=car&optimization=fastest&start=${f(pts[0])}&end=${f(pts.at(-1))}` + (pts.length > 2 ? '&intermediates=' + pts.slice(1, -1).map(f).join('|') : '') + '&getSteps=false&geometryFormat=geojson&distanceUnit=meter&timeUnit=second';
  const c = new AbortController(), to = setTimeout(() => c.abort(), 15000);
  let j; try { const r = await fetch(u, { signal: c.signal }); if (!r.ok) throw Error(r.status); j = await r.json(); } finally { clearTimeout(to); }
  const g = j.geometry.coordinates; let i = 0;
  if (j.portions.length !== pts.length - 1) throw Error('réponse incomplète');
  j.portions.forEach((p, k) => {
    let e = g.length - 1;
    if (k < j.portions.length - 1) { const [x, y] = p.end.split(',').map(Number); e = i; while (e < g.length - 1 && (Math.abs(g[e][0] - x) > 2e-6 || Math.abs(g[e][1] - y) > 2e-6)) e++; }
    const seg = g.slice(i, e + 1);
    const K = cle(pts[k], pts[k + 1]);
    cache.set(K, { k: K, c: Nav.cote(seg.map(c => ({ lon: c[0], lat: c[1] })), pts[k + 1]), d: p.distance, t: p.duration, e: Calc.estime(pts[k], pts[k + 1]).t, g: simplifie(seg).map(c => [+c[1].toFixed(5), +c[0].toFixed(5)]) });
    i = e;
  });
}
async function vraies(pts) { // complète les trajets inconnus le long d'un ordre ; vrai si tout est connu
  if (APERCU) return false;
  const lots = [];
  for (let i = 0; i < pts.length - 1;) {
    if (cache.has(cle(pts[i], pts[i + 1]))) { i++; continue; }
    let j = i + 1; while (j < pts.length - 1 && j - i < 16) j++;
    while (j > i + 1 && cache.has(cle(pts[j - 1], pts[j]))) j--;
    lots.push(pts.slice(i, j + 1)); i = j;
  }
  let ok = true;
  for (let i = 0; i < lots.length; i += 3) {
    const debut = Date.now();
    await Promise.all(lots.slice(i, i + 3).map(l => route(l).catch(() => { ok = false; })));
    if (!ok) break;
    const w = 700 - (Date.now() - debut); if (i + 3 < lots.length && w > 0) await pause(w); // sous les 5 appels/s autorisés
  }
  recale(); return ok;
}
const pause = ms => new Promise(r => setTimeout(r, ms));
const parcours = L => [origine(), ...L.map(pos), ...(arrivee() ? [arrivee()] : [])].filter(p => p && p.lat != null);

function heureBase() { if (T().demarree) { return sec(); } const h = Calc.min(T().heure || R().heure); return (h ?? 510) * 60; }
const colle = (a, b) => a && b && Calc.dist(a, b) < 60;
const pause0 = t0 => { const h = Calc.min(R().pauseH); return h != null && R().pauseMin > 0 && h * 60 > t0 - 60 ? { h: h * 60, d: R().pauseMin * 60 } : null; };
// Rythme réel : temps mis entre les derniers arrêts, comparé à ce qui était prévu. 1 = comme prévu.
function rythme() {
  if (!T().demarree) return 1; const F = T().stops.filter(s => s.st !== 'todo' && s.at && s.lat != null && !s.gaz).sort((a, b) => a.at - b.at).slice(-9); let vrai = 0, prevu = 0, n = 0; const k = R().coefTemps / 100 * vit();
  for (let i = 1; i < F.length; i++) { const v = (F[i].at - F[i - 1].at) / 1000, p = leg(F[i - 1], F[i]).t * k + (F[i].srv || R().service) * 60; if (v > p * 3 + 900) continue; vrai += v; prevu += p; n++; } // un trou trop long, c'est une pause : on l'ignore
  return n < 3 ? 1 : Math.min(1.8, Math.max(.6, 1 + (vrai / prevu - 1) * Math.min(1, n / 5)));
}
const kT = () => R().coefTemps / 100 * vit() * rythme();
const sPlace = (s, ry) => (s.srv ? s.srv : R().service * ry) * 60; // minutes choisies par le livreur : respectées telles quelles
function calculs() { // heures de passage, km restants
  const L = aFaire(); let t = heureBase(), p = origine(), d = 0, est = false; const k = kT(), ry = rythme(); let z = pause0(t);
  L.forEach((s, i) => {
    if (p) { const l = leg(p, s); let v = l.t * k; if (!i && T().demarree) { // déjà en route vers cet arrêt : on ne compte que ce qui reste
      const der = Math.max(T().ici?.at || 0, ...T().stops.map(x => x.at || 0)); v = moi && Date.now() - (moi.at || 0) < 120000 ? Math.min(v * 1.5, Calc.estime(moi, s).t * calage * k) : der ? Math.max(Math.min(v, 60), v - (Date.now() - der) / 1000) : v; }
    t += v; d += l.d; if (l.est && l.d > 1) est = true; s._r = l; } if (z && t >= z.h) { t += z.d; z = null; }
    const de = Calc.min(s.de), a = Calc.min(s.a);
    s._att = de != null && t < de * 60 ? de * 60 - t : 0; t += s._att; s._eta = t; s._tard = a != null && t > a * 60 + 59;
    t += sPlace(s, ry) * (i && colle(L[i - 1], s) ? .6 : 1); p = s;
  });
  if (p && arrivee()) { const l = leg(p, arrivee()); t += l.t * k; d += l.d; if (l.est && l.d > 1) est = true; }
  return { L, fin: t, d, est };
}
function kmFaits() { let d = 0, p = R().depart; T().stops.filter(s => s.st !== 'todo' && s.at).sort((a, b) => a.at - b.at).forEach(s => { if (p) d += leg(p, s).d; p = s; }); return d; }
const kmTotal = () => (kmFaits() + calculs().d) / 1000;

function gardeLegs() { const P = parcours(aFaire()), l = []; for (let i = 0; i < P.length - 1; i++) { const v = cache.get(cle(P[i], P[i + 1])); if (v) l.push(v); }
  const F = [R().depart, ...T().stops.filter(s => s.at && s.lat != null).sort((a, b) => a.at - b.at)].filter(Boolean); for (let i = 0; i < F.length - 1; i++) { const v = cache.get(cle(F[i], F[i + 1])); if (v) l.push(v); }
  T().legs = l; }

const ouSuisJe = () => new Promise(o => { if (!T().demarree || APERCU || !navigator.geolocation) return o(null); navigator.geolocation.getCurrentPosition(p => o(p.coords.accuracy < 150 ? { lat: p.coords.latitude, lon: p.coords.longitude, at: Date.now() } : null), () => o(null), { enableHighAccuracy: true, timeout: 5000, maximumAge: 20000 }); });
async function majHeures() { // mêmes arrêts, même ordre : seulement les routes, les kilomètres et les heures d'arrivée
  const A = aFaire(); if (!A.length) return toast('Aucun arrêt à livrer'); if (!R().depart) return demandeDepart(majHeures);
  const avant = T().optimisee || T().demarree ? calculs().fin : null; attente('Mise à jour des adresses', 'Ordre conservé', .2); const ici = await ouSuisJe(); if (ici) T().ici = ici;
  const flous = aFaire().filter(s => !s.gaz && (s.lat == null || /réseau|localisée/.test(s.doute))); let k = 0; for (const s of flous) { attente('Mise à jour des adresses', ++k + ' sur ' + flous.length, k / flous.length * .5); try { await situe(s); exacte(s); } catch {} }
  const perdu = aFaire().find(s => s.lat == null); if (perdu) { garde(); fini(); rendu(true); toast('Une adresse reste introuvable : corrige-la'); return ficheStop(perdu.id); } attente('Mise à jour des heures', 'Ordre conservé', .7);
  const ok = await vraies(parcours(aFaire())); T().optimisee = true; T().gain = null; numerote(); gardeLegs(); garde(); fini(); rendu(true); const c = calculs(), e = avant == null ? 0 : Math.round((c.fin - avant) / 60), tard = c.L.filter(s => s._tard).length;
  toast(`${ok || APERCU ? 'Heures à jour' : 'Pas de réseau, heures estimées'} : fin à ${hm(c.fin)}${Math.abs(e) > 1 ? ` (${e > 0 ? '+' : '−'}${duree(Math.abs(e) * 60)})` : ''}${tard ? ', ' + pl(tard, 'arrêt') + ' trop tard' : ''}`);
}
async function optimiser() {
  const L = aFaire().filter(s => s.lat != null), sans = aFaire().filter(s => s.lat == null);
  if (sans.length) { toast(pl(sans.length, 'adresse') + ' à corriger avant de calculer'); return ficheStop(sans[0].id); }
  if (!R().depart) return demandeDepart(optimiser);
  if (L.length < 2) { await vraies(parcours(L)); gardeLegs(); return rendu(); }
  attente('Calcul de la tournée', pl(L.length, 'arrêt'), .05); const ici = await ouSuisJe(); if (ici) T().ici = ici; await pause(40);
  const pts = [origine(), ...L.map(pos), ...(arrivee() ? [arrivee()] : [])], n = L.length, fin = !!arrivee(), k = kT(), ry = rythme(), t0 = heureBase();
  const at = L.map(s => { const d = Calc.min(s.de), a = Calc.min(s.a); return { de: d == null ? null : d * 60, a: a == null ? null : a * 60, srv: sPlace(s, ry), rang: s.rang ?? 1 }; }); at.pause = pause0(t0);
  const mat = () => pts.map(a => pts.map(b => a === b ? 0 : leg(a, b).t * k));
  const ordrePts = o => [pts[0], ...o.map(i => pts[i]), ...(fin ? [pts[n + 1]] : [])];
  let o = L.map((_, i) => i + 1), reel = true, meilleur = null;
  // On optimise sur estimation, on demande les vraies routes de cet ordre, on recommence avec : l'ordre se cale sur le terrain.
  const tours = APERCU ? 1 : 6;
  for (let i = 0; i < tours; i++) {
    const r = Calc.optimise(mat(), at, t0, fin, i ? 700 : 1500, o); o = r.o;
    attente('Calcul de la tournée', APERCU ? pl(n, 'arrêt') : 'Vérification sur les vraies routes', .15 + .8 * i / tours);
    await pause(20);
    reel = await vraies(ordrePts(o));
    const c = Calc.cout(o, mat(), at, t0, fin, Infinity);
    const stable = meilleur && meilleur.o.join() === o.join();
    if (!meilleur || c < meilleur.c) meilleur = { o, c };
    if (!reel || stable) break;
  }
  o = meilleur.o;
  const avant = ordrePts(L.map((_, i) => i + 1)), apres = ordrePts(o), som = (P, x) => P.slice(1).reduce((a, p, i) => a + leg(P[i], p)[x], 0);
  T().gain = T().optimisee ? null : { d: som(avant, 'd') - som(apres, 'd'), t: som(avant, 't') - som(apres, 't') };
  T().avant = T().stops.map(s => s.id);
  T().stops = [...T().stops.filter(s => s.st !== 'todo'), ...o.map(i => L[i - 1])];
  T().optimisee = true; numerote(); gardeLegs(); garde(); fini(); rendu(true);
  toast(reel || APERCU ? 'Tournée optimisée' : 'Optimisée sans réseau : distances estimées', 'Annuler', () => { const m = new Map(T().stops.map(s => [s.id, s])); T().stops = T().avant.map(i => m.get(i)).filter(Boolean); T().optimisee = false; T().gain = null; numerote(); garde(); rendu(true); });
}
// Le numéro écrit sur le colis ne bouge plus dès que le chargement a commencé
// L'identifiant (A1, A2… D9) est donné une fois et ne bouge plus : c'est lui qu'on écrit sur le colis. Le numéro, lui, suit l'ordre de passage.
const ALPHA = 'ABCDEFGHJKLMNPQRSTUVWXYZ', code = i => { const l = Math.floor(i / 9); return (l >= 24 ? ALPHA[Math.floor(l / 24) - 1] : '') + ALPHA[l % 24] + (i % 9 + 1); };
function identifie() { const t = T(), pris = new Set(t.stops.map(s => s.ident).filter(Boolean)); t.idn = t.idn || 0; for (const s of t.stops) if (!s.gaz && !s.ident) { let c; do c = code(t.idn++); while (pris.has(c)); s.ident = c; pris.add(c); } }
function numerote() { identifie(); T().stops.forEach(s => { if (s.gaz) s.num = 'G'; }); const L = T().stops.filter(s => !s.gaz); [...L.filter(s => s.st !== 'todo').sort((a, b) => a.at - b.at), ...L.filter(s => s.st === 'todo')].forEach((s, i) => { s.num = i + 1; }); }
const idTxt = s => s.gaz ? '' : `<span class="idc"><small>ID</small> ${esc(s.ident)}</span>`;
const parCode = c => T().stops.find(s => (s.suivi || []).includes(c)), court = c => c.length > 14 ? '…' + c.slice(-12) : c;

// ---------- Adresses ----------
async function cherche(q, limite = 5) {
  if (APERCU) throw Error('aperçu');
  let u = `${IGN}/geocodage/search/?q=${encodeURIComponent(q.slice(0, 190))}&limit=${limite}`;
  const c = T().stops.find(s => s.lat != null) || R().depart; if (c) u += `&lat=${c.lat}&lon=${c.lon}`;
  const r = await fetch(u); if (!r.ok) throw Error(r.status);
  return (await r.json()).features.map(f => ({ lon: f.geometry.coordinates[0], lat: f.geometry.coordinates[1], label: f.properties.label, rue: f.properties.name, cp: f.properties.postcode, ville: f.properties.city, type: f.properties.type, score: f.properties.score }));
}
function applique(s, r) { s.lat = r.lat; s.lon = r.lon; s.adr = r.rue; s.cp = r.cp || s.cp; s.ville = r.ville || s.ville; s.doute = ''; }
async function situe(s) {
  const rue = s.adr.replace(/\b(b[âa]t(iment)?|appt?|apt|esc(alier)?|[ée]tage|porte)\b.*$/i, '').trim() || s.adr;
  const R = await cherche([rue, s.cp, s.ville].filter(Boolean).join(' '));
  s.alts = R; s.brut = [s.adr, s.cp, s.ville].filter(Boolean).join(' ');
  if (!R.length) { s.lat = s.lon = null; s.doute = 'Adresse introuvable'; return; }
  const r = R[0], cpFaux = s.cp && r.cp && s.cp !== r.cp;
  const villeFausse = s.ville && r.ville && Calc.sansAcc(s.ville).replace(/[^a-z]/g, '').replace(/^st(?=[a-z])/, 'saint').slice(0, 5) !== Calc.sansAcc(r.ville).replace(/[^a-z]/g, '').slice(0, 5);
  let d = '';
  if (r.type === 'municipality') d = 'Rue introuvable, placé au centre de ' + r.ville;
  else if (cpFaux || villeFausse) d = 'Ville différente trouvée : ' + r.label;
  else if (r.score < .75) d = 'À vérifier, trouvé : ' + r.label;
  else if (r.type === 'street' && /\d/.test(rue)) d = 'Numéro inconnu, placé au milieu de la rue';
  const adr = s.adr, cp = s.cp, v = s.ville; applique(s, r); if (d) { s.adr = adr; s.cp = cp || r.cp; s.ville = v || r.ville; s.doute = d; }
}
const cleMemo = s => Calc.sansAcc([s.adr, s.cp].join(' ')).replace(/[^a-z0-9]+/g, ' ').trim();
async function importer(liste) {
  attente('Recherche des adresses', '', 0); let i = 0, fait = 0, panne = 0; const neufs = [], N = liste.length;
  const un = async () => { while (i < N) { const x = liste[i++], s = { id: uid(), st: 'todo', rang: 1, colis: 1, lat: null, lon: null, doute: '', ...x, ord: i };
    try { await situe(s); } catch { panne++; s.doute = 'Pas encore localisée (réseau)'; }
    neufs.push(s); attente('Recherche des adresses', ++fait + ' sur ' + N, fait / N); } };
  await Promise.all([1, 2, 3, 4, 5].map(un)); neufs.sort((a, b) => a.ord - b.ord);
  let doubles = 0;
  for (const s of neufs) {
    exacte(s);
    const m = S.memo[cleMemo(s)]; if (m) { s.memo = true; if (!s.note.includes(m)) s.note = [s.note, m].filter(Boolean).join(', '); }
    const d = T().stops.find(x => x.st === 'todo' && s.lat != null && !s.doute && x.adr === s.adr && x.cp === s.cp && Calc.sansAcc(x.nom || '') === Calc.sansAcc(s.nom || ''));
    if (d) { d.colis += s.colis; if (s.note && !(d.note || '').includes(s.note)) d.note = [d.note, s.note].filter(Boolean).join(', '); doubles++; } else T().stops.push(s);
  }
  T().optimisee = false; numerote(); garde(); fini(); rendu(true);
  notesGroupe(); const dt = neufs.filter(s => s.doute).length;
  toast(panne === N ? 'Pas de réseau : adresses gardées, à localiser plus tard' : pl(N - doubles, 'arrêt') + (N - doubles > 1 ? ' ajoutés' : ' ajouté') + (doubles ? ', ' + pl(doubles, 'doublon') + (doubles > 1 ? ' regroupés' : ' regroupé') : '') + (dt ? ', ' + dt + ' à vérifier' : ''));
}
async function relocaliser() { const L = aFaire().filter(s => s.lat == null); attente('Recherche des adresses', '', 0); let k = 0; for (const s of L) { try { await situe(s); } catch {} attente('Recherche des adresses', ++k + ' sur ' + L.length, k / L.length); } garde(); fini(); rendu(true); }

// ---------- Interface commune ----------
function attente(t, s, j) { $('#atT').textContent = t; $('#atS').textContent = s; $('#atJ').style.width = j * 100 + '%'; $('#attente').classList.add('on'); }
const fini = () => $('#attente').classList.remove('on');
let tT; function toast(m, b, f) { const e = $('#toast'); $('span', e).textContent = m; const k = $('button', e); k.textContent = b || 'OK'; k.onclick = () => { e.classList.remove('on'); f && f(); }; e.classList.add('on'); clearTimeout(tT); tT = setTimeout(() => e.classList.remove('on'), b ? 7000 : 4500); }
const dlg = $('#dlg');
function ouvre(titre, corps, brancher) { $('#dc').innerHTML = `<div class="tete"><h2>${titre}</h2><button class="t" data-ferme>Fermer</button></div>${corps}`; $('[data-ferme]', dlg).onclick = () => dlg.close(); if (!dlg.open) dlg.showModal(); dlg.scrollTop = 0; brancher && brancher($('#dc')); }
dlg.onclick = e => { if (e.target === dlg) dlg.close(); };
const confirme = (q, bouton, f) => ouvre(q, `<button class="p" id="oui">${bouton}</button>`, d => { $('#oui', d).onclick = () => { dlg.close(); f(); }; });
async function copie(t) { try { await navigator.clipboard.writeText(t); toast('Copié'); } catch { ouvre('Texte à copier', `<textarea id="txc">${esc(t)}</textarea>`, d => { $('#txc', d).select(); }); } }

function champAdresse(id, val, choisi) { // recherche avec propositions
  return { html: `<label>Adresse<input id="${id}" autocomplete="off" value="${esc(val)}" placeholder="12 rue de Calais, Saint-Omer"></label><div class="choix" id="${id}-l"></div>`,
    on: d => { let t, n = 0; const i = $('#' + id, d), l = $(`#${id}-l`, d);
      i.oninput = () => { clearTimeout(t); const q = i.value.trim(); if (q.length < 4) return void (l.innerHTML = ''); t = setTimeout(async () => { const m = ++n; let r; try { r = await chercheTout(q); } catch { l.innerHTML = `<p class="doux">${APERCU ? 'La recherche marche une fois l\'appli installée sur ton site.' : 'Pas de réseau, réessaie.'}</p>`; return; } if (m !== n) return;
        l.innerHTML = r.map((x, k) => `<button data-k="${k}">${etiq(x)}</button>`).join('') || '<p class="doux">Aucune adresse trouvée.</p>'; $$('button', l).forEach(b => b.onclick = async () => { l.innerHTML = ''; const v = await complete(r[b.dataset.k]); i.value = v.nom ? [v.rue, v.cp, v.ville].filter(Boolean).join(' ') : v.label; choisi(v); }); }, 280); }; } };
}
function demandeDepart(suite) {
  const c = champAdresse('dep', R().depart?.label || '', r => { fixe(r); });
  const fixe = r => { R().depart = { lat: r.lat, lon: r.lon, label: r.label }; garde(); dlg.close(); rendu(true); suite && suite(); };
  ouvre('D\'où pars-tu ?', `<p class="doux">Ton dépôt. L'appli le garde pour les prochaines tournées.</p>${c.html}<button id="ici">Ma position actuelle</button>`, d => { c.on(d); $('#ici', d).onclick = () => geo(p => fixe({ ...p, label: 'Position du ' + new Date().toLocaleDateString('fr-FR') })); });
}
function geo(f) { if (!navigator.geolocation || APERCU) return toast('Position indisponible ici'); navigator.geolocation.getCurrentPosition(p => f({ lat: p.coords.latitude, lon: p.coords.longitude }), () => toast('Autorise la localisation dans les réglages du téléphone'), { enableHighAccuracy: true, timeout: 12000 }); }
const suivi = () => { if (T().demarree && navigator.geolocation && !APERCU && !suivi.id) suivi.id = navigator.geolocation.watchPosition(p => { moi = { lat: p.coords.latitude, lon: p.coords.longitude, at: Date.now(), cap: p.coords.speed > 1 ? p.coords.heading : moi?.cap }; pointMoi(); }, () => {}, { enableHighAccuracy: true, maximumAge: 10000 }); };

// ---------- Carte ----------
const map = L.map('map', { zoomControl: false, attributionControl: true, zoomSnap: .25 }).setView([50.745, 2.27], 12); map.attributionControl.setPrefix('');
if (APERCU) L.imageOverlay('demo-large.jpg', [[50.65, 2.05], [50.81, 2.41]], { attribution: '© IGN', className: 'fond' }).addTo(map);
const sombre = () => matchMedia('(prefers-color-scheme:dark)').matches; let gl = null;
const fondIGN = () => L.tileLayer(IGN + '/wmts?SERVICE=WMTS&REQUEST=GetTile&VERSION=1.0.0&LAYER=GEOGRAPHICALGRIDSYSTEMS.PLANIGNV2&STYLE=normal&FORMAT=image/png&TILEMATRIXSET=PM&TILEMATRIX={z}&TILEROW={y}&TILECOL={x}', { maxZoom: 19, detectRetina: true, className: 'fond', attribution: '© IGN' }).addTo(map);
// Plan de rue simple avec les commerces (OpenFreeMap) ; si le téléphone ou le réseau ne suit pas, plan IGN
if (!APERCU) (async () => { const js = u => new Promise((o, k) => { const e = document.createElement('script'); e.src = u; e.onload = o; e.onerror = k; document.head.append(e); }), c = document.createElement('link'); c.rel = 'stylesheet'; c.href = 'maplibre-gl.css'; document.head.append(c);
  try { if (!window.maplibregl) await js('maplibre-gl.js'); await js('leaflet-maplibre.js'); const s = Nav.habille(await jsonVite('https://tiles.openfreemap.org/styles/bright'), sombre()); gl = L.maplibreGL({ style: s, attribution: '© OpenFreeMap © OpenMapTiles © OpenStreetMap' }).addTo(map); } catch { gl = null; fondIGN(); } })();
map.on('click', e => { const m = gl?.getMaplibreMap?.(); if (!m) return; let f; try { const p = m.project([e.latlng.lng, e.latlng.lat]); f = m.queryRenderedFeatures([[p.x - 14, p.y - 14], [p.x + 14, p.y + 14]]).find(f => f.sourceLayer === 'poi' && (f.properties['name:fr'] || f.properties.name)); } catch { return; } if (!f) return;
  const [lon, lat] = f.geometry.coordinates, r = { nom: f.properties['name:fr'] || f.properties.name, rue: '', cp: '', ville: '', lat, lon, score: 1, type: 'lieu' }; ouvre(esc(r.nom), '<p id="lA" class="doux">Recherche de l\'adresse…</p><button class="a" id="lOk">Ajouter un arrêt</button>', d => { const c = complete(r); c.then(x => { const e = $('#lA', d); if (e) e.textContent = [x.rue, x.cp, x.ville].filter(Boolean).join(' '); }); $('#lOk', d).onclick = async () => { const x = await c; dlg.close(); ditAjout(ajoute1(x, { nom: x.nom })); }; }); });
const couche = L.layerGroup().addTo(map); let mMoi;
const pin = (c, t, d) => L.divIcon({ className: c === 'moi' ? 'glisse' : '', html: `<div class="pin ${c}"${d != null ? ` style="animation-delay:${d}ms"` : ''}>${t}</div>`, iconSize: [36, 36], iconAnchor: [18, 18] });
const marq = new Map(); let vuCarte = false, traits = []; const sensC = L.layerGroup().addTo(map);
function sens() { // flèches de direction, seulement où il y a la place
  sensC.clearLayers(); for (const { g, k } of traits) { const p = g.map(c => map.latLngToLayerPoint(c)), cum = [0]; for (let i = 1; i < p.length; i++) cum.push(cum[i - 1] + p[i].distanceTo(p[i - 1])); const T = cum.at(-1); if (T < 64) continue; const n = Math.min(4, Math.floor(T / 130) || 1);
    for (let q = 1; q <= n; q++) { const d = T * q / (n + 1); let i = cum.findIndex(c => c >= d); if (i < 1) i = 1; const f = (d - cum[i - 1]) / ((cum[i] - cum[i - 1]) || 1), x = p[i - 1].x + (p[i].x - p[i - 1].x) * f, y = p[i - 1].y + (p[i].y - p[i - 1].y) * f, r = Math.atan2(p[i].y - p[i - 1].y, p[i].x - p[i - 1].x) * 180 / Math.PI; L.marker(map.layerPointToLatLng([x, y]), { interactive: false, keyboard: false, zIndexOffset: -500, icon: L.divIcon({ className: '', iconSize: [16, 16], iconAnchor: [8, 8], html: `<svg viewBox="0 0 16 16" width="16" height="16" style="display:block;transform:rotate(${r.toFixed(0)}deg)"><path d="M5 2.500L11.500 8 5 13.500" fill="none" stroke="#fff" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/><path d="M5 2.500L11.500 8 5 13.500" fill="none" stroke="${['#0a4fc0', '#0a6cf0', '#5a9fd6'][k]}" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg>` }) }).addTo(sensC); } } }
function epure() { // repères qui se chevauchent : le suivant et les premiers gardent leur numéro, les autres deviennent des points
  const P = []; for (const { m, s, nx } of [...marq.values()].filter(x => x.s.st === 'todo').sort((a, b) => b.nx - a.nx || !!b.s.gaz - !!a.s.gaz || a.i - b.i)) { const p = map.latLngToLayerPoint(m.getLatLng()), serre = !nx && P.some(q => Math.abs(q.x - p.x) < 25 && Math.abs(q.y - p.y) < 23); if (!serre) P.push(p); m.getElement()?.firstChild.classList.toggle('pt', serre); }
}
map.on('zoomend', () => { epure(); sens(); });
function pointMoi() { if (!moi) return; if (!mMoi) mMoi = L.marker(moi, { icon: pin('moi', ''), interactive: false, zIndexOffset: 1200 }).addTo(map); mMoi.setLatLng(moi); const e = mMoi.getElement()?.firstChild; if (e) { e.classList.toggle('sens', moi.cap != null); e.style.setProperty('--cap', (moi.cap || 0) + 'deg'); } }
const bc = L.control({ position: 'topright' }); bc.onAdd = () => { const d = L.DomUtil.create('div', 'outc'); d.innerHTML = [['tout', 'Voir toute la tournée', '<path d="M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5"/>'], ['proche', 'Voir le prochain arrêt', '<path d="M12 21s6.500-6 6.500-11.500a6.500 6.500 0 0 0-13 0C5.500 15 12 21 12 21z"/><circle cx="12" cy="9.500" r="2"/>'], ['ici', 'Voir ma position', '<path d="M12 3l7 17-7-4-7 4z"/>'], ['zone', 'Choisir des arrêts en dessinant une zone', '<path d="M5 15c-3-4 0-10 7-10s10 5 7 9-9 5-12 2M7 16c-2 1-2 4 1 4"/>'], ['grand', 'Agrandir la carte', '<path d="M6 15l6 6 6-6M6 9l6-6 6 6"/>']].map(([k, t, s]) => `<button data-c="${k}" aria-label="${t}" title="${t}"><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2.200" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${s}</svg></button>`).join(''); L.DomEvent.disableClickPropagation(d);
  d.onclick = e => { const k = e.target.closest('button')?.dataset.c, A = aFaire().filter(s => s.lat != null); if (k !== 'zone' && hF === 2) feuille(1); if (k === 'grand') { feuille(hF ? 0 : 1); carte(true); } else if (k === 'zone') lasso(); else if (k === 'tout' && T().stops.some(s => s.lat != null)) cadre([...T().stops.filter(s => s.lat != null), ...(R().depart ? [R().depart] : [])]); else if (k === 'proche' && A[0]) cadre([moi || origine() || A[0], A[0]]); else if (k === 'ici') moi ? cadre([moi]) : geo(p => { moi = { ...p }; pointMoi(); cadre([p]); }); }; return d; }; bc.addTo(map);
new ResizeObserver(() => { if ($('#map').clientWidth) map.invalidateSize(); else map.stop(); }).observe($('#map'));
const F3 = ['214px', '56%', 'calc(100% - 78px)']; let hF = 1;
const large = () => matchMedia('(min-width:900px)').matches, hauteurF = () => large() ? 0 : $('#feuille').offsetHeight;
function feuille(k) { hF = Math.min(2, Math.max(0, k)); $('#feuille').style.setProperty('--fh', F3[hF]); $('#vT').style.setProperty('--fpx', hF === 2 ? '0px' : hF === 0 ? '214px' : Math.round($('#vT').clientHeight * .56) + 'px'); }
{ const p = $('#poignee'); let y0 = null, h0 = 0, bouge = false, dernier = 0, vit = 0;
  p.onpointerdown = e => { y0 = e.clientY; h0 = $('#feuille').offsetHeight; bouge = false; vit = 0; dernier = e.clientY; p.setPointerCapture(e.pointerId); $('#feuille').classList.add('tire'); };
  p.onpointermove = e => { if (y0 == null) return; const d = y0 - e.clientY; if (Math.abs(d) > 5) bouge = true; vit = dernier - e.clientY; dernier = e.clientY; $('#feuille').style.setProperty('--fh', Math.min($('#vT').clientHeight - 60, Math.max(120, h0 + d)) + 'px'); };
  p.onpointerup = p.onpointercancel = () => { if (y0 == null) return; y0 = null; const H = $('#vT').clientHeight, x = $('#feuille').offsetHeight; $('#feuille').classList.remove('tire'); if (!bouge) return feuille(hF === 1 ? 2 : 1); if (Math.abs(vit) > 6) return feuille(hF + (vit > 0 ? 1 : -1)); const c = [214, H * .56, H - 78]; feuille(c.indexOf(c.reduce((a, b) => Math.abs(b - x) < Math.abs(a - x) ? b : a))); };
  p.onkeydown = e => { if (e.key === 'ArrowUp') feuille(hF + 1); if (e.key === 'ArrowDown') feuille(hF - 1); if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); feuille(hF === 1 ? 2 : 1); } }; }
function cadre(P) { const W = $('#map').clientWidth, H = $('#map').clientHeight; if (!W) return; map.stop(); map.invalidateSize({ animate: false }); const bas = large() ? 24 : (hF === 0 ? 214 : Math.round(H * .56)) + 20, o = { paddingTopLeft: [large() ? 470 : 34, 70], paddingBottomRight: [70, Math.min(bas, H - 160)], maxZoom: 16 }, B = P.map(p => [p.lat, p.lon]); if (vuCarte) map.flyToBounds(B, { ...o, duration: .6 }); else map.fitBounds(B, o); vuCarte = true; }
function carte(cadrer) {
  couche.clearLayers(); const A = aFaire(), P = parcours(A), b = [];
  traits = []; if (T().optimisee || T().demarree) for (let i = P.length - 2; i >= 0; i--) { // le trajet en cours ressort, la suite s'efface, le retour au dépôt est en pointillé
    const l = leg(P[i], P[i + 1]), g = l.g && l.g.length > 1 ? l.g : [P[i], P[i + 1]].map(p => [p.lat, p.lon]), retour = i >= A.length, k = i === 0 ? 0 : i < 4 ? 1 : 2;
    L.polyline(g, { color: '#fff', weight: [11, 8, 5][k], opacity: .95, interactive: false }).addTo(couche); L.polyline(g, { color: retour ? '#8b96a1' : ['#0a6cf0', '#38a0f5', '#8cc3ee'][k], weight: [7, 4.5, 3][k], dashArray: retour ? '2 8' : null, interactive: false }).addTo(couche); traits.push({ g, k: retour ? 2 : k }); }
  if (R().depart) { L.marker(R().depart, { icon: pin('dep', 'D') }).addTo(couche); b.push(R().depart); }
  const la = new Set(), go = T().optimisee || T().demarree; let neuf = 0;
  T().stops.forEach((s, i) => { if (s.lat == null) return; b.push(s); la.add(s.id); const nx = s === A[0] && go, k = [s.st, s.num, nx].join(), z = nx ? 900 : s.st === 'todo' ? 100 : 0, c = s.st === 'todo' ? (s.gaz ? 'gaz' + (nx ? ' nx' : '') : nx ? 'nx' : '') : s.st; let o = marq.get(s.id);
    if (!o) { const m = L.marker(s, { icon: pin(c + ' entre', s.num, Math.min(600, neuf++ * 14)), zIndexOffset: z, title: s.adr, alt: 'Arrêt ' + s.num }).on('click', () => ficheStop(s.id)).addTo(map); marq.set(s.id, o = { m }); }
    else { o.m.setLatLng(s); if (o.k !== k) o.m.setIcon(pin(c, s.num)).setZIndexOffset(z); } Object.assign(o, { k, s, nx, i }); });
  for (const [id, o] of marq) if (!la.has(id)) { o.m.remove(); marq.delete(id); }
  if (cadrer && b.length) { if (T().demarree && A[0]) cadre([origine() || A[0], A[0], A[1] || A[0]]); else cadre(b); } epure(); sens();
  const o = marq.get(A[0]?.id); for (const x of marq.values()) if (x !== o && x.m.getTooltip()) x.m.unbindTooltip(); if (o && T().demarree) { const t = `<b>${esc(titre(A[0]))}</b>${A[0]._r ? '<br>' + (A[0]._r.d / 1000).toFixed(1).replace('.', ',') + ' km, ' + hm(A[0]._eta) : ''}`; if (o.m.getTooltip()) o.m.setTooltipContent(t); else o.m.bindTooltip(t, { permanent: true, direction: 'top', offset: [0, -30], className: 'bulle' }); }
}

// ---------- Écran tournée ----------
const gpsLien = s => ({ waze: `https://waze.com/ul?ll=${s.lat},${s.lon}&navigate=yes`, google: `https://www.google.com/maps/dir/?api=1&destination=${s.lat},${s.lon}&travelmode=driving`, apple: `https://maps.apple.com/?daddr=${s.lat},${s.lon}&dirflg=d` })[R().gps];
const allerA = s => R().gps === 'kb' ? `<button class="a" data-nav="${s.id}">Y aller</button>` : `<a class="b a" href="${gpsLien(s)}" target="_blank" rel="noopener">Y aller</a>`;
const smsLien = s => `sms:${s.tel}?&body=` + encodeURIComponent(R().sms.replace('{heure}', hm(Math.round(s._eta / 600) * 600)));
const titre = s => s.nom || s.adr, creneau = s => s.de && s.a ? s.de + '–' + s.a : s.de ? 'après ' + s.de : s.a ? 'avant ' + s.a : '';
const puces = (s, f) => { const p = f ? [] : [[s.doute, 'w'], [s.lat != null ? Nav.pres(s) : '', 'w'], [creneau(s), 'c'], [s.colis > 1 ? s.colis + ' colis' : '', ''], [s.rang === 0 ? 'En premier' : s.rang === 2 ? 'En dernier' : '', 'c'], [s.place, ''], [s.jour, 'q'], [s.note, 'q'], ...(s.part || []).map(p => [p.x, 'c'])].filter(x => x[0]); return p.length ? `<span class="puces">${p.map(x => `<i class="${x[1]}">${esc(x[0])}</i>`).join('')}</span>` : ''; };
function ligne(s, nx) {
  const f = s.st !== 'todo';
  return `<button class="arr ${s.gaz && !f ? 'gaz' : ''} ${f ? 'fait' : ''} ${s.st === 'ko' ? 'rate' : ''} ${nx ? 'nx' : ''}" data-s="${s.id}"><span class="n">${s.num}</span><span><b>${esc(titre(s))}</b><small>${esc((s.nom && s.adr ? s.adr + ', ' : '') + [s.cp, s.ville].filter(Boolean).join(' '))}</small>${idTxt(s)}${puces(s, f)}</span><span class="h">${f ? (s.st === 'ok' ? (s.gaz ? 'Fait' : 'Livré') : esc(s.motif)) + `<small>${s.at ? hm(s.hh) : ''}</small>` : (T().optimisee || T().demarree) && R().depart && s._eta != null ? `<span class="${s._tard ? 'alerte' : ''}">${hm(s._eta)}</span>${s._tard ? '<small class="alerte">trop tard</small>' : s._att > 300 ? `<small>attente ${duree(s._att)}</small>` : ''}` : ''}</span></button>`;
}
function rTournee(cadrer) {
  numerote();
  const t = T(), c = calculs(), A = c.L, F = t.stops.filter(s => s.st !== 'todo'), FL = F.filter(s => !s.gaz), n = t.stops.filter(s => !s.gaz).length;
  const jourTxt = new Date(t.date + 'T12:00').toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' });
  $('#sous').textContent = n ? new Date(t.date + 'T12:00').toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' }) + ', ' + (t.demarree ? FL.length + ' sur ' + n : pl(n, 'arrêt')) : 'Tournée';
  if (!n) { $('#fil').innerHTML = `<div class="vide"><h2>Scanne, roule.</h2><p>Scanne les étiquettes une par une, ou colle une liste d'adresses. L'appli les place sur la carte et trouve le meilleur ordre.</p><button class="a" id="v0">Scanner mes colis</button><button id="v1">Coller une liste</button>${R().depart ? '' : '<button id="v2">Régler mon dépôt</button>'}<button class="t" id="v3">Voir un exemple</button></div>`;
    $('#v0').onclick = ouvreScan; $('#v1').onclick = ajout; $('#v2') && ($('#v2').onclick = () => demandeDepart()); $('#v3').onclick = exemple; return carte(cadrer); }
  const pret = (t.optimisee || t.demarree) && R().depart, doutes = A.filter(s => s.doute), nonloc = A.filter(s => s.lat == null).length;
  let h = '';
  if (t.demarree && A[0]) { const s = A[0], g = A.filter((x, i) => i && i < 8 && A.slice(0, i + 1).every((y, k) => !k || colle(A[k - 1], y)));
    h += `<div id="proch"><div class="l" style="flex-wrap:nowrap"><span class="n">${s.num}</span><div class="g"><h2>${esc(titre(s))}</h2><p>${esc((s.nom ? s.adr + ', ' : '') + s.ville)}</p>${idTxt(s)}<p class="doux">${hm(s._eta)}${s._r ? `, ${(s._r.d / 1000).toFixed(1).replace('.', ',')} km` : ''}${s.colis > 1 ? ', ' + s.colis + ' colis' : ''}${creneau(s) ? ', ' + creneau(s) : ''}</p></div></div>${s._r?.c && !s.doute ? Nav.panneau(s._r.c) : ''}${s.place ? `<p class="note">Colis : ${esc(s.place)}</p>` : ''}${notesHtml(s)}${g.length ? `<p class="note">Gare-toi une fois : prends aussi ${g.length > 1 ? 'les colis' : 'le colis'} ${g.map(x => x.ident).join(', ')}</p>` : ''}<div class="gr">${allerA(s)}<button class="ok" id="pOk">${s.gaz ? 'Plein fait' : 'Livré'}</button><button id="pKo">${s.gaz ? 'Retirer' : 'Échec'}</button></div>${s.tel ? `<div class="d2"><a class="b" href="tel:${esc(s.tel)}">Appeler</a><a class="b" href="${esc(smsLien(s))}">SMS « j'arrive »</a></div>` : ''}${s.gaz ? '' : `<div class="min"><span>Temps sur place</span><button data-min="-1" data-s="${s.id}" aria-label="Une minute de moins">−</button><b>${s.srv || R().service} min</b><button data-min="1" data-s="${s.id}" aria-label="Une minute de plus">+</button></div><button data-com="${s.id}">Commentaire</button>`}</div>`; }
  h = `<div class="jr"><b>${jourTxt}</b><span>${t.demarree ? FL.length + ' sur ' + n + ' faits' : pl(n, 'arrêt')}</span></div>` + h;
  if (t.demarree) h = `<div id="av"><i style="width:${FL.filter(s => s.st === 'ok').length / n * 100}%"></i><i style="width:${FL.filter(s => s.st === 'ko').length / n * 100}%"></i></div>` + h;
  h += `<div id="stat"><div><b>${pret ? hm(c.fin) : '–'}</b><span>fin prévue</span></div><div><b>${pret ? Math.round(c.d / 1000) + ' km' : '–'}</b><span>${t.demarree ? 'restants' : 'à rouler'}${pret && c.est ? ' (est.)' : ''}</span></div><div><b>${A.filter(s => !s.gaz).length}</b><span>à livrer</span></div><div><b>${A.reduce((a, s) => a + s.colis, 0)}</b><span>colis</span></div></div>`;
  if (t.demarree && A.length) { const e = Math.round((rythme() - 1) * 100); if (Math.abs(e) >= 5) h += `<p class="ryt">Heures calées sur ton rythme réel : ${Math.abs(e)} % ${e > 0 ? 'plus lent' : 'plus rapide'} que prévu</p>`; }
  if (!t.demarree) h += `<div class="barre">${doutes.length ? `<p class="alerte">${pl(doutes.length, 'adresse')} à vérifier avant de partir</p>` : ''}${nonloc && !APERCU ? '<button id="bLoc">Localiser les adresses en attente</button>' : ''}${t.gain && t.gain.t > 60 ? `<p class="bien">Environ ${Math.round(t.gain.d / 1000)} km et ${duree(t.gain.t)} gagnés sur l'ordre de ta liste</p>` : ''}<div class="d2">${t.optimisee ? '<button class="a" id="bGo" style="grid-column:1/-1">Démarrer</button><button id="bOpt">Optimiser</button><button id="bMaj">Mettre à jour</button>' : '<button class="a" id="bOpt">Optimiser l\'ordre</button><button id="bMaj">Garder mon ordre</button>'}</div></div>`;
  else if (A.length) h += `<div class="barre"><div class="d2"><button id="bOpt">Optimiser le reste</button><button id="bMaj">Mettre à jour</button></div><button class="t" id="bFin">Fin de tournée</button></div>`;
  else h += `<div class="barre"><h2>Tout est traité</h2><button class="a" id="bFin">Faire le bilan</button></div>`;
  if (A.length) h += '<div class="liste">';
  A.forEach((s, i) => { if (pret && !colle(A[i - 1], s)) { let k = i; while (colle(A[k], A[k + 1])) k++; if (k > i) h += `<div class="gar">Un seul stationnement pour ${k - i + 1} arrêts</div>`; } h += ligne(s, !i && t.demarree); }); if (A.length) h += '</div>';
  if (F.length) h += `<div class="tit">${FL.filter(s => s.st === 'ok').length} livrés, ${pl(FL.filter(s => s.st === 'ko').length, 'échec')}</div><div class="liste">` + F.slice().sort((a, b) => b.at - a.at).map(s => ligne(s)).join('') + '</div>';
  if (!t.demarree) h += `<div class="barre"><button class="t" id="bVide">Vider la tournée</button></div>`;
  const y = $('#fil').scrollTop; $('#fil').innerHTML = h; $('#fil').scrollTop = cadrer ? 0 : y;
  const on = (i, f) => { const e = $('#' + i); if (e) e.onclick = f; };
  on('bOpt', optimiser); on('bLoc', relocaliser); on('bFin', bilan); on('bGo', demarrer);
  on('bMaj', majHeures);
  on('bVide', () => confirme('Vider la tournée ?', 'Vider', () => { const v = S.t; S.t = neuve(); garde(); rendu(true); toast('Tournée vidée', 'Annuler', () => { S.t = v; garde(); rendu(true); }); }));
  on('pOk', () => cloture(A[0].id, 'ok')); on('pKo', () => echec(A[0].id));
  $$('.arr', $('#fil')).forEach(b => b.onclick = () => ficheStop(b.dataset.s));
  carte(cadrer);
}
function demarrer() { const f = () => { T().demarree = Date.now(); T().hDep = sec(); numerote(); garde(); suivi(); rendu(true); notesGroupe(true); }; const d = aFaire().filter(s => s.doute); if (d.length) confirme(pl(d.length, 'adresse') + ' encore à vérifier', 'Démarrer quand même', f); else f(); }
function cloture(id, st, motif) {
  const s = T().stops.find(x => x.id === id), av = { ...s }; if (!T().demarree) { T().demarree = Date.now(); T().hDep = sec(); numerote(); }
  Object.assign(s, { st, motif: motif || '', at: Date.now(), hh: sec() }); const i = T().stops.indexOf(s); if (s.st === 'todo') return;
  if (st === 'ok') navigator.vibrate?.(30); if (!aFaire().length && T().stops.some(x => !x.gaz)) setTimeout(() => { if (!aFaire().length && T().demarree && !dlg.open) { Nav.ferme(); bilan(); } }, 500);
  const N = aFaire()[0]; garde(); rendu(true); if (N && !APERCU) vraies(parcours(aFaire().slice(0, 2)).slice(0, 3)).then(ok => { if (ok) { gardeLegs(); garde(); rendu(); } });
  toast(s.gaz ? 'Plein fait' : (st === 'ok' ? 'Livré : ' : motif + ' : ') + s.ident + ', ' + T().stops.filter(x => !x.gaz && x.st !== 'todo').length + ' sur ' + T().stops.filter(x => !x.gaz).length, 'Annuler', () => { Object.assign(s, { st: 'todo', motif: '', at: null, hh: null }); T().stops.splice(T().stops.indexOf(s), 1); T().stops.unshift(s); numerote(); garde(); rendu(true); if (Nav.etat()) Nav.ouvre(s); });
}
function echec(id, apres) { const z = T().stops.find(s => s.id === id); if (z?.gaz) retireGaz(z); else cloture(id, 'ko', 'Échec'); apres && apres(); } // un appui et on passe au suivant ; la raison se précise plus tard, si besoin
function repasse(id) { const L = T().stops, i = L.findIndex(s => s.id === id), [s] = L.splice(i, 1); Object.assign(s, { st: 'todo', motif: '', at: null, hh: null, rang: 2 }); L.push(s); garde(); rendu(true); toast(s.ident + ' repoussé en fin de tournée'); }

function ficheStop(id) {
  const s = T().stops.find(x => x.id === id); if (!s) return; calculs(); const f = s.st !== 'todo'; let choisi = null; if (s.gaz) return ficheGaz(s);
  const c = champAdresse('fAdr', [s.adr, s.cp, s.ville].filter(Boolean).join(' '), r => { choisi = r; const e = $('#fNom'); if (r.nom && e && !e.value) e.value = r.nom; });
  ouvre(`${esc(s.ident)}, ${esc(titre(s))}`, `${s.doute ? `<p class="alerte">${esc(s.doute)}</p>` : ''}
  ${!f ? `<div class="d2">${s.lat != null ? `${allerA(s)}` : '<span></span>'}<button id="fOk">Livré</button><button id="fMaint">Faire maintenant</button><button id="fKo">Échec</button><button id="fTard" style="grid-column:1/-1">Repasser en fin de tournée</button></div>` : `<button id="fRe">Remettre à livrer</button>${s.st === 'ko' ? `<div class="mot"><p class="doux">Raison, si tu veux la garder</p>${MOTIFS.map(m => `<button data-mo="${m}" aria-pressed="${m === s.motif}">${m}</button>`).join('')}</div>` : ''}`}<button id="fCom">Commentaires</button>
  ${s.tel ? `<div class="d2"><a class="b" href="tel:${esc(s.tel)}">Appeler ${esc(s.tel)}</a><a class="b" href="${esc(smsLien(s))}">SMS « j'arrive »</a></div>` : ''}
  ${s.doute && s.alts?.length ? `<div class="choix"><p class="doux">Choisis la bonne adresse ou retape-la :</p>${s.alts.map((a, k) => `<button data-a="${k}">${esc(a.label)}</button>`).join('')}</div>` : ''}
  ${c.html}<label>Nom<input id="fNom" value="${esc(s.nom)}"></label>
  <div class="d2"><label>Pas avant<input id="fDe" type="time" value="${esc(s.de)}"></label><label>Pas après<input id="fA" type="time" value="${esc(s.a)}"></label><label>Colis<input id="fCol" inputmode="numeric" value="${s.colis}"></label><label>Minutes sur place<input id="fSrv" inputmode="numeric" value="${s.srv || ''}" placeholder="${R().service}"></label></div>
  ${f ? '' : `<label>Passage n° (1 à ${aFaire().filter(x => !x.gaz).length + T().stops.filter(x => !x.gaz && x.st !== 'todo').length})<input id="fNum" inputmode="numeric" value="${s.num}"></label>`}
  <label>Placement<select id="fRang"><option value="1">Au meilleur moment</option><option value="0">En premier</option><option value="2">En dernier</option></select></label>
  <div class="d2"><label>Identifiant à écrire sur le colis<input id="fId" maxlength="6" autocapitalize="characters" value="${esc(s.ident)}"></label><label>N° de suivi<input id="fSuivi" value="${esc((s.suivi || []).join(' '))}" placeholder="Code-barres"></label></div>
  <label>Où est le colis${choixPlace('fPl', s.place)}</label><button data-photo="${s.id}" data-t="c">${titrePh(s, 'c')}</button><div class="gal" id="gc${s.id}"></div>
  <label>Téléphone<input id="fTel" type="tel" value="${esc(s.tel)}"></label>
  <label>Note et digicode (retrouvés la prochaine fois à cette adresse)<input id="fNote" value="${esc(s.note)}"></label>
  <button data-porte="${s.id}">Je suis devant : garder ce point exact</button><button data-photo="${s.id}" data-t="l">${titrePh(s, 'l')}</button><div class="gal" id="gl${s.id}"></div><button class="t" data-envoi="${s.id}">Envoyer les photos (litige, preuve)</button>
  <div class="d2"><button class="p" id="fSave">Enregistrer</button><button class="t" id="fSup">Supprimer</button></div>`, d => {
    galerie(s, 'c'); galerie(s, 'l');
    c.on(d); $('#fRang', d).value = s.rang ?? 1; const q = (i, g) => { const e = $('#' + i, d); if (e) e.onclick = g; };
    const change = () => { T().optimisee = T().demarree ? T().optimisee : false; T().gain = null; };
    $$('[data-a]', d).forEach(b => b.onclick = () => { applique(s, s.alts[b.dataset.a]); change(); garde(); dlg.close(); rendu(true); });
    q('fOk', () => { dlg.close(); cloture(id, 'ok'); }); q('fKo', () => { dlg.close(); echec(id); }); q('fTard', () => { dlg.close(); repasse(id); }); q('fCom', () => noter(id)); $$('[data-mo]', d).forEach(b => b.onclick = () => { s.motif = b.dataset.mo; garde(); dlg.close(); rendu(); toast('Raison notée'); });
    q('fMaint', () => { const L = T().stops; L.splice(L.indexOf(s), 1); const k = L.findIndex(x => x.st === 'todo'); L.splice(k < 0 ? L.length : k, 0, s); garde(); dlg.close(); rendu(true); });
    q('fRe', () => { Object.assign(s, { st: 'todo', motif: '', at: null }); const L = T().stops; L.splice(L.indexOf(s), 1); L.push(s); garde(); dlg.close(); rendu(true); });
    q('fSup', () => { const L = T().stops, i = L.indexOf(s); L.splice(i, 1); garde(); dlg.close(); rendu(); toast('Arrêt supprimé', 'Annuler', () => { L.splice(i, 0, s); garde(); rendu(); }); });
    q('fSave', async () => { const v = i => $('#' + i, d).value.trim(), av = [s.lat, s.lon, s.de, s.a, s.rang, s.srv].join(), txt = v('fAdr');
      if (choisi) applique(s, choisi); else if (txt !== [s.adr, s.cp, s.ville].filter(Boolean).join(' ')) { const [x] = Calc.lire(txt); if (x) { s.adr = x.adr; s.cp = x.cp; s.ville = x.ville; try { await situe(s); } catch { s.doute = 'Pas encore localisée (réseau)'; s.lat = s.lon = null; } } }
      Object.assign(s, { nom: v('fNom'), de: v('fDe'), a: v('fA'), colis: Math.max(1, parseInt(v('fCol')) || 1), srv: s.srv, rang: +v('fRang'), place: v('fPl'), tel: v('fTel').replace(/[^\d+]/g, ''), note: v('fNote') });
      const idn = v('fId').toUpperCase().replace(/[^A-Z0-9-]/g, ''); if (idn && idn !== s.ident) { if (T().stops.some(x => x !== s && x.ident === idn)) return toast(idn + ' est déjà pris par un autre colis'); s.ident = idn; } s.suivi = v('fSuivi').split(/[\s,;]+/).filter(Boolean).slice(0, 30);
      const mn = num(v('fSrv')); if (mn) minutes(s, mn); else if (s.srv) minutes(s, R().service);
      if (s.note) S.memo[cleMemo(s)] = s.note; else delete S.memo[cleMemo(s)];
      if ([s.lat, s.lon, s.de, s.a, s.rang, s.srv].join() !== av) change();
      const nv = parseInt($('#fNum', d)?.value); if (nv && nv !== s.num && s.st === 'todo') { const L = T().stops, A = aFaire().filter(x => x !== s), fait = T().stops.filter(x => !x.gaz && x.st !== 'todo').length, k = Math.max(0, Math.min(A.length, nv - fait - 1)), ap = A[k]; L.splice(L.indexOf(s), 1); L.splice(ap ? L.indexOf(ap) : L.length, 0, s); numerote(); garde(); dlg.close(); rendu(true); vraies(parcours(aFaire())).then(() => { gardeLegs(); garde(); rendu(); }); return toast(s.ident + ' passe en n° ' + s.num); }
      garde(); dlg.close(); rendu(); });
  });
}

// ---------- Ajout ----------
function ajout() {
  const c = champAdresse('un', '', r => { dlg.close(); ditAjout(ajoute1(r, { nom: r.nom || '' })); });
  ouvre('Ajouter des arrêts', `<label>Colle ou dicte ta liste<textarea id="lst" placeholder="Boulangerie Martin, 20 rue de Calais, 62500 Saint-Omer, 9h-12h&#10;12 rue de Dunkerque 62500 Saint-Omer, digicode 12A4"></textarea></label>
  <p class="doux" id="cpt">Une adresse par ligne, ou en bloc nom / rue / ville. Horaires, téléphone et digicode sont reconnus.</p>
  <button class="a" id="lGo" disabled>Placer sur la carte</button>
  <div class="d2"><button id="lPh">Lire des photos</button><button id="lCsv">Ouvrir un fichier CSV</button></div>
  <input type="file" id="fPh" accept="image/*" multiple hidden><input type="file" id="fCsv" accept=".csv,.txt,.tsv,text/*" hidden>
  <h3>Ou une seule adresse</h3>${c.html}`, d => {
    c.on(d); const x = $('#lst', d); let n = [];
    x.oninput = () => { n = Calc.lire(x.value, R().secteur); $('#cpt', d).textContent = n.length ? pl(n.length, 'arrêt') + (n.length > 1 ? ' reconnus' : ' reconnu') + '. Exemple : ' + [n[0].adr, n[0].cp, n[0].ville].filter(Boolean).join(' ') : 'Aucune adresse reconnue.'; $('#lGo', d).disabled = !n.length; };
    $('#lGo', d).onclick = () => { if (APERCU) return toast('La recherche d\'adresses marche une fois l\'appli installée sur ton site'); dlg.close(); importer(n); };
    $('#lCsv', d).onclick = () => $('#fCsv', d).click(); $('#fCsv', d).onchange = async e => { const b = await e.target.files[0].arrayBuffer(); let t = new TextDecoder('utf-8').decode(b); if (t.includes('\ufffd')) t = new TextDecoder('windows-1252').decode(b); x.value = t.replace(/^\ufeff/, ''); x.oninput(); };
    $('#lPh', d).onclick = () => APERCU ? toast('La lecture de photos marche une fois l\'appli installée sur ton site') : $('#fPh', d).click();
    $('#fPh', d).onchange = async e => { const F = [...e.target.files]; if (!F.length) return; dlg.close(); let t = ''; try { t = await lirePhotos(F); } catch { fini(); dlg.showModal(); return toast('Lecture impossible. Réessaie avec du réseau.'); } fini(); dlg.showModal(); x.value = (x.value ? x.value + '\n' : '') + t; x.oninput(); toast('Relis le texte avant de valider'); };
  });
}
async function lirePhotos(F) {
  attente('Lecture des photos', 'Préparation', .05);
  if (!window.Tesseract) await new Promise((ok, ko) => { const s = document.createElement('script'); s.src = 'https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.min.js'; s.onload = ok; s.onerror = () => { s.remove(); ko(Error('réseau')); }; document.head.append(s); });
  let i = 0; const w = await Tesseract.createWorker('fra', 1, { logger: m => { if (m.status === 'recognizing text') attente('Lecture des photos', (i + 1) + ' sur ' + F.length, (i + m.progress) / F.length); } });
  const T = [];
  for (; i < F.length; i++) {
    const u = URL.createObjectURL(F[i]), im = new Image(); await new Promise((o, k) => { im.onload = o; im.onerror = k; im.src = u; });
    const z = Math.min(2, 2200 / Math.max(im.width, im.height)), c = document.createElement('canvas'); c.width = im.width * z; c.height = im.height * z; const x = c.getContext('2d'); x.drawImage(im, 0, 0, c.width, c.height); URL.revokeObjectURL(u);
    const p = x.getImageData(0, 0, c.width, c.height), D = p.data; let m = 0; for (let k = 0; k < D.length; k += 4) { const g = D[k] * .3 + D[k + 1] * .59 + D[k + 2] * .11; D[k] = D[k + 1] = D[k + 2] = g; m += g; }
    if (m / (D.length / 4) < 110) for (let k = 0; k < D.length; k += 4) D[k] = D[k + 1] = D[k + 2] = 255 - D[k]; x.putImageData(p, 0, 0);
    T.push((await w.recognize(c)).data.text);
  }
  await w.terminate();
  return T.join('\n').split('\n').map(l => l.replace(/[|_~«»©®]+/g, ' ').replace(/\s+/g, ' ').trim()).filter(l => l.length > 3 && /[a-zà-ÿ]{2}/i.test(l)).join('\n');
}

// ---------- Chargement ----------
let filtre = '';
const trouve = (s, q) => Calc.sansAcc(s.ident || '') === q || (s.suivi || []).some(c => c.toLowerCase().endsWith(q) && q.length > 3) || (q.length > 1 && Calc.sansAcc([s.nom, s.adr, s.ville, s.place].join(' ')).includes(q));
function rCharge() {
  numerote();
  const L = aFaire().filter(s => !s.gaz).reverse(), n = L.reduce((a, s) => a + s.colis, 0), k = L.filter(s => s.charge).reduce((a, s) => a + s.colis, 0);
  $('#cC').innerHTML = L.length ? `<h2>${k} colis chargés sur ${n}</h2><div class="jauge"><i style="width:${n ? k / n * 100 : 0}%"></i></div><p>Écris l'identifiant en gros sur chaque colis : il ne change jamais, même si l'ordre bouge. Charge dans cet ordre, le dernier livré part au fond.</p>${T().optimisee || T().demarree ? '' : '<p class="alerte">Optimise ou garde ton ordre d\'abord, pour charger dans le bon sens.</p>'}<button id="cScan">Retrouver un colis en le scannant</button><input id="cQ" type="search" placeholder="Identifiant, nom, rue, suivi" value="${esc(filtre)}" aria-label="Chercher un colis"><div class="boite" style="gap:0;padding-block:6px" id="cL"></div>` : '<h2>Rien à charger</h2><p>Ajoute des arrêts dans l\'onglet Tournée.</p>';
  if (!L.length) return; $('#cScan').onclick = ouvreScan;
  const liste = () => { const q = Calc.sansAcc(filtre).trim(); $('#cL').innerHTML = L.filter(s => !q || trouve(s, q)).map(s => `<label class="char ${s.charge ? 'f' : ''}"><input type="checkbox" id="ch-${s.id}" data-c="${s.id}" ${s.charge ? 'checked' : ''}><span class="n">${esc(s.ident)}</span><span><b>${esc(titre(s))}</b><br><span class="doux">Passage ${s.num}, ${esc((s.nom ? s.adr + ', ' : '') + s.ville)}${s.colis > 1 ? ', ' + s.colis + ' colis' : ''}${s.place ? ', <b>' + esc(s.place) + '</b>' : ''}</span></span></label>`).join('') || '<p>Aucun colis ne correspond.</p>';
    $$('[data-c]').forEach(e => e.onchange = () => { const s = T().stops.find(x => x.id === e.dataset.c); s.charge = e.checked; garde(); const y = $('#vC').scrollTop; rCharge(); $('#vC').scrollTop = y; $('#ch-' + s.id)?.focus({ preventScroll: true }); }); };
  $('#cQ').oninput = e => { filtre = e.target.value; liste(); }; liste();
}

// ---------- Bilan ----------
async function partageJour(k) { // image sans nom ni adresse de client
  await document.fonts?.ready; const c = document.createElement('canvas'); c.width = 1080; c.height = 1350; const x = c.getContext('2d'), F = (t, px, y, col = '#fff', w = 700, X = 540, al = 'center') => { x.font = `${w} ${px}px Barlow, sans-serif`; x.fillStyle = col; x.textAlign = al; x.fillText(t, X, y); };
  x.fillStyle = '#171a20'; x.fillRect(0, 0, 1080, 1350); x.fillStyle = '#33CCFF'; x.fillRect(0, 0, 1080, 190); F('Drop', 104, 130, '#171a20', 700, 70, 'left'); F(new Date(k.date + 'T12:00').toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' }), 42, 118, '#171a20', 500, 1010, 'right');
  F(k.mot, k.mot.length > 20 ? 66 : 92, 330, '#fff'); F(String(k.ok), 330, 640); F(`livraisons sur ${k.n}, ${k.pct} %`, 56, 725, '#c8d0d6', 500); let y = 815; for (const m of k.M.slice(0, 1)) { F(m, 50, y, '#5fe0a5'); y += 66; }
  const G = [[k.colis, 'colis'], [k.km, 'km'], ...(k.min ? [[duree(k.min * 60), 'de tournée']] : []), ...(k.ph ? [[k.ph.toFixed(1).replace('.', ','), 'par heure']] : [])]; G.forEach(([v, l], i) => { const X = 1080 / G.length * (i + .5); F(String(v), 84, 1100, '#fff', 700, X); F(l, 40, 1160, '#c8d0d6', 500, X); });
  x.fillStyle = '#33CCFF'; x.fillRect(90, 1235, 900, 8);
  const b = await new Promise(o => c.toBlob(o, 'image/png')), f = new File([b], 'ma-journee-drop.png', { type: 'image/png' }); if (!APERCU && navigator.canShare?.({ files: [f] })) try { return await navigator.share({ files: [f] }); } catch (e) { if (e.name === 'AbortError') return; }
  ouvre('Ma journée', '<div id="mj"></div><p class="doux">Appui long sur l\'image pour l\'enregistrer. Aucun client n\'y apparaît.</p><button id="mjR">Retour au bilan</button>', d => { const i = new Image(); i.src = URL.createObjectURL(b); i.alt = `${k.ok} livraisons sur ${k.n}`; i.style = 'width:100%;border-radius:18px;display:block'; $('#mj', d).append(i); $('#mjR', d).onclick = bilan; });
}
function bilan() {
  const t = T(), LV = t.stops.filter(s => !s.gaz), A = LV.filter(s => s.st === 'todo'), ok = LV.filter(s => s.st === 'ok'), ko = LV.filter(s => s.st === 'ko'), km = kmFaits() / 1000 + (t.kmPlus || 0) + (arrivee() && t.stops.some(s => s.at) ? leg(origine(), arrivee()).d / 1000 : 0);
  const texte = [`Tournée du ${t.date.split('-').reverse().join('/')}`, `Livrés : ${ok.length} sur ${LV.length}`, `Échecs : ${ko.length}`, ...ko.map(s => `- ${s.ident}${s.suivi?.length ? ' (' + s.suivi.join(', ') + ')' : ''} ${titre(s)}, ${s.ville} : ${s.motif}`), ...(A.length ? [`Non traités : ${A.length}`, ...A.map(s => `- ${s.ident}${s.suivi?.length ? ' (' + s.suivi.join(', ') + ')' : ''} ${titre(s)}, ${s.ville}`)] : []), `Km : ${Math.round(km)}`, t.hDep != null ? `Départ ${hm(t.hDep)}, fin ${hm(sec())}` : ''].filter(Boolean).join('\n');
  const n = LV.length, pct = n ? Math.floor(ok.length / n * 100) : 0, colis = ok.reduce((a, s) => a + s.colis, 0), fait = LV.filter(s => s.at), min = t.demarree && fait.length ? Math.max(1, Math.round((Math.max(...fait.map(s => s.at)) - t.demarree) / 6e4)) : 0, ph = min >= 20 ? ok.length / (min / 60) : 0;
  const H = S.hist, plus = (k, v) => v > 0 && H.length > 1 && H.every(x => (x[k] || 0) < v); let serie = 0; if (pct === 100) { serie = 1; for (const x of [...H].reverse()) { if (x.ok !== x.n) break; serie++; } }
  const M = [plus('ok', ok.length) && 'Ton record de livraisons', plus('ph', ph) && 'Ton meilleur rythme', serie > 1 && serie + ' tournées sans échec d\'affilée'].filter(Boolean);
  const K = { mot: 'Tournée finie', pct, n, ok: ok.length, colis, km: Math.round(km), min, ph, M, date: t.date };
  ouvre(A.length ? 'Bilan de la tournée' : 'Tournée finie', `${A.length ? `<p class="alerte">${A.length} non traités : ${A.slice(0, 12).map(s => esc(s.ident)).join(', ')}${A.length > 12 ? ' et ' + (A.length - 12) + ' autres' : ''}. Règle-les avant de rentrer au dépôt.</p>` : ''}<div id="fete"><b>${ok.length}<small> sur ${n}</small></b><span>${pct} % livrés</span>${M[0] ? `<em>${M[0]}</em>` : ''}<div class="fs"><div><b>${colis}</b>colis</div><div><b>${Math.round(km)}</b>km</div>${min ? `<div><b>${duree(min * 60)}</b>de tournée</div>` : ''}${ph ? `<div><b>${ph.toFixed(1).replace('.', ',')}</b>par heure</div>` : ''}</div></div>${ko.length ? `<p class="doux">${[...MOTIFS, 'Échec'].map(m => [m, ko.filter(s => s.motif === m).length]).filter(x => x[1]).map(x => x[0] + ' : ' + x[1]).join(', ')}</p>` : ''}${A.length ? '' : ''}<button class="p" id="biF">Clôturer et archiver</button><div class="d2"><button id="biC">Copier le bilan</button>${A.length ? '<span></span>' : '<button id="biP">Partager</button>'}</div>`, d => {
    if ($('#biP', d)) $('#biP', d).onclick = () => partageJour(K);
    $('#biC', d).onclick = () => copie(texte);
    $('#biF', d).onclick = () => { const v = S.t; S.hist.push({ id: t.id, date: t.date, n: LV.length, ok: ok.length, colis, km, min, ph }); S.t = neuve(); garde(); dlg.close(); rendu(true); toast('Tournée archivée', 'Annuler', () => { S.t = v; S.hist = S.hist.filter(h => h.id !== v.id); garde(); rendu(true); }); };
  });
}

// ---------- Réglages ----------
function rReg() {
  const r = R(), o = (v, l, x) => `<option value="${v}" ${x === v ? 'selected' : ''}>${l}</option>`;
  $('#cR').innerHTML = `<div class="boite"><h2>Réglages</h2><div class="l"><div class="g"><p class="doux">Dépôt</p><p><b>${esc(r.depart?.label || 'Pas encore réglé')}</b></p></div><button id="gDep">Changer</button></div><div class="l"><div class="g"><p class="doux">Véhicule</p><p><b>${esc(resumeVeh())}</b></p></div><button id="gVeh">Changer</button></div>
  <div class="d2"><label>Heure de départ<input type="time" id="g-heure" data-g="heure" value="${esc(r.heure)}"></label><label>Minutes par arrêt (3 de base)<input id="g-service" data-g="service" inputmode="decimal" value="${String(r.service).replace('.', ',')}"></label><label>Après le dernier arrêt<select id="g-retour" data-g="retour">${o('depot', 'Retour au dépôt', r.retour)}${o('libre', 'Fin sur place', r.retour)}</select></label><label>GPS utilisé<select id="g-gps" data-g="gps">${o('kb', 'Navigation Drop', r.gps)}${o('waze', 'Waze', r.gps)}${o('google', 'Google Maps', r.gps)}${o('apple', 'Plans (Apple)', r.gps)}</select></label></div>
  <div class="d2"><label>Pause vers<input type="time" id="g-pauseH" data-g="pauseH" value="${esc(r.pauseH)}"></label><label>Durée de la pause (min)<input id="g-pauseMin" data-g="pauseMin" inputmode="numeric" value="${r.pauseMin}"></label></div>
  <label>Temps de route (%) : baisse si tu vas plus vite que prévu, monte si c'est l'inverse<input id="g-coefTemps" data-g="coefTemps" inputmode="numeric" value="${r.coefTemps}"></label>
  <label>Ville par défaut quand la liste n'en donne pas<input id="g-secteur" data-g="secteur" value="${esc(r.secteur)}" placeholder="62500 Saint-Omer"></label>
  <label>SMS « j'arrive » ({heure} est remplacé)<textarea id="g-sms" data-g="sms" style="min-height:96px">${esc(r.sms)}</textarea></label>
  </div><div class="boite"><h3>Trafic et signalements</h3><label>Clé TomTom gratuite, pour éviter les bouchons en direct<input id="g-tomtom" data-g="tomtom" autocomplete="off" spellcheck="false" value="${esc(r.tomtom)}" placeholder="Sans clé : routes IGN, sans trafic"></label><button id="gGr">Alertes entre livreurs</button>
  </div><div class="boite"><h3>Tournées passées</h3>${S.hist.length ? `<table><tr><th>Jour</th><th>Km</th><th>Livrés</th></tr>${S.hist.slice(-31).reverse().map(x => `<tr><td>${new Date(x.date + 'T12:00').toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric', month: 'short' })}</td><td>${Math.round(x.km)}</td><td>${x.ok} / ${x.n}</td></tr>`).join('')}</table>` : '<p class="doux">Chaque tournée clôturée apparaît ici.</p>'}</div><div class="boite"><h3>Sauvegarde</h3><p class="doux">Tout reste sur ce téléphone. Copie la sauvegarde de temps en temps, ou pour changer d'appareil. Les adresses sont envoyées à l'IGN (service public) pour les localiser et calculer les routes, sans les noms ni les téléphones. Le texte que tu tapes ou dictes pour chercher un commerce part aussi vers OpenStreetMap (Photon) et l'annuaire des entreprises.</p><div class="d2"><button id="gS">Copier la sauvegarde</button><button id="gI">Restaurer</button></div><button class="t" id="gE">Effacer les données clients</button></div>`;
  $$('[data-g]').forEach(e => e.onchange = () => { const k = e.dataset.g; r[k] = k === 'service' ? Math.max(.5, num(e.value) || 3) : k === 'pauseMin' ? Math.max(0, num(e.value)) : k === 'coefTemps' ? Math.min(200, Math.max(40, num(e.value) || 100)) : e.value.trim(); garde(); });
  $('#gDep').onclick = () => demandeDepart(); $('#gGr').onclick = groupe; $('#gVeh').onclick = () => { vehicule(); dlg.addEventListener('close', () => vue === 'R' && rReg(), { once: true }); }; $('#gS').onclick = () => copie(JSON.stringify({ ...S, reg: { ...S.reg, tomtom: '' }, t: { ...S.t, legs: null } }));
  $('#gI').onclick = () => ouvre('Restaurer', '<label>Colle ta sauvegarde<textarea id="iT"></textarea></label><p class="doux">Elle remplace ce qui est sur ce téléphone.</p><button class="p" id="iB">Restaurer</button>', d => { $('#iB', d).onclick = () => { try { const x = JSON.parse($('#iT', d).value); if (!x.t || !Array.isArray(x.t.stops)) throw 0; S = { ...S, ...x, reg: { ...REG, ...x.reg } }; garde(); dlg.close(); rendu(true); toast('Sauvegarde restaurée'); } catch { toast('Ce texte n\'est pas une sauvegarde valide'); } }; });
  $('#gE').onclick = () => confirme('Effacer la tournée et les notes d\'adresses ? C\'est définitif. Le récap du mois est gardé.', 'Effacer', () => { S.t = neuve(); S.memo = {}; S.portes = {}; S.durees = {}; S.sig = []; photos('purge', true).catch(() => {}); garde(); rendu(true); toast('Données clients effacées'); });
}

function exemple() {
  const A = [['Boulangerie du Centre', '20 Rue de Calais', '62500', 'Saint-Omer', 50.751522, 2.251827, { a: '10:00', colis: 2 }], ['M. Lefort', '3 Rue Jean Jaurès', '62575', 'Blendecques', 50.716675, 2.280826, { tel: '0639980001' }], ['Mme Carlier', '12 Rue de Dunkerque', '62500', 'Saint-Omer', 50.750811, 2.252851, { note: 'Digicode 12A4, 2e étage', tel: '0639980002' }], ['Garage des Fontinettes', '5 Rue Aristide Briand', '62510', 'Arques', 50.738649, 2.299828, { de: '09:00', a: '12:00', colis: 3, tel: '0639980003' }], ['Mme Delattre', '10 Rue Latérale', '62570', 'Wizernes', 50.705098, 2.227421, {}], ['Optique Vauban', '14 Rue de Dunkerque', '62500', 'Saint-Omer', 50.750827, 2.252904, { de: '10:00' }], ['M. Pruvost', '10 Rue d\'Arras', '62500', 'Saint-Omer', 50.74717, 2.257279, { tel: '0639980004' }], ['Mme Bailly', '6 Rue de la Mairie', '62500', 'Zudausques', 50.750926, 2.150049, {}], ['M. Caron', '15 Rue Paul Dourlens', '62219', 'Longuenesse', 50.736549, 2.26645, { note: 'Sonner deux fois' }], ['Relais presse', '22 Rue Adrien Danvers', '62510', 'Arques', 50.735444, 2.294515, { colis: 6, srv: 6 }], ['Mme Thuillier', '8 Avenue Léon Blum', '62219', 'Longuenesse', 50.73987, 2.277115, { doute: 'Numéro inconnu, placé au milieu de la rue' }]];
  if (!R().depart) R().depart = { lat: 50.734524, lon: 2.305321, label: 'Arques (exemple)' };
  T().stops = A.map(([nom, adr, cp, ville, lat, lon, x], i) => ({ id: uid(), st: 'todo', rang: 1, colis: 1, tel: '', note: '', de: '', a: '', doute: '', nom, adr, cp, ville, lat, lon, num: i + 1, ...x }));
  return optimiser();
}

// ---------- Navigation ----------
function rendu(cadrer) { document.body.classList.toggle('carte', vue === 'T'); if (vue === 'T') rTournee(cadrer); else { calculs(); $('#sous').textContent = T().stops.length ? pl(T().stops.length, 'arrêt') : 'Tournée'; } if (vue === 'C') rCharge(); if (vue === 'R') rReg(); }
$$('nav button').forEach(b => b.onclick = () => { vue = b.dataset.v; $$('nav button').forEach(x => x === b ? x.setAttribute('aria-current', 'page') : x.removeAttribute('aria-current')); $$('main>section').forEach(s => s.classList.toggle('on', s.id === 'v' + vue)); rendu(true); });
$('#bAjout').onclick = ajout;
document.addEventListener('click', e => { const b = e.target.closest('[data-nav]'); if (!b) return; const s = T().stops.find(x => x.id === b.dataset.nav); if (dlg.open) dlg.close(); if (!T().demarree) { T().demarree = Date.now(); T().hDep = sec(); numerote(); garde(); suivi(); } if (s) Nav.ouvre(s); });
// Gazole : prix officiels en direct des stations (ministère de l'Économie)
const GEX = [['1 rue des Madeleines', 'Saint-Omer', 50.744, 2.26, 1.861, 0], ['Rue Bernard Chochoy', 'Arques', 50.727, 2.3, 1.869, 9], ['2 Rue Principale', 'Campagne-lès-Wardrecques', 50.717, 2.332, 1.899, 1], ['Avenue des Frais Fonds', 'Arques', 50.735, 2.274, 1.922, 4]];
const PLEIN = 50, prixL = x => x.toFixed(3).replace('.', ',') + ' €/L';
// Meilleur moment pour passer à la station : la place qui rallonge le moins la tournée, horaires des clients compris
function placeGaz(x) {
  const A = aFaire().filter(s => !s.gaz && s.lat != null), o0 = origine(); if (!A.length || !o0) return { i: 0, dt: 0, dd: 0 }; const n = A.length, fin = !!arrivee(), k = kT(), ry = rythme(), t0 = heureBase();
  const at = [...A, { srv: 0, rang: 1 }].map(s => { const d = Calc.min(s.de), a = Calc.min(s.a); return { de: d == null ? null : d * 60, a: a == null ? null : a * 60, srv: s === undefined ? 0 : (s.srv === 0 ? 0 : sPlace(s, ry)), rang: 1 }; }); at.pause = pause0(t0);
  const P = [o0, ...A, x, ...(fin ? [arrivee()] : [])], M = P.map(a => P.map(b => a === b ? 0 : leg(a, b).t * k)), base = A.map((_, i) => i + 1); let m = { c: Infinity, i: 0 };
  for (let i = 0; i <= n; i++) { const o = [...base.slice(0, i), n + 1, ...base.slice(i)], c = Calc.cout(o, M, at, t0, fin, Infinity); if (c < m.c - .5) m = { c, i }; }
  const p = m.i ? A[m.i - 1] : o0, q = A[m.i] || arrivee(), d = f => leg(p, x)[f] + (q ? leg(x, q)[f] - leg(p, q)[f] : 0); return { i: m.i, dt: Math.max(0, d('t') * k), dd: Math.max(0, d('d')), av: m.i ? A[m.i - 1] : null, ap: A[m.i] || null };
}
function retireGaz(s) { const t = T(), av = t.stops.slice(); t.stops = av.filter(x => x !== s); gardeLegs(); garde(); rendu(true); vraies(parcours(aFaire())).then(() => { gardeLegs(); garde(); rendu(); }); toast('Station retirée', 'Annuler', () => { t.stops = av; garde(); rendu(true); }); }
async function ajouteGaz(x, tout) {
  const t = T(), av = t.stops.slice(), pret = t.optimisee || t.demarree, enNav = Nav.etat();
  t.stops = t.stops.filter(s => !(s.gaz && s.st === 'todo')); // une seule station à la fois : la nouvelle remplace l'ancienne
  const g = { i: 0, ...(tout ? {} : placeGaz(x)) }, A = aFaire(), s = { id: uid(), gaz: true, st: 'todo', rang: 1, colis: 0, srv: 8, num: 'G', nom: 'Station ' + x.ville, adr: x.adr, cp: '', ville: x.ville, lat: x.lat, lon: x.lon, tel: '', de: '', a: '', doute: '', note: 'Gazole ' + prixL(x.prix) };
  const avant = A.filter(s => s.lat != null)[g.i]; t.stops.splice(avant ? t.stops.indexOf(avant) : t.stops.length, 0, s); numerote(); garde(); dlg.close(); rendu(true);
  toast(!A.length || tout ? 'Station ajoutée : prochain arrêt' : pret ? `Station ajoutée ${g.i ? 'après le passage ' + g.av.num : 'en premier'}, ${g.dt < 60 ? 'presque sans détour' : '+' + duree(g.dt)}` : 'Station ajoutée : elle sera placée au calcul', 'Annuler', () => { t.stops = av; numerote(); garde(); rendu(true); if (Nav.etat()?.s === s) { const p = aFaire()[0]; p ? Nav.ouvre(p) : Nav.ferme(); } });
  if (enNav && aFaire()[0] === s) Nav.ouvre(s); // déjà en route : le guidage bascule seulement si c'est le bon moment
  if (pret) { await vraies(parcours(aFaire())); gardeLegs(); garde(); rendu(); }
}
function ficheGaz(s) {
  const f = s.st !== 'todo'; ouvre(esc(s.nom), `<p>${esc(s.adr)}, ${esc(s.ville)}<br><b>${esc(s.note)}</b></p>${f ? '<button id="zR">Remettre dans la tournée</button>' : `${allerA(s)}<div class="d2"><button id="zO">Plein fait</button><button id="zM">Faire maintenant</button></div><button id="zC">Changer de station</button><button class="t" id="zS">Retirer</button>`}`, d => {
    const q = (i, g) => { const e = $('#' + i, d); if (e) e.onclick = () => { dlg.close(); g(); }; }, deplace = () => { Object.assign(s, { st: 'todo', at: null, hh: null }); const L = T().stops; L.splice(L.indexOf(s), 1); const k = L.findIndex(x => x.st === 'todo'); L.splice(k < 0 ? L.length : k, 0, s); garde(); rendu(true); vraies(parcours(aFaire())).then(() => { gardeLegs(); garde(); rendu(); }); };
    q('zO', () => cloture(s.id, 'ok')); q('zM', deplace); q('zR', deplace); q('zS', () => retireGaz(s)); q('zC', gazole); });
}
async function gazole() {
  const p = moi || origine(); if (!p) return demandeDepart(gazole); ouvre('Gazole sur ta route', '<p class="doux">Recherche des prix…</p>'); let L;
  try { if (APERCU) L = GEX.map(g => ({ adr: g[0], ville: g[1], lat: g[2], lon: g[3], prix: g[4], j: g[5] })); else {
    const A = aFaire().filter(s => s.lat != null && !s.gaz), C = [p]; for (const s of [A[A.length >> 2], A[A.length >> 1], A[A.length * 3 >> 2], A.at(-1)]) if (s && C.every(c => Calc.dist(c, s) > 6000)) C.push(s);
    const X = await Promise.allSettled(C.map(c => jsonVite(`https://data.economie.gouv.fr/api/explore/v2.1/catalog/datasets/prix-des-carburants-en-france-flux-instantane-v2/records?select=adresse,ville,geom,gazole_prix,gazole_maj&where=${encodeURIComponent(`within_distance(geom,geom'POINT(${c.lon.toFixed(5)} ${c.lat.toFixed(5)})',10km) and gazole_prix is not null`)}&order_by=gazole_prix&limit=12`)));
    if (X.every(x => x.status === 'rejected')) throw 0; const vu = new Set(); L = X.flatMap(x => x.value?.results || []).filter(x => { const k = x.geom.lat + ',' + x.geom.lon; return !vu.has(k) && vu.add(k); }).map(x => ({ adr: nomPropre((x.adresse || '').replace(/^(\d+),\s*/, '$1 ')), ville: nomPropre(x.ville || ''), lat: x.geom.lat, lon: x.geom.lon, prix: x.gazole_prix, j: Math.floor((Date.now() - new Date(x.gazole_maj)) / 864e5) })); } }
  catch { return dlg.open && ouvre('Gazole sur ta route', '<p>Prix indisponibles sans réseau. Réessaie quand ça capte.</p>'); }
  if (!dlg.open) return;
  // Classement au coût réel : le plein, plus le gazole brûlé pour le détour
  L = L.filter(x => x.j <= 15).sort((a, b) => a.prix - b.prix).slice(0, 14).map(x => { const g = placeGaz(x); return { ...x, g, cout: x.prix * PLEIN + g.dd / 1e5 * R().conso * x.prix + g.dt / 60 * .3 }; }).sort((a, b) => a.cout - b.cout).slice(0, 6);
  const seul = !aFaire().some(s => !s.gaz);
  ouvre('Gazole sur ta route', (APERCU ? '<p class="doux">Prix relevés le 25/12 autour d\'Arques, pour l\'exemple.</p>' : '') + (L.map((x, i) => `<div class="st ${i ? '' : 'top'}"><b>${x.prix.toFixed(3).replace('.', ',')}</b><span><b>${esc(x.adr)}</b><br><span class="doux">${esc(x.ville)}, ${seul ? (Calc.dist(p, x) / 1000).toFixed(1).replace('.', ',') + ' km' : x.g.dt < 60 ? 'sans détour' : '+' + duree(x.g.dt)}, prix ${x.j < 1 ? 'du jour' : 'd\'il y a ' + pl(x.j, 'jour')}</span></span><button class="a" data-i="${i}">Ajouter</button></div>`).join('') || '<p>Aucune station trouvée sur ta route.</p>') + (L.length && !seul ? '<label class="l" style="color:var(--ink);font-size:17px"><input type="checkbox" id="zN" style="width:24px;min-height:24px;margin:0"> <span class="g" style="margin:0">J\'en ai besoin maintenant</span></label>' : '') + (L.length ? '<p class="doux">La première est la moins chère en comptant le détour. Drop la place au meilleur moment de ta tournée.</p>' : ''),
    d => $$('[data-i]', d).forEach(b => b.onclick = () => ajouteGaz(L[b.dataset.i], seul || $('#zN', d)?.checked)));
}
document.addEventListener('click', e => { if (e.target.closest('[data-gazole]')) gazole(); });
// Photos de livraison : réduites, gardées 30 jours sur le téléphone
const base = () => new Promise((o, k) => { const r = indexedDB.open('kb-photos', 1); r.onupgradeneeded = () => r.result.createObjectStore('p'); r.onsuccess = () => o(r.result); r.onerror = k; });
async function photos(op, id, v) { const st = (await base()).transaction('p', op === 'get' ? 'readonly' : 'readwrite').objectStore('p'); return new Promise((o, k) => { const r = op === 'put' ? st.put(v, id) : op === 'get' ? st.get(id) : op === 'del' ? st.delete(id) : st.openCursor(); r.onerror = k; r.onsuccess = () => { if (op !== 'purge') return o(r.result); const c = r.result; if (!c) return o(); if (id || Date.now() - c.value.t > 30 * 864e5) c.delete(); c.continue(); }; }); }
photos('purge').catch(() => {});
const prise = document.createElement('input'); prise.type = 'file'; prise.accept = 'image/*'; prise.setAttribute('capture', 'environment');
const listePh = (s, t) => [...(t === 'c' ? (s.photoC ? ['c' + s.id] : []) : s.photo ? [s.id] : []), ...(s['ph' + t] || [])], MAXPH = 10;
async function reduit(f) { const i = new Image(), u = URL.createObjectURL(f); try { await new Promise((o, k) => { i.onload = o; i.onerror = k; i.src = u; }); const z = Math.min(1, 1200 / Math.max(i.width, i.height)), c = document.createElement('canvas'); c.width = i.width * z; c.height = i.height * z; c.getContext('2d').drawImage(i, 0, 0, c.width, c.height); return await new Promise(o => c.toBlob(o, 'image/jpeg', .75)); } finally { URL.revokeObjectURL(u); } }
async function gardePh(s, t, b) { const k = t + '-' + s.id + '-' + uid(); await photos('put', k, { b, t: Date.now() }); s['ph' + t] = [...(s['ph' + t] || []), k]; garde(); }
const titrePh = (s, t) => { const n = listePh(s, t).length; return (t === 'c' ? 'Photo du colis' : 'Photo de livraison') + (n ? ` (${n})` : ''); };
async function galerie(s, t) { const e = $('#g' + t + s.id); if (!e) return; const K = listePh(s, t), P = await Promise.all(K.map(k => photos('get', k).catch(() => null))); if (!e.isConnected) return; e.innerHTML = ''; K.forEach((k, i) => { if (!P[i]) return; const d = document.createElement('div'), im = new Image(), x = document.createElement('button'); im.src = URL.createObjectURL(P[i].b); im.alt = (t === 'c' ? 'Colis' : 'Livraison') + ', photo ' + (i + 1); im.onclick = () => d.classList.toggle('gros'); x.textContent = '×'; x.setAttribute('aria-label', 'Supprimer la photo ' + (i + 1)); x.onclick = async () => { await photos('del', k).catch(() => {}); if (k === s.id) s.photo = false; else if (k === 'c' + s.id) s.photoC = false; else s['ph' + t] = s['ph' + t].filter(y => y !== k); garde(); galerie(s, t); }; d.append(im, x); e.append(d); }); $$(`[data-photo="${s.id}"][data-t="${t}"]`).forEach(b => { if (!b.closest('#nArr')) b.textContent = titrePh(s, t); }); }
document.addEventListener('click', e => { const b = e.target.closest('[data-photo]'); if (!b) return; const s = T().stops.find(x => x.id === b.dataset.photo), t = b.dataset.t || 'l'; if (!s) return; if (listePh(s, t).length >= MAXPH) return toast(MAXPH + ' photos maximum par arrêt'); prise.value = ''; prise.onchange = async () => { try { for (const f of [...prise.files].slice(0, MAXPH - listePh(s, t).length)) await gardePh(s, t, await reduit(f)); const n = listePh(s, t).length; toast(`${pl(n, 'photo')} pour ${s.ident}. Appuie encore pour en ajouter.`); if (b.closest('#nArr')) b.textContent = `Photo (${n})`; galerie(s, t); } catch { toast('Photo impossible à enregistrer'); } }; prise.click(); });
document.addEventListener('click', async e => { const b = e.target.closest('[data-envoi]'); if (!b) return; const s = T().stops.find(x => x.id === b.dataset.envoi); if (!s) return; const P = (await Promise.all([...listePh(s, 'c'), ...listePh(s, 'l')].map(k => photos('get', k).catch(() => null)))).filter(Boolean); if (!P.length) return toast('Aucune photo pour cet arrêt'); const F = P.map((p, i) => new File([p.b], `colis-${s.ident}-photo-${i + 1}.jpg`, { type: 'image/jpeg' })); try { if (!navigator.canShare?.({ files: F })) throw 0; await navigator.share({ files: F }); } catch (x) { if (x?.name !== 'AbortError') toast('Partage impossible ici : appui long sur une photo pour l\'enregistrer'); } });
// ---------- Commerces par leur nom : OpenStreetMap (Photon) et annuaire officiel des entreprises ----------
const EXL = [{ nom: 'Boulangerie Marie Blachère', rue: 'Avenue Georges Brassens', cp: '62510', ville: 'Arques', lat: 50.734932, lon: 2.277764 }].map(x => ({ ...x, label: `${x.rue} ${x.cp} ${x.ville}`, score: 1, type: 'lieu' }));
const nomPropre = t => t.toLowerCase().replace(/(^|[\s'-])([a-zà-ÿ])/g, (_, a, b) => a + b.toUpperCase()).replace(/\b(De|Du|Des|La|Le|Les|Et|Aux?|En|Sur|Lez)\b/g, (m, x, i) => i ? m.toLowerCase() : m);
async function jsonVite(u) { const c = new AbortController(), t = setTimeout(() => c.abort(), 6000); try { const r = await fetch(u, { signal: c.signal }); if (!r.ok) throw Error(r.status); return await r.json(); } finally { clearTimeout(t); } }
async function lieux(q) {
  if (APERCU) return EXL; const p = moi || origine() || T().stops.find(s => s.lat != null), cp = (/\b\d{5}\b/.exec(q) || [])[0] || T().stops.find(s => s.cp)?.cp || (/\b\d{5}\b/.exec(R().depart?.label || '') || [])[0] || (/\b\d{5}\b/.exec(R().secteur) || [])[0];
  const phot = pres => jsonVite(`https://photon.komoot.io/api/?q=${encodeURIComponent(q)}&limit=${pres ? 20 : 12}&lang=fr` + (p ? `&lat=${p.lat.toFixed(4)}&lon=${p.lon.toFixed(4)}` : '') + (pres ? `&bbox=${[p.lon - .2, p.lat - .13, p.lon + .2, p.lat + .13].map(v => v.toFixed(3)).join()}` : '')); // autour de toi d'abord : un mot courant comme « boulangerie » ne doit pas partir à l'autre bout du pays
  const osm = Promise.allSettled([p ? phot(true) : Promise.reject(), phot(false)]).then(A => { if (A.every(a => a.status === 'rejected')) throw Error('réseau'); return { features: A.flatMap(a => a.value?.features || []) }; }).then(j => j.features.map(f => { const x = f.properties, g = f.geometry.coordinates; return ['shop', 'amenity', 'tourism', 'office', 'craft', 'leisure', 'healthcare', 'building', 'industrial', 'landuse'].includes(x.osm_key) && x.name ? { nom: x.name, rue: [x.housenumber, x.street].filter(Boolean).join(' '), cp: x.postcode || '', ville: x.city || x.town || x.village || '', lat: g[1], lon: g[0] } : null; }));
  const gouv = q.length < 3 ? Promise.resolve([]) : jsonVite(`https://recherche-entreprises.api.gouv.fr/search?q=${encodeURIComponent(q.replace(/\b\d{5}\b/, '').trim() || q)}${cp ? '&departement=' + (/^97/.test(cp) ? cp.slice(0, 3) : cp.slice(0, 2)) : ''}&per_page=8&limite_matching_etablissements=40&minimal=true&include=matching_etablissements`).then(j => j.results.flatMap(e => (e.matching_etablissements || []).filter(b => b.etat_administratif === 'A' && b.latitude && b.longitude).map(b => ({ nom: nomPropre(b.nom_commercial || b.liste_enseignes?.[0] || e.nom_raison_sociale || e.nom_complet), rue: nomPropre(b.adresse.split(b.code_postal)[0].trim()), cp: b.code_postal, ville: nomPropre(b.libelle_commune || ''), lat: +b.latitude, lon: +b.longitude }))));
  const A = await Promise.allSettled([osm, gouv]); if (A.every(a => a.status === 'rejected')) throw Error('réseau');
  let L = A.flatMap(a => a.value || []).filter(Boolean).map(x => ({ ...x, d: p ? Calc.dist(p, x) : 0, dite: x.ville && Calc.sansAcc(q).includes(Calc.sansAcc(x.ville)) })).sort((a, b) => !!b.dite - !!a.dite || a.d - b.d); for (const m of [20000, 60000]) if (L.some(x => x.dite || x.d < m)) { L = L.filter(x => x.dite || x.d < m); break; }
  const net = t => Calc.sansAcc(t).replace(/[^a-z0-9]/g, ''), G = [];
  for (const x of L) { const k = G.find(y => Calc.dist(x, y) < 150 && (net(x.nom).includes(net(y.nom)) || net(y.nom).includes(net(x.nom)))); if (!k) G.push(x); else if (!/^\d/.test(k.rue) && x.rue) Object.assign(k, { rue: x.rue, cp: x.cp || k.cp, ville: x.ville || k.ville }); }
  return G.slice(0, 8).map(x => ({ ...x, score: 1, type: 'lieu', label: [x.rue, x.cp, x.ville].filter(Boolean).join(' ') }));
}
async function chercheTout(q) { // adresses et commerces ensemble
  const [a, l] = await Promise.allSettled([cherche(q), lieux(q)]); if (a.status === 'rejected' && l.status === 'rejected') throw Error('réseau');
  const A = a.value || [], P = l.value || [], rue = /^\s*\d/.test(q) || /\b(rue|avenue|boulevard|impasse|chemin|route|allée|quai)\b/i.test(q);
  return rue ? [...A, ...P.slice(0, 3)] : [...P, ...A.filter(x => x.score > .6).slice(0, 3)];
}
const etiq = r => r.nom ? `${esc(r.nom)}<br><span class="doux">${esc(r.label || 'Adresse sur la carte')}${r.d > 0 ? ', ' + (r.d / 1000).toFixed(1).replace('.', ',') + ' km' : ''}</span>` : esc(r.label);
async function complete(r) { // un commerce sans rue : on demande l'adresse la plus proche
  if (r.rue && r.ville || APERCU) return r; try { const f = (await jsonVite(`${IGN}/geocodage/reverse?lon=${r.lon}&lat=${r.lat}&limit=1`)).features[0]?.properties; if (f) return { ...r, rue: r.rue || f.name, cp: r.cp || f.postcode, ville: r.ville || f.city }; } catch {} return { ...r, rue: r.rue || r.nom };
}
async function ajouteLieu(r) { r = await complete(r); return ajoute1(r, { nom: r.nom || '' }); }

// ---------- Commentaires : aujourd'hui, toujours, ou groupe ----------
const RAPIDES = ['Sonner', 'Entrée derrière', 'Se garer devant', 'Gardien', 'Chien', 'Accès petit camion', 'Fermé le midi', 'Digicode '];
const SECRET = /\d{3,}|\d+[a-z]\d+|\bcode|digicode|badge|mot de passe|@/i;
const notesHtml = s => [[s.jour, 'Aujourd\'hui'], [s.note, ''], ...(s.part || []).map(p => [p.x, 'Groupe'])].filter(x => x[0]).map(x => `<p class="note">${x[1] ? `<small>${x[1]}</small> ` : ''}${esc(x[0])}</p>`).join('');
async function empreinte(s) { const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(R().equipe + '|' + cleMemo(s))); return [...new Uint8Array(b)].slice(0, 16).map(x => x.toString(16).padStart(2, '0')).join(''); }
async function auGroupe(o) { const c = new AbortController(), t = setTimeout(() => c.abort(), 8000); try { const r = await fetch('notes.php?c=' + encodeURIComponent(R().equipe), { method: 'POST', body: JSON.stringify(o), signal: c.signal }); if (!r.ok) throw Error(r.status); return await r.json(); } finally { clearTimeout(t); } }
let tN; function notesGroupe(vite) { clearTimeout(tN); if (!R().equipe || APERCU || !window.crypto?.subtle) return; tN = setTimeout(async () => { const L = aFaire().filter(s => !s.gaz && s.lat != null); if (!L.length) return; try { const k = await Promise.all(L.map(empreinte)), j = await auGroupe({ op: 'lit', k: [...new Set(k)] }); L.forEach((s, i) => { s.part = Array.isArray(j[k[i]]) ? j[k[i]].slice(0, 3) : []; }); garde(); if (!dlg.open) rendu(); } catch {} }, vite ? 0 : 1500); }
function noter(id) {
  const s = T().stops.find(x => x.id === id); if (!s) return; const N = [[s.jour, 'Aujourd\'hui', 'jour'], [s.note, 'Toujours, pour toi', 'note'], ...(s.part || []).map(p => [p.x, 'Groupe' + (p.n > 1 ? ', confirmé par ' + p.n : ''), p.id])].filter(x => x[0]);
  ouvre('Commentaires', `<p class="doux">${esc(titre(s))}, ${esc(s.ville)}</p>${N.map(x => `<div class="com"><span><small>${esc(x[1])}</small><br>${esc(x[0])}</span><button class="t" data-x="${esc(x[2])}">${/^(jour|note)$/.test(x[2]) ? 'Effacer' : 'Plus vrai'}</button></div>`).join('')}
  <textarea id="cT" style="min-height:76px" maxlength="120" placeholder="Écris ou dicte avec le micro du clavier" aria-label="Commentaire"></textarea><div class="mot">${RAPIDES.map(x => `<button data-r="${x}">${x.trim()}</button>`).join('')}</div>
  <button class="a" id="cJ">Garder aujourd'hui</button><button id="cP">Garder toujours, pour moi</button><button id="cG">Partager à mon groupe</button><p class="doux">Les codes d'accès, noms et téléphones restent sur ton téléphone : ils ne partent jamais au groupe.</p>`, d => {
    const t = $('#cT', d); $$('[data-r]', d).forEach(b => b.onclick = () => { t.value = [t.value.trim(), b.dataset.r].filter(Boolean).join(', '); if (b.dataset.r.endsWith(' ')) t.focus(); });
    const lu = () => { const v = t.value.trim(); if (!v) t.focus(); return v; }, fin = m => { garde(); dlg.close(); rendu(); Nav.maj(s); toast(m); };
    const garderToujours = v => { s.note = [s.note, v].filter(Boolean).join(', '); S.memo[cleMemo(s)] = s.note; };
    $('#cJ', d).onclick = () => { const v = lu(); if (v) { s.jour = [s.jour, v].filter(Boolean).join(', '); fin('Gardé pour aujourd\'hui'); } }; $('#cP', d).onclick = () => { const v = lu(); if (v) { garderToujours(v); fin('Gardé : tu le reverras à cette adresse'); } };
    $('#cG', d).onclick = async () => { const v = lu(); if (!v) return; if (APERCU) return toast('Le partage marche une fois l\'appli installée'); if (!R().equipe) return groupe();
      const noms = Calc.sansAcc(s.nom || '').split(/[^a-z]+/).filter(m => m.length > 3 && !/^(madame|monsieur|relais|garage|boulangerie|pharmacie|magasin|centre|societe|station|ecole|mairie)$/.test(m)), txt = Calc.sansAcc(v);
      if (SECRET.test(v) || noms.some(m => txt.includes(m))) { garderToujours(v); return fin('Code ou nom : gardé pour toi, pas partagé'); }
      $('#cG', d).disabled = true; try { await auGroupe({ op: 'met', k: await empreinte(s), id: uid() + uid(), x: v }); s.part = [...(s.part || []).filter(p => p.x !== v), { id: '', x: v, n: 1 }].slice(-3); fin('Partagé à ton groupe'); notesGroupe(true); } catch { $('#cG', d).disabled = false; toast('Pas de réseau : garde-le pour toi, ou réessaie'); } };
    $$('[data-x]', d).forEach(b => b.onclick = async () => { const k = b.dataset.x; if (k === 'jour') s.jour = ''; else if (k === 'note') { s.note = ''; delete S.memo[cleMemo(s)]; } else { s.part = s.part.filter(p => p.id !== k); if (k) empreinte(s).then(e => auGroupe({ op: 'fin', k: e, id: k })).catch(() => {}); } garde(); rendu(); Nav.maj(s); noter(id); }); });
}
document.addEventListener('click', e => { const b = e.target.closest('[data-com]'); if (b) noter(b.dataset.com); });

// ---------- Porte exacte : la position enregistrée devant une adresse sert aux passages suivants ----------
const exacte = s => { const m = S.durees?.[cleMemo(s)]; if (m && !s.srv) s.srv = m; const p = S.portes?.[cleMemo(s)]; if (p && s.lat != null && Calc.dist(p, s) < 400) { s.lat = p.lat; s.lon = p.lon; } };
function porte(id) {
  const s = T().stops.find(x => x.id === id); if (!s) return; if (!navigator.geolocation || APERCU) return toast('Marche une fois l\'appli installée, devant la porte'); toast('Position en cours…');
  navigator.geolocation.getCurrentPosition(g => { const p = { lat: +g.coords.latitude.toFixed(6), lon: +g.coords.longitude.toFixed(6) }; if (g.coords.accuracy > 25) return toast('GPS pas assez précis, réessaie dehors'); if (s.lat != null && Calc.dist(p, s) > 400) return toast('Tu es à plus de 400 m de cette adresse'); Object.assign(s, p); s.doute = ''; S.portes = { ...S.portes, [cleMemo(s)]: p }; garde(); rendu(); toast('Porte exacte enregistrée pour les prochaines fois'); }, () => toast('Autorise la localisation dans les réglages du téléphone'), { enableHighAccuracy: true, timeout: 12000, maximumAge: 0 });
}
function minutes(s, m) { s.srv = Math.min(120, Math.max(1, m)); if (s.srv === R().service) s.srv = null; S.durees = { ...S.durees }; if (s.srv) S.durees[cleMemo(s)] = s.srv; else delete S.durees[cleMemo(s)]; garde(); }
document.addEventListener('click', e => { const b = e.target.closest('[data-min]'); if (!b) return; const s = T().stops.find(x => x.id === b.dataset.s); if (s) { minutes(s, (s.srv || R().service) + +b.dataset.min); rendu(); } });
document.addEventListener('click', e => { const b = e.target.closest('[data-porte]'); if (b) porte(b.dataset.porte); });

// ---------- Ajout rapide : recherche, scan en direct, dictée ----------
const PLACES = ['Fond gauche', 'Fond droite', 'Milieu gauche', 'Milieu droite', 'Avant gauche', 'Avant droite', 'Cabine'];
const choixPlace = (id, v) => `<select id="${id}" aria-label="Place dans le camion"><option value="">Place dans le camion</option>${PLACES.map(p => `<option ${p === v ? 'selected' : ''}>${p}</option>`).join('')}</select>`;
const EXS = [{ rue: '18 Rue Adrien Danvers', cp: '62510', ville: 'Arques', lat: 50.7356, lon: 2.2949, nom: 'Mme Lemaire' }, { rue: '4 Rue de Calais', cp: '62500', ville: 'Saint-Omer', lat: 50.7506, lon: 2.2527, nom: '' }].map(x => ({ ...x, label: `${x.rue} ${x.cp} ${x.ville}`, score: .95, type: 'housenumber' }));
const flou = r => r.type === 'municipality' ? 'Rue introuvable, placé au centre de ' + r.ville : r.type === 'street' ? 'Numéro inconnu, placé au milieu de la rue' : r.score < .75 ? 'À vérifier' : '';
function ajoute1(r, x = {}) { // adresse déjà localisée ; rend l'arrêt créé, ou l'arrêt existant avec un colis de plus
  const nom = x.nom || '', d = T().stops.find(s => s.st === 'todo' && s.lat != null && s.adr === r.rue && s.cp === r.cp && (!nom || !s.nom || Calc.sansAcc(nom) === Calc.sansAcc(s.nom)));
  if (d) { d.colis++; d.suivi = [...new Set([...(d.suivi || []), ...(x.codes || [])])]; d.nom = d.nom || nom; if (x.place) d.place = x.place; garde(); rendu(); return { s: d, deja: true }; }
  const s = { id: uid(), suivi: x.codes || [], st: 'todo', rang: 1, colis: 1, tel: x.tel || '', note: x.note || '', de: x.de || '', a: x.a || '', nom, place: x.place || '', doute: flou(r), adr: r.rue, cp: r.cp || '', ville: r.ville || '', lat: r.lat, lon: r.lon };
  const m = S.memo[cleMemo(s)]; if (m) { s.memo = true; if (!s.note.includes(m)) s.note = [s.note, m].filter(Boolean).join(', '); }
  exacte(s); T().stops.push(s); T().optimisee = false; numerote(); garde(); rendu(true); notesGroupe(); return { s, deja: false };
}
const ditAjout = ({ s, deja }) => toast(deja ? `Déjà dans la tournée : ${s.ident}, ${s.colis} colis` : `${s.ident} ajouté : ${s.adr}, ${s.ville}`);

function chercher() {
  ouvre('Ajouter ou trouver', `<input id="qA" type="search" autocomplete="off" placeholder="Resto, magasin, rue, client…" aria-label="Resto, magasin, rue ou client"><div id="qR" class="pile"></div>`, d => {
    const i = $('#qA', d); let t, n = 0; i.focus();
    const montre = R => { const q = Calc.sansAcc(i.value).trim(), M = q ? T().stops.filter(s => !s.gaz && trouve(s, q)).slice(0, 6) : [];
      $('#qR', d).innerHTML = (M.length ? `<div class="choix"><p class="doux">Dans ta tournée</p>${M.map(s => `<button data-m="${s.id}">${esc(s.ident)}, ${esc(titre(s))}<br><span class="doux">${esc(s.ville)}${s.place ? ', ' + esc(s.place) : ''}</span></button>`).join('')}</div>` : '') + (typeof R === 'string' ? `<p class="doux">${R}</p>` : R.length ? `<div class="choix"><p class="doux">Ajouter un arrêt</p>${R.map((r, k) => `<button data-k="${k}">${etiq(r)}</button>`).join('')}</div>` : '');
      $$('[data-m]', d).forEach(b => b.onclick = () => ficheStop(b.dataset.m)); $$('[data-k]', d).forEach(b => b.onclick = async () => { ditAjout(await ajouteLieu(R[b.dataset.k])); i.value = ''; montre([]); i.focus(); }); };
    i.oninput = () => { clearTimeout(t); montre([]); const q = i.value.trim(), m = ++n; if (q.length < 3) return; t = setTimeout(async () => { let r; try { r = await chercheTout(q); if (APERCU) { montre(r); $('#qR', d).insertAdjacentHTML('beforeend', '<p class="doux">Exemple. La vraie recherche marche une fois l\'appli installée.</p>'); return; } if (!r.length) r = 'Rien trouvé. Ajoute la ville.'; } catch { r = 'Pas de réseau, réessaie.'; } if (m === n) montre(r); }, 400); };
  });
}

let ocr = null;
async function lecteur() {
  if (ocr) return ocr;
  if (!window.Tesseract) await new Promise((ok, ko) => { const s = document.createElement('script'); s.src = 'https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.min.js'; s.onload = ok; s.onerror = () => { s.remove(); ko(Error('réseau')); }; document.head.append(s); });
  const w = await Tesseract.createWorker('fra'); await w.setParameters({ tessedit_pageseg_mode: '6' }); return ocr = w;
}
async function adresseDans(texte) { // texte lu ou dicté -> { x: détails, L: adresses trouvées }
  for (const x of Calc.lire(texte, R().secteur).filter(x => /\d/.test(x.adr) || x.cp).slice(0, 4)) {
    const L = (await cherche([x.adr, x.cp, x.ville].filter(Boolean).join(' '))).filter(r => r.type !== 'municipality' && r.score > .55 && (!x.cp || !r.cp || x.cp.slice(0, 2) === r.cp.slice(0, 2) || (x.ville && Calc.sansAcc(x.ville).slice(0, 5) === Calc.sansAcc(r.ville || '').slice(0, 5))));
    if (L.length) return { x, L };
  }
  return null;
}
const nettoie = t => t.split('\n').map(l => l.replace(/[|_~«»©®]+/g, ' ').replace(/\s+/g, ' ').trim()).filter(l => l.length > 3 && /[a-zà-ÿ]{2}/i.test(l)).join('\n');
const scan = $('#scan'), vid = $('#sVid'); let flux = null, tour = 0;
function fermeScan() { tour++; flux?.getTracks().forEach(t => t.stop()); flux = null; vid.srcObject = null; scan.hidden = true; }
$('#sX').onclick = fermeScan;
function decoupeCadre(entier) {
  const c = document.createElement('canvas'), W = vid.clientWidth, H = vid.clientHeight, k = Math.max(W / vid.videoWidth, H / vid.videoHeight), ox = (vid.videoWidth - W / k) / 2, oy = (vid.videoHeight - H / k) / 2;
  const v = vid.getBoundingClientRect(), f = $('#sCadre').getBoundingClientRect(), w = f.width / k, h = f.height / k;
  if (entier) { const z = Math.min(1, 1200 / Math.max(vid.videoWidth, vid.videoHeight)); c.width = vid.videoWidth * z; c.height = vid.videoHeight * z; c.getContext('2d').drawImage(vid, 0, 0, c.width, c.height); return c; }
  const z = Math.min(2.5, 1300 / w); c.width = w * z; c.height = h * z; const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(vid, ox + (f.left - v.left) / k, oy + (f.top - v.top) / k, w, h, 0, 0, c.width, c.height);
  const p = x.getImageData(0, 0, c.width, c.height), D = p.data; let m = 0; for (let i = 0; i < D.length; i += 4) { const g = D[i] * .3 + D[i + 1] * .59 + D[i + 2] * .11; D[i] = D[i + 1] = D[i + 2] = g; m += g; } if (m / (D.length / 4) < 110) for (let i = 0; i < D.length; i += 4) D[i] = D[i + 1] = D[i + 2] = 255 - D[i]; x.putImageData(p, 0, 0); return c;
}
const etat = t => { $('#sBas').innerHTML = `<p id="sEtat">${t}</p>`; };
async function ouvreScan() {
  if (dlg.open) dlg.close(); scan.hidden = false; vuScan = null; nbScan = 0; codesVus.clear(); compte(); const n = ++tour; $('#sTorche').hidden = true; scan.classList.toggle('demo', APERCU);
  if (APERCU) { etat('Exemple : lecture de l\'étiquette…'); await pause(1400); if (n === tour) carteScan({ x: { nom: EXS[0].nom }, L: EXS }, n); return; }
  etat('Ouverture de la caméra…');
  try { flux = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment', width: { ideal: 1920 }, height: { ideal: 1080 } }, audio: false }); } catch { if (n === tour) etat('Caméra refusée. Autorise-la dans les réglages du navigateur, ou utilise « Lire des photos » dans Ajouter.'); return; }
  if (n !== tour) return flux.getTracks().forEach(t => t.stop());
  vid.srcObject = flux; await vid.play().catch(() => {}); const piste = flux.getVideoTracks()[0]; let lum = false;
  if (piste.getCapabilities?.().torch) { $('#sTorche').hidden = false; $('#sTorche').onclick = () => piste.applyConstraints({ advanced: [{ torch: lum = !lum }] }).catch(() => {}); }
  etat('Préparation du lecteur…'); try { await lecteur(); } catch { if (n === tour) etat('Lecteur indisponible sans réseau. Réessaie quand ça capte.'); return; }
  lit(n);
}
let vuScan = null, nbScan = 0, zx = null, codesVus = new Set();
async function litCodes() { // tous les codes-barres visibles ; le lecteur est embarqué, il marche sans réseau et sur iPhone
  if (!zx) zx = (async () => { if (!window.ZXingWASM) await new Promise((ok, ko) => { const s = document.createElement('script'); s.src = 'zxing.js'; s.onload = ok; s.onerror = ko; document.head.append(s); }); ZXingWASM.prepareZXingModule({ overrides: { locateFile: (p, d) => p.endsWith('.wasm') ? new URL('zxing_reader.wasm', location.href).href : d + p } }); return ZXingWASM; })().catch(e => { zx = null; throw e; });
  const Z = await zx, z = Math.min(1, 1400 / vid.videoWidth), c = document.createElement('canvas'); c.width = vid.videoWidth * z; c.height = vid.videoHeight * z; const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(vid, 0, 0, c.width, c.height);
  return (await Z.readBarcodes(x.getImageData(0, 0, c.width, c.height), { tryHarder: true, maxNumberOfSymbols: 6 })).filter(b => b.isValid !== false && b.text).map(b => b.text.replace(/[^\x21-\x7e]/g, '').slice(0, 60)).filter(t => t.length >= 6 && t.length <= 40 && !/^https?:/i.test(t));
}
function carteConnu(s, n) { // colis déjà dans la tournée : on dit tout de suite lequel c'est
  navigator.vibrate?.([30, 40, 30]); $('#sBas').innerHTML = `<div class="idg">${esc(s.ident)}</div><div style="text-align:center"><h2>${esc(titre(s))}</h2><p>${esc((s.nom ? s.adr + ', ' : '') + s.ville)}</p><p class="doux">${s.st !== 'todo' ? (s.st === 'ok' ? 'Déjà livré' : esc(s.motif)) : 'Passage ' + s.num}${s.place ? ', ' + esc(s.place) : ''}</p></div><div class="d2"><button class="a" id="sSuite">Colis suivant</button><button id="sFiche">Voir l'arrêt</button></div>${s.st === 'todo' ? `<button id="sCh">${s.charge ? 'Déjà chargé' : 'Marquer chargé'}</button>` : ''}`;
  $('#sSuite').onclick = () => lit(n); $('#sFiche').onclick = () => { fermeScan(); ficheStop(s.id); }; if ($('#sCh')) $('#sCh').onclick = () => { s.charge = true; garde(); lit(n); };
}
const compte = () => { $('#sNb').hidden = !nbScan; $('#sNb').textContent = pl(nbScan, 'colis') + (nbScan > 1 ? ' scannés' : ' scanné'); $('#sX').textContent = nbScan ? 'Terminer' : 'Fermer'; };
async function lit(n) {
  const attend = () => { if (!vuScan) return etat('Mets l\'adresse du destinataire dans le cadre'); $('#sBas').innerHTML = `<div class="idg">${esc(vuScan.s.ident)}</div><p id="sEtat">Écris ${esc(vuScan.s.ident)} sur le colis${vuScan.s.colis > 1 ? ' (' + vuScan.s.colis + ' colis)' : ''}, puis passe au suivant.</p><button id="sEnc">Encore un colis à cette adresse</button>`; $('#sEnc').onclick = () => { vuScan.s.colis++; nbScan++; garde(); rendu(); compte(); navigator.vibrate?.(40); attend(); }; };
  attend(); let vide = 0, codes = [];
  while (n === tour) {
    if (vid.videoWidth) try { const C = await litCodes(); if (n !== tour) return; const connu = C.map(parCode).find(Boolean); if (connu && !C.every(c => codesVus.has(c))) { C.forEach(c => codesVus.add(c)); return carteConnu(connu, n); } if (!C.length) codesVus.clear(); codes = C.length ? C : codes; } catch {}
    let r = null; if (vid.videoWidth) { let t = ''; try { t = nettoie((await ocr.recognize(decoupeCadre())).data.text); } catch {} if (n !== tour) return;
      if (t) try { r = await adresseDans(t); } catch { if (n === tour) etat('Adresse lue, mais pas de réseau pour la vérifier'); } if (n !== tour) return; }
    if (r && vuScan && r.L.some(x => x.rue === vuScan.s.adr && x.cp === vuScan.s.cp)) { vide = 0; await pause(250); continue; } // même étiquette encore dans le cadre : on ne la recompte pas
    if (!r && vuScan && ++vide === 6) { vuScan = null; attend(); } // l'étiquette est partie : la même adresse redevient lisible
    if (r) { const C = [...new Set(codes)].filter(c => !parCode(c)); C.forEach(c => codesVus.add(c)); return carteScan({ ...r, x: { ...r.x, codes: C } }, n); } await pause(150);
  }
}
const fauxColis = i => { const c = document.createElement('canvas'); c.width = 600; c.height = 600; const x = c.getContext('2d'); x.fillStyle = ['#c89b6a', '#b98a58', '#d3aa7c'][i % 3]; x.fillRect(0, 0, 600, 600); x.fillStyle = '#0002'; x.fillRect(275, 0, 50, 600); x.fillStyle = '#fff'; x.fillRect(70 + i % 3 * 40, 330, 300, 170); x.fillStyle = '#171a20'; x.font = '700 34px sans-serif'; x.fillText('Exemple ' + (i + 1), 95 + i % 3 * 40, 425); return c; };
function carteScan({ x, L }, n) {
  let r = L[0], P = [], place = ''; navigator.vibrate?.(60);
  const dessine = () => { $('#sBas').innerHTML = `<div><h2>${esc(r.rue)}</h2><p>${esc(r.cp + ' ' + r.ville)}${x.nom ? ', ' + esc(x.nom) : ''}</p>${flou(r) ? `<p class="alerte">${esc(flou(r))}</p>` : ''}${x.codes?.length ? `<p class="doux">Suivi : ${x.codes.map(c => esc(court(c))).join(', ')}</p>` : ''}</div><div class="gal" id="sGal"></div><div class="d2"><button id="sPh">+ Photo du colis</button>${choixPlace('sPl', place)}</div><button class="a" id="sAj">Ajouter un arrêt</button><button class="t" id="sNon">Mauvaise adresse ?</button>`;
    const gal = () => { $('#sGal').innerHTML = P.map((p, i) => `<div><img src="${p.u}" alt="Photo ${i + 1} du colis"><button data-i="${i}" aria-label="Supprimer la photo ${i + 1}">×</button></div>`).join(''); $('#sPh').textContent = P.length ? `+ Photo (${P.length})` : '+ Photo du colis'; $$('#sGal button').forEach(b => b.onclick = () => { URL.revokeObjectURL(P.splice(b.dataset.i, 1)[0].u); gal(); }); }; gal();
    $('#sPl').onchange = e => { place = e.target.value; };
    $('#sPh').onclick = async () => { if (P.length >= MAXPH) return toast(MAXPH + ' photos maximum par arrêt'); const c = APERCU ? fauxColis(P.length) : decoupeCadre(true), b = await new Promise(o => c.toBlob(o, 'image/jpeg', .75)); if (!b) return toast('Photo impossible'); $('#sEclair').classList.remove('on'); void $('#sEclair').offsetWidth; $('#sEclair').classList.add('on'); navigator.vibrate?.(30); P.push({ b, u: URL.createObjectURL(b) }); gal(); };
    $('#sAj').onclick = async () => { $('#sAj').disabled = true; const a = ajoute1(r, { ...x, place }); nbScan++; vuScan = { s: a.s }; try { for (const p of P) { await gardePh(a.s, 'c', p.b); URL.revokeObjectURL(p.u); } } catch { toast('Photos impossibles à enregistrer'); } compte(); if (APERCU) { fermeScan(); return toast(`Écris ${a.s.ident} sur le colis${P.length ? ', ' + pl(P.length, 'photo') : ''}`); } lit(n); };
    $('#sNon').onclick = () => { $('#sBas').innerHTML = `<div class="choix">${L.slice(1, 4).map((a, k) => `<button data-k="${k + 1}">${esc(a.label)}</button>`).join('')}<button id="sRe">Scanner à nouveau</button><button class="t" id="sMain">Taper l'adresse</button></div>`; $$('[data-k]', scan).forEach(b => b.onclick = () => { r = L[b.dataset.k]; dessine(); }); $('#sRe').onclick = () => APERCU ? ouvreScan() : lit(n); $('#sMain').onclick = () => { fermeScan(); chercher(); }; }; };
  dessine();
}

function dicter() {
  const Reco = window.SpeechRecognition || window.webkitSpeechRecognition; let rec = null, multi = false, vivant = true, nb = 0;
  ouvre('Dicter une adresse', `<div class="pile" style="justify-items:center;text-align:center"><div id="rond"></div><h2 id="dT">Dis l'adresse ou le magasin</h2><p class="doux" id="dS">Exemple : Lidl Arques, ou 12 rue de Calais, Saint-Omer</p></div><div id="dR" class="pile"></div><button id="dM" aria-pressed="false">Dicter plusieurs adresses</button>`, d => {
    const T1 = $('#dT', d), T2 = $('#dS', d), stop = () => { vivant = false; try { rec?.abort(); } catch {} }; dlg.addEventListener('close', stop, { once: true });
    const secours = m => { T1.textContent = 'Micro indisponible'; T2.textContent = m; $('#dR', d).innerHTML = '<button class="a" id="dC">Écrire ou dicter au clavier</button>'; $('#dM', d).hidden = true; $('#dC', d).onclick = () => { dlg.close(); chercher(); }; };
    const recu = async t => {
      T1.textContent = t; T2.textContent = 'Recherche…'; let r; try { r = APERCU ? { x: {}, L: EXS.slice(1) } : await adresseDans(t) || await chercheTout(t).then(L => { L = L.filter(x => x.type !== 'municipality' && x.score > .5); return L.length ? { x: {}, L } : null; }); } catch { T2.textContent = 'Pas de réseau, réessaie.'; return; }
      if (!vivant) return; if (!r) { T2.textContent = 'Adresse introuvable. Redis-la avec la ville.'; return multi || ecoute(); }
      if (multi) { const a = r.L[0].nom ? await ajouteLieu(r.L[0]) : ajoute1(r.L[0], r.x); nb++; T1.textContent = 'Suivante ?'; T2.textContent = `${pl(nb, 'adresse')}. Dernière : ${a.s.adr}, ${a.s.ville}${a.s.doute ? ' (à vérifier)' : ''}`; return; }
      T2.textContent = ''; $('#dR', d).innerHTML = `<div class="choix">${r.L.slice(0, 4).map((x, k) => `<button data-k="${k}" ${k ? '' : 'class="a"'}>${etiq(x)}</button>`).join('')}</div><button id="dE">Redire l'adresse</button>`; $$('[data-k]', d).forEach(b => b.onclick = async () => { const l = r.L[b.dataset.k], a = l.nom ? await ajouteLieu(l) : ajoute1(l, r.x); dlg.close(); ditAjout(a); }); $('#dE', d).onclick = () => { $('#dR', d).innerHTML = ''; T1.textContent = 'Dis l\'adresse'; ecoute(); };
    };
    let file = Promise.resolve();
    const ecoute = () => { if (!vivant) return; if (APERCU) return void setTimeout(() => vivant && recu('4 rue de Calais, Saint-Omer (exemple)'), 1500); if (!Reco) return secours('Ce navigateur ne donne pas accès à la dictée. Utilise le micro du clavier.');
      try { rec?.abort(); } catch {} const q = rec = new Reco(); q.lang = 'fr-FR'; q.continuous = multi; q.interimResults = true; let fini = false, coupe = false; $('#rond', d).classList.add('on');
      q.onresult = e => { for (let i = e.resultIndex; i < e.results.length; i++) { const t = e.results[i][0].transcript.trim(); if (e.results[i].isFinal) { if (t) { fini = true; file = file.then(() => recu(t)); } } else T1.textContent = t; } };
      q.onerror = e => { if (/not-allowed|service|capture/.test(e.error) && vivant && q === rec) { coupe = true; secours('Autorise le micro, ou utilise celui du clavier.'); } };
      q.onend = () => { if (q !== rec || !vivant || coupe) return; $('#rond', d)?.classList.remove('on'); if (multi) setTimeout(() => vivant && q === rec && ecoute(), 250); else if (!fini) { T1.textContent = 'Rien entendu'; $('#dR', d).innerHTML = '<button class="a" id="dE">Réessayer</button>'; $('#dE', d).onclick = () => { $('#dR', d).innerHTML = ''; T1.textContent = 'Dis l\'adresse'; ecoute(); }; } };
      try { q.start(); } catch { secours('Utilise le micro du clavier.'); } };
    $('#dM', d).onclick = () => { if (APERCU) return toast('La dictée à la suite marche une fois l\'appli installée'); if (multi) return dlg.close(); multi = true; $('#dM', d).textContent = 'Terminé'; $('#dR', d).innerHTML = ''; T1.textContent = 'Dis la première adresse'; T2.textContent = 'Fais une pause entre chaque.'; ecoute(); };
    ecoute();
  });
}

// ---------- Menu : partager, transférer, copier, supprimer ----------
const b64 = u => { let s = ''; for (const x of u) s += String.fromCharCode(x); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
const passe = async (u, F) => new Uint8Array(await new Response(new Blob([u]).stream().pipeThrough(new F('deflate-raw'))).arrayBuffer());
async function lien(L) { const j = new TextEncoder().encode(JSON.stringify(L.map(s => [s.nom, s.adr, s.cp, s.ville, s.lat, s.lon, s.tel, s.note, s.de, s.a, s.colis, s.ident, s.suivi || []]))); const z = window.CompressionStream ? '1' + b64(await passe(j, CompressionStream)) : '0' + b64(j); return location.origin + location.pathname + '#t=' + z; }
async function delien(t) {
  const m = /#t=([01])([\w-]+)/.exec(t); if (!m) throw Error('lien'); let u = Uint8Array.from(atob(m[2].replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0)); if (m[1] === '1') u = await passe(u, DecompressionStream);
  const c = (v, n = 120) => String(v ?? '').slice(0, n), h = v => /^\d\d:\d\d$/.test(v) ? v : '', k = v => typeof v === 'number' && isFinite(v) ? v : null, A = JSON.parse(new TextDecoder().decode(u)); if (!Array.isArray(A) || !A.length || A.length > 400) throw Error('contenu');
  return A.map(a => ({ id: uid(), st: 'todo', rang: 1, doute: k(a[4]) == null || k(a[5]) == null ? 'Pas encore localisée' : '', nom: c(a[0]), adr: c(a[1], 200), cp: c(a[2], 5), ville: c(a[3]), lat: k(a[4]) != null && k(a[5]) != null ? a[4] : null, lon: k(a[4]) != null && k(a[5]) != null ? a[5] : null, tel: c(a[6], 20).replace(/[^\d+]/g, ''), note: c(a[7], 300), de: h(a[8]), a: h(a[9]), colis: Math.min(999, Math.max(1, parseInt(a[10]) || 1)), ident: c(a[11], 8).replace(/[^A-Z0-9-]/g, ''), suivi: Array.isArray(a[12]) ? a[12].slice(0, 30).map(x => c(x, 60)) : [] })).map(s => { if (s.ident && T().stops.some(x => x.ident === s.ident)) s.ident = 'R-' + s.ident; return s; });
}
async function recoit(t) { let L; try { L = await delien(t); } catch { return toast('Ce lien ne contient pas d\'arrêts Drop'); }
  ouvre(pl(L.length, 'arrêt') + (L.length > 1 ? ' reçus' : ' reçu'), `<p class="doux">${esc(L.slice(0, 4).map(s => s.adr + ', ' + s.ville).join(' ; '))}${L.length > 4 ? '…' : ''}</p><button class="a" id="rA">Ajouter à ma tournée</button>`, d => { $('#rA', d).onclick = () => { T().stops.push(...L); T().optimisee = false; numerote(); garde(); dlg.close(); rendu(true); toast(pl(L.length, 'arrêt') + (L.length > 1 ? ' ajoutés' : ' ajouté')); }; }); }
async function envoieLien(L) { // vrai si le lien est parti ou copié
  L = L.filter(s => !s.gaz); if (!L.length) { toast('Aucun arrêt à livrer'); return false; }
  const url = await lien(L), text = `${pl(L.length, 'arrêt')} à ouvrir dans Drop`; if (navigator.share) try { await navigator.share({ title: 'Drop', text, url }); return true; } catch (e) { if (e.name === 'AbortError') return false; }
  try { await navigator.clipboard.writeText(url); toast('Lien copié : colle-le dans un message'); return true; } catch { ouvre('Lien à copier', `<textarea>${esc(url)}</textarea>`); return true; }
}
function choisir(t, bouton, f) {
  const L = aFaire().filter(s => !s.gaz); if (!L.length) return toast('Aucun arrêt à livrer');
  ouvre(t, `<button id="xT">Tout cocher</button><div>${L.map(s => `<label class="char"><input type="checkbox" value="${s.id}"><span class="n">${esc(s.ident)}</span><span><b>${esc(titre(s))}</b><br><span class="doux">${esc((s.nom ? s.adr + ', ' : '') + s.ville)}</span></span></label>`).join('')}</div><div id="xB"><button class="a" id="xF" disabled>${bouton}</button></div>`, d => {
    const C = $$('input', d), maj = () => { const n = C.filter(c => c.checked).length; $('#xF', d).disabled = !n; $('#xF', d).textContent = bouton + (n ? ` (${n})` : ''); $('#xT', d).textContent = n === C.length ? 'Tout décocher' : 'Tout cocher'; };
    C.forEach(c => c.onchange = maj); $('#xT', d).onclick = () => { const v = !C.every(c => c.checked); C.forEach(c => c.checked = v); maj(); };
    $('#xF', d).onclick = async () => { const ids = new Set(C.filter(c => c.checked).map(c => c.value)); await f(L.filter(s => ids.has(s.id))); }; });
}
function enleve(L, m) { const av = T().stops.slice(), o = T().optimisee, t = T(), x = new Set(L.map(s => s.id)); t.stops = av.filter(s => !x.has(s.id)); numerote(); garde(); dlg.close(); rendu(true); toast(m, 'Annuler', () => { t.stops = av; t.optimisee = o; numerote(); garde(); rendu(true); }); }
const inviteGroupe = async () => { const url = location.origin + location.pathname + '#g=' + R().equipe; if (navigator.share) try { return await navigator.share({ title: 'Drop', text: 'Rejoins mes alertes de route sur Drop', url }); } catch (e) { if (e.name === 'AbortError') return; } copie(url); };
function groupe() {
  const c = R().equipe; ouvre('Alertes entre livreurs', `<p>${c ? `Groupe actif. Code : <b>${esc(c)}</b>` : 'Crée un groupe et invite tes collègues avec un lien.'}</p><p class="doux">Pas de messagerie. Un signalement ne sort que s'il est sur ton trajet, une seule fois. Deux livreurs qui signalent la même chose font une seule alerte. Elle s'efface toute seule, ou quand les suivants disent que c'est fini. Ni ton nom ni ta position ne sont partagés.</p>${c ? '<button class="a" id="gInv">Inviter un livreur</button><button class="t" id="gQ">Quitter le groupe</button>' : '<button class="a" id="gN">Créer mon groupe</button>'}`, d => {
    const q = (i, f) => { const e = $('#' + i, d); if (e) e.onclick = f; }; q('gInv', () => APERCU ? toast('Les invitations marchent une fois l\'appli installée') : inviteGroupe()); q('gQ', () => { R().equipe = ''; garde(); dlg.close(); Nav.synchro(); toast('Groupe quitté'); });
    q('gN', () => { R().equipe = [...crypto.getRandomValues(new Uint8Array(12))].map(x => 'abcdefghjkmnpqrstuvwxyz23456789'[x % 31]).join(''); garde(); Nav.synchro(); groupe(); }); });
}
const recuGroupe = c => confirme('Rejoindre ce groupe d\'alertes ?', 'Rejoindre', () => { R().equipe = c; garde(); Nav.synchro(); notesGroupe(true); toast('Tu reçois les alertes du groupe'); });
const mt = x => String(x).replace('.', ',') + ' m';
const resumeVeh = () => { const v = R().veh, d = Nav.VEH[v.t]; return d.nom + (d.dim ? ', ' + mt(v.h) + ' de haut' : ''); };
function vehicule() {
  const v = R().veh; ouvre('Mon véhicule', `<div class="veh">${Object.entries(Nav.VEH).map(([k, d]) => `<button data-v="${k}" aria-pressed="${k === v.t}"><svg viewBox="0 0 48 28" width="56" height="33" fill="currentColor" aria-hidden="true">${d.svg}</svg>${d.nom}</button>`).join('')}</div>
  ${Nav.VEH[v.t].dim ? `<div class="d2">${[['h', 'Hauteur (m)'], ['l', 'Largeur (m)'], ['L', 'Longueur (m)'], ['p', 'Poids total (t)']].map(([k, t]) => `<label>${t}<input data-d="${k}" inputmode="decimal" value="${String(v[k]).replace('.', ',')}"></label>`).join('')}</div><p class="doux">Mesure la hauteur totale, galerie et antenne comprises.</p>` : ''}
  <div class="opt">${[['sansPeage', 'Éviter les péages'], ['sansAuto', 'Éviter les autoroutes'], ['sansChemin', 'Éviter les chemins de terre'], ['coteClient', 'Arriver du côté du client, sans traverser']].map(([k, t]) => `<label><input type="checkbox" data-o="${k}" ${R()[k] ? 'checked' : ''}><span>${t}</span></label>`).join('')}</div>
  <p class="doux">Le guidage tient compte des hauteurs, largeurs et interdictions connues. Il en manque parfois sur la carte : les panneaux passent toujours avant l'appli.</p><button class="a" id="vOk">Enregistrer</button>`, d => {
    $$('[data-v]', d).forEach(b => b.onclick = () => { const x = Nav.VEH[b.dataset.v]; R().veh = { t: b.dataset.v, h: x.h, l: x.l, L: x.L, p: x.p }; garde(); vehicule(); });
    const sauve = () => { $$('[data-d]', d).forEach(e => { const k = e.dataset.d, m = { h: [1, 4.5], l: [.6, 3], L: [1, 19], p: [.1, 44] }[k], x = num(e.value); if (x) R().veh[k] = Math.min(m[1], Math.max(m[0], x)); }); $$('[data-o]', d).forEach(e => { R()[e.dataset.o] = e.checked; }); garde(); };
    $$('input', d).forEach(e => e.onchange = sauve); $('#vOk', d).onclick = () => { sauve(); dlg.close(); rendu(); toast(resumeVeh() + ' : enregistré'); }; });
}
function lasso() {
  if (!aFaire().some(s => s.lat != null)) return toast('Aucun arrêt à livrer'); const s = $('#lasso'); feuille(0); s.removeAttribute('hidden'); s.innerHTML = '<polyline points=""/>'; let P = [], on = false; toast('Entoure les arrêts avec le doigt', 'Annuler', () => { s.setAttribute('hidden', ''); feuille(1); });
  const pt = e => { const b = s.getBoundingClientRect(); return [e.clientX - b.left, e.clientY - b.top]; };
  s.onpointerdown = e => { on = true; P = [pt(e)]; s.setPointerCapture(e.pointerId); }; s.onpointermove = e => { if (!on) return; P.push(pt(e)); s.firstChild.setAttribute('points', P.map(p => p.join()).join(' ')); };
  s.onpointerup = s.onpointercancel = () => { if (!on) return; on = false; s.setAttribute('hidden', ''); $('#toast').classList.remove('on'); const dans = (x, y) => { let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) if ((P[i][1] > y) !== (P[j][1] > y) && x < (P[j][0] - P[i][0]) * (y - P[i][1]) / (P[j][1] - P[i][1]) + P[i][0]) c = !c; return c; };
    const L = aFaire().filter(s => { if (s.gaz || s.lat == null) return false; const p = map.latLngToContainerPoint(s); return dans(p.x, p.y); }); feuille(1); if (P.length < 6 || !L.length) return toast('Aucun arrêt dans la zone'); zone(L); };
}
function zone(L) {
  const x = new Set(L.map(s => s.id)), range = premier => { const t = T(), A = aFaire(), Z = A.filter(s => x.has(s.id)), R0 = A.filter(s => !x.has(s.id)), F = t.stops.filter(s => s.st !== 'todo'); Z.forEach(s => { s.rang = premier ? 0 : 2; }); R0.forEach(s => { if (s.rang === (premier ? 0 : 2)) s.rang = 1; }); t.stops = [...F, ...(premier ? [...Z, ...R0] : [...R0, ...Z])]; garde(); dlg.close(); optimiser(); };
  ouvre(pl(L.length, 'arrêt') + ' dans la zone', `<p class="doux">${L.slice(0, 14).map(s => esc(s.ident)).join(', ')}${L.length > 14 ? '…' : ''}, ${pl(L.reduce((a, s) => a + s.colis, 0), 'colis').replace(/colis+$/, 'colis')}</p><button class="a" id="zP">Faire cette zone en premier</button><button id="zD">Faire cette zone en dernier</button><button id="zT">Transférer à un collègue</button><button class="t" id="zS">Supprimer</button>`, d => {
    $('#zP', d).onclick = () => range(true); $('#zD', d).onclick = () => range(false); $('#zS', d).onclick = () => enleve(L, pl(L.length, 'arrêt') + (L.length > 1 ? ' supprimés' : ' supprimé'));
    $('#zT', d).onclick = async () => { if (APERCU) return toast('Les liens marchent une fois l\'appli installée sur ton site'); if (await envoieLien(L)) confirme(`${pl(L.length, 'arrêt')} : retirer de ta tournée ?`, 'Oui, il les a reçus', () => enleve(L, pl(L.length, 'arrêt') + ' transférés')); }; });
}
function menu() {
  const I = { j: '<rect x="5" y="4" width="14" height="17" rx="2"/><path d="M9 4V2.500h6V4M9 11h6M9 15h6"/>', z: '<path d="M5 15c-3-4 0-10 7-10s10 5 7 9-9 5-12 2M7 16c-2 1-2 4 1 4"/>', h: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3.500 2"/>', v: '<path d="M2 6h12v11H2zM14 10h4l3 4v3h-7z"/><circle cx="7" cy="18" r="2"/><circle cx="17.500" cy="18" r="2"/>', a: '<path d="M6 17V11a6 6 0 0 1 12 0v6l2 2H4zM10 21.500h4"/>', g: '<path d="M5 21V5a2 2 0 0 1 2-2h5a2 2 0 0 1 2 2v16M3 21h13M8 8h3M14 11h2a2 2 0 0 1 2 2v3a1.5 1.500 0 0 0 3 0V9l-3-3"/>', p: '<circle cx="6" cy="12" r="2.500"/><circle cx="18" cy="5" r="2.500"/><circle cx="18" cy="19" r="2.500"/><path d="M8 11l8-5M8 13l8 5"/>', t: '<path d="M7 20V5M3 9l4-4 4 4M17 4v15M13 15l4 4 4-4"/>', c: '<rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V6a2 2 0 0 1 2-2h8"/>', r: '<path d="M12 4v10M8 10l4 4 4-4M4 16v3h16v-3"/>', o: '<path d="M20 11A8 8 0 0 0 6 6L4 8M4 4v4h4M4 13a8 8 0 0 0 14 5l2-2M20 20v-4h-4"/>', f: '<path d="M4 8V4h4M16 4h4v4M20 16v4h-4M8 20H4v-4M8 9h8M8 12h8M8 15h5"/>', i: '<path d="M6 3h8l5 5v13H6zM14 3v5h5M9 13h7M9 17h7"/>', s: '<path d="M4 7h16M9 7V4h6v3M6 7l1 14h10l1-14M10 11v6M14 11v6"/>' };
  const M = [['j', 'Coller une liste d\'adresses'], ['z', 'Choisir une zone sur la carte'], ['p', 'Partager le trajet'], ['t', 'Transférer des arrêts'], ['c', 'Copier des arrêts'], ['r', 'Recevoir des arrêts'], ['o', 'Optimiser l\'ordre'], ['h', 'Mettre à jour les heures'], ['f', 'Scanner la feuille de route'], ['i', 'Importer un fichier CSV'], ['v', 'Mon véhicule'], ['a', 'Alertes entre livreurs'], ['g', 'Station la moins chère'], ['s', 'Supprimer des arrêts']];
  const inst = () => APERCU && (toast('Les liens marchent une fois l\'appli installée sur ton site'), true);
  const F = { p: () => { if (!aFaire().length) return toast('Aucun arrêt à livrer'); if (!inst()) envoieLien(aFaire()); }, t: () => inst() || choisir('Transférer des arrêts', 'Envoyer au collègue', async L => { if (await envoieLien(L)) confirme(`${pl(L.length, 'arrêt')} : retirer de ta tournée ?`, 'Oui, il les a reçus', () => enleve(L, pl(L.length, 'arrêt') + ' transférés')); }), c: () => inst() || choisir('Copier des arrêts', 'Envoyer une copie', async L => { if (await envoieLien(L)) dlg.close(); }),
    r: () => ouvre('Recevoir des arrêts', '<label>Colle le lien reçu<textarea id="rL" style="min-height:96px"></textarea></label><button class="a" id="rB">Ouvrir</button>', d => { $('#rB', d).onclick = () => recoit($('#rL', d).value); }), o: () => aFaire().length ? optimiser() : toast('Aucun arrêt à livrer'), f: () => { ajout(); $('#lPh').click(); }, i: () => { ajout(); $('#lCsv').click(); }, g: gazole, a: groupe, v: vehicule, h: majHeures, j: ajout, z: lasso, s: () => choisir('Supprimer des arrêts', 'Supprimer', L => enleve(L, pl(L.length, 'arrêt') + (L.length > 1 ? ' supprimés' : ' supprimé'))) };
  ouvre('Menu', `<div class="menu">${M.map(([k, l]) => `<button data-k="${k}"><svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${I[k]}</svg>${l}</button>`).join('')}</div>`, d => $$('[data-k]', d).forEach(b => b.onclick = () => { dlg.close(); F[b.dataset.k](); }));
}
$('#oQ').onclick = chercher; $('#oS').onclick = ouvreScan; $('#oD').onclick = dicter; $('#oM').onclick = menu;
document.addEventListener('visibilitychange', () => { if (document.hidden && !scan.hidden) fermeScan(); });
const recuLien = () => { if (/^#t=/.test(location.hash)) { const h = location.hash; history.replaceState(null, '', location.pathname + location.search); recoit(h); } const g = /^#g=([A-Za-z0-9]{6,20})$/.exec(location.hash); if (g) { history.replaceState(null, '', location.pathname + location.search); recuGroupe(g[1]); } }; addEventListener('hashchange', recuLien);
Nav.init({ APERCU, IGN, R, S: () => S, garde, esc, toast, rendu: () => rendu(true), moi: () => moi, origine, suivant: () => aFaire().find(s => s.lat != null), livrer: id => cloture(id, 'ok'), resume: s => s.gaz ? esc(s.note) : [`<b>${s.num}/${T().stops.filter(x => !x.gaz).length}</b>`, idTxt(s), `<span>${s.colis} colis</span>`, creneau(s) && `<span>${esc(creneau(s)).replace(/^./, c => c.toUpperCase())}</span>`, s.place && `<span>${esc(s.place)}</span>`, (n => n && `<span>${pl(n, 'photo')}</span>`)(listePh(s, 'c').length)].filter(Boolean).join(''),
  liste: () => { calculs(); ouvre('Arrêts restants', `<div class="liste" style="margin:0;box-shadow:none">${aFaire().map((s, i) => ligne(s, !i)).join('')}</div>`, d => $$('.arr', d).forEach(b => b.onclick = () => ficheStop(b.dataset.s))); },
  options: o => ouvre('Navigation', `<div class="opt"><label><input type="checkbox" id="oV" ${o.voix ? 'checked' : ''}><span>Voix</span></label><label><input type="checkbox" id="oP" ${o.plat ? 'checked' : ''}><span>Carte à plat, sans relief</span></label></div><button data-gazole>Gazole sur ta route</button><button id="oVe">Mon véhicule</button>${o.waze ? `<a class="b" href="${o.waze}" target="_blank" rel="noopener">Ouvrir ce trajet dans Waze</a>` : ''}${APERCU ? '<button id="nPasse">Démo : sauter à l\'arrivée</button>' : ''}`, d => { $('#oV', d).onchange = e => Nav.voix(e.target.checked); $('#oP', d).onchange = e => Nav.plat(e.target.checked); $('#oVe', d).onclick = vehicule; const p = $('#nPasse', d); if (p) p.onclick = () => { dlg.close(); Nav.avancer(); }; }),
  notes: notesHtml, nbPh: s => listePh(s, 'l').length, bilan: () => bilan(), echec });
setInterval(() => { if (vue === 'T' && T().demarree && !dlg.open && document.visibilityState === 'visible') rTournee(); }, 60000);
if (APERCU) { $('#apercu').hidden = false; if (!T().stops.length) exemple(); else rendu(true); } else { rendu(true); suivi(); if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {}); try { navigator.storage?.persist?.(); } catch {} }
recuLien(); notesGroupe(); setInterval(() => document.visibilityState === 'visible' && notesGroupe(true), 240000);
}
