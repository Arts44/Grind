// ══════════════════════════════════════════════════════════════════════
//  Le tracé d'un circuit — D498 (Arthur, 28/11 00:21 : « je veux des
//  circuits comme ça, c'est tellement plus beau »). Le seul composant de
//  tracé du web (l'iPhone : Rente/Design/TraceCircuit.swift, le même
//  dessin). Le langage des cartes officielles de la F1, sans leurs
//  marques : la piste épaisse et noire, bordée ; ses trois secteurs en
//  couleur (S1 rouge, S2 bleu, S3 ambre : les pastilles S1/S2/S3 du
//  direct) ; les virages numérotés en pastilles noires rondes ; le damier
//  du départ et les chevrons du sens de course ; les zones DRS en vert
//  hachuré le long de la piste et le speed trap en pastille (F1 et F2).
//  Une spéciale de rallye : la version simple (le départ, les deux
//  points intermédiaires, l'arrivée).
//
//  D498 suite (Arthur, 28/11) : chaque circuit orienté comme sa carte
//  officielle (les points de Traces.json sont déjà tournés : `rot`) ;
//  les zones nommées selon la catégorie : « Aileron mobile » en F1 (la
//  F1 de 2026 n'a plus de DRS), « DRS » en F2 ; la fiche les montre
//  toujours (le nom de la F1 si le circuit est à son calendrier) ; une
//  vignette (sans numéros, en cache) dans la liste des records.
//
//  Tout ce qui se calcule l'est une fois (scripts/d498-traces.py, puis un
//  cache ici, par tracé et par taille) : l'animation du direct ne bouge
//  que les pions (`placerPions`), jamais le tracé.
// ══════════════════════════════════════════════════════════════════════
import { TRACES } from "./traces-donnees.js?v=2c32ab4c";

/** Les couleurs des secteurs (les pastilles S1/S2/S3 du direct : css/pages/course.css, --s1, --s2, --s3). */
export const COULEURS_SECTEURS = ["#E5484D", "#3E9BFF", "#E9B949"];

const OVALE = Array.from({ length: 96 }, (_, k) => { const t = (k / 96) * 2 * Math.PI; return [0.5 - 0.45 * Math.sin(t), 0.5 + 0.3 * Math.cos(t)]; });
const LIGNE = Array.from({ length: 40 }, (_, k) => { const x = k / 39; return [0.05 + 0.9 * x, 0.5 + 0.15 * Math.sin(x * 3 * Math.PI)]; });

/** Le tracé d'un lieu (scripts/d469-traces.py, d498-traces.py) ; sans tracé, l'ovale de secours (une spéciale : une ligne). */
export function traceDe(id, ouvert = false) {
  const t = TRACES.traces?.[id];
  if (t?.p?.length >= 3) return { id, ...t, ouvert: !!t.ouvert, osm: !!t.osm };
  return { id: ouvert ? "_ligne" : "_ovale", p: ouvert ? LIGNE : OVALE, ouvert, osm: false };
}

/** Le point du tracé à cette fraction du tour (les points sont à distance égale). */
export function positionTrace(t, f) {
  const p = t.p, n = t.ouvert ? p.length - 1 : p.length;
  const x = Math.min(Math.max(f, 0), 1) * n, i = Math.min(Math.floor(x), n - 1);
  const a = p[i], b = p[(i + 1) % p.length], u = x - i;
  return [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u];
}

// Les tailles : « grand » (la carte du direct, la fiche : les numéros, les zones) ; « mini » (le petit cadre du direct, les
// spéciales d'une fiche) ; « vignette » (la liste des records : 44 px, une piste plus épaisse, ni chevrons ni limites).
const TAILLES = {
  grand: { m: 17, e: 106, w: 4.8, bord: 1.0, r: 3.8, police: 4.1, drs: 5.4 },
  mini: { m: 8, e: 124, w: 6.5, bord: 1.4, r: 0, police: 0, drs: 0 },
  vignette: { m: 10, e: 120, w: 11, bord: 3, r: 0, police: 0, drs: 0, simple: true },
};
const cache = new Map();

/** Le tracé lissé (Catmull-Rom), quatre points par segment : les sous-chemins des secteurs et du DRS en sont des morceaux. */
function lisse(t) {
  const p = t.p, n = p.length, out = [], pas = 4;
  const P = (k) => (t.ouvert ? p[Math.max(0, Math.min(n - 1, k))] : p[((k % n) + n) % n]);
  const fin = t.ouvert ? n - 1 : n;
  for (let i = 0; i < fin; i++) {
    const p0 = P(i - 1), p1 = P(i), p2 = P(i + 1), p3 = P(i + 2);
    for (let s = 0; s < pas; s++) {
      const u = s / pas, u2 = u * u, u3 = u2 * u;
      out.push([0, 1].map((c) => 0.5 * (2 * p1[c] + (-p0[c] + p2[c]) * u + (2 * p0[c] - 5 * p1[c] + 4 * p2[c] - p3[c]) * u2 + (-p0[c] + 3 * p1[c] - 3 * p2[c] + p3[c]) * u3)));
    }
  }
  out.push(t.ouvert ? p[n - 1] : out[0]);
  return out; // out[k] : la fraction k / (out.length - 1)
}

const fmt = (x) => x.toFixed(1);
/** Le morceau du tracé lissé entre deux fractions (une zone qui passe la ligne : par-dessus le départ). */
function morceau(L, f0, f1, Q) {
  const n = L.length - 1, a = Math.round(f0 * n), b0 = Math.round(f1 * n), b = b0 < a ? b0 + n : b0, pts = [];
  for (let k = a; k <= b; k++) pts.push(Q(L[k > n ? k - n : k])); // L[n] : la fin (une spéciale), le départ (une boucle)
  return pts.length > 1 ? `M${pts.map(([x, y]) => `${fmt(x)} ${fmt(y)}`).join("L")}` : "";
}

/** Le SVG du tracé (sans pions), en cache. `zones` : le nom des zones dessinées (« Aileron mobile », « DRS » : `zonesDe`,
 *  `zonesFiche`), rien sans elles ; `taille` : « grand », « mini » ou « vignette ». */
export function svgTrace(t, { taille = "grand", zones = null } = {}) {
  const drs = !!zones;
  const cle = `${t.id}|${taille}|${drs ? 1 : 0}`;
  if (cache.has(cle)) return cache.get(cle);
  const T = TAILLES[taille] ?? TAILLES.grand;
  const Q = ([x, y]) => [T.m + x * T.e, T.m + y * T.e];
  const L = lisse(t);
  const tout = morceau(L, 0, t.ouvert ? 1 : 0.99999, Q) + (t.ouvert ? "" : "Z");
  const couches = [];
  // Le DRS : un large trait vert en tirets, sous la piste : il dépasse des deux côtés, en hachures.
  if (drs && T.drs && t.drs?.length) {
    couches.push(`<g class="tc-drs" stroke-width="${fmt(T.w + T.drs)}">${t.drs.map(([a, b]) => `<path d="${morceau(L, a, b, Q)}"/>`).join("")}</g>`);
  }
  couches.push(`<path class="tc-bord" d="${tout}" stroke-width="${fmt(T.w + 2 * T.bord)}"/>`);
  couches.push(`<path class="tc-piste" d="${tout}" stroke-width="${fmt(T.w)}"/>`);
  // Les secteurs : un filet de couleur au milieu de la piste (une spéciale : un filet clair, sans secteurs numérotés).
  const s = t.s?.length === 2 ? t.s : [1 / 3, 2 / 3];
  // D498 (Arthur, 28/11) : la vignette d'une liste, une piste blanche (plus calme) : le filet clair, sans couleurs de secteurs.
  if (t.ouvert || T.simple) couches.push(`<path class="tc-filet" d="${tout}" stroke-width="${fmt(T.w * 0.26)}"/>`);
  else {
    const bornes = [0, s[0], s[1], 0.99999];
    couches.push(`<g class="tc-secteurs" stroke-width="${fmt(T.w * 0.3)}">${[0, 1, 2].map((k) => `<path d="${morceau(L, bornes[k], bornes[k + 1], Q)}" stroke="${COULEURS_SECTEURS[k]}"/>`).join("")}</g>`);
  }
  // Le départ (et l'arrivée d'une spéciale) : un damier en travers de la piste ; les limites des secteurs : un trait fin.
  const trav = (f) => { const a = Q(positionTrace(t, Math.max(0, f - 0.004))), b = Q(positionTrace(t, Math.min(1, f + 0.004)));
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return { c: Q(positionTrace(t, f)), tx: (b[0] - a[0]) / l, ty: (b[1] - a[1]) / l }; };
  const damier = (f) => {
    const { c, tx, ty } = trav(f), larg = T.w + 2 * T.bord, cote = larg / 4, ang = (Math.atan2(ty, tx) * 180) / Math.PI;
    let cases = "";
    for (let i = 0; i < 2; i++) for (let j = 0; j < 4; j++) cases += `<rect x="${fmt(-cote + i * cote)}" y="${fmt(-larg / 2 + j * cote)}" width="${fmt(cote)}" height="${fmt(cote)}" fill="${(i + j) % 2 ? "#0A0A0A" : "#F4F2EE"}"/>`;
    return `<g transform="translate(${fmt(c[0])} ${fmt(c[1])}) rotate(${fmt(ang)})">${cases}</g>`;
  };
  const limite = (f) => { const { c, tx, ty } = trav(f), h = (T.w + 2 * T.bord) / 2;
    return `<line class="tc-limite" x1="${fmt(c[0] - ty * h)}" y1="${fmt(c[1] + tx * h)}" x2="${fmt(c[0] + ty * h)}" y2="${fmt(c[1] - tx * h)}"/>`; };
  if (T.simple) { // la vignette : la piste et ses secteurs, rien d'autre (illisible à 44 px)
    const svg = couches.join("");
    cache.set(cle, svg);
    return svg;
  }
  if (!t.ouvert) couches.push(limite(s[0]), limite(s[1]));
  else couches.push(limite(1 / 3), limite(2 / 3));
  couches.push(damier(t.ouvert ? 0.012 : 0));
  if (t.ouvert) couches.push(damier(0.988));
  // Les chevrons du sens de course, juste après le départ (deux, sur la piste).
  const chevron = (f) => { const { c, tx, ty } = trav(f), k = T.w * 0.34, nx = -ty, ny = tx;
    return `<path class="tc-chevron" d="M${fmt(c[0] - tx * k + nx * k)} ${fmt(c[1] - ty * k + ny * k)}L${fmt(c[0] + tx * k * 0.6)} ${fmt(c[1] + ty * k * 0.6)}L${fmt(c[0] - tx * k - nx * k)} ${fmt(c[1] - ty * k - ny * k)}" stroke-width="${fmt(T.w * 0.2)}"/>`; };
  const pas = Math.min(0.03, 10 / (T.e * 3));
  couches.push(chevron(t.ouvert ? 0.04 : 0.025), chevron((t.ouvert ? 0.04 : 0.025) + pas));
  // Les virages numérotés (grand seulement) : la pastille posée par scripts/d498-traces.py (à l'extérieur de la courbe, sans
  // toucher la piste ni une autre) ; posée loin de son virage, un filet l'y relie ; sans place (rare), pas de pastille.
  if (T.r && t.v?.length && !t.ouvert) {
    const filets = [], pastilles = [], d0 = T.w / 2 + T.bord + T.r + 0.6;
    for (const [n, f, px, py, groupe] of t.v) {
      if (px == null) continue;
      const [x, y] = Q([px, py]), c = Q(positionTrace(t, f)), texte = groupe ?? String(n);
      if (Math.hypot(x - c[0], y - c[1]) > d0 * 1.4) filets.push(`M${fmt(c[0])} ${fmt(c[1])}L${fmt(x)} ${fmt(y)}`);
      // Une chicane serrée (« 8–10 ») : une pastille allongée, comme sur les cartes officielles.
      const demi = texte.length <= 2 ? T.r : T.r * (0.55 + 0.32 * texte.length), taille = texte.length > 1 ? T.police * 0.86 : T.police;
      const forme = texte.length <= 2 ? `<circle cx="${fmt(x)}" cy="${fmt(y)}" r="${T.r}"/>`
        : `<rect x="${fmt(x - demi)}" y="${fmt(y - T.r)}" width="${fmt(2 * demi)}" height="${fmt(2 * T.r)}" rx="${T.r}"/>`;
      pastilles.push(`<g class="tc-virage">${forme}<text x="${fmt(x)}" y="${fmt(y)}" font-size="${fmt(taille)}">${texte}</text></g>`);
    }
    if (filets.length) couches.splice(couches.findIndex((c) => c.includes("tc-bord")), 0, `<path class="tc-renvoi" d="${filets.join("")}"/>`);
    couches.push(`<g class="tc-virages">${pastilles.join("")}</g>`);
  }
  // Le speed trap (F1, F2) : une pastille claire au compteur, de l'autre côté de la piste que les virages voisins.
  if (drs && T.r && t.st != null) {
    const { c, tx, ty } = trav(t.st), d = T.w / 2 + T.bord + T.r + 1, r = T.r;
    const [x, y] = t.stp ? Q(t.stp) : [c[0] - ty * d, c[1] + tx * d]; // posée par scripts/d498-traces.py
    couches.push(`<g class="tc-st"><circle cx="${fmt(x)}" cy="${fmt(y)}" r="${r}"/><path d="M${fmt(x - r * 0.55)} ${fmt(y + r * 0.25)}A${fmt(r * 0.6)} ${fmt(r * 0.6)} 0 1 1 ${fmt(x + r * 0.55)} ${fmt(y + r * 0.25)}M${fmt(x)} ${fmt(y + r * 0.1)}L${fmt(x + r * 0.32)} ${fmt(y - r * 0.32)}"/></g>`);
  }
  const svg = couches.join("");
  cache.set(cle, svg);
  return svg;
}

/** La carte : le tracé, puis les pions (`data-pion`, placés par `placerPions`). `zones` : voir `svgTrace`. */
export function svgCarte(t, pions = [], { taille = "grand", zones = null, legende = false } = {}) {
  const T = TAILLES[taille] ?? TAILLES.grand;
  const pi = pions.map((x, i) => `<circle class="co-pion${x.moi ? " co-pion-moi" : ""}" data-pion="${i}" r="${x.moi ? (taille === "mini" ? 6.5 : 5.2) : (taille === "mini" ? 4 : 3.4)}" cx="-20" cy="-20"/>`).join("");
  const leg = legende ? legendeTrace(t, zones) : "";
  return `<div class="co-carte tc tc-${taille}"><svg viewBox="0 0 140 140" data-m="${T.m}" data-e="${T.e}" aria-hidden="true"><g class="tc-trace" data-id="${t.id}" data-taille="${taille}">${svgTrace(t, { taille, zones })}</g>${pi}</svg>${leg}${t.osm ? `<div class="co-osm">© OpenStreetMap</div>` : ""}</div>`;
}

/** La vignette d'une liste (les records) : le tracé seul, sans numéros, dessiné une fois (en cache). */
export function svgVignette(t) {
  return `<svg class="tc-vignette" viewBox="0 0 140 140" aria-hidden="true">${svgTrace(t, { taille: "vignette" })}</svg>`;
}

/** La légende sous la grande carte : S1 S2 S3, les zones (« Aileron mobile » ou « DRS »), le speed trap (ce qui est dessiné
 *  seulement). Les lecteurs d'écran lisent le même nom (le texte de la légende). */
export function legendeTrace(t, zones) {
  if (t.ouvert) return `<div class="tc-legende"><span><i class="tc-l-damier"></i>Départ · arrivée</span><span><i class="tc-l-limite"></i>Points intermédiaires</span></div>`;
  const s = [1, 2, 3].map((k) => `<span><i class="tc-l-s${k}"></i>S${k}</span>`).join("");
  return `<div class="tc-legende">${s}${zones && t.drs?.length ? `<span><i class="tc-l-drs"></i>${zones}</span>` : ""}${zones && t.st != null ? `<span><i class="tc-l-st"></i>Speed trap</span>` : ""}</div>`;
}

/** Les pions à leur place (le direct : appelé à chaque image, ne touche que les pions). */
export function placerPions(el, trace, pions) {
  for (const [i, x] of pions.entries()) for (const c of el.querySelectorAll(`[data-pion="${i}"]`)) {
    if (x.cache) { c.setAttribute("visibility", "hidden"); continue; }
    const svg = c.closest("svg"), m = Number(svg?.dataset?.m ?? 8), e = Number(svg?.dataset?.e ?? 124);
    const q = positionTrace(trace, x.fraction);
    c.setAttribute("visibility", "visible");
    c.setAttribute("cx", (m + q[0] * e).toFixed(1));
    c.setAttribute("cy", (m + q[1] * e).toFixed(1));
  }
}

/** Les zones d'une catégorie (Arthur, 28/11) : la F1 et la F2 seulement ; en 2026, la F1 n'a plus de DRS mais un aileron
 *  mobile (le « straight mode ») ; la F2 garde son DRS. null : pas de zones (ni speed trap). */
export const zonesDe = (serie) => (serie === "f1" ? "Aileron mobile" : serie === "f2" ? "DRS" : null);

/** La fiche d'un circuit montre toujours les zones (Arthur, 28/11) : le nom de la F1 si le circuit est à son calendrier
 *  (`f1` dans Traces.json : scripts/d498-traces.py, depuis la Balance), sinon « DRS ». */
export const zonesFiche = (t) => (t.f1 ? "Aileron mobile" : "DRS");
