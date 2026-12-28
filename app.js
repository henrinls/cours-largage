// Cours de largage — simulation animée d'un largage, pour illustrer le cours du brevet C (et du BPA).
// Vue de profil : l'avion en haut, le sol en bas ; trajectoires gardées en pointillés, points numérotés à intervalle
// régulier (même numéro = même instant) ; deux paras qui se suivent à moins du seuil (250 m) → en rouge.
// L'écart voulu (300 m, ce qu'on demande aux élèves de calculer) sert au bouton Auto ; on s'inquiète sous 250 m.
'use strict';
const VERSION = '0.14.5';
const G = 9.81, KT = 0.514444;
const $ = id => document.getElementById(id);

// ---------- Réglages ----------
const DEF = {
  speed: 70, height: 4000, sep: null /* null = auto */, dir: 'R' /* le vent va vers la gauche : vers la droite = face au vent */, gap: 300, redGap: 250, dot: 5, play: 5,
  vz: 4, openLoss: 100,
  ruleAdd: 2, ruleKt: 3, simplePct: 50, countAfter: 10, // v0.14.0 : règles d'allongement (+ s, kt d'écart de vent pour 1 s de plus, + %) et délai avant que l'écart compte (s)
  types: {
    vertical: { vt: 75, d10: 450, hOpen: 1000 },
    plat: { vt: 50, d10: 300, hOpen: 1000 },
    eleve: { vt: 50, d10: 300, hOpen: 1500 }
  },
  paras: [{ type: 'plat' }, { type: 'plat' }, { type: 'eleve' }],
  winds: [
    { name: 'Vent nul', w: [0, 0, 0, 0] },
    { name: 'Vent constant 5 m/s', w: [5, 5, 5, 5] },
    { name: 'Vent décroissant', w: [3, 8, 12, 16] }
  ],
  windIdx: 0
};
const TYPE_NAMES = { vertical: 'Vertical', plat: 'À plat', eleve: 'Élève' };
// Pictogrammes (dessinés pour l'appli, carré de 24), vus de côté comme le dessin :
// à plat = de profil, ventre vers le bas, cambré, bras levés devant, jambes repliées (tête vers l'avant de l'avion) ;
// vertical = tête en bas, de face, bras écartés côté jambes, jambes en V vers le haut ; élève = à plat avec un E au-dessus
const PICTO = {
  plat: { d: 'M16.3 12Q12.6 13.9 9 13.2M16.1 12.1L15 7.4L19.6 5.4M9 13.2L4.3 13.8L2.3 8.8', head: [20.3, 10.7], r: 2.5, flip: true },
  vertical: { d: 'M12 16.5V10M12 15.5L17.5 14.5L19 10.5M12 15.5L6.5 14.5L5 10.5M12 10L16.5 7L15.5 2.5M12 10L7.5 7L8.5 2.5', head: [12, 19.6], r: 2.7 }
};
PICTO.eleve = PICTO.plat;
const PATHS = {};
// Version HTML (liste des paras, tableau) : couleur du texte ; l'élève a un E au-dessus
// Toujours la place du E réservée (même pour vertical et à plat) : le bouton ne change pas de taille quand on change de type
function pictoSVG(type, size) {
  const p = PICTO[type] || PICTO.plat, e = type === 'eleve';
  return `<svg class="picto" viewBox="0 0 24 33" width="${size}" height="${size * 33 / 24}" aria-label="${TYPE_NAMES[type]}">` + // v0.8.0 : E SOUS le pictogramme
    (e ? '<text x="12" y="32.5" text-anchor="middle" font-size="10" font-weight="800" fill="currentColor" font-family="-apple-system,Helvetica,Arial,sans-serif">E</text>' : '') +
    `<path d="${p.d}" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>` +
    `<circle cx="${p.head[0]}" cy="${p.head[1]}" r="${p.r}" fill="currentColor"/></svg>`;
}
// Version canvas (sur le dessin), centrée en (x, y), d'environ size px de haut, liseré noir pour rester lisible
function drawPicto(type, x, y, size, col) {
  const p = PICTO[type] || PICTO.plat, k = size / 24, path = PATHS[type] || (PATHS[type] = new Path2D(p.d));
  const fl = p.flip && SIM && SIM.dir < 0 ? -1 : 1; // à plat : tête vers l'avant de l'avion
  g.save(); g.translate(x, y); g.scale(k * fl, k); g.translate(-12, -12); g.lineCap = 'round'; g.lineJoin = 'round';
  g.strokeStyle = 'rgba(0,0,0,.9)'; g.lineWidth = 2.4 + 2.6 / k; g.stroke(path);
  g.beginPath(); g.arc(p.head[0], p.head[1], p.r + 1.3 / k, 0, Math.PI * 2); g.fillStyle = 'rgba(0,0,0,.9)'; g.fill();
  g.strokeStyle = col; g.lineWidth = 2.4; g.stroke(path);
  g.beginPath(); g.arc(p.head[0], p.head[1], p.r, 0, Math.PI * 2); g.fillStyle = col; g.fill();
  g.restore();
  if (type === 'eleve') { g.font = '800 10px -apple-system, Helvetica, Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'top'; outlined('E', x, y + size / 2 + 1, col); } // E sous le pictogramme
}
const NEXT_TYPE = { vertical: 'plat', plat: 'eleve', eleve: 'vertical' };
const COLORS = ['#4fc3f7', '#ffd54f', '#81c784', '#ff8a65', '#ba68c8', '#4db6ac', '#f06292', '#aed581', '#90caf9', '#ffb74d', '#ce93d8', '#80deea'];

const store = {
  get(k, d) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
};
const clone = o => JSON.parse(JSON.stringify(o));
let S = Object.assign(clone(DEF), store.get('cl.state', {}));
S.types = Object.assign(clone(DEF.types), S.types || {});
if (!Array.isArray(S.winds) || !S.winds.length) S.winds = clone(DEF.winds);
if (!(S.windIdx >= 0 && S.windIdx < S.winds.length)) S.windIdx = 0;
if (!Array.isArray(S.paras)) S.paras = clone(DEF.paras);
{ const old = store.get('cl.state', null); if (old && old.dir && !old.dirFix) S.dir = old.dir === 'R' ? 'L' : 'R'; S.dirFix = true; } // v0.2.2 : libellés face au vent / vent dans le dos étaient inversés
// v0.4.0 : nouveaux vents tout prêts (nul, constant faible, constant fort, fort en altitude dégressif) ; les vents créés par Henri sont gardés
if (!S.windsV2) {
  const OLD = ['Vent nul', 'Vent régulier 5 m/s', 'Vent fort en altitude', 'Très fort en altitude, calme au sol'];
  const cur = S.winds[S.windIdx] && S.winds[S.windIdx].name;
  const mine = S.winds.filter(w => !OLD.includes(w.name));
  S.winds = clone(DEF.winds).concat(mine);
  const j = S.winds.findIndex(w => w.name === cur); S.windIdx = j >= 0 ? j : 0; S.windsV2 = true;
}
// v0.5.3 : un seul vent constant (6 m/s) à la place de 4 et 10 m/s ; les vents créés par Henri restent
if (!S.windsV3) {
  const cur = S.winds[S.windIdx] && S.winds[S.windIdx].name, GONE = ['Vent constant 4 m/s', 'Vent constant 10 m/s'];
  const mine = S.winds.filter(w => !DEF.winds.some(d => d.name === w.name) && !GONE.includes(w.name));
  S.winds = clone(DEF.winds).concat(mine);
  const j = S.winds.findIndex(w => w.name === (GONE.includes(cur) ? 'Vent constant 6 m/s' : cur)); S.windIdx = j >= 0 ? j : 0; S.windsV3 = true;
}
// v0.5.4 : vent fort en altitude plus marqué (5 m/s au sol → 25 m/s en haut, au lieu de 3 → 16), sauf s'il a été retouché
if (!S.windsV4) {
  const w = S.winds.find(x => x.name === 'Vent fort en altitude');
  if (w && w.w.join() === '3,8,12,16') w.w = [5, 12, 18, 25];
  S.windsV4 = true;
}
// v0.9.0 (Henri : plus réaliste, chiffres ronds) : « Vent fort en altitude » → « Vent décroissant » 3·8·12·16 m/s (sol → haut),
// « Vent constant 6 m/s » → « Vent constant 5 m/s » ; mêmes renommages dans ses configurations enregistrées
if (!S.windsV5) {
  const fix = w => {
    if (!w) return;
    if (w.name === 'Vent fort en altitude') { w.name = 'Vent décroissant'; if (['5,12,18,25', '3,8,12,16'].includes(w.w.join())) w.w = [3, 8, 12, 16]; }
    if (w.name === 'Vent constant 6 m/s' && w.w.join() === '6,6,6,6') { w.name = 'Vent constant 5 m/s'; w.w = [5, 5, 5, 5]; }
  };
  const cur = S.winds[S.windIdx];
  S.winds.forEach(fix); (S.configs || []).forEach(c => fix(c.wind));
  const mine = S.winds.filter(w => !DEF.winds.some(d => d.name === w.name));
  const keep = DEF.winds.map(d => S.winds.find(w => w.name === d.name) || clone(d));
  S.winds = keep.concat(mine);
  const j = S.winds.indexOf(cur); S.windIdx = j >= 0 ? j : 0; S.windsV5 = true;
}
if (!(+S.redGap > 0)) S.redGap = DEF.redGap;
S.paras.forEach(p => delete p.mon); delete S.vzMon;
function save() { store.set('cl.state', S); }

const num = v => { const x = parseFloat(String(v).replace(',', '.')); return isFinite(x) ? x : NaN; };
const fmt1 = v => (Math.round(v * 10) / 10).toString().replace('.', ',');
/* v0.13.1 : groupement fait ici avec U+00A0 ; l'espace fine U+202F de toLocaleString('fr-FR') ne fait que 3 px sur iPhone (« 4000 » collé). Même fonction que trace-isv. */
const fmtInt = v => { const n = Math.round(+v || 0), t = String(Math.abs(n)).replace(/\B(?=(\d{3})+(?!\d))/g, '\u00a0'); return (n < 0 ? '-' : '') + t; };
// Auto : temps entre sorties pour avoir l'écart voulu AU SOL au moment de sortir, avec le vent à la hauteur de largage
// (vitesse sol de l'avion = vitesse propre ± vent de la tranche du haut) ; plafonné à 60 s si le vent de face est énorme
const groundSpeed = () => Math.abs((S.dir === 'R' ? 1 : -1) * (+S.speed || 70) * KT + windAt((+S.height || 4000) - 1));
const autoSep = () => Math.min(60, Math.ceil((+S.gap || 300) / Math.max(1, groundSpeed()) - 1e-9));
const sepNow = () => (S.sep == null || !(S.sep > 0)) ? autoSep() : +S.sep;

// ---------- Physique ----------
// Chute : v(τ) = vt·tanh(τ/T), hauteur perdue = vt·T·ln cosh(τ/T) ; T est réglé pour perdre d10 mètres les 10 premières secondes
function calibT(vt, d10) {
  const lost = T => vt * T * Math.log(Math.cosh(10 / T));
  let a = 0.3, b = 60; // lost() décroît quand T augmente : on cherche T tel que lost(T) = d10
  if (d10 >= lost(a)) return a; if (d10 <= lost(b)) return b;
  for (let i = 0; i < 60; i++) { const m = (a + b) / 2; if (lost(m) > d10) a = m; else b = m; }
  return (a + b) / 2;
}
// Vent (vitesse horizontale de l'air, m/s, positive vers la droite) : il vient de la droite → valeur négative
function windAt(z) {
  const W = S.winds[S.windIdx].w, H = +S.height || 4000;
  const i = Math.max(0, Math.min(3, Math.floor(z / (H / 4))));
  return -(+W[i] || 0);
}
let SIM = null;
// v0.8.0 : « largage optimisé » (bouton sous le temps) : pour chaque couple de paras qui se suivent, le temps entre les deux sorties
// allongé juste assez (secondes entières) pour éviter tout rouge entre eux — jamais moins que le largage uniforme
function simulate() {
  SIM = simCore(S.paras, S.optMode ? gapsFor(S.optMode) : null);
  bounds();
}
// v0.10.0 : trois façons d'allonger, à comparer (Henri) — « model » = optimisé par le calcul ; « rule » = règle :
// FF devant un para plus lent (VR, élève) : + 2 s + 1 s par 3 kt d'écart entre le vent à la hauteur de largage et au sol ;
// « simple » = règle simplifiée : FF devant un para plus lent : temps de base + 50 %. Les autres couples gardent le temps de base.
if (S.opt === true && !S.optMode) S.optMode = 'model'; delete S.opt;
function gapsFor(mode) {
  if (mode === 'model') return optimizeGaps();
  const base = Math.max(1, Math.ceil(sepNow() - 1e-9)) /* v0.13.1 : seconde au-dessus, 8,4 s donnait 8 s (plus court que l'uniforme) */, W = S.winds[S.windIdx].w, dKt = Math.abs((+W[3] || 0) - (+W[0] || 0)) / KT;
  const vt = p => +(S.types[p.type] || S.types.plat).vt || 50;
  return S.paras.slice(1).map((p, i) => {
    const ffFirst = vt(S.paras[i]) > vt(p) + 1e-9;
    if (!ffFirst) return base;
    return mode === 'rule' ? base + Math.round(+S.ruleAdd + dKt / S.ruleKt) : Math.round(base * (1 + S.simplePct / 100));
  });
}
function optimizeGaps() {
  const n = S.paras.length, gaps = [];
  for (let i = 0; i + 1 < n; i++) {
    /* 28/12/2026 : plus petit écart cherché tous les 0,25 s, plus seulement aux points numérotés : le temps proposé dépendait du réglage « Points tous les » et pouvait laisser du rouge entre deux points */
    const lim = +S.redGap || 250, sub = S.paras.slice(0, i + 2), ok = g => {
      const r = simCore(sub, gaps.concat([g])); if (r.close.some(c => c.i === i)) return false;
      const A = r.paras[i], B = r.paras[i + 1], end = Math.max(A.tOpenStart != null ? A.tOpenStart : A.te, B.tOpenStart != null ? B.tOpenStart : B.te);
      for (let t = B.te + (+S.countAfter || 0) + 0.25; t <= end; t += 0.25) { const a = posAt(A, t), b = posAt(B, t); if (a && b && Math.round(Math.abs(a.x - b.x)) < lim) return false; }
      return true;
    };
    // v0.8.1 (Henri) : on ne réduit JAMAIS : on part du temps du largage uniforme et on allonge seulement si ce couple passe au rouge
    const g0 = Math.max(1, Math.ceil(sepNow() - 1e-9)); // v0.13.1 : seconde au-dessus (l'arrondi réduisait 8,4 s à 8 s)
    let best = Math.max(g0, 120);
    for (let g = g0; g <= 120; g++) if (ok(g) && ok(g + 1)) { best = g; break; } // deux valeurs de suite sans rouge (pas de coup de chance)
    gaps.push(best);
  }
  return gaps;
}
function simCore(plist, gaps) {
  const H = +S.height || 4000, Va = (+S.speed || 70) * KT, dir = S.dir === 'R' ? 1 : -1, sep = sepNow();
  const teOf = i => gaps ? gaps.slice(0, i).reduce((a, b) => a + b, 0) : i * sep;
  const vpg = dir * Va + windAt(H - 1); // vitesse sol de l'avion à la hauteur de largage
  const dt = 0.05, L = Math.max(1, +S.openLoss || 100);
  const paras = plist.map((p, i) => {
    const ty = S.types[p.type] || S.types.plat, vt = Math.max(5, +ty.vt || 50), T = calibT(vt, Math.max(1, +ty.d10 || 300));
    const hOpen = Math.min(H - 10, Math.max(50, +ty.hOpen || 1000)), vzC = +S.vz || 4; // v0.4.1 : option moniteur supprimée (l'appli s'arrête à l'ouverture du dernier : pas de sous voile à montrer)
    const te = teOf(i), k = G / (vt * vt);
    let t = 0, x = vpg * te, z = H, u = dir * Va, phase = 'ff', tO = 0, vOpen = 0, tp = 0, tOpenStart = null, tOpenEnd = null;
    const track = [{ t: te, x, z, ph: 'ff' }];
    for (let n = 0; n < 200000 && z > 0; n++) {
      let vzNow;
      if (phase === 'ff') {
        const zNext = H - vt * T * Math.log(Math.cosh((t + dt) / T));
        vzNow = vt * Math.tanh((t + dt / 2) / T);
        u += -k * Math.hypot(u, vzNow) * u * dt;
        z = zNext;
        if (z <= hOpen) { z = hOpen; phase = 'open'; vOpen = vt * Math.tanh((t + dt) / T); tO = 2 * L / (vOpen + vzC); tp = 0; tOpenStart = te + t + dt; }
      } else if (phase === 'open') {
        tp += dt; const f = Math.min(1, tp / tO);
        vzNow = vOpen + (vzC - vOpen) * f; z -= vzNow * dt; u *= Math.max(0, 1 - f);
        if (f >= 1) { phase = 'canopy'; u = 0; tOpenEnd = te + t + dt; }
      } else { vzNow = vzC; z -= vzC * dt; u = 0; }
      x += (u + windAt(z)) * dt; t += dt;
      if (n % 5 === 4 || z <= 0) track.push({ t: te + t, x, z: Math.max(0, z), ph: phase }); // un point toutes les 0,25 s
    }
    return { i, type: p.type, te, track, tOpenStart, tOpenEnd, color: COLORS[i % COLORS.length], hOpen };
  });
  // Fin = ouverture du dernier para (Henri : le dernier point est le point d'ouverture du dernier para)
  const tEnd = paras.length ? Math.max(...paras.map(p => p.tOpenStart != null ? p.tOpenStart : p.te)) : 10;
  // Positions aux instants 1×, 2×, … l'intervalle des points (même numéro = même instant), plus un dernier point à la fin
  const dot = Math.max(1, +S.dot || 5), samples = [];
  for (let k = 1; k * dot < tEnd - 0.5; k++) samples.push({ k, t: k * dot, lab: String(k), pos: paras.map(p => posAt(p, k * dot)) });
  if (paras.length) samples.push({ k: samples.length + 1, t: tEnd, lab: 'fin', last: true, pos: paras.map(p => posAt(p, tEnd)) });
  // Écart HORIZONTAL entre paras qui se suivent, à chaque point ; compté seulement quand le second est sorti depuis plus de 10 s (S.countAfter)
  // (avant, la projection du second rapproche toujours les paras, même pour un largage parfait)
  const gap = +S.redGap || 250, close = [], redPts = [];
  // v0.7.4 (Henri) : dès que les DEUX paras d'un couple ont ouvert, l'écart de ce couple est figé : plus de mesure ensuite
  // (ni grise ni rouge) ; à la fin, l'écart affiché pour ce couple est celui du moment où le second des deux a ouvert
  const tBoth = i => Math.max(paras[i].tOpenStart != null ? paras[i].tOpenStart : paras[i].te, paras[i + 1].tOpenStart != null ? paras[i + 1].tOpenStart : paras[i + 1].te);
  samples.forEach(s => {
    s.pairs = [];
    for (let i = 0; i + 1 < paras.length; i++) {
      const tb = tBoth(i);
      if (!s.last && s.t > tb + 1e-6) continue;
      const tt = s.last ? Math.min(tb, s.t) : s.t;
      const a = s.last ? posAt(paras[i], tt) : s.pos[i], b = s.last ? posAt(paras[i + 1], tt) : s.pos[i + 1];
      if (!a || !b) continue;
      // v0.12.0 (Henri) : l'écart est affiché dès la sortie du second (rouge si trop près, points rouges compris) ; la règle des
      // 10 s ne sert plus qu'à décider ce qui « compte » : la distance rouge gardée à l'écran, et les calculs Optimisé / règles
      const pr = { k: s.k, t: tt, i, a, b, d: Math.abs(a.x - b.x), counts: tt - paras[i + 1].te > +S.countAfter };
      pr.red = Math.round(pr.d) < gap; /* comme affiché : 249,6 s'écrit 250, donc pas en rouge */ s.pairs.push(pr); if (pr.red) { redPts.push(pr); if (pr.counts) close.push(pr); }
    }
  });
  return { H, Va, dir, sep, vpg, paras, tEnd, samples, close, redPts, lastExit: paras.length ? paras[paras.length - 1].te : 0,
    gaps: paras.slice(1).map((p, i) => p.te - paras[i].te), opt: !!gaps };
}
function posAt(p, t) { // position (x, z) du para à l'instant t, null s'il n'est pas encore sorti
  if (t < p.te) return null;
  const tr = p.track; if (t >= tr[tr.length - 1].t) return tr[tr.length - 1];
  let a = 0, b = tr.length - 1;
  while (b - a > 1) { const m = (a + b) >> 1; if (tr[m].t <= t) a = m; else b = m; }
  const A = tr[a], B = tr[b], f = (t - A.t) / Math.max(1e-9, B.t - A.t);
  return { t, x: A.x + (B.x - A.x) * f, z: A.z + (B.z - A.z) * f, ph: f < 1 ? A.ph : B.ph };
}
const planeX = t => SIM.vpg * t;

// ---------- Dessin ----------
const cv = $('cv'), g = cv.getContext('2d');
let W = 0, Hpx = 0, DPR = 1, view = null;
function resize() {
  DPR = Math.min(3, window.devicePixelRatio || 1); W = innerWidth; Hpx = innerHeight;
  cv.width = Math.round(W * DPR); cv.height = Math.round(Hpx * DPR); g.setTransform(DPR, 0, 0, DPR, 0, 0);
  bounds(); draw();
}
function bounds() {
  if (!SIM) return;
  let x0 = Infinity, x1 = -Infinity;
  const tPlane1 = SIM.lastExit + 6;
  SIM.paras.forEach(p => p.track.forEach(q => { if (q.t <= SIM.tEnd) { x0 = Math.min(x0, q.x); x1 = Math.max(x1, q.x); } }));
  [-4, tPlane1].forEach(t => { const x = planeX(t); x0 = Math.min(x0, x); x1 = Math.max(x1, x); });
  if (!isFinite(x0)) { x0 = -500; x1 = 500; }
  const span = Math.max(400, x1 - x0), pad = span * 0.04; x0 -= pad; x1 += pad;
  const top = $('top').getBoundingClientRect().bottom + (S.optMode ? 58 : 34), /* optimisé/règles : place pour les segments entre sorties */ bot = Math.min($('scrub').getBoundingClientRect().top, $('ctrl').getBoundingClientRect().top) - 22, sL = Math.max(0, $('ctrl').getBoundingClientRect().left - 12), sR = Math.max(0, W - 14 - $('scrub').getBoundingClientRect().right), left = 50 + sL, right = W - 14 - sR; /* sL, sR : encoche de l'iPhone couché (elle cachait les hauteurs) */
  // bas de la vue : un peu sous l'ouverture la plus basse (l'animation s'arrête quand le dernier a ouvert : pas besoin du sol)
  let zMin = Infinity; SIM.paras.forEach(p => p.track.forEach(q => { if (q.t <= SIM.tEnd) zMin = Math.min(zMin, q.z); }));
  let z0 = Math.max(0, Math.floor(((isFinite(zMin) ? zMin : 0) - 200) / 250) * 250);
  // v0.6.2 : au moins 72 px sous le para le plus bas pour la ligne des distances de la fin (sinon elle tombait sur l'échelle)
  const kk = Math.min(0.55, 150 / Math.max(100, bot - top)); /* 28/12/2026 : téléphone couché, sans cette borne tout le dessin s'écrasait en un trait */ /* 150 px : deux lignes de distances + la rangée de ronds numérotés */ if (isFinite(zMin)) z0 = Math.min(z0, (zMin - kk * SIM.H) / (1 - kk));
  const low = bot - top < 230, row = low ? 18 : Math.max(20, Math.min(34, (bot - top) * kk / 150 * 34)); /* hauteur d'une ligne de distances */
  view = { row, low, x0, x1, left, right, top, bot, z0, sx: (right - left) / (x1 - x0), sy: (bot - top) / (SIM.H - z0) };
}
const X = x => view.left + (x - view.x0) * view.sx;
const Y = z => view.bot - (z - view.z0) * view.sy;

let tNow = 0;
function draw() {
  g.clearRect(0, 0, W, Hpx);
  g.fillStyle = '#141414'; g.fillRect(0, 0, W, Hpx);
  if (!SIM || !view) return;
  const H = SIM.H;
  // Graduations de hauteur
  g.font = '11px -apple-system, Helvetica, Arial, sans-serif'; g.textAlign = 'right'; g.textBaseline = 'middle';
  for (let z = Math.max(0, Math.ceil(view.z0 / 500) * 500); z <= H + 1; z += 500) {
    const y = Y(z); g.strokeStyle = z % 1000 === 0 ? '#2e2e2e' : '#222'; g.lineWidth = 1; g.beginPath(); g.moveTo(view.left, y); g.lineTo(view.right, y); g.stroke();
    if (z % 1000 === 0) { g.fillStyle = '#888'; g.fillText(`${fmtInt(z)} m`, view.left - 6, y); }
  }
  // Hauteurs d'ouverture
  const hos = [...new Set(SIM.paras.map(p => p.hOpen))];
  const lab = []; hos.forEach(h => { const y = Y(h); g.setLineDash([3, 5]); g.strokeStyle = '#5a4a2a'; g.beginPath(); g.moveTo(view.left, y); g.lineTo(view.right, y); g.stroke(); g.setLineDash([]);
    g.fillStyle = '#a8894f'; g.textAlign = 'left'; const t = `ouverture ${fmtInt(h)} m`; let x = view.left + 4; lab.forEach(q => { if (Math.abs(q.y - y) < 12) x = Math.max(x, q.x1 + 12); }); lab.push({ y, x1: x + g.measureText(t).width }); /* dessin bas (téléphone couché) : côte à côte au lieu de l'un sur l'autre */ g.fillText(t, x, y - 8); g.textAlign = 'right'; });
  // Sol (s'il est dans la vue)
  if (view.z0 <= 0) { g.strokeStyle = '#6a8a4a'; g.lineWidth = 2; g.beginPath(); g.moveTo(view.left, Y(0)); g.lineTo(view.right, Y(0)); g.stroke(); }
  // Vent par tranche (flèches à droite)
  const Wv = S.winds[S.windIdx].w;
  g.textAlign = 'right'; g.font = '11px -apple-system, Helvetica, Arial, sans-serif';
  for (let i = 0; i < 4; i++) { const zc = Math.max(view.z0 + 120, (i + 0.5) * H / 4), w = +Wv[i] || 0; if (!w || (i + 1) * H / 4 <= view.z0) continue;
    g.fillStyle = '#6fa8dc'; g.fillText(w > 0 ? `← ${fmt1(w)} m/s` : `${fmt1(-w)} m/s →`, view.right - 2, Y(zc)); }
  // Trajectoire de l'avion et avion
  const tP1 = Math.min(tNow, SIM.lastExit + 6);
  g.strokeStyle = '#555'; g.lineWidth = 1; g.setLineDash([2, 4]); g.beginPath(); g.moveTo(X(planeX(-4)), Y(H)); g.lineTo(X(planeX(tP1)), Y(H)); g.stroke(); g.setLineDash([]);
  if (tNow <= SIM.lastExit + 6) drawPlane(X(planeX(tNow)), Y(H), SIM.dir);
  // Largage optimisé : entre deux points de sortie, petits pointillés + segment avec le temps et la distance (vitesse sol × temps),
  // affichés au fur et à mesure des sorties
  if (SIM.opt) {
    const y0 = Y(H), ys = y0 - 11, boxes = [];
    g.save(); g.font = '700 10px -apple-system, Helvetica, Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'bottom';
    SIM.gaps.forEach((gp, i) => {
      const pa = SIM.paras[i], pb = SIM.paras[i + 1]; if (tNow < pb.te - 1e-6) return;
      const xa = X(planeX(pa.te)), xb = X(planeX(pb.te));
      g.strokeStyle = '#c8c8c8'; g.lineWidth = 1; g.setLineDash([2, 2]);
      g.beginPath(); g.moveTo(xa, y0); g.lineTo(xa, ys - 4); g.moveTo(xb, y0); g.lineTo(xb, ys - 4); g.stroke(); g.setLineDash([]);
      g.beginPath(); g.moveTo(xa, ys); g.lineTo(xb, ys); g.stroke();
      const t = `${fmtInt(gp)} s`, w = g.measureText(t).width, cx = (xa + xb) / 2; /* secondes seulement (Henri : les mètres encombraient) */
      let ly = ys - 2; for (let r = 0; r < 3 && boxes.some(b => cx - w / 2 - 2 < b[1] && cx + w / 2 + 2 > b[0] && b[2] === ly); r++) ly -= 12; // chevauchement : un cran plus haut
      boxes.push([cx - w / 2 - 2, cx + w / 2 + 2, ly]);
      outlined(t, cx, ly, '#fff');
    });
    g.restore();
  }
  // Trajectoires des paras (pointillés) jusqu'à maintenant
  SIM.paras.forEach(p => {
    if (tNow < p.te) return;
    g.strokeStyle = p.color; g.lineWidth = 1.6; g.setLineDash([4, 4]); g.beginPath();
    let first = true;
    for (const q of p.track) { if (q.t > tNow) break; const x = X(q.x), y = Y(q.z); if (first) { g.moveTo(x, y); first = false; } else g.lineTo(x, y); }
    const c = posAt(p, tNow); if (c) g.lineTo(X(c.x), Y(c.z));
    g.stroke(); g.setLineDash([]);
  });
  // Écarts horizontaux entre paras qui se suivent (v0.6.0, demande d'Henri) :
  // - rouge : pour CHAQUE couple de paras (1-2, 2-3…), la plus petite distance sous le seuil atteinte jusqu'ici (rien si le couple
  //   est toujours resté au-dessus) ; les points trop proches restent en rouge ;
  // - gris : les écarts du dernier point atteint (effacés au point suivant) ;
  // - à la fin (ouverture du dernier, l'appli se fige) : les écarts de TOUS les couples à ce moment-là, en plus des rouges.
  const redSet = new Set();
  let cur = null; SIM.samples.forEach(s => { if (s.t <= tNow + 1e-6) cur = s; });
  const minByPair = new Map();
  SIM.redPts.forEach(c => { if (c.t > tNow + 1e-6) return; redSet.add(c.k + ':' + c.i); redSet.add(c.k + ':' + (c.i + 1)); }); // tous les points trop proches en rouge
  SIM.close.forEach(c => { if (c.t > tNow + 1e-6) return; const m = minByPair.get(c.i); if (!m || c.d < m.d) minByPair.set(c.i, c); }); // distance rouge gardée : après les 10 s
  const meas = []; // dessinées APRÈS les points et les paras, sur fond sombre, pour rester lisibles sous les voiles
  // v0.6.2 : à la fin, TOUTES les distances entre paras qui se suivent, sous les paras, sur une même ligne (rouges si < seuil),
  // même si c'est la même valeur que le rouge plus haut ; le rouge « plus petite valeur » reste à l'endroit où il a eu lieu
  const isEnd = cur && cur.last, lastK = isEnd ? cur.k : -1;
  minByPair.forEach(c => { if (c.k !== lastK) meas.push([c, '#ff5a5a']); });
  if (cur) cur.pairs.forEach(c => meas.push([c, c.red ? '#ff5a5a' : '#c8c8c8']));
  const endY = isEnd ? Math.max(...cur.pos.filter(Boolean).map(q => Y(q.z))) + 24 : 0; // la ligne commune, sous le para le plus bas
  // Points numérotés (même numéro = même instant)
  SIM.samples.forEach(s => {
    if (s.t > tNow + 1e-6) return;
    s.pos.forEach((q, i) => {
      if (!q) return;
      const red = redSet.has(s.k + ':' + i), x = X(q.x), y = Y(q.z);
      g.beginPath(); g.arc(x, y, red ? 3.6 : 2.6, 0, Math.PI * 2); g.fillStyle = red ? '#ff3b3b' : SIM.paras[i].color; g.fill();
      g.lineWidth = 1; g.strokeStyle = '#000'; g.stroke();
      g.font = '10px -apple-system, Helvetica, Arial, sans-serif'; g.textAlign = 'left'; g.textBaseline = 'middle';
      outlined(s.lab, x + 5, y, red ? '#ff6b6b' : '#ddd');
    });
  });
  // Paras à leur position actuelle
  SIM.paras.forEach(p => {
    const c = posAt(p, tNow); if (!c) return;
    drawPara(X(c.x), Y(c.z), p, c.ph);
  });
  // v0.7.6 : deux segments de fin qui se recouvrent ne sont plus sur la même ligne : chacun prend la première ligne libre,
  // les lignes suivantes 34 px plus bas (sinon un 518 m recouvrait un 890 m, illisible)
  const rows = [], rowOf = new Map();
  meas.forEach(([c]) => {
    if (c.k !== lastK) return;
    const x1 = Math.min(X(c.a.x), X(c.b.x)), x2 = Math.max(X(c.a.x), X(c.b.x));
    let r = 0; while ((rows[r] || []).some(([u1, u2]) => x1 < u2 - 2 && x2 > u1 + 2)) r++;
    (rows[r] = rows[r] || []).push([x1, x2]); rowOf.set(c, r);
  });
  // v0.7.7 (Henri) : pointillés de couleur prolongés sous tous les segments jusqu'à une rangée de ronds numérotés (couleur du
  // para, numéro seul) ; un para du milieu a deux traits : sa position quand le précédent… et quand le suivant ont figé l'écart
  if (isEnd && rows.length) {
    const pts = [];
    meas.forEach(([c]) => { if (c.k !== lastK) return; [[c.a, c.i], [c.b, c.i + 1]].forEach(([q, i]) => { const x = X(q.x); if (!pts.some(p => p.i === i && Math.abs(p.x - x) < 3)) pts.push({ x, y: Y(q.z), i }); }); });
    const cy = endY + view.row * rows.length + (view.low ? 0 : 4), dy = view.low ? 13 : 16;
    pts.sort((a, b) => a.x - b.x);
    let prev = null; pts.forEach(p => { p.cy = prev && p.x - prev.x < 15 && prev.cy === cy ? cy + dy : cy; prev = p; }); // ronds trop proches : un cran plus bas
    g.save(); g.setLineDash([2, 3]); g.lineWidth = 1.4;
    pts.forEach(p => { g.strokeStyle = SIM.paras[p.i].color; g.beginPath(); g.moveTo(p.x, p.y); g.lineTo(p.x, p.cy - 7); g.stroke(); });
    g.restore();
    pts.forEach(p => {
      g.beginPath(); g.arc(p.x, p.cy, 7, 0, Math.PI * 2); g.fillStyle = SIM.paras[p.i].color; g.fill(); g.strokeStyle = '#000'; g.lineWidth = 1.2; g.stroke();
      g.font = '700 9px -apple-system, Helvetica, Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#000'; g.fillText(String(p.i + 1), p.x, p.cy + 0.5);
    });
  }
  const placed = []; meas.forEach(([c, col]) => hMeasure(c, col, placed, c.k === lastK ? endY + view.row * rowOf.get(c) : null));
  // Échelle
  const ratio = view.sy > 0 ? view.sx / view.sy : 1;
  const bar = [100, 200, 500, 1000, 2000].find(v => v * view.sx > 60) || 2000;
  const yb = view.bot + (view.low ? 16 : 14); g.strokeStyle = '#aaa'; g.lineWidth = 2; g.beginPath(); g.moveTo(view.left, yb); g.lineTo(view.left + bar * view.sx, yb); g.stroke();
  g.fillStyle = '#aaa'; g.font = '11px -apple-system, Helvetica, Arial, sans-serif'; g.textAlign = 'left'; g.textBaseline = 'middle';
  g.fillText(`${fmtInt(bar)} m · largeur ×${ratio > 10 ? (1 / ratio).toFixed(2).replace('.', ',') : fmt1(1 / ratio)}`, view.left + bar * view.sx + 8, yb);
}
// Écart horizontal : trait horizontal (à mi-hauteur des deux points) avec deux petites barres, et la distance au-dessus
// À la fin (l'appli se fige à l'ouverture du dernier) : trait et distance EN DESSOUS des deux paras (demande d'Henri),
// pour ne pas tomber sur les voiles, les pictogrammes et les numéros ; sinon à mi-hauteur entre les deux points
function hMeasure(c, col, placed, lineY) {
  const below = lineY != null;
  const ax = X(c.a.x), bx = X(c.b.x), ya = Y(c.a.z), yb = Y(c.b.z), y = below ? lineY : (ya + yb) / 2;
  g.save(); g.strokeStyle = col; g.globalAlpha = .85; g.lineWidth = 1;
  g.setLineDash([2, 3]);
  if (below) { /* v0.7.7 : à la fin, les pointillés de couleur sont tracés par draw() jusqu'aux ronds numérotés du bas */ } else { g.beginPath(); g.moveTo(ax, ya); g.lineTo(ax, y); g.moveTo(bx, yb); g.lineTo(bx, y); g.stroke(); }
  g.setLineDash([]);
  g.beginPath(); g.moveTo(ax, y); g.lineTo(bx, y); g.moveTo(ax, y - 4); g.lineTo(ax, y + 4); g.moveTo(bx, y - 4); g.lineTo(bx, y + 4); g.stroke(); g.restore();
  g.font = '700 11px -apple-system, Helvetica, Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'bottom';
  const t = `${Math.round(c.d)} m`, w = g.measureText(t).width, cx = (ax + bx) / 2;
  let ly = below ? y + 17 : y - 3; // les étiquettes ne se chevauchent pas : on décale celle qui tomberait sur une autre
  const hit = yy => (placed || []).some(b => cx - w / 2 - 3 < b.x2 && cx + w / 2 + 3 > b.x1 && yy - 13 < b.y2 && yy + 1 > b.y1);
  // à la fin : chiffre sous le trait ; s'il ne tient pas (segment trop court ou autre chiffre), AU-DESSUS du trait (Henri),
  // et seulement si c'est encore pris, plus bas
  if (below && (w + 6 > Math.abs(bx - ax) || hit(ly)) && !hit(y - 4)) ly = y - 4;
  else for (let n = 0; n < 8 && hit(ly); n++) ly += below ? 15 : -15;
  if (placed) placed.push({ x1: cx - w / 2 - 3, x2: cx + w / 2 + 3, y1: ly - 13, y2: ly + 1 });
  g.fillStyle = 'rgba(17,17,17,.85)'; g.fillRect(cx - w / 2 - 3, ly - 13, w + 6, 14);
  outlined(t, cx, ly, col);
}
function outlined(txt, x, y, col) { g.lineWidth = 3; g.strokeStyle = 'rgba(0,0,0,.85)'; g.lineJoin = 'round'; g.strokeText(txt, x, y); g.fillStyle = col; g.fillText(txt, x, y); }
function drawPlane(x, y, dir) {
  g.save(); g.translate(x, y); g.scale(dir, 1);
  g.fillStyle = '#e8e8e8'; g.strokeStyle = '#000'; g.lineWidth = 1;
  g.beginPath(); g.moveTo(16, 0); g.lineTo(9, -3); g.lineTo(-12, -3); g.lineTo(-16, -9); g.lineTo(-19, -9); g.lineTo(-17, -2); g.lineTo(-17, 2); g.lineTo(9, 3); g.closePath(); g.fill(); g.stroke();
  g.fillStyle = '#bbb'; g.beginPath(); g.moveTo(2, 0); g.lineTo(-4, 9); g.lineTo(-8, 9); g.lineTo(-5, 0); g.closePath(); g.fill(); g.stroke();
  g.restore();
}
function drawPara(x, y, p, ph) {
  if (ph === 'canopy' || ph === 'open') { // voile
    g.beginPath(); g.ellipse(x, y - 11, 9, 4.5, 0, Math.PI, 0); g.fillStyle = p.color; g.fill(); g.strokeStyle = '#000'; g.lineWidth = 1; g.stroke();
    g.beginPath(); g.moveTo(x - 8, y - 11); g.lineTo(x, y); g.lineTo(x + 8, y - 11); g.strokeStyle = p.color; g.stroke();
  }
  drawPicto(p.type, x, y + 18, 24, p.color); // v0.8.0 : pictogramme centré SOUS le numéro (voile au-dessus, E d'élève en dessous)
  g.beginPath(); g.arc(x, y, 6.5, 0, Math.PI * 2); g.fillStyle = p.color; g.fill(); g.strokeStyle = '#000'; g.lineWidth = 1.2; g.stroke();
  g.font = '700 9px -apple-system, Helvetica, Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#000';
  g.fillText(String(p.i + 1), x, y + 0.5);
}

// ---------- Animation : lecture / pause (un seul bouton), stop ; le ralenti se fait avec la barre d'avancement ----------
let playing = false, lastTs = 0;
function frame(ts) {
  const dtR = lastTs ? Math.min(0.1, (ts - lastTs) / 1000) : 0; lastTs = ts;
  if (playing && SIM) {
    tNow += dtR * Math.max(0.1, +S.play || 5);
    if (tNow >= SIM.tEnd) { tNow = SIM.tEnd; playing = false; }
    draw(); syncCtrl();
  }
  requestAnimationFrame(frame);
}
// Barre d'avancement : avance pendant la lecture ; on la fait glisser pour revenir en arrière ou avancer, et au relâché c'est en pause
const scrub = $('scrub');
// barre tirée au bout : on se cale exactement sur la fin (le pas de 0,1 s de la barre tombait juste avant, et les distances
// de l'ouverture ne s'affichaient pas)
scrub.addEventListener('input', () => { playing = false; const e = SIM ? SIM.tEnd : 0, v = +scrub.value; tNow = v >= e - 0.15 ? e : Math.max(0, Math.min(e, v)); draw(); syncCtrl(); });
let scrubbing = false;
scrub.addEventListener('pointerdown', () => { scrubbing = true; playing = false; syncCtrl(); });
['pointerup', 'pointercancel', 'change'].forEach(ev => scrub.addEventListener(ev, () => { scrubbing = false; playing = false; syncCtrl(); })); // relâché : pause
function syncCtrl() {
  if (SIM) { scrub.max = SIM.tEnd; if (!scrubbing) scrub.value = tNow; }
  // un seul bouton : ▶ quand c'est arrêté, ⏸ pendant la lecture
  const ic = playing ? '⏸' : '▶'; if ($('bPlay').textContent !== ic) $('bPlay').textContent = ic;
  // texte de longueur constante (toujours une décimale, vitesse toujours affichée) : la ligne du haut ne doit plus sauter
  const tTxt = (Math.round(tNow * 10) / 10).toFixed(1).replace('.', ',').padStart(5, '\u2007'), spd = `×${fmt1(+S.play || 5)}`;
  const txt = SIM ? `${tTxt} s · ${playing ? spd : '⏸'}` : '';
  if ($('clock').textContent !== txt) $('clock').textContent = txt;
}
$('bPlay').addEventListener('click', () => {
  if (playing) { playing = false; } else { if (SIM && tNow >= SIM.tEnd) tNow = 0; playing = true; }
  syncCtrl();
});
$('bStop').addEventListener('click', () => { playing = false; tNow = 0; draw(); syncCtrl(); });

// ---------- Panneau de réglages ----------
function openSheet() { $('sheet').classList.remove('hidden'); renderSheet(); }
function closeSheet() { $('sheet').classList.add('hidden'); }
$('btnSetup').addEventListener('click', () => $('sheet').classList.contains('hidden') ? openSheet() : closeSheet());
$('sheetClose').addEventListener('click', closeSheet);
document.querySelectorAll('.tabs [data-tab]').forEach(b => b.addEventListener('click', () => {
  document.querySelectorAll('.tabs [data-tab]').forEach(x => x.classList.toggle('on', x === b));
  document.querySelectorAll('.tab').forEach(t => t.classList.toggle('hidden', t.id !== 'tab-' + b.dataset.tab));
}));
// ---------- Configurations enregistrées (menu sous le bouton Largage) ----------
// Une configuration = paras (ordre et types), vent (nom + valeurs), sens, vitesse, hauteur, temps entre sorties (ou Auto)
if (!Array.isArray(S.configs)) S.configs = [];
// v0.7.3 : configurations de base (demandées par Henri), toujours en tête du menu, dans cet ordre, non supprimables.
// Face au vent, 70 kt, 4 000 m, temps entre sorties Auto. FF = vertical, VR = à plat.
const BUILTIN = (() => {
  const W = n => clone(DEF.winds.find(w => w.name === n)), nul = 'Vent nul', cst = 'Vent constant 5 m/s', dec = 'Vent décroissant';
  const P = s => s.split(' ').map(t => ({ type: { FF: 'vertical', VR: 'plat', E: 'eleve' }[t] }));
  const C = (name, paras, wind) => ({ name, paras: P(paras), wind: W(wind), dir: 'R', speed: 70, height: 4000, sep: null, builtin: true });
  return [
    C('Démo', 'VR VR', nul),
    C('FF puis VR · vent nul', 'FF VR', nul),
    C('VR puis FF · vent nul', 'VR FF', nul),
    C('FF puis VR · vent constant', 'FF VR', cst),
    C('VR puis FF · vent constant', 'VR FF', cst),
    C('FF puis VR · vent décroissant', 'FF VR', dec),
    C('VR puis FF · vent décroissant', 'VR FF', dec),
    C('FF, 2 VR, élève, FF · vent décroissant', 'FF VR VR E FF', dec),
    C('2 VR, FF, élève, FF · vent décroissant', 'VR VR FF E FF', dec),
    C('FF puis élève · vent décroissant', 'FF E', dec),
    C('Élève puis FF · vent décroissant', 'E FF', dec),
    C('2 VR, élève, 2 FF · vent décroissant', 'VR VR E FF FF', dec)
  ];
})();
// v0.7.9 : configuration en cours gardée (S.cfgName) même après une modification (S.cfgDirty → « (modifiée) »)
if (typeof S.cfgName !== 'string') S.cfgName = null;
function renderConfigs() {
  const sel = $('cfgSel'); sel.innerHTML = '';
  const add = (v, t, dis) => { const o = document.createElement('option'); o.value = v; o.textContent = t; if (dis) o.disabled = true; sel.append(o); };
  add('', 'Configs', false); // libellé court : « Configurations » ne tenait pas sur l'iPhone
  BUILTIN.forEach((c, i) => add('b' + i, c.name));
  if (S.configs.length) add('sep0', '──────────', true);
  S.configs.forEach((c, i) => add('c' + i, c.name));
  add('sep', '──────────', true);
  add('save', '＋ Enregistrer la configuration actuelle…');
  const n = S.cfgName, mine = S.configs.findIndex(c => c.name === n), base = BUILTIN.findIndex(c => c.name === n);
  if (mine >= 0) add('del', `🗑 Supprimer « ${n} »`); // les configurations de base ne se suppriment pas
  sel.value = mine >= 0 ? 'c' + mine : base >= 0 ? 'b' + base : ''; // la configuration en cours en surbrillance dans la liste
  const lbl = $('cfgLbl'), known = mine >= 0 || base >= 0;
  lbl.textContent = known ? n + (S.cfgDirty ? ' (modif.)' : '') : 'Configs';
  lbl.classList.toggle('dirty', known && !!S.cfgDirty);
  if (known && S.cfgDirty) sel.value = ''; /* 28/12/2026 : sinon rechoisir la même configuration ne la rechargeait pas */
}
function currentConfig(name) {
  const w = S.winds[S.windIdx] || S.winds[0];
  return { name, paras: clone(S.paras), wind: { name: w.name, w: w.w.slice() }, dir: S.dir, speed: S.speed, height: S.height, sep: S.sep };
}
function loadConfig(c) {
  S.paras = clone(c.paras); S.dir = c.dir; S.speed = c.speed; S.height = c.height; S.sep = c.sep;
  let j = S.winds.findIndex(w => w.name === c.wind.name && w.w.join() === c.wind.w.join());
  if (j < 0) j = S.winds.findIndex(w => w.name === c.wind.name);
  if (j < 0) { S.winds.push(clone(c.wind)); j = S.winds.length - 1; } else S.winds[j].w = c.wind.w.slice(); // le vent tel qu'il était enregistré
  S.windIdx = j; changed(); S.cfgName = c.name; S.cfgDirty = false; save(); renderConfigs();
  if (!$('sheet').classList.contains('hidden')) renderSheet();
}
$('cfgSel').addEventListener('change', async e => {
  const v = e.target.value;
  if (v[0] === 'c' || v[0] === 'b') { loadConfig((v[0] === 'b' ? BUILTIN : S.configs)[+v.slice(1)]); return; } /* pas de message : le menu affiche déjà le nom (et le message cachait les distances du bas) */
  if (v === 'save') {
    renderConfigs();
    const n = await ask('Nom de cette configuration (ex. « FF devant les VR, vent fort ») :', ''); if (!n) { renderConfigs(); return; }
    if (BUILTIN.some(c => c.name === n)) { toast('Ce nom est celui d\'une configuration de base : choisis-en un autre'); return; }
    const k = S.configs.findIndex(c => c.name === n);
    if (k >= 0 && !(await ask(`« ${n} » existe déjà : la remplacer ?`))) return;
    if (k >= 0) S.configs[k] = currentConfig(n); else S.configs.push(currentConfig(n));
    S.cfgName = n; S.cfgDirty = false; save(); renderConfigs(); toast('Configuration enregistrée'); return;
  }
  if (v === 'del') {
    const n = S.cfgName; renderConfigs();
    if (!(await ask(`Supprimer la configuration « ${n} » ?`))) return;
    S.configs = S.configs.filter(c => c.name !== n); S.cfgName = null; save(); renderConfigs(); toast('Configuration supprimée'); return;
  }
  renderConfigs();
});
/* v0.12.1 : changer le sens de largage (face au vent / vent dans le dos) ne marque pas la configuration « (modif.) » :
   c'est une bascule qu'on fait pendant le cours, pas une modification de la configuration enregistrée. */
function dirChanged() { const d = S.cfgDirty; changed(); S.cfgDirty = d; save(); renderConfigs(); }
function changed(keepTime) { if (!keepTime && S.cfgName) S.cfgDirty = true; save(); renderStrip(); simulate(); if (!keepTime) { tNow = 0; playing = false; } else tNow = Math.min(tNow, SIM.tEnd); draw(); syncCtrl(); syncSummary(); renderConfigs(); syncOpt(); }

function renderParas() {
  const ul = $('paraList'); ul.innerHTML = '';
  if (!S.paras.length) ul.innerHTML = '<li class="hint">Aucun para : ajoute-en un.</li>';
  S.paras.forEach((p, i) => {
    const li = document.createElement('li'); li.dataset.i = i;
    li.innerHTML = `<span class="hdl">≡</span><span class="num" style="color:${COLORS[i % COLORS.length]}">${i + 1}</span>
      <button class="type" title="${TYPE_NAMES[p.type]} : appuyer pour changer">${pictoSVG(p.type, 34)}</button><button class="del" title="Retirer">✕</button>`;
    li.querySelector('.type').onclick = () => { p.type = NEXT_TYPE[p.type] || 'plat'; renderParas(); changed(); };
    li.querySelector('.del').onclick = () => { S.paras.splice(i, 1); renderParas(); changed(); };
    dragHandle(li.querySelector('.hdl'), li);
    ul.append(li);
  });
}
// Glisser ≡ pour changer l'ordre de sortie
function dragHandle(h, li) {
  h.addEventListener('pointerdown', e => {
    e.preventDefault(); h.setPointerCapture(e.pointerId);
    const ul = $('paraList'), items = [...ul.children], from = items.indexOf(li), hgt = li.getBoundingClientRect().height, y0 = e.clientY;
    let to = from; li.classList.add('drag');
    const move = ev => {
      const dy = ev.clientY - y0; li.style.transform = `translateY(${dy}px)`;
      to = Math.max(0, Math.min(items.length - 1, from + Math.round(dy / hgt)));
    };
    const up = () => {
      h.removeEventListener('pointermove', move); h.removeEventListener('pointerup', up); h.removeEventListener('pointercancel', up);
      li.classList.remove('drag'); li.style.transform = '';
      if (to !== from) { const [p] = S.paras.splice(from, 1); S.paras.splice(to, 0, p); changed(); }
      renderParas();
    };
    h.addEventListener('pointermove', move); h.addEventListener('pointerup', up); h.addEventListener('pointercancel', up);
  });
}
$('addPara').addEventListener('click', () => { S.paras.push({ type: 'plat' }); renderParas(); changed(); });
$('clearParas').addEventListener('click', async () => { if (await ask('Retirer tous les paras ?')) { S.paras = []; renderParas(); changed(); } });

// v0.14.0 : seuls ces champs font partie d'une configuration ; les Paramètres ne la marquent plus « (modif.) »
const CFG_INPUTS = ['p_speed', 'p_height', 'p_sep'];
function bindNum(id, get, set, keepTime) {
  const el = $(id);
  el.addEventListener('change', () => { const v = num(el.value); if (isNaN(v) || v < 0) { fillInputs(); return; } set(v); fillInputs(); if (keepTime || CFG_INPUTS.includes(id)) changed(keepTime); else dirChanged(); });
  el.addEventListener('keydown', e => { if (e.key === 'Enter') el.blur(); });
  el._get = get;
}
const inputs = [];
function reg(id, get, set, keepTime) { bindNum(id, get, set, keepTime); inputs.push(id); }
reg('p_speed', () => S.speed, v => { S.speed = Math.max(20, v); });
reg('p_height', () => S.height, v => { S.height = Math.max(1600, v); });
reg('p_sep', () => sepNow(), v => { S.sep = Math.max(1, v); });
reg('p_vz', () => S.vz, v => { S.vz = Math.max(1, v); });
reg('p_openLoss', () => S.openLoss, v => { S.openLoss = Math.max(10, v); });
reg('p_gap', () => S.gap, v => { S.gap = Math.max(10, v); });
reg('p_redGap', () => S.redGap, v => { S.redGap = Math.max(10, v); });
reg('p_ruleAdd', () => S.ruleAdd, v => { S.ruleAdd = v; });
reg('p_ruleKt', () => S.ruleKt, v => { S.ruleKt = Math.max(0.5, v); });
reg('p_simplePct', () => S.simplePct, v => { S.simplePct = v; });
reg('p_countAfter', () => S.countAfter, v => { S.countAfter = v; });
reg('p_dot', () => S.dot, v => { S.dot = Math.max(1, v); });
reg('p_play', () => S.play, v => { S.play = Math.max(0.2, v); }, true);
['vertical', 'plat', 'eleve'].forEach(t => ['vt', 'd10', 'hOpen'].forEach(k => reg(`t_${t}_${k}`, () => S.types[t][k], v => { S.types[t][k] = Math.max({ vt: 5, d10: 10, hOpen: 50 }[k], v); }))); /* 28/12/2026 : 0 affiché mais remplacé en douce dans le calcul */
function fillInputs() {
  inputs.forEach(id => { const el = $(id); if (document.activeElement !== el) el.value = fmt1(el._get()); });
  $('sepAuto').classList.toggle('primary', S.sep == null);
  const head = -(S.dir === 'R' ? 1 : -1) * windAt((+S.height || 4000) - 1); // > 0 : vent de face à la hauteur de largage
  const wTxt = Math.abs(head) < 0.05 ? 'sans vent' : `vent ${head > 0 ? 'de face' : 'arrière'} ${fmt1(Math.abs(head))} m/s`;
  $('sepHint').textContent = `Auto : ${autoSep()} s = ${fmtInt(+S.gap || 300)} m à ${fmtInt(groundSpeed() / KT)} kt sol (${fmtInt(S.speed)} kt, ${wTxt})`;
  $('dirL').classList.toggle('on', S.dir !== 'R'); $('dirR').classList.toggle('on', S.dir === 'R');
}
$('sepAuto').addEventListener('click', () => { S.sep = null; fillInputs(); changed(); });
$('dirL').addEventListener('click', () => { S.dir = 'L'; fillInputs(); dirChanged(); });
$('dirR').addEventListener('click', () => { S.dir = 'R'; fillInputs(); dirChanged(); });
document.querySelectorAll('#optBox .opt').forEach(b => b.addEventListener('click', () => { // un seul actif ; réappui = uniforme
  S.optMode = S.optMode === b.dataset.m ? null : b.dataset.m; save(); simulate(); tNow = 0; playing = false; draw(); syncCtrl(); syncSummary(); fillInputs(); syncOpt();
}));
function renderStrip() { // pictogrammes des paras sous le menu Configs
  const html = S.paras.map((p, i) => `<span style="color:${COLORS[i % COLORS.length]}">${pictoSVG(p.type, 17)}</span>`).join('');
  if ($('paraStrip').innerHTML !== html) $('paraStrip').innerHTML = html;
}
function syncOpt() {
  // v0.14.0 : le texte des deux règles suit les Paramètres
  const T = { rule: [`+${fmt1(+S.ruleAdd)} s +1 s / ${fmt1(+S.ruleKt)} kt`, `FF devant un para plus lent : + ${fmt1(+S.ruleAdd)} s, + 1 s par ${fmt1(+S.ruleKt)} kt d'écart entre le vent en haut et au sol`],
    simple: [`+${fmt1(+S.simplePct)} %`, `FF devant un para plus lent : temps de base + ${fmt1(+S.simplePct)} %`] };
  Object.keys(T).forEach(m => { const b = document.querySelector(`#optBox .opt[data-m="${m}"]`); b.querySelector('small').textContent = T[m][0]; b.title = T[m][1]; });
  document.querySelectorAll('#optBox .opt').forEach(b => b.classList.toggle('on', S.optMode === b.dataset.m));
}
$('bDir').addEventListener('click', () => { S.dir = S.dir === 'R' ? 'L' : 'R'; fillInputs(); dirChanged(); });
$('resetParams').addEventListener('click', async () => {
  if (!(await ask('Remettre les paramètres des chuteurs, sous voile, des règles et d\'affichage aux valeurs par défaut ?'))) return;
  ['vz', 'openLoss', 'gap', 'redGap', 'ruleAdd', 'ruleKt', 'simplePct', 'countAfter', 'dot', 'play'].forEach(k => { S[k] = DEF[k]; }); S.types = clone(DEF.types); fillInputs(); dirChanged();
});

// Vents enregistrés : une liste de profils (4 tranches) pour montrer ce qu'on veut en cours
function renderWinds() {
  const f = document.activeElement; /* 28/12/2026 : une case de vent est en cours de saisie : on met les textes à jour sans la recréer (avant : il fallait toucher deux fois la case suivante) */
  if (f && f.closest && f.closest('#windLayers') && $('windLayers').dataset.i === String(S.windIdx)) {
    const w = S.winds[S.windIdx].w, H = +S.height || 4000;
    [...$('windLayers').children].forEach((row, n) => { const i = 3 - n, inp = row.querySelector('input'); if (inp !== f) inp.value = fmt1(+w[i] || 0); row.querySelector('span').textContent = `${fmtInt(i * H / 4)} – ${fmtInt((i + 1) * H / 4)} m`; row.querySelector('small').textContent = `m/s · ${Math.round((+w[i] || 0) / KT)} kt`; });
    windHint(); return;
  }
  const sel = $('windSel'); sel.innerHTML = '';
  S.winds.forEach((w, i) => { const o = document.createElement('option'); o.value = i; o.textContent = w.name; sel.append(o); });
  sel.value = S.windIdx;
  const box = $('windLayers'), H = +S.height || 4000, w = S.winds[S.windIdx].w; box.innerHTML = ''; box.dataset.i = S.windIdx;
  for (let i = 3; i >= 0; i--) {
    const row = document.createElement('div'); row.className = 'wl';
    row.innerHTML = `<span>${fmtInt(i * H / 4)} – ${fmtInt((i + 1) * H / 4)} m</span><input inputmode="decimal" value="${fmt1(+w[i] || 0)}"><small>m/s · ${Math.round((+w[i] || 0) / KT)} kt</small>`;
    const inp = row.querySelector('input');
    inp.addEventListener('change', () => { const v = num(inp.value); if (!isNaN(v)) w[i] = v; setTimeout(() => { inp.value = fmt1(+w[i] || 0); renderWinds(); changed(); }, 0); /* après le passage à la case suivante */ });
    inp.addEventListener('keydown', e => { if (e.key === 'Enter') inp.blur(); });
    box.append(row);
  }
  windHint();
}
function windHint() {
  const vg = SIM ? SIM.vpg : 0;
  $('windHint').textContent = SIM ? `Vitesse sol de l'avion : ${fmtInt(Math.abs(vg) / KT)} kt (${fmt1(Math.abs(vg))} m/s) → ${fmtInt(Math.abs(vg) * SIM.sep)} m entre deux sorties au moment de sortir. Une valeur négative = vent de la gauche.` : '';
}
$('windSel').addEventListener('change', e => { S.windIdx = +e.target.value; renderWinds(); changed(); });
// v0.7.1 : boutons « Enregistrer sous… » / « Supprimer ce vent » retirés (Henri veut enregistrer la configuration complète, menu Configs)
function renderSheet() { renderParas(); fillInputs(); renderWinds(); }
document.querySelectorAll('th[data-picto]').forEach(th => th.insertAdjacentHTML('afterbegin', pictoSVG(th.dataset.picto, 26)));
function syncSummary() {
  if (!SIM) return;
  // v0.5.5 : plus de résumé en haut, un bouton « Sens de largage » avec une flèche dans le sens de vol de l'avion ; appui = changer de sens
  const fl = S.dir === 'R' ? 1 : -1; // v0.7.0 : un avion (pointé dans le sens de vol) au-dessus de la flèche, plus de texte
  const ic = `<svg viewBox="-20 -10 40 20" width="58" height="29"><g transform="scale(${fl},1)" stroke="#000" stroke-width="1" fill="#e8e8e8"><path d="M16 0L9 -3L-12 -3L-16 -9L-19 -9L-17 -2L-17 2L9 3Z"/><path fill="#bbb" d="M2 0L-4 9L-8 9L-5 0Z"/></g></svg>` +
    `<svg viewBox="0 0 60 14" width="72" height="17"><path d="${S.dir === 'R' ? 'M4 7H55M47 1.5L55 7L47 12.5' : 'M56 7H5M13 1.5L5 7L13 12.5'}" fill="none" stroke="#4fc3f7" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
  // v0.7.2 : sous la flèche, l'espacement entre les sorties : ↔ temps / distance parcourue par l'avion (vitesse sol × temps)
  // v0.8.2 (Henri) : le bouton garde toujours la consigne de base (largage uniforme), même en mode Optimisé
  const gapTxt = `↔\u00a0${fmt1(SIM.sep)}\u00a0s / ${fmtInt(Math.abs(SIM.vpg) * SIM.sep)}\u00a0m` /* espaces insécables : sur petit écran, retour à la ligne seulement après le « / » */, key = S.dir + gapTxt;
  if ($('bDir').dataset.k !== key) { $('bDir').innerHTML = ic + `<span class="gap">${gapTxt}</span>`; $('bDir').dataset.k = key; $('bDir').title = S.dir === 'R' ? 'Face au vent (appuyer pour vent dans le dos)' : 'Vent dans le dos (appuyer pour face au vent)'; }
  if (!$('sheet').classList.contains('hidden')) { renderWinds(); fillInputs(); } // Auto suit le vent : temps entre sorties à jour
}

// ---------- Boîte de dialogue et messages ----------
function ask(text, def) {
  return new Promise(res => {
    $('dlgText').textContent = text; $('dlgInput').value = def || ''; $('dialog').classList.remove('hidden');
    $('dlgInput').classList.toggle('hidden', def === undefined);
    const done = v => { $('dialog').classList.add('hidden'); $('dlgOk').onclick = $('dlgCancel').onclick = null; res(v); };
    $('dlgOk').onclick = () => done(def === undefined ? true : $('dlgInput').value.trim());
    $('dlgCancel').onclick = () => done(null);
    if (def !== undefined) setTimeout(() => $('dlgInput').focus(), 50);
  });
}
let toastT;
function toast(t) { const el = $('toast'); el.textContent = t; el.classList.remove('hidden'); clearTimeout(toastT); toastT = setTimeout(() => el.classList.add('hidden'), 2600); }
// iOS : après le clavier, remettre la page en place (sinon les appuis tombent à côté)
document.addEventListener('focusout', () => setTimeout(() => window.scrollTo(0, 0), 50));

// ---------- Démarrage ----------
$('ver').textContent = VERSION;
simulate(); resize(); syncCtrl(); syncSummary(); renderConfigs(); syncOpt(); renderStrip();
window.addEventListener('resize', () => setTimeout(resize, 120));
requestAnimationFrame(frame);

/* Mise à jour automatique (comme les autres applis) : jamais pendant une question, une saisie (v0.14.1 : le clavier se fermait et le chiffre tapé était perdu)
   ou une animation commencée et pas finie, même en pause (choix de Claude : elle repartait du début en plein cours). Le curseur garde le focus : il ne compte pas comme une saisie. */
function busyNow() {
  const d = $('dialog'), a = document.activeElement;
  return !!(d && !d.classList.contains('hidden')) || !!(a && /^(INPUT|SELECT|TEXTAREA)$/.test(a.tagName) && a.type !== 'range') || playing || scrubbing || !!(SIM && tNow > 0 && tNow < SIM.tEnd);
}
if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) {
  const hadController = !!navigator.serviceWorker.controller;
  let reloading = false;
  const reloadWhenFree = () => { if (busyNow()) { setTimeout(reloadWhenFree, 400); return; } location.reload(); };
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (hadController && !reloading) { reloading = true; reloadWhenFree(); } });
  navigator.serviceWorker.register('sw.js').then(reg => {
    document.addEventListener('visibilitychange', () => { if (!document.hidden) reg.update().catch(() => {}); });
  }).catch(() => {});
}

/* Titres de paragraphe (h3) collés sous les onglets quand on fait défiler le menu (21 nov. 2026, commun à toutes les applis) */
(function () {
  const s = document.getElementById('sheet'), t = s && s.querySelector('.tabs'); if (!t) return;
  const f = () => { if (t.offsetHeight) s.style.setProperty('--h3top', ((parseFloat(getComputedStyle(t).top) || 0) + t.offsetHeight) + 'px'); };
  if (window.ResizeObserver) new ResizeObserver(f).observe(t); window.addEventListener('resize', f); f();
})();
