// ══════════════════════════════════════════════════════════════════════
//  Les cosmétiques de fin de saison (RNT-231, D230), vus du web :
//  ce qu'on a équipé (gardé dans ce navigateur, comme le titre et le
//  cadre), le dessin de chaque pièce (le même que l'iPhone :
//  Rente/Design/Cosmetiques.swift), et ce qui s'applique à toute l'app
//  (le thème, les sons).
//
//  Le dessin d'une pièce ne dépend que de sa sorte, de ses couleurs et de
//  son motif (Balance.json, saisons.cosmetiques) : du SVG et du CSS, sans
//  image. Les styles sont dans css/pages/cosmetiques.css, posés dès que
//  ce module est chargé.
// ══════════════════════════════════════════════════════════════════════
import { esc } from "./format.js?v=38a94b47";
import { poserStyles } from "./pages/index.js?v=38a94b47";

const CLE = "grind.cosmetiques";
const lire = (k) => { try { return localStorage.getItem(k); } catch { return null; } };
const ecrire = (k, v) => { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch {} };

poserStyles(["cosmetiques"]);

// MARK: L'équipement (sorte → pièce)

export function equipement() {
  try { const o = JSON.parse(lire(CLE) ?? "{}"); return o && typeof o === "object" ? o : {}; } catch { return {}; }
}

/** Équipe une pièce (`id` vide : celle de base) ; le thème et les sons suivent tout de suite. */
export function equiper(sorte, id) {
  const e = equipement();
  if (id) e[sorte] = id; else delete e[sorte];
  ecrire(CLE, Object.keys(e).length ? JSON.stringify(e) : null);
  if (sorte === "theme" || sorte === "accentApp") appliquerTheme();
  return e;
}

// MARK: Le catalogue (gardé après la première lecture)

let catalogue = null;
/** Les règles des cosmétiques (Balance.json), lues une fois. */
export async function chargerCatalogue(ctx) {
  if (catalogue) return catalogue;
  const s = await ctx.balance("saisons").catch(() => null);
  catalogue = s?.cosmetiques ?? null;
  catalogueBadges = (s?.badges ?? []).map(({ id, nom, detail }) => ({ id, nom, detail })); // D384 : les badges de la carte
  if (catalogue) appliquerTheme();
  return catalogue;
}
let catalogueBadges = [];
/** D384 : les badges de saison du catalogue (id, nom, detail), lus avec les cosmétiques. */
export const badgesSaison = () => catalogueBadges;
export const piece = (id) => catalogue?.pieces?.find((p) => p.id === id) ?? null;

/** Les pièces d'un joueur, par sorte, à partir de son profil publié (`cosmetiques`). */
export const piecesDe = (c) => Object.fromEntries(Object.entries(c ?? {}).map(([s, id]) => [s, piece(id)]).filter(([, p]) => p));

// MARK: Ce qui s'applique à toute l'app

/** Le thème : le fond et les feuilles de toute l'app, et un halo discret en haut (Graphite : rien). */
export function appliquerTheme() {
  if (typeof document === "undefined") return;
  const r = document.documentElement;
  // D381 : l'accent rare équipé passe avant la teinte choisie dans Réglages (comme ThemeApp.accent sur l'iPhone).
  const ac = piece(equipement().accentApp);
  if (ac) { r.style.setProperty("--accent", ac.couleurs[0]); r.dataset.accentGrind = ac.id; }
  else if (r.dataset.accentGrind) { delete r.dataset.accentGrind; import("./compte-local.js?v=38a94b47").then((m) => m.appliquerAccent()); }
  const t = piece(equipement().theme);
  if (!t) {
    r.removeAttribute("data-theme-grind");
    for (const v of ["--fond", "--feuille", "--halo-theme"]) r.style.removeProperty(v);
    return;
  }
  r.dataset.themeGrind = t.id;
  r.style.setProperty("--fond", t.couleurs[0]);
  r.style.setProperty("--feuille", t.couleurs[1]);
  r.style.setProperty("--halo-theme", t.couleurs[2]);
}

/**
 * Les sons choisis : le même fichier, rejoué plus haut et plus clair (Cristal) ou plus bas et feutré (Feutre).
 * Les fichiers de l'iPhone (Rente/Sons/<nom>-cristal.wav) sont rééchantillonnés de la même façon (docs/sons/variantes.py).
 */
export function suffixeSons() {
  const p = piece(equipement().sons);
  return p?.motif ? `-${p.motif}` : "";
}

// Lu au démarrage, avant le catalogue : le thème gardé s'applique dès que celui-ci arrive.

// MARK: Les dessins

/** Les couleurs d'une pièce en variables CSS (--c1 à --c4). */
const couleur = (p, i) => esc(p?.couleurs?.[i] ?? p?.couleurs?.[0] ?? "transparent");

const MARQUEURS = {
  "": '<circle cx="12" cy="12" r="6.5"/>',
  losange: '<path d="M12 3.5 20.5 12 12 20.5 3.5 12z"/>',
  boussole: '<path d="M12 2.5l2.2 7.3L21.5 12l-7.3 2.2L12 21.5l-2.2-7.3L2.5 12l7.3-2.2z"/>',
  couronne: '<path d="M3.5 8.5 8 12l4-6.5 4 6.5 4.5-3.5-1.8 9.5H5.3zM5.4 19h13.2v1.8H5.4z"/>',  // GRD-84 (Cs7) : l'épingle, la flèche, le radar, l'initiale, l'étoile, la goutte, le diamant (les mêmes tracés que FormeMarqueur.traces).
  epingle: '<path d="M12 2.5 C7.9 2.5 5 5.6 5 9.6 C5 14.6 12 21.5 12 21.5 C12 21.5 19 14.6 19 9.6 C19 5.6 16.1 2.5 12 2.5 Z M14.7 9.6 C14.7 11.09 13.49 12.3 12 12.3 C10.51 12.3 9.3 11.09 9.3 9.6 C9.3 8.11 10.51 6.9 12 6.9 C13.49 6.9 14.7 8.11 14.7 9.6 Z"/>',
  fleche: '<path d="M12 2.5 L19.5 20.5 L12 16.5 L4.5 20.5 Z"/>',
  radar: '<path d="M21.5 12 C21.5 17.25 17.25 21.5 12 21.5 C6.75 21.5 2.5 17.25 2.5 12 C2.5 6.75 6.75 2.5 12 2.5 C17.25 2.5 21.5 6.75 21.5 12 Z M19.6 12 C19.6 16.2 16.2 19.6 12 19.6 C7.8 19.6 4.4 16.2 4.4 12 C4.4 7.8 7.8 4.4 12 4.4 C16.2 4.4 19.6 7.8 19.6 12 Z M15.6 12 C15.6 13.99 13.99 15.6 12 15.6 C10.01 15.6 8.4 13.99 8.4 12 C8.4 10.01 10.01 8.4 12 8.4 C13.99 8.4 15.6 10.01 15.6 12 Z"/>',
  initiale: '<path d="M8 4 L16 4 C18.2 4 20 5.8 20 8 L20 16 C20 18.2 18.2 20 16 20 L8 20 C5.8 20 4 18.2 4 16 L4 8 C4 5.8 5.8 4 8 4 Z M12 7 L16.2 17 L14 17 L12 12 L10 17 L7.8 17 Z"/>',
  etoile: '<path d="M12 2.8 L14.6 9 L21.2 9.4 L16.1 13.6 L17.7 20.1 L12 16.5 L6.3 20.1 L7.9 13.6 L2.8 9.4 L9.4 9 Z"/>',
  goutte: '<path d="M12 3 C14 6 18 10.5 18 14.5 C18 17.8 15.3 20.5 12 20.5 C8.7 20.5 6 17.8 6 14.5 C6 10.5 10 6 12 3 Z"/>',
  diamant: '<path d="M7 4.5 L17 4.5 L21 9.5 L12 20.5 L3 9.5 Z M8.6 9.5 L12 17.2 L15.4 9.5 Z"/>',
};

/** Le marqueur d'un joueur sur la carte : sa forme, sa couleur (ou sa teinte). */
export function svgMarqueur(forme, couleurs, { taille = 24, teinte = "#34C88A", id = "m" } = {}) {
  const c = couleurs?.length ? couleurs : [teinte];
  const grad = c.length > 1
    ? `<defs><linearGradient id="cz-g-${esc(id)}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${esc(c[0])}"/><stop offset="1" stop-color="${esc(c[1])}"/></linearGradient></defs>` : "";
  const fill = c.length > 1 ? `url(#cz-g-${esc(id)})` : esc(c[0]);
  return `<svg class="cz-marqueur" width="${taille}" height="${taille}" viewBox="0 0 24 24" aria-hidden="true">${grad}<g fill="${fill}" fill-rule="evenodd" stroke="rgba(0,0,0,.45)" stroke-width="1.1" stroke-linejoin="round">${MARQUEURS[forme ?? ""] ?? MARQUEURS[""]}</g></svg>`;
}

/** Une traînée : le trajet laissé derrière soi (miniature, de gauche à droite). GRD-84 : chaque pièce garde ses couleurs (un dégradé par pièce), la comète a sa tête et sa poussière, le néon sa lueur. */
function svgTrainee(p) {
  const c1 = esc(p.couleurs[0]), c2 = esc(p.couleurs[1] ?? p.couleurs[0]);
  const k = esc(p.id ?? "t");
  const d = "M4 30 C 24 26, 38 10, 66 8";
  if (p.motif === "pointilles") return `<svg viewBox="0 0 72 36" aria-hidden="true"><path d="${d}" fill="none" stroke="${c1}" stroke-width="2.2" stroke-linecap="round" stroke-dasharray="1 6"/><circle cx="66" cy="8" r="3.6" fill="${c1}"/></svg>`;
  if (p.motif === "sillage") return `<svg viewBox="0 0 72 36" aria-hidden="true"><path d="M66 8 C 44 12, 26 20, 4 24" fill="none" stroke="${c1}" stroke-width="1.4" opacity=".9"/><path d="M66 8 C 46 16, 28 28, 8 34" fill="none" stroke="${c2}" stroke-width="1.4" opacity=".7"/><circle cx="66" cy="8" r="3.6" fill="${c1}"/></svg>`;
  if (p.motif === "neon") return `<svg viewBox="0 0 72 36" aria-hidden="true"><defs><filter id="cz-neon-${k}" x="-30%" y="-60%" width="160%" height="220%"><feGaussianBlur stdDeviation="2.2"/></filter></defs><path class="cz-neon-lueur" d="${d}" fill="none" stroke="${c2}" stroke-width="6" stroke-linecap="round" filter="url(#cz-neon-${k})"/><path d="${d}" fill="none" stroke="${c1}" stroke-width="2.4" stroke-linecap="round"/><path d="${d}" fill="none" stroke="#fff" stroke-opacity=".75" stroke-width=".8" stroke-linecap="round"/><circle cx="66" cy="8" r="3.4" fill="#fff"/><circle cx="66" cy="8" r="6" fill="${c1}" opacity=".35" filter="url(#cz-neon-${k})"/></svg>`;
  const poussiere = [[18, 27, 0.9], [27, 22, 1.1], [35, 17, 0.8], [44, 13, 1.2], [52, 11, 0.9], [24, 30, 0.6], [40, 19, 0.7]]
    .map(([x, y, r], i) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${i % 2 ? c2 : c1}" opacity="${(0.25 + (x / 66) * 0.6).toFixed(2)}"/>`).join("");
  return `<svg viewBox="0 0 72 36" aria-hidden="true"><defs><linearGradient id="cz-comete-${k}" x1="0" y1="1" x2="1" y2="0"><stop offset="0" stop-color="${c2}" stop-opacity="0"/><stop offset=".6" stop-color="${c2}" stop-opacity=".7"/><stop offset="1" stop-color="${c1}"/></linearGradient><radialGradient id="cz-tete-${k}"><stop offset="0" stop-color="#fff"/><stop offset=".35" stop-color="${c1}"/><stop offset="1" stop-color="${c1}" stop-opacity="0"/></radialGradient></defs><path d="${d}" fill="none" stroke="url(#cz-comete-${k})" stroke-width="5" stroke-linecap="round"/>${poussiere}<circle cx="66" cy="8" r="7" fill="url(#cz-tete-${k})"/></svg>`;
}

/** GRD-84 (Cs4) : les bannières dessinées (paysages et villes). Les matières (bois, cuir, béton…) sont en CSS. */
const SILHOUETTES = {
  // Paysages : une ou deux crêtes, découpées sur le ciel.
  montagnes: [["M0 40 L0 26 L14 12 L22 20 L34 6 L48 22 L58 14 L72 28 L72 40Z", 2], ["M0 40 L0 32 L18 22 L30 30 L44 20 L60 30 L72 26 L72 40Z", 1]],
  ocean: [["M0 40 L0 27 Q9 24 18 27 T36 27 T54 27 T72 27 L72 40Z", 1], ["M0 40 L0 32 Q9 29 18 32 T36 32 T54 32 T72 32 L72 40Z", 2]],
  dunes: [["M0 40 L0 28 Q16 16 34 26 Q50 34 72 22 L72 40Z", 1], ["M0 40 L0 34 Q22 26 44 33 Q58 37 72 31 L72 40Z", 2]],
  foret: [["M0 40 L0 28 L4 20 L8 28 L11 18 L15 28 L19 22 L23 28 L27 16 L31 28 L35 21 L39 28 L43 17 L47 28 L51 22 L55 28 L59 19 L63 28 L67 23 L72 28 L72 40Z", 2]],
  // Villes : une ligne d'immeubles et son monument.
  paris: [["M0 40 L0 32 L8 32 L8 29 L16 29 L16 33 L24 33 L24 30 L30 30 L33 8 L36 30 L42 30 L42 31 L52 31 L52 28 L60 28 L60 32 L72 32 L72 40Z", 2]],
  newyork: [["M0 40 L0 24 L6 24 L6 18 L11 18 L11 26 L16 26 L16 14 L18 9 L20 14 L20 28 L26 28 L26 20 L32 20 L32 30 L38 30 L38 12 L41 4 L44 12 L44 26 L50 26 L50 16 L56 16 L56 29 L62 29 L62 21 L72 21 L72 40Z", 2]],
  tokyo: [["M0 40 L0 30 L6 30 L6 22 L12 22 L12 31 L20 31 L20 26 L26 26 L26 32 L33 32 L35 10 L36 6 L37 10 L39 32 L46 32 L46 24 L54 24 L54 30 L60 30 L60 20 L66 20 L66 31 L72 31 L72 40Z", 2]],
  dubai: [["M0 40 L0 32 L8 32 L8 26 L14 26 L14 31 L24 31 L24 22 L28 22 L28 30 L34 30 L35 14 L36 2 L37 14 L38 30 L46 30 L46 24 L50 20 L54 24 L54 32 L72 32 L72 40Z", 2]],
};
export const BANNIERES_DESSINEES = Object.keys(SILHOUETTES);
function svgBanniere(p, k) {
  const plans = SILHOUETTES[p?.motif];
  if (!plans) return "";
  const c = (i) => couleur(p, i);
  const ciel = `<defs><linearGradient id="cz-ciel-${k}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${c(2)}"/><stop offset="1" stop-color="${c(1)}"/></linearGradient></defs><rect width="72" height="40" fill="url(#cz-ciel-${k})"/>`;
  const astre = ["paris", "newyork", "tokyo", "dubai"].includes(p.motif) ? `<circle cx="58" cy="10" r="3.2" fill="${c(0)}" opacity=".9"/>` : `<circle cx="22" cy="14" r="5" fill="${c(0)}" opacity=".85"/>`;
  const fenetres = ["paris", "newyork", "tokyo", "dubai"].includes(p.motif)
    ? Array.from({ length: 22 }, (_, i) => `<rect x="${(i * 29) % 70 + 1}" y="${33 + ((i * 7) % 5)}" width=".9" height=".9" fill="${c(0)}" opacity=".8"/>`).join("") : "";
  const sols = plans.map(([d, n]) => `<path d="${d}" style="fill:${n === 2 ? c(3) : `color-mix(in srgb, ${c(3)} 55%, ${c(1)})`}"/>`).join("");
  return `<svg class="cz-banniere-svg" viewBox="0 0 72 40" preserveAspectRatio="xMidYMax slice" aria-hidden="true">${ciel}${astre}${sols}${fenetres}</svg>`;
}

/** Une plaque d'immatriculation, aux couleurs de la pièce (ou européenne). GRD-84 (Cs9) : la matière (carbone, néon),
 *  le bandeau de pays, les plaques de collection (VIP, numérotée, à l'initiale) ; le même dessin que PlaqueVue. */
export const TEXTES_PLAQUE = { vip: "VIP 001", numero: "N° 07", initiale: "A" };
export function svgPlaque(p, texte = "GR-231") {
  if (!p) return `<svg class="cz-plaque" viewBox="0 0 104 24" aria-hidden="true"><rect x=".5" y=".5" width="103" height="23" rx="3" fill="#F4F4F2" stroke="#1B1B1F"/><rect x=".5" y=".5" width="12" height="23" rx="3" fill="#2B4AA8"/><text x="58" y="16.5" text-anchor="middle" font-family="ui-monospace,Menlo,monospace" font-weight="700" font-size="12" fill="#1B1B1F">${esc(texte)}</text></svg>`;
  const fond = esc(p.couleurs[0]), encre = esc(p.couleurs[1] ?? "#fff"), k = esc(p.id);
  const t = TEXTES_PLAQUE[p.motif] ?? texte;
  const marteau = p.motif === "marteau" ? `<path d="M8 8.5l4-4 2.2 2.2-4 4zM10.6 9.2l5.5 5.5-1.2 1.2-5.5-5.5z" fill="${encre}"/>`
    : p.motif === "pays" ? `<rect x=".5" y=".5" width="13" height="23" rx="3" fill="${esc(p.couleurs[2] ?? p.couleurs[1])}"/>`
    : p.motif === "initiale" ? "" : `<circle cx="10" cy="12" r="2.4" fill="none" stroke="${encre}" stroke-width="1.2"/>`;
  const trame = p.motif === "carbone" ? `<pattern id="cz-pt-${k}" width="4" height="4" patternUnits="userSpaceOnUse"><rect width="2" height="2" fill="#fff" opacity=".06"/><rect x="2" y="2" width="2" height="2" fill="#fff" opacity=".06"/></pattern>` : "";
  const lueur = p.motif === "neon" ? `<filter id="cz-pn-${k}" x="-20%" y="-60%" width="140%" height="220%"><feGaussianBlur stdDeviation="1.4"/></filter>` : "";
  const texteSvg = (attrs) => `<text x="${p.motif === "initiale" ? 52 : 60}" y="16.5" text-anchor="middle" font-family="ui-monospace,Menlo,monospace" font-weight="700" font-size="12" letter-spacing=".5" ${attrs}>${esc(t)}</text>`;
  return `<svg class="cz-plaque" viewBox="0 0 104 24" aria-hidden="true"><defs><linearGradient id="cz-pl-${k}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".16"/><stop offset=".5" stop-color="#fff" stop-opacity="0"/></linearGradient>${trame}${lueur}</defs><rect x=".5" y=".5" width="103" height="23" rx="3" fill="${fond}" stroke="${encre}" stroke-opacity=".55"/>${trame ? `<rect x=".5" y=".5" width="103" height="23" rx="3" fill="url(#cz-pt-${k})"/>` : ""}<rect x=".5" y=".5" width="103" height="23" rx="3" fill="url(#cz-pl-${k})"/>${marteau}${lueur ? texteSvg(`fill="${encre}" filter="url(#cz-pn-${k})"`) : ""}${texteSvg(`fill="${lueur ? "#fff" : encre}"`)}</svg>`;
}

/** Une façade de bien : un petit immeuble, son parement. */
export function svgFacade(p) {
  const c = p?.couleurs ?? ["#3A3D44", "#22252B", "#C9CDD3"];
  const fen = (x, y) => `<rect x="${x}" y="${y}" width="7" height="9" rx="1" fill="#0A0B0D" opacity=".75"/>`;
  let motif = "";
  if (p?.motif === "brique") {
    for (let y = 8; y < 54; y += 4) motif += `<line x1="6" y1="${y}" x2="58" y2="${y}" stroke="${esc(c[2])}" stroke-width=".5" opacity=".55"/>`;
    for (let y = 8, r = 0; y < 54; y += 4, r++) for (let x = 6 + (r % 2) * 4; x < 58; x += 8) motif += `<line x1="${x}" y1="${y}" x2="${x}" y2="${y + 4}" stroke="${esc(c[2])}" stroke-width=".5" opacity=".45"/>`;
  } else if (p?.motif === "artdeco") {
    for (const x of [14, 32, 50]) motif += `<path d="M${x - 7} 14 a7 7 0 0 1 14 0" fill="none" stroke="${esc(c[1])}" stroke-width=".8"/><path d="M${x - 4} 14 a4 4 0 0 1 8 0" fill="none" stroke="${esc(c[1])}" stroke-width=".8"/><line x1="${x}" y1="7" x2="${x}" y2="14" stroke="${esc(c[1])}" stroke-width=".8"/>`;
    motif += `<line x1="6" y1="16" x2="58" y2="16" stroke="${esc(c[1])}" stroke-width="1"/>`;
  }
  // GRD-84 (Cs9) : la pierre (des blocs), le verre (un mur-rideau et son reflet), le béton noir (des banches), la façade dorée.
  if (p?.motif === "pierre") {
    for (let y = 6, r = 0; y < 56; y += 6, r++) { motif += `<line x1="6" y1="${y}" x2="58" y2="${y}" stroke="${esc(c[2])}" stroke-width=".6" opacity=".5"/>`; for (let x = 6 + (r % 2) * 7; x < 58; x += 14) motif += `<line x1="${x}" y1="${y}" x2="${x}" y2="${y + 6}" stroke="${esc(c[2])}" stroke-width=".6" opacity=".45"/>`; }
  } else if (p?.motif === "verre") {
    for (let x = 6; x <= 58; x += 6.5) motif += `<line x1="${x}" y1="6" x2="${x}" y2="56" stroke="${esc(c[2])}" stroke-width=".5" opacity=".6"/>`;
    for (let y = 6; y <= 56; y += 7) motif += `<line x1="6" y1="${y}" x2="58" y2="${y}" stroke="${esc(c[2])}" stroke-width=".5" opacity=".6"/>`;
    motif += `<path d="M6 40 L40 6 L52 6 L6 52 Z" fill="#fff" opacity=".12"/>`;
  } else if (p?.motif === "beton") {
    for (let y = 6; y < 56; y += 12.5) for (let x = 6; x < 57; x += 13) motif += `<rect x="${x}" y="${y}" width="13" height="12.5" fill="none" stroke="${esc(c[1])}" stroke-width=".5"/><circle cx="${x + 3}" cy="${y + 3}" r=".6" fill="${esc(c[1])}"/><circle cx="${x + 10}" cy="${y + 9.5}" r=".6" fill="${esc(c[1])}"/>`;
  } else if (p?.motif === "doree") {
    for (let x = 8; x < 58; x += 4) motif += `<line x1="${x}" y1="6" x2="${x}" y2="56" stroke="${esc(c[2])}" stroke-width=".7" opacity=".55"/>`;
    motif += `<rect x="6" y="6" width="52" height="3" fill="${esc(c[2])}"/>`;
  }
  const fenetres = [[12, 22], [28, 22], [44, 22], [12, 36], [28, 36], [44, 36]].map(([x, y]) => fen(x, y)).join("");
  return `<svg class="cz-facade" viewBox="0 0 64 60" aria-hidden="true"><rect x="6" y="6" width="52" height="50" rx="2" fill="${esc(c[0])}"/>${motif}${fenetres}<rect x="27" y="46" width="10" height="10" rx="1" fill="#0A0B0D" opacity=".8"/><line x1="2" y1="56.5" x2="62" y2="56.5" stroke="rgba(255,255,255,.25)"/></svg>`;
}

/** Un cadran de montre : son fond, ses index, ses aiguilles. */
export function svgCadran(p, { id = "c" } = {}) {
  const c = p?.couleurs ?? ["#F2F1EC", "#D9D7CF", "#1B1B1F"];
  const encre = p ? esc(c[2] ?? c[1]) : "#1B1B1F";
  const k = esc(`${id}-${p?.id ?? "base"}`);
  const index = Array.from({ length: 12 }, (_, i) => {
    const a = (i / 12) * Math.PI * 2;
    const r1 = i % 3 === 0 ? 13 : 14.5, r2 = 17;
    return `<line x1="${(20 + Math.sin(a) * r1).toFixed(2)}" y1="${(20 - Math.cos(a) * r1).toFixed(2)}" x2="${(20 + Math.sin(a) * r2).toFixed(2)}" y2="${(20 - Math.cos(a) * r2).toFixed(2)}" stroke="${encre}" stroke-width="${i % 3 === 0 ? 1.6 : 0.8}" stroke-linecap="round"/>`;
  }).join("");
  let fond = `<circle cx="20" cy="20" r="18.5" fill="${esc(c[0])}"/>`;
  if (p?.motif === "soleille") fond = `<defs><radialGradient id="cz-cd-${k}"><stop offset="0" stop-color="${esc(c[0])}"/><stop offset="1" stop-color="${esc(c[1])}"/></radialGradient></defs><circle cx="20" cy="20" r="18.5" fill="url(#cz-cd-${k})"/>${Array.from({ length: 36 }, (_, i) => { const a = (i / 36) * Math.PI * 2; return `<line x1="20" y1="20" x2="${(20 + Math.sin(a) * 18).toFixed(2)}" y2="${(20 - Math.cos(a) * 18).toFixed(2)}" stroke="#fff" stroke-opacity=".05" stroke-width=".6"/>`; }).join("")}`;
  if (p?.motif === "meteorite") fond = `<circle cx="20" cy="20" r="18.5" fill="${esc(c[1])}"/>${[[-25, 0.5], [35, 0.35], [-70, 0.3], [10, 0.25]].map(([r, o]) => `<g transform="rotate(${r} 20 20)" opacity="${o}">${[6, 11, 16, 21, 26, 31].map((x) => `<line x1="${x}" y1="2" x2="${x - 2}" y2="38" stroke="${esc(c[2])}" stroke-width=".7"/>`).join("")}</g>`).join("")}`;
  // GRD-84 (Cs8-10) : la laque (un vernis qui brille), la complication (un petit compteur à 6 h), l'aventurine (des paillettes).
  if (p?.motif === "laque") fond = `<defs><radialGradient id="cz-cd-${k}" cx=".4" cy=".35"><stop offset="0" stop-color="${esc(c[0])}"/><stop offset="1" stop-color="${esc(c[1])}"/></radialGradient></defs><circle cx="20" cy="20" r="18.5" fill="url(#cz-cd-${k})"/><ellipse cx="15" cy="11" rx="10" ry="5" fill="#fff" opacity=".18" transform="rotate(-25 15 11)"/>`;
  if (p?.motif === "complication") fond = `<circle cx="20" cy="20" r="18.5" fill="${esc(c[0])}"/><circle cx="20" cy="27.5" r="4.6" fill="${esc(c[1])}" stroke="${encre}" stroke-width=".5"/><line x1="20" y1="27.5" x2="22.4" y2="25.6" stroke="${encre}" stroke-width=".6" stroke-linecap="round"/>`;
  if (p?.motif === "aventurine") fond = `<defs><radialGradient id="cz-cd-${k}"><stop offset="0" stop-color="${esc(c[0])}"/><stop offset="1" stop-color="${esc(c[1])}"/></radialGradient></defs><circle cx="20" cy="20" r="18.5" fill="url(#cz-cd-${k})"/>${Array.from({ length: 42 }, (_, i) => `<circle cx="${2 + ((i * 37) % 36)}" cy="${2 + ((i * 53) % 36)}" r="${i % 5 === 0 ? 0.55 : 0.3}" fill="${esc(c[3] ?? "#FFFFFF")}" opacity="${(0.4 + (i % 4) * 0.15).toFixed(2)}"/>`).join("")}`;
  const secondes = p?.motif === "ticker" ? esc(c[1]) : encre;
  return `<svg class="cz-cadran" viewBox="0 0 40 40" aria-hidden="true"><defs><clipPath id="cz-cl-${k}"><circle cx="20" cy="20" r="18.5"/></clipPath></defs><g clip-path="url(#cz-cl-${k})">${fond}</g><circle cx="20" cy="20" r="18.5" fill="none" stroke="rgba(255,255,255,.35)" stroke-width="1.2"/>${index}<line x1="20" y1="20" x2="20" y2="9" stroke="${encre}" stroke-width="1.6" stroke-linecap="round"/><line x1="20" y1="20" x2="28" y2="23" stroke="${encre}" stroke-width="1.3" stroke-linecap="round"/><line x1="20" y1="23" x2="20" y2="5.5" stroke="${secondes}" stroke-width=".6"/><circle cx="20" cy="20" r="1.1" fill="${secondes}"/></svg>`;
}

/**
 * La miniature d'une pièce, telle qu'on la voit dans la vitrine et dans Personnaliser.
 * `p` : la pièce (du tableau ou du catalogue). `ferme` : pas encore gagnée (grisée).
 */
export function apercu(p, { ferme = false, grand = false } = {}) {
  if (!p) return "";
  const cls = `cz-apercu cz-s-${esc(p.sorte)}${p.motif ? ` cz-m-${esc(p.motif)}` : ""}${ferme ? " ferme" : ""}${grand ? " grand" : ""}`;
  const style = `style="--c1:${couleur(p, 0)};--c2:${couleur(p, 1)};--c3:${couleur(p, 2)};--c4:${couleur(p, 3)}"`;
  switch (p.sorte) {
    case "fond": return `<span class="${cls}" ${style}><span class="cz-mini-carte"><i></i><b>Pseudo</b></span></span>`;
    case "accent": return `<span class="${cls}" ${style}><span class="cz-rond"></span><b>Aa</b></span>`;
    case "pseudo": return `<span class="${cls}" ${style}><b class="cz-pseudo" data-pseudo="${esc(p.motif ?? "")}">Pseudo</b></span>`;
    case "banniere": return `<span class="${cls}" ${style}><span class="cz-banniere-dessin">${svgBanniere(p, esc(p.id))}</span></span>`;
    case "marqueur": return `<span class="${cls}" ${style}>${svgMarqueur(p.motif, ["#FFFFFF", "#C9CDD3"], { taille: grand ? 44 : 30, id: p.id })}</span>`;
    case "couleurMarqueur": return `<span class="${cls}" ${style}>${svgMarqueur("", p.couleurs, { taille: grand ? 44 : 30, id: p.id })}</span>`;
    case "trainee": return `<span class="${cls}" ${style}>${svgTrainee(p)}</span>`;
    case "plaque": return `<span class="${cls}" ${style}>${svgPlaque(p)}</span>`;
    case "finition": return `<span class="${cls}" ${style}><span class="cz-carrosserie"></span></span>`;
    case "facade": return `<span class="${cls}" ${style}>${svgFacade(p)}</span>`;
    case "cadran": return `<span class="${cls}" ${style}>${svgCadran(p, { id: "a" })}</span>`;
    case "theme": return `<span class="${cls}" ${style}><span class="cz-ecran"><i></i><i></i><i></i></span></span>`;
    case "sons": return `<span class="${cls}" ${style}><span class="cz-onde">${Array.from({ length: 9 }, (_, i) => `<i style="--h:${[30, 55, 80, 100, 70, 45, 85, 50, 25][i]}%"></i>`).join("")}</span></span>`;
    case "ambiance": return `<span class="${cls}" ${style}><span class="cz-ambiance-dessin" data-ambiance="${esc(p.motif ?? "")}">${particules(p.motif, 9)}</span></span>`;
    case "finSession": return `<span class="${cls}" ${style}><span class="cz-ticket"><i></i><i></i><i></i><u></u></span></span>`;
    // D381 : les nouvelles sortes (Rente/Design/Cosmetiques.swift : StyleCarteVue, IconeApercu ; D388 : plus de cadre de profil).
    case "styleCarte": return `<span class="${cls}" ${style}>${styleCarte(p)}</span>`;
    case "accentApp": return `<span class="${cls}" ${style}><span class="cz-accent-app" data-effet="${esc(p.effet ?? "degrade")}"><b>Valider</b><i><u></u></i></span></span>`;
    case "icone": return `<span class="${cls}" ${style}><span class="cz-icone-app"></span></span>`;
    default: return `<span class="${cls}" ${style}></span>`;
  }
}

/** Les gouttes ou les braises d'une ambiance (placées par une suite fixe : le même dessin à chaque fois). */
export function particules(motif, n = 24) {
  if (!motif) return "";
  return Array.from({ length: n }, (_, i) => {
    const x = (i * 37) % 100, d = 2.4 + ((i * 13) % 17) / 10, r = ((i * 7) % 23) / 10;
    return `<i style="--x:${x}%;--d:${d}s;--r:-${r}s;--k:${i % 5};--a:${(i * 137) % 360}deg"></i>`;
  }).join("");
}

/**
 * Les classes et variables d'une carte de membre selon les cosmétiques équipés (fond, accent, pseudo, bannière).
 * Rend { classe, style, banniere (le décor à mettre en tête de la carte), pseudo (classes du pseudo) }.
 */
export function habillageMembre(c) {
  const x = piecesDe(c);
  const cls = [];
  if (x.fond) cls.push("cz-fond", `cz-fond-${x.fond.motif ?? "uni"}`);
  if (x.accent) cls.push("cz-accent");
  if (x.banniere) cls.push("cz-avec-banniere");
  const f = x.fond, a = x.accent, b = x.banniere;
  const banniere = (x.banniere ? `<span class="cz-banniere cz-m-${esc(x.banniere.motif ?? "")}" aria-hidden="true">${svgBanniere(x.banniere, "m-" + esc(x.banniere.id))}</span>` : "")
    + (x.fond?.motif === "lisere" ? `<span class="cz-lisere" aria-hidden="true"></span>` : "");
  return {
    classe: cls.join(" "),
    style: cls.length || x.pseudo ? `style="--f1:${couleur(f, 0)};--f2:${couleur(f, 1)};--f3:${couleur(f, 2)};--a1:${couleur(a, 0)};--a2:${couleur(a, 1)};--b1:${couleur(b, 0)};--b2:${couleur(b, 1)};--b3:${couleur(b, 2)};--b4:${couleur(b, 3)};--p1:${couleur(x.pseudo, 0)};--p2:${couleur(x.pseudo, 1)}"` : "",
    banniere,
    pseudo: x.pseudo ? `cz-pseudo" data-pseudo="${esc(x.pseudo.motif ?? "")}` : "",
  };
}

/** Le pseudo d'un autre joueur dans une liste : sa couleur d'accent et son animation, s'il en a. */
export function pseudoHabille(pseudo, c) {
  const x = piecesDe(c);
  if (!x.accent && !x.pseudo) return esc(pseudo);
  const vars = `style="${x.accent ? `--a1:${esc(x.accent.couleurs[0])};--a2:${esc(x.accent.couleurs[1] ?? x.accent.couleurs[0])};` : ""}${x.pseudo ? `--p1:${couleur(x.pseudo, 0)};--p2:${couleur(x.pseudo, 1)}` : ""}"`;
  return `<span class="cz-nom${x.accent ? " cz-accent" : ""}${x.pseudo ? " cz-pseudo" : ""}" ${x.pseudo ? `data-pseudo="${esc(x.pseudo.motif ?? "")}"` : ""} ${vars}>${esc(pseudo)}</span>`;
}

/**
 * RNT-231 : la finition équipée d'un bien que tu possèdes (plaque d'un véhicule, façade d'un bien, cadran
 * d'une montre), en bandeau sous l'en-tête de sa fiche. Rien d'équipé : la page telle quelle.
 */
export function avecFinition(html, sorte) {
  const e = equipement();
  const p = piece(e[sorte]);
  const fin = sorte === "plaque" ? piece(e.finition) : null;
  if (!p && !fin) return html;
  const dessin = sorte === "plaque" ? svgPlaque(p) : sorte === "facade" ? svgFacade(p) : svgCadran(p, { id: "fiche" });
  const noms = [p?.nom, fin?.nom].filter(Boolean).join(" · ");
  const bandeau = `<div class="cz-finition carte" data-cle="cz-finition">
    <span class="cz-finition-dessin">${dessin}</span>${fin ? apercu(fin) : ""}
    <span class="cz-finition-texte"><b>${esc(noms)}</b><span>Ta finition, équipée dans Personnaliser</span></span></div>`;
  const i = html.indexOf("</header>");
  return i < 0 ? bandeau + html : html.slice(0, i + 9) + bandeau + html.slice(i + 9);
}

// MARK: D381 : styles de carte (D388 : plus de cadres de profil)

/** Le dessin d'un style de carte bancaire : son dégradé et la finition de la feuille (classe cz-m-<motif>). */
export function styleCarte(p, { puce = true } = {}) {
  return `<span class="cz-style-carte cz-m-${esc(p.motif ?? "")}"${p.effet ? ` data-effet="${esc(p.effet)}"` : ""} style="--c1:${couleur(p, 0)};--c2:${couleur(p, 1)};--c3:${couleur(p, 2)}">${puce ? "<i></i>" : ""}</span>`;
}

/** Le style de carte équipé (pièce), ou null. */
export const styleCarteEquipe = () => piece(equipement().styleCarte);

