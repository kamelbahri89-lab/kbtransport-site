// Navigation intégrée : carte 3D qui suit le camion, voix, zones de danger, signalements, arrivée et livraison enchaînées.
{
const $ = s => document.querySelector(s), D = Calc.dist, RAD = Math.PI / 180;
const RADARS = 'https://tabular-api.data.gouv.fr/api/resources/17f7cfd9-a5fe-4b6a-9f5d-3625feaa396e/data/';
const TYPES = { police: ['Contrôle', 60], bouchon: ['Bouchon', 45], accident: ['Accident', 90], danger: ['Danger', 120], travaux: ['Travaux', 1440], ferme: ['Route fermée', 720], acces: ['Accès bloqué', 240], parking: ['Pas de place', 45], relais: ['Relais plein', 180] };
const LIV = new Set(['acces', 'parking', 'relais']); // utiles seulement près de l'arrivée // durée de vie en minutes
const IC = { police: '<path d="M12 2l8 3v6c0 5-3.4 9-8 11-4.6-2-8-6-8-11V5z"/><path d="M8.5 11.5l2.5 2.5 4.5-5" fill="none" stroke="var(--tr,#fff)" stroke-width="2"/>', bouchon: '<rect x="3" y="3" width="18" height="5" rx="2"/><rect x="3" y="10" width="18" height="5" rx="2"/><rect x="3" y="17" width="18" height="5" rx="2"/>', accident: '<path d="M12 1l2.6 6.2L21 4.600l-2.300 6L23 14l-6.500 1.400L15 22l-3.700-4.800L5 21l1-6.500L1 11l6-2.200L6 3l4.600 3z"/>', danger: '<path d="M12 2l11 19H1z"/><path d="M12 9v6M12 17.500v1.500" stroke="var(--tr,#fff)" stroke-width="2.400"/>', travaux: '<path d="M10 2h4l5 17H5zM2 20h20v2H2z"/><path d="M8.300 9h7.400M7 14h10" stroke="var(--tr,#fff)" stroke-width="2"/>', ferme: '<circle cx="12" cy="12" r="10"/><path d="M6 12h12" stroke="var(--tr,#fff)" stroke-width="3.500"/>', acces: '<path d="M3 6h18v7H3zM5 13h2.500v8H5zM16.500 13H19v8h-2.500z"/><path d="M7 13l4-7M13 13l4-7" stroke="var(--tr,#fff)" stroke-width="2"/>', parking: '<rect x="3" y="3" width="18" height="18" rx="4"/><path d="M10 17V7h3a3 3 0 0 1 0 6h-3" fill="none" stroke="var(--tr,#fff)" stroke-width="2.400"/>', relais: '<path d="M3 8l2-5h14l2 5zM4 10h16v11H4z"/><path d="M9 13l6 5M15 13l-6 5" stroke="var(--tr,#fff)" stroke-width="2"/>' };
const CO = { police: '#5b4fe0', bouchon: '#e8590c', accident: '#d6336c', danger: '#e08600', travaux: '#c77700', ferme: '#45516e', acces: '#a3336b', parking: '#0a6fb0', relais: '#2f7d5b' };
const ico = t => `<svg viewBox="0 0 24 24" width="34" height="34" fill="currentColor" aria-hidden="true">${IC[t] || IC.danger}</svg>`;
const cap = (a, b) => { const y = Math.sin((b.lon - a.lon) * RAD) * Math.cos(b.lat * RAD), x = Math.cos(a.lat * RAD) * Math.sin(b.lat * RAD) - Math.sin(a.lat * RAD) * Math.cos(b.lat * RAD) * Math.cos((b.lon - a.lon) * RAD); return (Math.atan2(y, x) / RAD + 360) % 360; };
const ecart = (a, b) => ((b - a + 540) % 360) - 180;
const metres = d => d < 1000 ? Math.max(10, Math.round(d / 10) * 10) + ' m' : (d / 1000).toFixed(d < 10000 ? 1 : 0).replace('.', ',') + ' km';
const VOIES = { R: 'rue', AV: 'avenue', BD: 'boulevard', PL: 'place', RTE: 'route', CHE: 'chemin', ALL: 'allée', IMP: 'impasse', Q: 'quai', SQ: 'square', CRS: 'cours', RPT: 'rond-point' };
const rue = n => { if (!n) return ''; if (/^[ADNM]\s?\d/.test(n)) return n; if (n !== n.toUpperCase()) return n; const [t, ...m] = n.split(' '); const x = VOIES[t]; return ((x ? x : t[0] + t.slice(1).toLowerCase()) + ' ' + m.map(w => /^(DE|DU|DES|LA|LE|LES|ET|AUX?|D|L)$/.test(w) ? w.toLowerCase() : w[0] + w.slice(1).toLowerCase()).join(' ')).trim(); };

// ---------- Véhicules : gabarits courants, modifiables ----------
const roue = (...x) => x.map(c => `<circle cx="${c}" cy="23" r="4"/>`).join('');
const VEH = {
  velo: { nom: 'Vélo cargo', v: 1.4, cost: 'bicycle', tt: 'bicycle', svg: '<path d="M4 8h15v10H4z"/><path d="M19 17h8l5-10h5M32 7l6 15" fill="none" stroke="currentColor" stroke-width="2.500"/><circle cx="11" cy="22" r="4.500"/><circle cx="38" cy="22" r="4.500"/>' },
  scooter: { nom: 'Scooter', v: .95, cost: 'motor_scooter', tt: 'motorcycle', svg: '<path d="M6 5h11v9H6zM8 15h14l4 4h5L28 6h7v2.500h-3L36 20h-6l-2 3H15z"/><circle cx="12" cy="22" r="4.500"/><circle cx="37" cy="22" r="4.500"/>' },
  voiture: { nom: 'Voiture', v: 1, cost: 'auto', tt: 'car', svg: '<path d="M4 15l6-2 6-7h14l6 7 8 2v8H4z"/>' + roue(13, 35) },
  fourgonnette: { nom: 'Fourgonnette (Kangoo, Berlingo)', v: 1, cost: 'auto', tt: 'van', dim: 1, h: 1.9, l: 1.85, L: 4.5, p: 2.2, svg: '<path d="M4 5h22l8 8 10 2v8H4z"/>' + roue(13, 35) },
  fourgon: { nom: 'Fourgon (Ducato, Master)', v: 1, cost: 'auto', tt: 'van', dim: 1, h: 2.6, l: 2.1, L: 6, p: 3.5, svg: '<path d="M3 1h30l8 11 4 2v9H3z"/>' + roue(12, 36) },
  caisse: { nom: 'Caisse 20 m³ hayon', v: 1.05, cost: 'auto', tt: 'van', dim: 1, h: 3.3, l: 2.25, L: 7, p: 3.5, svg: '<path d="M2 0h28v20H2zM32 7h7l6 8v8H4v-2h28z"/>' + roue(11, 38) },
  porteur: { nom: 'Porteur 12 à 19 t', v: 1.15, cost: 'truck', tt: 'truck', dim: 1, h: 3.8, l: 2.55, L: 9.5, p: 19, svg: '<path d="M1 0h31v20H1zM34 4h11v19H2v-2h32z"/>' + roue(8, 17, 39) }
};
const poly6 = s => { let i = 0, la = 0, lo = 0; const o = [], n = () => { let r = 0, d = 0, b; do { b = s.charCodeAt(i++) - 63; r |= (b & 31) << d; d += 5; } while (b >= 32); return r & 1 ? ~(r >> 1) : r >> 1; }; while (i < s.length) { la += n(); lo += n(); o.push({ lat: la / 1e6, lon: lo / 1e6 }); } return o; };
async function gabarit(a, b) { // trajet OpenStreetMap (Valhalla) selon la taille du véhicule et les routes évitées
  const R = X.R(), v = R.veh, d = VEH[v.t], o = {}; if (d.cost !== 'bicycle') Object.assign(o, { use_tolls: R.sansPeage ? 0 : .5, use_highways: R.sansAuto ? 0 : 1, use_tracks: 0 }); if (d.dim) Object.assign(o, { height: v.h, width: v.l, length: v.L, weight: v.p, exclude_unpaved: !!R.sansChemin });
  const A = { lat: a.lat, lon: a.lon }; if (a.v > 3 && a.cap != null) Object.assign(A, { heading: Math.round(a.cap), heading_tolerance: 60 });
  const q = { locations: [A, { lat: b.lat, lon: b.lon, ...(R.coteClient ? { preferred_side: 'same' } : {}) }], costing: d.cost, costing_options: { [d.cost]: o }, directions_options: { language: 'fr-FR', units: 'kilometers' } };
  const l = (await json('https://valhalla1.openstreetmap.de/route?json=' + encodeURIComponent(JSON.stringify(q)))).trip.legs[0], co = poly6(l.shape), cum = [0]; for (let i = 1; i < co.length; i++) cum.push(cum[i - 1] + D(co[i - 1], co[i]));
  return prepare(co, l.maneuvers.filter(m => m.type > 6 && m.type !== 27).map(m => ({ d: cum[m.begin_shape_index], nom: m.street_names?.[0], rp: m.type === 26, exit: m.roundabout_exit_count })), l.summary.time * R.coefTemps / 100);
}

// ---------- Trajet ----------
function prepare(co, man, duree, retard) { // co : [{lat,lon}], man : [{d, nom, type, exit}]
  const cum = [0]; for (let i = 1; i < co.length; i++) cum.push(cum[i - 1] + D(co[i - 1], co[i]));
  const T = { co, cum, L: cum.at(-1), duree, retard: retard || 0 };
  T.a = d => { d = Math.max(0, Math.min(T.L, d)); let i = cum.findIndex(c => c > d); if (i < 1) i = co.length - 1; const k = (d - cum[i - 1]) / ((cum[i] - cum[i - 1]) || 1), a = co[i - 1], b = co[i]; return { lat: a.lat + (b.lat - a.lat) * k, lon: a.lon + (b.lon - a.lon) * k, cap: cap(a, b) }; };
  // Les manœuvres collées (rond-point, chicane) n'en font qu'une ; le sens est lu sur le tracé réel
  const g = []; for (const m of man.sort((a, b) => a.d - b.d)) { if (m.d < 8 || m.d > T.L - 12) continue; const p = g.at(-1); if (p && m.d - p.f < 28) { p.f = m.d; p.nom = m.nom || p.nom; p.exit = p.exit || m.exit; p.rp = p.rp || m.rp; } else g.push({ d: m.d, f: m.d, nom: m.nom, exit: m.exit, rp: m.rp }); }
  T.man = g.map(m => { const a = ecart(cap(T.a(m.d - 28), T.a(m.d - 4)), cap(T.a(m.f + 6), T.a(m.f + 32))), v = Math.abs(a), s = a > 0 ? 'droite' : 'gauche';
    let t = m.rp ? `Au rond-point, ${m.exit ? 'prends la ' + (m.exit === 1 ? '1re' : m.exit + 'e') + ' sortie' : 'continue'}` : v < 22 ? '' : v < 50 ? 'Serre à ' + s : v < 150 ? 'Tourne à ' + s : 'Fais demi-tour'; return t && { d: m.d, a, t, nom: rue(m.nom) }; }).filter(Boolean);
  T.man.push({ d: T.L, a: 0, fin: true, t: 'Arrivée', nom: '' });
  return T;
}
// De quel côté de la rue se trouve la porte, dans le sens où on arrive
function cote(co, s) { const e = co.at(-1); let i = co.length - 2; while (i > 0 && D(co[i], e) < 12) i--; if (i < 0) return null; const d = D(e, s); if (d < 3 || d > 120) return null; const a = ecart(cap(co[i], e), cap(e, s)), v = Math.abs(a); return v < 25 || v > 155 ? null : a > 0 ? 'd' : 'g'; }
const panneau = c => `<p class="cote ${c}">${c === 'g' ? '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 12H5M11 5l-7 7 7 7"/></svg>Arrivée à gauche' : 'Arrivée à droite<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 12h15M13 5l7 7-7 7"/></svg>'}</p>`;
const mots = c => c === 'g' ? ' à gauche' : c === 'd' ? ' à droite' : '';
async function json(u, o) { const c = new AbortController(), t = setTimeout(() => c.abort(), 12000); try { const r = await fetch(u, { ...o, signal: c.signal }); if (!r.ok) throw Error(r.status); return await r.json(); } finally { clearTimeout(t); } }
async function trajet(a, b) {
  const Q = X.R(), k = Q.tomtom, W = Q.veh, V = VEH[W.t] || VEH.fourgon;
  if (k && !X.APERCU) try { // trafic en direct : TomTom contourne les bouchons
    const r = (await json(`https://api.tomtom.com/routing/1/calculateRoute/${a.lat},${a.lon}:${b.lat},${b.lon}/json?key=${encodeURIComponent(k)}&traffic=true&routeType=fastest&travelMode=${V.tt}${V.dim ? `&vehicleHeight=${W.h}&vehicleWidth=${W.l}&vehicleLength=${W.L}&vehicleWeight=${Math.round(W.p * 1000)}&vehicleCommercial=true` : ''}${Q.sansPeage ? '&avoid=tollRoads' : ''}${Q.sansAuto ? '&avoid=motorways' : ''}${Q.sansChemin ? '&avoid=unpavedRoads' : ''}&instructionsType=coded&language=fr-FR`)).routes[0];
    return prepare(r.legs.flatMap(l => l.points).map(p => ({ lat: p.latitude, lon: p.longitude })), (r.guidance?.instructions || []).filter(i => !/^(DEPART|ARRIVE|STRAIGHT)/.test(i.maneuver || '')).map(i => ({ d: i.routeOffsetInMeters, nom: i.street || i.roadNumbers?.[0], rp: /ROUNDABOUT/.test(i.maneuver || ''), exit: i.roundaboutExitNumber })), r.summary.travelTimeInSeconds, r.summary.trafficDelayInSeconds);
  } catch {}
  if (X.APERCU) { const d = DEMO.find(d => D(d.co[0], a) < 40 && D(d.co.at(-1), b) < 40); if (d) return prepare(d.co, d.man, d.duree); return prepare([a, b], [], Calc.estime(a, b).t); }
  const special = W.t !== 'voiture' || Q.sansPeage || Q.sansAuto || Q.coteClient; if (special) try { return await gabarit(a, b); } catch {}
  const j = await json(`${X.IGN}/navigation/itineraire?resource=bdtopo-osrm&profile=car&optimization=fastest&start=${a.lon},${a.lat}&end=${b.lon},${b.lat}&getSteps=true&waysAttributes=name&geometryFormat=geojson&distanceUnit=meter&timeUnit=second`);
  let d = 0; const man = []; for (const s of j.portions[0].steps) { if (!/depart|arrive/.test(s.instruction?.type)) man.push({ d, nom: s.attributes?.name, rp: /round|rotary/.test(s.instruction?.type || ''), exit: s.instruction?.exit }); d += s.distance; }
  const T = prepare(j.geometry.coordinates.map(c => ({ lon: c[0], lat: c[1] })), man, j.duration * X.R().coefTemps / 100); T.brut = special; return T;
}
function cale(T, p, de) { // projette une position sur le tracé
  let m = { e: Infinity, d: 0 }; const kx = Math.cos(p.lat * RAD);
  for (let i = 1; i < T.co.length; i++) { if (de != null && (T.cum[i] < de - 60 || T.cum[i - 1] > de + 500)) continue;
    const a = T.co[i - 1], b = T.co[i], ux = (b.lon - a.lon) * kx, uy = b.lat - a.lat, n = ux * ux + uy * uy, k = n ? Math.max(0, Math.min(1, ((p.lon - a.lon) * kx * ux + (p.lat - a.lat) * uy) / n)) : 0;
    const e = D(p, { lat: a.lat + (b.lat - a.lat) * k, lon: a.lon + (b.lon - a.lon) * k }); if (e < m.e) m = { e, d: T.cum[i - 1] + (T.cum[i] - T.cum[i - 1]) * k }; }
  return m;
}

// ---------- Zones et signalements ----------
let radars = null;
async function chargeRadars() {
  if (radars || X.APERCU) return; const K = 'kb-radars';
  try { const c = JSON.parse(localStorage.getItem(K)); if (c?.r?.length) { radars = c.r; if (Date.now() - c.t < 30 * 864e5) return; } } catch {}
  try { const r = []; let p = 1, tot = 1; while (r.length < tot && p < 40) { const j = await json(`${RADARS}?page_size=200&page=${p++}`); tot = j.meta.total; if (!j.data.length) break; for (const l of j.data) { const o = {}; for (const k in l) o[k.trim()] = l[k]; r.push([+parseFloat(o.Latitude).toFixed(5), +parseFloat(o.Longitude).toFixed(5), parseInt(o.VMA) || 0]); } }
    radars = r.filter(x => isFinite(x[0]) && isFinite(x[1])); localStorage.setItem(K, JSON.stringify({ t: Date.now(), r: radars })); place(); } catch {}
}
const vivants = () => { const S = X.S(); S.sig = (S.sig || []).filter(s => Date.now() - s.t < TYPES[s.k][1] * 6e4); return S.sig; };
let equipe = [], direct = [];
async function synchro() {
  const c = X.R().equipe; if (!c || X.APERCU) return;
  try { const j = await json('signal.php?c=' + encodeURIComponent(c)); if (Array.isArray(j)) { equipe = j.filter(s => TYPES[s.k]); place(); } } catch {}
}
const envoie = o => { const c = X.R().equipe; if (c && !X.APERCU) return fetch('signal.php?c=' + encodeURIComponent(c), { method: 'POST', body: JSON.stringify(o) }).then(synchro).catch(() => {}); };
async function incidents() {
  const k = X.R().tomtom; if (!k || !N || X.APERCU) return; const la = N.T.co.map(p => p.lat), lo = N.T.co.map(p => p.lon);
  try { const j = await json(`https://api.tomtom.com/traffic/services/5/incidentDetails?key=${encodeURIComponent(k)}&bbox=${Math.min(...lo) - .003},${Math.min(...la) - .003},${Math.max(...lo) + .003},${Math.max(...la) + .003}&fields=${encodeURIComponent('{incidents{type,geometry{type,coordinates},properties{id,iconCategory,delay}}}')}&language=fr-FR&timeValidityFilter=present`);
    const M = { 1: 'accident', 3: 'danger', 6: 'bouchon', 7: 'travaux', 8: 'ferme', 9: 'travaux', 14: 'danger' };
    direct = j.incidents.filter(i => M[i.properties.iconCategory]).map(i => { const c = i.geometry.type === 'Point' ? i.geometry.coordinates : i.geometry.coordinates[0]; return { id: i.properties.id, k: M[i.properties.iconCategory], lon: c[0], lat: c[1], ret: i.properties.delay, src: 'trafic' }; }); place(); } catch {}
}
function place() { // ce qui concerne la route en cours
  if (!N?.T) return; const T = N.T, Z = [];
  const zone = (d, lim) => { const L = !lim || lim <= 50 ? 300 : lim <= 90 ? 2000 : 4000; return { de: Math.max(0, d - L * .7), a: Math.min(T.L, d + L * .3), L }; }; // une zone, jamais le point exact
  const la = T.co.map(p => p.lat), lo = T.co.map(p => p.lon), b = [Math.min(...la) - .001, Math.max(...la) + .001, Math.min(...lo) - .001, Math.max(...lo) + .001];
  for (const r of X.APERCU ? DZ : radars || []) if (r[0] > b[0] && r[0] < b[1] && r[1] > b[2] && r[1] < b[3]) { const c = cale(T, { lat: r[0], lon: r[1] }); if (c.e < 30) Z.push({ id: 'z' + r[0] + r[1], k: 'zone', lim: r[2], ...zone(c.d, r[2]) }); }
  const vus = new Set(); for (let s of [...equipe, ...vivants(), ...direct, ...(X.APERCU ? DS : [])]) { if (vus.has(s.id) || N.nies.has(s.id)) continue; vus.add(s.id); const c = cale(T, s); if (c.e > 45 || LIV.has(s.k) && c.d < T.L - 400 || !LIV.has(s.k) && c.d < N.p - 30) continue; const g = Z.find(z => z.k === s.k && z.c != null && Math.abs(z.c - c.d) < 200); if (g) { g.n = Math.max(g.n || 1, s.n || 1); continue; } s = { ...s, c: c.d }; Z.push(s.k === 'police' ? { ...s, ...zone(c.d, 50) } : { ...s, de: c.d - (T.L > 8000 ? 1000 : 500), a: c.d + 20, au: c.d }); }
  N.Z = Z.sort((a, b) => a.de - b.de); dessine();
}

// ---------- Carte 3D ----------
let map, X, N = null, prete = null, vMark, dMark, tMark, pins = [], suit = true, voix = true, plat = false, veille = null;
const nuit = () => { const t = document.documentElement.dataset.theme, h = new Date().getHours(); return t === 'dark' || matchMedia('(prefers-color-scheme:dark)').matches || h < 8 || h >= 18; };
function assombrit(c) { // inverse la clarté d'une couleur, garde la teinte
  let r, g, b, a = 1; if (/^#[0-9a-f]{6}$/i.test(c)) [r, g, b] = [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16)); else { const m = /^rgba?\(([^)]+)\)$/.exec(c); if (!m) return c; [r, g, b, a = 1] = m[1].split(',').map(Number); }
  r /= 255; g /= 255; b /= 255; const M = Math.max(r, g, b), m = Math.min(r, g, b), l = (M + m) / 2, d = M - m; let h = 0, s = 0; if (d) { s = d / (1 - Math.abs(2 * l - 1)); h = M === r ? ((g - b) / d + 6) % 6 : M === g ? (b - r) / d + 2 : (r - g) / d + 4; }
  return `hsla(${Math.round(h * 60 || 222)},${Math.round((s || .12) * 55)}%,${Math.round(11 + (1 - l) * 72)}%,${a})`;
}
const teinte = v => typeof v === 'string' ? assombrit(v) : Array.isArray(v) ? v.map(teinte) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, teinte(x)])) : v;
// Même carte partout : fond calme, rues lisibles, bâtiments au trait, numéros de rue
function habille(s, sombre) {
  const C = sombre ? { fond: '#2b2e37', eau: '#1d3145', vert: '#2a352f', bati: '#30343e', trait: '#666c78', rue: '#4a4f5b', bord: '#23262e', grand: '#5a606d', txt: '#e3e6ea', halo: '#1b1d23' } : { fond: '#f1f3f5', eau: '#a9d9f2', vert: '#d6ecd2', bati: '#e6e9ed', trait: '#b9c0c9', rue: '#ffffff', bord: '#c9cfd6', grand: '#ffe08a', txt: '#171a20', halo: '#ffffff' };
  for (const l of s.layers) { const z = l['source-layer'] || '', p = l.paint = { ...l.paint }, id = l.id || '';
    if (l.type === 'background') p['background-color'] = C.fond;
    else if (l.type === 'fill' || l.type === 'fill-extrusion') { const c = z === 'water' ? C.eau : z === 'building' ? C.bati : z === 'landcover' || z === 'park' || /park|wood|grass|cemetery|pitch|garden/.test(id) ? C.vert : z === 'transportation' ? C.rue : C.fond; if (l.type === 'fill') { delete p['fill-pattern']; p['fill-color'] = c; p['fill-outline-color'] = z === 'building' ? C.trait : c; if (z === 'building') p['fill-opacity'] = 1; } else p['fill-extrusion-color'] = c; }
    else if (l.type === 'line') p['line-color'] = z === 'waterway' ? C.eau : z === 'transportation' ? (/casing|case/.test(id) ? C.bord : /rail/.test(id) ? C.trait : /motorway|trunk|primary|major/.test(id) ? C.grand : C.rue) : z === 'boundary' ? C.trait : C.fond;
    else if (l.type === 'symbol' && l.layout?.['text-field'] && !/shield|ref/.test(id)) { p['text-color'] = C.txt; p['text-halo-color'] = C.halo; p['text-halo-width'] = 1.6; } }
  const src = s.layers.find(l => l['source-layer'] === 'building')?.source; if (src && !s.layers.some(l => l['source-layer'] === 'housenumber')) s.layers.push({ id: 'numeros', type: 'symbol', source: src, 'source-layer': 'housenumber', minzoom: 17, layout: { 'text-field': ['get', 'housenumber'], 'text-font': ['Noto Sans Regular'], 'text-size': 12 }, paint: { 'text-color': C.txt, 'text-opacity': .85, 'text-halo-color': C.halo, 'text-halo-width': 1.2 } });
  return s;
}
async function style(sombre) {
  const vide = { version: 8, sources: {}, layers: [{ id: 'fond', type: 'background', paint: { 'background-color': sombre ? '#171a20' : '#eef0f4' } }] };
  if (X.APERCU) { const R = sombre ? { 'raster-brightness-min': .8, 'raster-brightness-max': .14, 'raster-hue-rotate': 180, 'raster-saturation': -.88 } : {}, S = (n, w, s, e, no) => ({ type: 'image', url: new URL(n, location.href).href, coordinates: [[w, no], [e, no], [e, s], [w, s]] });
    vide.sources = { g: S('demo-secteur.jpg', 2.13, 50.695, 2.33, 50.765), d: S('demo-arques.jpg', 2.268, 50.7295, 2.312, 50.7445) }; DX.forEach((b, i) => { vide.sources['h' + i] = S(`demo-${i}.jpg`, ...b); }); vide.layers.push({ id: 'g', type: 'raster', source: 'g', paint: R }, { id: 'd', type: 'raster', source: 'd', paint: R }, ...DX.map((_, i) => ({ id: 'h' + i, type: 'raster', source: 'h' + i, paint: { ...R, 'raster-fade-duration': 0 } }))); return vide; }
  try { return habille(await json('https://tiles.openfreemap.org/styles/bright'), sombre); } catch {}
  try { const s = await json(X.IGN + '/annexes/ressources/vectorTiles/styles/PLAN.IGN/standard.json'); s.layers = s.layers.filter(l => !/^(oro |toponyme - cote)/.test(l.id)); if (sombre) for (const l of s.layers) for (const k in l.paint || {}) if (/color/.test(k)) l.paint[k] = teinte(l.paint[k]);
    if (!sombre) { const P = { fond_opaque: '#eef1ea', hydro_surf: '#8ed0f5', bati_zone_surf: '#e3e3dc' }; for (const l of s.layers) if (l.type === 'fill' && P[l['source-layer']] && l.paint?.['fill-color']) l.paint['fill-color'] = P[l['source-layer']]; }
    s.layers.unshift(vide.layers[0]); return s; } catch { return vide; }
}
const balise = (t, u) => new Promise((ok, ko) => { const e = document.createElement(t); if (t === 'link') { e.rel = 'stylesheet'; e.href = u; } else e.src = u; e.onload = ok; e.onerror = ko; document.head.append(e); });
async function monte() {
  if (prete) return prete;
  return prete = (async () => { await Promise.all([balise('link', 'maplibre-gl.css'), window.maplibregl ? 0 : balise('script', 'maplibre-gl.js')]);
    const s = nuit(); map = new maplibregl.Map({ container: 'nMap', style: await style(s), center: [2.3, 50.735], zoom: 16, pitch: 58, maxPitch: 70, attributionControl: false, fadeDuration: 0 }); map.addControl(new maplibregl.AttributionControl({ compact: true, customAttribution: X.APERCU ? '© IGN' : 'Routes © IGN, OpenStreetMap' }), 'bottom-left');
    await new Promise(r => { map.once('load', r); setTimeout(r, 6000); });
    for (const n of ['porte', 'route', 'zones', 'virage']) map.addSource(n, { type: 'geojson', data: { type: 'FeatureCollection', features: [] } });
    if (X.R().tomtom && !X.APERCU) { map.addSource('flux', { type: 'raster', tileSize: 256, tiles: [`https://api.tomtom.com/traffic/map/4/tile/flow/relative0/{z}/{x}/{y}.png?key=${encodeURIComponent(X.R().tomtom)}`] }); map.addLayer({ id: 'flux', type: 'raster', source: 'flux', paint: { 'raster-opacity': .7 } }); }
    const w = (a, b) => ['interpolate', ['linear'], ['zoom'], 12, a, 18, b], rond = { 'line-cap': 'round', 'line-join': 'round' };
    map.addLayer({ id: 'porte', type: 'line', source: 'porte', layout: rond, paint: { 'line-color': s ? '#fff' : '#171a20', 'line-width': 4, 'line-dasharray': [.1, 2] } }); map.addLayer({ id: 'r1', type: 'line', source: 'route', layout: rond, paint: { 'line-color': s ? '#0b1a3d' : '#fff', 'line-width': w(8, 30) } }); map.addLayer({ id: 'r2', type: 'line', source: 'route', layout: rond, paint: { 'line-color': s ? '#1fe0ff' : '#0a7cff', 'line-width': w(5, 21) } }); map.addLayer({ id: 'z', type: 'line', source: 'zones', layout: { 'line-join': 'round' }, paint: { 'line-color': '#FF9A1F', 'line-width': w(5, 21) } }); map.addLayer({ id: 'vb', type: 'line', source: 'virage', layout: rond, paint: { 'line-color': '#171a20', 'line-width': w(4, 17) } }); map.addLayer({ id: 'v', type: 'line', source: 'virage', layout: rond, paint: { 'line-color': '#fff', 'line-width': w(2.5, 11) } });
    const v = document.createElement('div'); v.innerHTML = '<svg width="74" height="74" viewBox="0 0 74 74"><circle cx="37" cy="37" r="34" fill="#0a6cf0" fill-opacity=".2"/><path d="M37 8L60 62 37 50 14 62z" fill="#0a6cf0" stroke="#fff" stroke-width="5" stroke-linejoin="round"/></svg>'; vMark = new maplibregl.Marker({ element: v, rotationAlignment: 'map', pitchAlignment: 'map' });
    const d = document.createElement('div'); d.className = 'nDest'; dMark = new maplibregl.Marker({ element: d, anchor: 'bottom' });
    const t = document.createElement('div'); t.innerHTML = '<svg width="44" height="44" viewBox="0 0 44 44"><path d="M22 6L40 34H4z" fill="#fff" stroke="#171a20" stroke-width="3" stroke-linejoin="round"/></svg>'; tMark = new maplibregl.Marker({ element: t, rotationAlignment: 'map', pitchAlignment: 'map' });
    map.on('dragstart', () => { suit = false; $('#nRec').classList.add('off'); });
  })().catch(e => { prete = null; throw e; });
}
const ligne = (T, a, b) => { const c = [T.a(a)]; T.cum.forEach((x, i) => { if (x > a && x < b) c.push(T.co[i]); }); c.push(T.a(b)); return { type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: c.map(p => [p.lon, p.lat]) } }; };
function dessine() {
  if (!map?.getSource('route') || !N?.T) return; const T = N.T;
  map.getSource('route').setData({ type: 'FeatureCollection', features: N.p < T.L - 2 ? [ligne(T, N.p, T.L)] : [] });
  map.getSource('porte').setData({ type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: [T.co.at(-1), N.s].map(p => [p.lon, p.lat]) } });
  const m = T.man.find(m => m.d > N.p + 2), vir = m && !m.fin && m.d - N.p < 400; map.getSource('virage').setData({ type: 'FeatureCollection', features: vir ? [ligne(T, Math.max(0, m.d - 28), Math.min(T.L, m.d + 30))] : [] }); // le prochain virage, dessiné sur la route
  if (vir) { const e = T.a(Math.min(T.L, m.d + 32)); tMark.setLngLat([e.lon, e.lat]).setRotation(e.cap).addTo(map); } else tMark.remove();
  map.getSource('zones').setData({ type: 'FeatureCollection', features: N.Z.filter(z => z.au == null && z.a > N.p).map(z => ligne(T, Math.max(N.p, z.de), z.a)) });
  pins.forEach(p => p.remove()); pins = N.Z.filter(z => z.au != null && z.au > N.p - 20).map(z => { const e = document.createElement('div'); e.className = 'nPin'; e.style = `--c:${CO[z.k]};--tr:${CO[z.k]}`; e.innerHTML = ico(z.k); return new maplibregl.Marker({ element: e }).setLngLat([z.lon, z.lat]).addTo(map); });
}

// ---------- Voix ----------
function dit(t, clef) { if (clef) { if (N.dits.has(clef)) return; N.dits.add(clef); } if (!voix || !window.speechSynthesis) return; try { const u = new SpeechSynthesisUtterance(t.replace(/\bD(\d+)/g, 'départementale $1')); u.lang = 'fr-FR'; u.rate = 1.05; speechSynthesis.speak(u); } catch {} }
const parle = d => d < 1000 ? 'Dans ' + Math.round(d / 50) * 50 + ' mètres, ' : 'Dans ' + (d / 1000).toFixed(1).replace('.', ',').replace(',0', '') + ' kilomètres, ';

// ---------- Boucle de conduite ----------
function fleche(a, fin) { if (fin) return '<svg viewBox="0 0 48 48" width="58" height="58"><path d="M24 4c-8 0-14 6-14 14 0 10 14 26 14 26s14-16 14-26c0-8-6-14-14-14z" fill="#33CCFF"/><circle cx="24" cy="18" r="6" fill="#171a20"/></svg>';
  const r = a * RAD, x = 24 + 15 * Math.sin(r), y = 25 - 15 * Math.cos(r); return `<svg viewBox="0 0 48 48" width="58" height="58" fill="none" stroke="#fff" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"><path d="M24 44V25L${x.toFixed(1)} ${y.toFixed(1)}"/><path transform="translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${a.toFixed(0)})" d="M-8 6L0-3 8 6"/></svg>`; }
let anim = 0, der = null;
function glisse(p, dir, ms) { // le camion avance en continu entre deux positions GPS
  cancelAnimationFrame(anim); const a = der && D(der, p) < 200 ? der : { lat: p.lat, lon: p.lon, dir }, t0 = performance.now(), de = ecart(a.dir, dir);
  const pas = t => { const k = Math.min(1, Math.max(0, (t - t0) / ms)); der = { lat: a.lat + (p.lat - a.lat) * k, lon: a.lon + (p.lon - a.lon) * k, dir: a.dir + de * k }; vMark.setLngLat([der.lon, der.lat]).setRotation(der.dir); if (k < 1) anim = requestAnimationFrame(pas); };
  if (!der) der = a; vMark.setLngLat([a.lon, a.lat]).setRotation(a.dir).addTo(map); anim = requestAnimationFrame(pas);
}
function avance(pt) { // pt : {lat, lon, v (m/s), cap}
  if (!N?.T) return; const T = N.T; N.pt = pt; let c = cale(T, pt, N.p); if (c.e > 45) { const g = cale(T, pt); if (g.e < 45) c = g; }
  if (c.e > 55 && !N.arrive) { if (++N.hors >= 3 && !N.calc) { N.hors = 0; dit('Je recalcule.'); calcule(pt); } } else N.hors = 0;
  const sur = c.e < 45; if (sur) N.p = c.d; const A = T.a(N.p), aff = sur ? A : pt, dir = sur ? A.cap : pt.cap ?? N.cap ?? 0; N.cap = dir;
  const kmh = Math.round((pt.v || 0) * 3.6), reste = Math.max(0, T.L - N.p), t = T.duree * reste / (T.L || 1);
  if (map && vMark) { glisse(aff, dir, X.APERCU ? 260 : 950); if (suit) { const h = $('#nMap').clientHeight; map.easeTo({ center: [aff.lon, aff.lat], bearing: map.getBearing() + ecart(map.getBearing(), dir), pitch: plat ? 0 : 58, zoom: kmh > 90 ? 14.8 : kmh > 60 ? 15.6 : reste < 120 ? 17.4 : 16.7, padding: { top: h * .4, bottom: Math.min(h * .4, ($('#nBas').offsetHeight || $('#nArr').offsetHeight || 0) + 6), left: 0, right: 0 }, duration: X.APERCU ? 260 : 950, easing: x => x }); } }
  const m = T.man.find(m => m.d > N.p + 6) || T.man.at(-1), dm = Math.max(0, m.d - N.p), s = m.d + '';
  $('#nMan').innerHTML = `${fleche(m.a, m.fin)}<div><b>${metres(dm)}</b><p><small>${X.esc(m.t)}</small>${X.esc(m.nom || (m.fin ? N.s.nom || N.s.adr : ''))}</p></div>${(q => q && q.d - m.d < 300 ? `<div id="nPuis" aria-label="Puis ${X.esc(q.t.toLowerCase())}">Puis ${fleche(q.a, q.fin).replace(/(width|height)="58"/g, '$1="30"')}</div>` : '')(T.man[T.man.indexOf(m) + 1])}`;
  const loin = kmh > 70 ? 800 : 300; if (!m.fin) { if (dm < loin && dm > 120) dit(parle(dm) + m.t.toLowerCase() + (m.nom ? ', ' + m.nom : ''), 'l' + s); if (dm < (kmh > 60 ? 110 : 55)) dit(m.t, 'p' + s); }
  else if (dm < 160 && dm > 40) dit(parle(dm) + 'arrivée' + mots(T.cote), 'cote');
  const arr = Date.now() / 1000 + t, h = new Date(arr * 1000);
  const mn = Math.max(1, Math.round(t / 60)); $('#nEta').innerHTML = `<b>${mn < 60 ? mn + ' min' : Math.floor(mn / 60) + ' h ' + String(mn % 60).padStart(2, '0')}</b><span>${String(h.getHours()).padStart(2, '0')}:${String(h.getMinutes()).padStart(2, '0')}, ${metres(reste)}${T.retard > 60 ? ', bouchon ' + Math.round(T.retard / 60) + ' min' : ''}</span>`;
  alertes(kmh); if (N.tick++ % 3 === 0) dessine();
  if ((reste < 30 || D(pt, N.s) < 35) && !N.arrive) arrivee();
}
function alertes(kmh) {
  const e = $('#nAl'), z = N.Z.find(z => N.p >= z.de && N.p < z.a), lim = z?.k === 'zone' && z.lim ? z.lim : 0;
  $('#nV').innerHTML = `<b>${kmh}</b><span>km/h</span>`; $('#nV').classList.toggle('trop', !!lim && kmh > lim);
  if (z) { e.className = z.k; e.style.setProperty('--tr', z.k === 'police' ? '#5b4fe0' : z.k === 'zone' || CO[z.k] === '#e08600' || z.k === 'travaux' ? '#FFD84D' : '#f07a26'); } if (z) { N.der = z; const l = z.k === 'zone' ? 'Zone de danger' : z.k === 'police' ? 'Zone de contrôle signalée' : TYPES[z.k][0]; const q = z.k === 'zone' || z.k === 'police' ? (lim ? 'Limite ' + lim + ' km/h' : 'Reste attentif') : 'Dans ' + metres(Math.max(0, z.au - N.p)) + (z.ret > 60 ? ', ' + Math.round(z.ret / 60) + ' min perdues' : '');
    e.hidden = false; e.innerHTML = `${ico(z.k === 'zone' ? 'danger' : z.k)}<div><b>${l}</b><p>${q}${z.n > 1 ? ', vu par ' + z.n : ''}</p></div>${lim ? `<i>${lim}</i>` : ''}`; dit(l + (lim ? ', limite ' + lim : ''), 'z' + z.id); if (lim && kmh > lim + 3) dit('Ralentis', 'v' + z.id); }
  else if (N.der && N.der.k !== 'zone' && N.der.src !== 'trafic' && !N.nies.has(N.der.id) && !N.dits.has('q' + N.der.id)) { const d = N.der; N.dits.add('q' + d.id); N.der = null; e.hidden = false; N.demande = Date.now() + 9000; e.innerHTML = `${ico(d.k)}<div><b>${TYPES[d.k][0]}, toujours là ?</b></div><button id="qO">Oui</button><button id="qN">Non</button>`;
    $('#qO').onclick = () => { N.demande = 0; e.hidden = true; const s = vivants().find(s => s.id === d.id); if (s) s.t = Date.now(); X.garde(); envoie({ id: d.id, ok: 1 }); }; $('#qN').onclick = () => { N.demande = 0; e.hidden = true; const S = X.S(), meme = s => s.id === d.id || s.k === d.k && D(s, d) < 200; [...equipe, ...vivants(), ...direct].filter(meme).forEach(s => N.nies.add(s.id)); N.nies.add(d.id); S.sig = vivants().filter(s => !meme(s)); X.garde(); envoie({ id: d.id, fin: 1 }); place(); }; }
  else if (!(N.demande > Date.now())) { e.hidden = true; N.der = null; }
}
function arrivee() {
  const s = N.s; if (s.gaz) { N.arrive = true; clearInterval(N.sim); dit('Tu es arrivé à la station.', 'fin'); $('#nAl').hidden = true; $('#nBas').hidden = true; $('#nArr').hidden = false; $('#nMan').innerHTML = `${fleche(0, true)}<div><b>Station</b><p>${X.esc(s.adr)}, ${X.esc(s.ville)}</p></div>`; $('#nArr').innerHTML = '<div class="gr"><button class="ok" id="nRep">Plein fait, je repars</button></div>'; $('#nRep').onclick = () => { X.livrer(s.id); suite(); }; return; }
  N.arrive = true; $('#nV').innerHTML = '<b>0</b><span>km/h</span>'; $('#nV').classList.remove('trop'); clearInterval(N.sim); dit('Tu es arrivé' + (N.T?.cote ? ',' + mots(N.T.cote) : '') + '. ' + (s.nom || s.adr) + '. Colis ' + s.ident.split('').join(' ') + '.', 'fin');
  $('#nMan').innerHTML = `${fleche(0, true)}<div><b>Arrivé</b><p>${X.esc(s.adr)}, ${X.esc(s.ville)}</p></div>`; $('#nAl').hidden = true;
  $('#nArr').hidden = false; $('#nBas').hidden = true; $('#nArr').innerHTML = `<div class="l" style="flex-wrap:nowrap"><span class="n">${X.esc(s.ident)}</span><div class="g"><h2>${X.esc(s.nom || s.adr)}</h2><p>${s.colis} colis${s.a ? ', avant ' + X.esc(s.a) : ''}</p></div></div>${N.T?.cote ? panneau(N.T.cote) : ''}${s.place ? `<p class="note">Colis : ${X.esc(s.place)}</p>` : ''}<div id="nNotes" class="pile" style="gap:8px">${X.notes(s)}</div><div class="gr"><button class="ok" id="nOk">Livré</button><button id="nKo">Échec</button><button data-photo="${s.id}">Photo${X.nbPh(s) ? ` (${X.nbPh(s)})` : ''}</button><button data-com="${s.id}">Note</button><button data-porte="${s.id}">Garder ce point exact</button>${s.tel ? `<a class="b" href="tel:${X.esc(s.tel)}">Appeler</a>` : ''}</div>`;
  $('#nOk').onclick = () => { X.livrer(s.id); suite(); }; $('#nKo').onclick = () => X.echec(s.id, suite);
}
function suite() { const p = X.suivant(); if (!p) return ferme(); if (N && !N.s.gaz && !p.gaz && D(p, N.s) < 60) { N.s = p; if (N.T) N.T.cote = p.doute ? null : cote(N.T.co, p); N.dits.delete('fin'); dit('Même endroit.'); return arrivee(); } ouvre(p, true); }

async function calcule(de) {
  if (!N) return; const n = N; n.calc = true;
  try { const T = await trajet(de, n.s); if (N !== n) return; n.T = T; T.cote = n.s.doute || n.s.gaz ? null : cote(T.co, n.s); T.man.at(-1).t = 'Arrivée' + mots(T.cote); n.p = 0; n.Z = []; n.dits = new Set([...n.dits].filter(x => /^[zqv]/.test(x))); place(); incidents(); avance(n.pt || de); if (T.brut && !n.averti) { n.averti = true; dit('Attention, trajet voiture. Surveille les hauteurs.'); X.toast('Trajet voiture : ton gabarit n\'est pas vérifié, suis les panneaux'); } }
  catch { if (N === n && !n.T) { $('#nMan').innerHTML = `<div><b>Pas de réseau</b><p>Le trajet se calculera dès que ça capte.</p></div>`; setTimeout(() => N === n && !n.T && calcule(n.pt || de), 5000); } }
  finally { n.calc = false; }
}
async function ouvre(s, enchaine) {
  const de = X.APERCU ? X.origine() : N?.pt || X.moi(); fin(); suit = true;
  N = { s, p: 0, Z: [], hors: 0, tick: 0, dits: new Set(), nies: new Set(), T: null, pt: de };
  $('#nav').hidden = false; $('#nArr').hidden = true; $('#nBas').hidden = false; $('#nAl').hidden = true; $('#nRec').classList.remove('off'); $('#nSig').hidden = true;
  $('#nQui').innerHTML = `<h2>${X.esc(s.nom || s.adr)}</h2>${s.nom && !s.gaz ? `<p>${X.esc(s.adr)}, ${X.esc(s.ville)}</p>` : ''}<p>${X.resume(s)}</p>`; $('#nKo2').lastChild.textContent = s.gaz ? 'Retirer' : 'Échec'; $('#nOk2').lastChild.textContent = s.gaz ? 'Plein fait' : 'Livré'; $('#nDemo').hidden = !X.APERCU;
  $('#nMan').innerHTML = `<div><b>Calcul du trajet</b><p>${X.esc(s.adr)}, ${X.esc(s.ville)}</p></div>`; $('#nEta').innerHTML = '';
  if (!enchaine) try { speechSynthesis.speak(new SpeechSynthesisUtterance('')); } catch {}
  const n = N; navigator.wakeLock?.request('screen').then(v => { if (N) veille = v; else v.release(); }).catch(() => {});
  chargeRadars(); synchro(); n.sync = setInterval(() => { synchro(); if (N?.tick) incidents(); }, 120000);
  try { await monte(); } catch { $('#nMan').innerHTML = '<div><b>Carte indisponible</b><p>Utilise Waze pour ce trajet.</p></div>'; }
  if (N !== n) return; map?.resize(); if (dMark) { dMark.getElement().textContent = s.gaz ? 'Gazole' : s.num; dMark.setLngLat([s.lon, s.lat]).addTo(map); }
  if (X.APERCU) { await calcule(de); if (N !== n) return; dit('C\'est parti vers ' + (s.nom || s.adr)); let v = 0; n.sim = setInterval(() => { const T = n.T, m = T.man.find(m => m.d > n.p + 6), but = m && m.d - n.p < 45 ? 6 : 12.5; v += Math.max(-1.1, Math.min(.7, but - v)); n.p2 = Math.min(T.L, (n.p2 || 0) + v * .25); const a = T.a(n.p2); avance({ ...a, v }); }, 250); return; }
  if (!navigator.geolocation) return void ($('#nMan').innerHTML = '<div><b>GPS indisponible</b><p>Ouvre ce trajet dans Waze.</p></div>');
  let premier = true, av = null; const part = p => { premier = false; dit('C\'est parti vers ' + (s.nom || s.adr)); calcule(p); };
  if (de?.lat != null) part(de); else navigator.geolocation.getCurrentPosition(g => { if (N === n && premier) part(n.pt = { lat: g.coords.latitude, lon: g.coords.longitude }); }, () => { const o = X.origine(); if (N === n && premier && o) { X.toast('GPS en recherche : trajet depuis ton dernier arrêt'); part(o); } }, { enableHighAccuracy: true, timeout: 15000 });
  n.gps = navigator.geolocation.watchPosition(g => { if (N !== n) return; const p = { lat: g.coords.latitude, lon: g.coords.longitude, v: g.coords.speed, cap: g.coords.heading }; if (av) { const dt = (g.timestamp - av.t) / 1000, d = D(av, p); if (p.v == null && dt > 0) p.v = d / dt; if (p.cap == null || isNaN(p.cap)) p.cap = d > 4 ? cap(av, p) : av.cap; } if (isNaN(p.cap)) p.cap = null; av = { ...p, t: g.timestamp }; n.pt = p; if (premier) part(p); else avance(p); },
    e => { if (premier) $('#nMan').innerHTML = `<div><b>${e.code === 1 ? 'Localisation refusée' : 'GPS en recherche'}</b><p>${e.code === 1 ? 'Autorise-la dans les réglages du téléphone.' : 'Place-toi à ciel ouvert.'}</p></div>`; }, { enableHighAccuracy: true, maximumAge: 1000, timeout: 20000 });
}
function fin() { if (!N) return; clearInterval(N.sim); clearInterval(N.sync); if (N.gps != null) navigator.geolocation.clearWatch(N.gps); try { speechSynthesis.cancel(); } catch {} N = null; veille?.release?.().catch(() => {}); veille = null; }
function ferme() { fin(); $('#nav').hidden = true; X.rendu(); }
function signale(k) {
  const p = N?.pt; $('#nSig').hidden = true; if (!p) return X.toast('Position inconnue'); const a = N.T ? N.T.a(N.p) : p;
  const m = [...equipe, ...vivants(), ...direct].find(s => s.k === k && !N.nies.has(s.id) && D(s, a) < 150); // déjà signalé ici : on confirme au lieu d'empiler
  if (m) { m.t = Date.now(); X.garde(); if (m.src !== 'trafic') envoie({ id: m.id, ok: 1 }); N.dits.add('z' + m.id); N.dits.add('q' + m.id); return X.toast(TYPES[k][0] + ' : déjà signalé, confirmé'); }
  const s = { id: Math.random().toString(36).slice(2, 11), k, lat: +a.lat.toFixed(5), lon: +a.lon.toFixed(5), t: Date.now() }; vivants().push(s); X.garde(); N.dits.add('z' + s.id); N.dits.add('q' + s.id); envoie(s); place(); dit(TYPES[k][0] + ' signalé'); X.toast(TYPES[k][0] + (X.R().equipe ? ' : envoyé à ton groupe' : ' : enregistré sur ton téléphone'));
}
document.addEventListener('visibilitychange', () => { if (N && document.visibilityState === 'visible') navigator.wakeLock?.request('screen').then(v => { veille = v; }).catch(() => {}); });

// Trajets et alertes de l'aperçu (tracés IGN réels, alertes inventées)
const poly = s => { let i = 0, la = 0, lo = 0; const o = []; const n = () => { let r = 0, d = 0, b; do { b = s.charCodeAt(i++) - 63; r |= (b & 31) << d; d += 5; } while (b >= 32); return r & 1 ? ~(r >> 1) : r >> 1; }; while (i < s.length) { la += n(); lo += n(); o.push({ lat: la / 1e5, lon: lo / 1e5 }); } return o; };
const DEMO = [{ duree: 223.7, co: '2.305143,50.734559 2.305317,50.73491 2.305511,50.735101 2.305825,50.73539 2.305928,50.735594 2.305513,50.735629 2.304514,50.735714 2.303704,50.735782 2.302862,50.735853 2.302481,50.735893 2.302138,50.735951 2.301755,50.736047 2.30149,50.736148 2.301501,50.7362 2.301464,50.736233 2.301373,50.736238 2.301319,50.7362 2.301075,50.736233 2.300611,50.736342 2.300223,50.7364 2.299807,50.736414 2.299435,50.736392 2.299018,50.736339 2.298397,50.736203 2.297681,50.736028 2.297066,50.735872 2.29626,50.735679 2.295593,50.735541 2.29554,50.735574 2.295478,50.735565 2.295454,50.735527 2.294981,50.73547 2.294529,50.735409'.split(' ').map(p => { const [lon, lat] = p.split(',').map(Number); return { lat, lon }; }), man: [{ d: 129, nom: 'AV PIERRE MENDES FRANCE' }, { d: 462, nom: 'AV PIERRE MENDES FRANCE', rp: true, exit: 2 }, { d: 909, nom: 'R ADRIEN DANVERS' }, { d: 913, nom: 'R ADRIEN DANVERS' }] },
  { duree: 277.8, co: poly('igttHyc_M@PHx@Fp@Dp@Dr@@J@T@V@V?N@p@@x@?^Bp@HvA@\\?\\?PANEXENELCDGFGJIHGDOJOF_@JODMFKHKLIJIRGPGVGb@Ef@It@Iz@Mp@I^ADAJCPGZ?JAJAH?HAFAFELEFAHAHCVCLEJCJEJCLCJIf@ALUjAMr@Md@GXSz@]nAi@fBWl@S~@[jA_@pAOf@GVUl@GPCLAH?J?L@NAL?LALCHAHGVEPGNGLIPMt@SnAQ~@_@zBEVQ`AOt@Ox@WlA]~A_@hBKb@Mp@'), man: [{ d: 567, nom: 'AV LEON BLUM' }] }];
const DX = [0, 1].flatMap(j => [0, 1, 2].map(i => [2.2755 + i * .0106667, 50.7325 + j * .0045, 2.2755 + (i + 1) * .0106667, 50.737 + j * .0045]));
const DZ = [[50.73638, 2.30042, 50], [50.7385, 2.2822, 50]], DS = [{ id: 'dem1', k: 'police', lat: 50.73712, lon: 2.28699 }, { id: 'dem2', k: 'travaux', lat: 50.73535, lon: 2.2915 }];

const pres = s => { if (!X) return ''; const a = [...equipe, ...vivants()].find(z => (LIV.has(z.k) || z.k === 'ferme') && Date.now() - z.t < TYPES[z.k][1] * 6e4 && D(z, s) < (z.k === 'relais' ? 60 : 90)); return a ? TYPES[a.k][0] + ' signalé' : ''; };
window.Nav = { habille, voix: v => { voix = v; if (!v) try { speechSynthesis.cancel(); } catch {} }, plat: v => { plat = v; suit = true; if (N?.pt && N.T) avance(N.pt); }, avancer: () => { if (N?.T) N.p2 = Math.max(N.p2 || 0, N.T.L - 40); }, maj: s => { const e = $('#nNotes'); if (e && N?.s === s) e.innerHTML = X.notes(s); }, VEH, cote, panneau, pres, synchro: () => { equipe = []; return synchro(); }, init(x) { X = x; synchro(); setInterval(() => { if (!N && document.visibilityState === 'visible') synchro(); }, 180000); $('#nX').onclick = ferme; new ResizeObserver(() => { const e = $('#nArr').hidden ? $('#nBas') : $('#nArr'); if (e.offsetHeight) $('#nav').style.setProperty('--bas', e.offsetHeight + 'px'); }).observe($('#nBas')); new ResizeObserver(() => { if (!$('#nArr').hidden) $('#nav').style.setProperty('--bas', $('#nArr').offsetHeight + 'px'); }).observe($('#nArr')); $('#nRec').onclick = () => { suit = true; $('#nRec').classList.remove('off'); if (N?.pt && N.T) avance(N.pt); }; $('#nOk2').onclick = () => { const s = N?.s; if (s) { X.livrer(s.id); suite(); } }; $('#nKo2').onclick = () => { const s = N?.s; if (s) X.echec(s.id, suite); }; $('#nListe').onclick = X.liste; $('#nOpt').onclick = () => X.options({ voix, plat, waze: N ? `https://waze.com/ul?ll=${N.s.lat},${N.s.lon}&navigate=yes` : '' }); 
  $('#nSigB').onclick = () => { $('#nSig').hidden = !$('#nSig').hidden; }; $('#nSig').innerHTML = Object.entries(TYPES).map(([k, t]) => `<button data-k="${k}" style="--c:${CO[k]};--tr:${CO[k]}">${ico(k)}${t[0]}</button>`).join(''); document.querySelectorAll('#nSig button').forEach(b => b.onclick = () => signale(b.dataset.k)); }, ouvre, prepare, cale, trajet, etat: () => N, ferme };
}
