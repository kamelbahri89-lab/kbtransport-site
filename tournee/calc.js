// Calculs purs : lecture des adresses, estimation des trajets, optimisation. Aucun accès à la page.
(function (g) {
  const R = 6371000, rad = Math.PI / 180;
  function dist(a, b) {
    const s = Math.sin((b.lat - a.lat) * rad / 2), t = Math.sin((b.lon - a.lon) * rad / 2);
    return 2 * R * Math.asin(Math.sqrt(s * s + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * t * t));
  }
  // Trajet estimé quand la vraie route n'est pas connue
  function estime(a, b) {
    const d = dist(a, b) * 1.35;
    const v = d < 1500 ? 16 : d < 5000 ? 24 : d < 15000 ? 38 : 60; // km/h
    return { d, t: d < 15 ? 0 : 15 + d / (v / 3.6) };
  }
  const min = h => { const m = /^(\d{1,2}):(\d{2})$/.exec(h || ''); return m ? +m[1] * 60 + +m[2] : null; };

  /* Ordre des arrêts. T : durées en secondes, indice 0 = départ, 1..n = arrêts, n+1 = arrivée (si fin).
     a[i] = {de, a (secondes depuis minuit ou null), srv (secondes), rang (0 premier, 1 normal, 2 dernier)} */
  function cout(o, T, a, t0, fin, stop) {
    let t = t0, p = 0, c = 0, rg = 0, z = a.pause;
    for (let k = 0; k < o.length; k++) {
      const i = o[k], s = a[i - 1];
      t += T[p][i]; if (z && t >= z.h) { t += z.d; z = null; }
      if (s.de != null && t < s.de) t = s.de;
      if (s.a != null && t > s.a) c += 1800 + (t - s.a) * 10;
      if (s.rang < rg) c += 50000; else rg = s.rang;
      t += s.srv; p = i;
      if (t - t0 + c >= stop) return Infinity;
    }
    if (fin) t += T[p][o.length + 1];
    return t - t0 + c;
  }
  function optimise(T, a, t0, fin, ms, depart) {
    const n = a.length, f = (o, s) => cout(o, T, a, t0, fin, s === undefined ? Infinity : s);
    if (n < 2) return { o: a.map((_, i) => i + 1), c: f(a.map((_, i) => i + 1)) };
    // Premier jet : le plus proche voisin, par rang
    let o = [], p = 0;
    const reste = new Set(a.map((_, i) => i + 1));
    while (reste.size) {
      let m = null, mv = Infinity;
      for (const i of reste) { const v = T[p][i] + a[i - 1].rang * 1e6 + (a[i - 1].a != null ? a[i - 1].a / 20 : 4000); if (v < mv) { mv = v; m = i; } }
      o.push(m); reste.delete(m); p = m;
    }
    if (depart && f(depart) < f(o)) o = depart.slice();
    const limite = Date.now() + ms;
    function local(o, c) {
      let mieux = true;
      while (mieux && Date.now() < limite) {
        mieux = false;
        for (let i = 0; i < n - 1; i++) for (let j = i + 1; j < n; j++) {
          const x = o.slice(0, i).concat(o.slice(i, j + 1).reverse(), o.slice(j + 1)), v = f(x, c);
          if (v < c - .01) { o = x; c = v; mieux = true; }
        }
        for (let L = 1; L <= 3 && L < n; L++) for (let i = 0; i + L <= n; i++) {
          const seg = o.slice(i, i + L), r = o.slice(0, i).concat(o.slice(i + L));
          for (let j = 0; j <= r.length; j++) {
            if (j === i) continue;
            const x = r.slice(0, j).concat(seg, r.slice(j)), v = f(x, c);
            if (v < c - .01) { o = x; c = v; mieux = true; break; }
          }
        }
      }
      return [o, c];
    }
    let [bo, bc] = local(o, f(o)), sec = 0;
    // Secousses : on casse un bout de la tournée et on la répare
    while (Date.now() < limite && n > 4 && sec < 400) {
      sec++;
      const k = Math.min(n - 2, 3 + Math.floor(Math.random() * 6)), centre = 1 + Math.floor(Math.random() * n);
      const vire = bo.slice().sort((x, y) => T[centre][x] - T[centre][y] + (Math.random() - .5) * 200).slice(0, k);
      let x = bo.filter(i => !vire.includes(i));
      for (const i of vire) {
        let bj = 0, bv = Infinity;
        for (let j = 0; j <= x.length; j++) { const y = x.slice(0, j).concat(i, x.slice(j)); const v = coutPartiel(y); if (v < bv) { bv = v; bj = j; } }
        x.splice(bj, 0, i);
      }
      const [no, nc] = local(x, f(x));
      if (nc < bc - .01) { bo = no; bc = nc; sec = 0; }
    }
    function coutPartiel(o) {
      let t = t0, p = 0, c = 0, rg = 0, z = a.pause;
      for (const i of o) { const s = a[i - 1]; t += T[p][i]; if (z && t >= z.h) { t += z.d; z = null; } if (s.de != null && t < s.de) t = s.de; if (s.a != null && t > s.a) c += 1800 + (t - s.a) * 10; if (s.rang < rg) c += 50000; else rg = s.rang; t += s.srv; p = i; }
      return t - t0 + c + (fin ? T[p][n + 1] : 0);
    }
    return { o: bo, c: bc };
  }

  // ---------- Lecture d'une liste collée, d'un CSV ou d'un texte lu sur photo ----------
  const TEL = /(?:\+33\s?|0)[1-9](?:[\s.\-]?\d{2}){4}(?!\d)/;
  const CP = /(?:^|[\s,;(])((?:0[1-9]|[1-8]\d|9[0-8])\d{3})(?=[\s,;)]|$)/;
  const VOIE = /\b(rue|r\.|avenue|av\.?|boulevard|bd|blvd|place|pl\.?|impasse|imp\.?|all[ée]e|chemin|ch\.|route|rte|quai|square|cours|r[ée]sidence|res\.?|lotissement|hameau|ruelle|sentier|zone|zi|za|zac|cit[ée]|faubourg|fbg|passage|voie|lieu[- ]dit|rond[- ]point|parvis|mail|clos|domaine|esplanade|digue)\b/i;
  const h2 = (h, m) => String(Math.min(23, +h)).padStart(2, '0') + ':' + String(+m || 0).padStart(2, '0');
  function extrait(l) {
    const r = { tel: '', de: '', a: '' };
    l = l.replace(TEL, m => { r.tel = m.replace(/[^\d+]/g, '').replace(/^\+33/, '0'); return ' '; });
    l = l.replace(/(?:de\s+|entre\s+)?\b(\d{1,2})\s?[h:]\s?(\d{2})?\s*(?:-|à|a|–|et)\s*(\d{1,2})\s?[h:]\s?(\d{2})?(?!\d)/i, (_, a, b, c, d) => { r.de = h2(a, b); r.a = h2(c, d); return ' '; });
    if (!r.a) l = l.replace(/\bavant\s+(\d{1,2})\s?[h:]\s?(\d{2})?/i, (_, a, b) => { r.a = h2(a, b); return ' '; });
    if (!r.de) l = l.replace(/\bapr[èe]s\s+(\d{1,2})\s?[h:]\s?(\d{2})?/i, (_, a, b) => { r.de = h2(a, b); return ' '; });
    r.reste = l.replace(/\s+/g, ' ').replace(/^[\s,;|–-]+|[\s,;|–-]+$/g, '');
    return r;
  }
  function decoupe(l, sep) {
    const o = []; let c = '', q = false;
    for (let i = 0; i < l.length; i++) { const x = l[i]; if (x === '"') { if (q && l[i + 1] === '"') { c += x; i++; } else q = !q; } else if (x === sep && !q) { o.push(c.trim()); c = ''; } else c += x; }
    o.push(c.trim()); return o;
  }
  const sansAcc = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  function lireCSV(L) {
    const e = L[0], sep = ['\t', ';', ','].sort((a, b) => e.split(b).length - e.split(a).length)[0];
    const H = decoupe(e, sep).map(sansAcc);
    const col = (...m) => H.findIndex(h => m.some(x => h.includes(x)));
    const A = col('address', 'adresse', 'rue'), C = col('zip', 'postal', 'cp', 'postcode');
    if (H.length < 2 || A < 0 || /\d{2,}/.test(e)) return null;
    const N = H.findIndex((h, i) => i !== A && /name|nom|client|destinataire/.test(h)), V = col('city', 'ville', 'commune'), P = col('phone', 'tel'), K = col('note', 'comment', 'instruction'), B = col('colis', 'package', 'parcel');
    return L.slice(1).map(l => { const v = decoupe(l, sep), x = extrait(v[K] || ''), cp = CP.exec(v[A] || ''); return { nom: v[N] || '', adr: v[A] || '', cp: v[C] || (cp ? cp[1] : ''), ville: v[V] || '', tel: (v[P] || '').replace(/[^\d+]/g, '') || x.tel, note: x.reste, de: x.de, a: x.a, colis: parseInt(v[B]) || 1 }; }).filter(s => s.adr);
  }
  function lire(texte, secteur) {
    const L = texte.replace(/\r/g, '').split('\n').map(l => l.trim());
    const pleines = L.filter(Boolean);
    if (!pleines.length) return [];
    const csv = pleines.length > 1 && lireCSV(pleines);
    if (csv && csv.length) return csv;
    const out = [], blocs = pleines.some(l => CP.test(' ' + l));
    let buf = [];
    const pousse = (lignes, cpv) => {
      const x = { nom: '', adr: '', cp: cpv ? cpv.cp : '', ville: cpv ? cpv.ville : '', tel: '', note: '', de: '', a: '', colis: 1 };
      const txt = [];
      for (const l of lignes) { const e = extrait(l); x.tel = x.tel || e.tel; x.de = x.de || e.de; x.a = x.a || e.a; if (e.reste && !/^\d{1,3}[.)]?$/.test(e.reste)) txt.push(e.reste); }
      let k = txt.findIndex(l => VOIE.test(l) && /\d/.test(l)); if (k < 0) k = txt.findIndex(l => VOIE.test(l)); if (k < 0) k = txt.length - 1;
      if (k < 0) return;
      x.adr = txt[k].replace(/^#?\d{1,3}\s*[.)]\s+/, '');
      x.nom = txt.slice(0, k).join(' ').replace(/^#?\d{1,3}\s*[.)]?\s+/, ''); x.note = txt.slice(k + 1).join(', ');
      if (!x.nom) { const m = /^(.*?[^\d\s,;-])\s*[,;–|]\s*(\d.*)$/.exec(x.adr); if (m && !VOIE.test(m[1])) { x.nom = m[1]; x.adr = m[2]; } else { const w = /^([^\d,;]{3,}?)\s*[-–]\s+(\d+.*)$/.exec(x.adr); if (w && !VOIE.test(w[1])) { x.nom = w[1]; x.adr = w[2]; } } }
      if (!x.cp && secteur) x.ville = secteur;
      out.push(x);
    };
    for (const l of L) {
      if (!l) { if (!blocs && buf.length) { buf.forEach(b => pousse([b])); buf = []; } continue; }
      if (!blocs) { buf.push(l); continue; }
      const m = CP.exec(' ' + l);
      if (!m) {
        const e = extrait(l);
        if (!e.reste && out.length && !buf.length) { const d = out[out.length - 1]; d.tel = d.tel || e.tel; d.de = d.de || e.de; d.a = d.a || e.a; } else buf.push(l);
        continue;
      }
      const pos = (' ' + l).indexOf(m[1], m.index) - 1, avant = l.slice(0, pos).replace(/[\s,;(-]+$/, ''), e = extrait(l.slice(pos + 5));
      // après la ville : tout ce qui suit une virgule, un point-virgule ou une barre est une note
      const [ville, ...notes] = e.reste.replace(/^[\s,;)-]+/, '').split(/\s*[,;|]\s*|\s+[-–]\s+/);
      pousse(avant ? buf.concat(avant) : buf, { cp: m[1], ville });
      const d = out[out.length - 1];
      if (d) { d.tel = d.tel || e.tel; d.de = d.de || e.de; d.a = d.a || e.a; if (notes.length) d.note = [d.note, ...notes].filter(Boolean).join(', '); }
      buf = [];
    }
    if (!blocs) buf.forEach(b => pousse([b]));
    return out.filter(s => s.adr);
  }
  g.Calc = { dist, estime, min, cout, optimise, lire, extrait, sansAcc };
  if (typeof module !== 'undefined') module.exports = g.Calc;
})(typeof window !== 'undefined' ? window : globalThis);
