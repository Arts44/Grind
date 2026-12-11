// ══════════════════════════════════════════════════════════════════════
//  Onglet Banque (EcransBanque.swift, FeuilleVersements.swift,
//  EcranAssurances.swift, EcranImpots.swift, Design/ObjetsBanque.swift).
//
//  Un portefeuille façon Cartes (Wallet) : les comptes sont des cartes
//  empilées, le liquide un portefeuille en cuir. Toucher une carte la sort
//  de la pile, ses gestes apparaissent dessous. Sous la pile : les contrats
//  de prêt sur papier, la police d'assurance, l'avis d'imposition, les congés.
//
//  Pages : « banque » (racine), « banque.credit », « banque.assurances »
//  (alias « assurances »), « banque.impots ». Feuilles : virement, ouvrir
//  un compte, style de carte, versements, remboursement, aide.
//
//  Le moteur décide de tout (TableauBanque, TableauAssurances,
//  TableauImpots) ; ici on ne fait que dessiner et mettre en forme.
// ══════════════════════════════════════════════════════════════════════
import { montant, variation, esc, enDevise } from "../format.js?v=38a94b47";
import * as LL from "../listes.js?v=38a94b47"; // RNT-310 : la pile ou la liste compacte
import { enteteRacine, entetePousse, bouton, petit, icones, segment, colonnes, boutonAide, menuAncre, ligne, listeRepliee, carteRepliable, piluleAction, bulleAide } from "../ui.js?v=38a94b47";
import { panneauPortefeuille, actionsCoffre } from "./manger.js?v=38a94b47";
import { carteBilanVie } from "./trainvie.js?v=38a94b47";
import { carteRevenus } from "./revenus.js?v=38a94b47"; // RNT-272
import { ligneSalaire } from "./salaire.js?v=38a94b47"; // RNT-258
import { palierDuStyle, couchesFortune, PALIERS_FORTUNE, PUCE_ARGENT, injecterCSS } from "../cartes-fortune.js?v=38a94b47"; // RNT-276
import { demanderPaiement, choixBanqueCredit } from "../paiement.js?v=38a94b47";
import { styleCarteEquipe, styleCarte, equipement } from "../cosmetiques.js?v=38a94b47"; // D381 : le style de carte gagné
import * as FL from "../filtres-listes.js?v=38a94b47"; // D442 (FIL) : les styles des filtres (fl-…) ; D453 : la règle (une case exclue)
import { identite } from "../serveur.js?v=38a94b47"; // D347 : mon pseudo, dans le motif d'un envoi rapide

// MARK: Outils de mise en forme

const RAPPORT = 1.586; // format ISO des cartes : 85,6 × 54 mm
const BANDE = 70; // ce qui dépasse d'une carte rangée sous la suivante
const euros = (c) => montant(c);
const eurosC = (c) => montant(c, { centimes: true });
/** Montant.pourcentage(x, decimales, signe: false) : « 6,50 % ». */
const pct = (x, d = 0) => `${((x ?? 0) * 100).toFixed(d).replace(".", ",")} %`;
/** Avec signe : « +0,3 % », « −1,0 % ». */
const pctSigne = (x, d = 1) => `${x > 0 ? "+" : x < 0 ? "−" : ""}${pct(Math.abs(x), d)}`;
/** Les pourcentages de la page Impôts : sans décimale s'ils tombent rond. */
const pctImpot = (x) => pct(x, Math.abs(x * 100 - Math.round(x * 100)) < 1e-9 ? 0 : 1);
const heure = (ms) => new Date(ms).toLocaleTimeString("fr-BE", { hour: "2-digit", minute: "2-digit" });
const lire = (k) => { try { return localStorage.getItem(k); } catch { return null; } };
const ecrire = (k, v) => { try { localStorage.setItem(k, v); } catch { /* stockage indisponible */ } };

/** RefCompte → clé de carte (« principal », « c3 », « liquide »), comme TableauBanque.Carte.id. */
const idRef = (ref) => ("principal" in ref ? "principal" : "liquide" in ref ? "liquide" : `c${ref.compte._0}`);
const refId = (id, t) => (id === "liquide" ? { liquide: {} } : t.cartes.find((c) => idRef(c.ref) === id)?.ref ?? { principal: {} });
/** D389 : la carte qui porte le style gagné (StyleCarteGagne.porteuse) : la choisie dans Personnaliser, sinon celle du
 *  compte de départ, sinon la première carte de paiement (jamais une carte d'épargne ni une carte de fortune). */
export const candidatesStyleGagne = (cartes) => (cartes ?? []).filter((c) => c.nature === "courant" && palierDuStyle(c.style) < 0);
export function porteuseStyleGagne(cartes) {
  const l = candidatesStyleGagne(cartes).map((c) => idRef(c.ref));
  const choisie = equipement().styleCarteSur;
  return l.includes(choisie) ? choisie : l.includes("principal") ? "principal" : l[0] ?? null;
}
export const idCarte = (c) => idRef(c.ref);
const soldeDe = (id, t) => (id === "liquide" ? Math.max(0, t.liquide) : Math.max(0, t.cartes.find((c) => idRef(c.ref) === id)?.solde ?? 0));
/** « Épargne », « Portefeuille »… ; la banque seulement si deux comptes portent le même nom. */
function nomCourt(id, t) {
  const c = t.cartes.find((x) => idRef(x.ref) === id);
  if (id === "liquide" || !c) return "Portefeuille";
  return t.cartes.filter((x) => x.nom === c.nom).length > 1 ? `${c.nom}, ${c.banqueNom}` : c.nom;
}
const liquidites = (t) => t.cartes.reduce((s, c) => s + c.solde, 0) + t.liquide;

// Icônes locales (traits, 24 × 24), en complément de ui.js.
const I = (d, extra = "") => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" ${extra}>${d}</svg>`;
const ic = {
  billet: I('<rect x="2.5" y="6.5" width="19" height="11" rx="2"/><circle cx="12" cy="12" r="2.6"/><path d="M6 9.5v5M18 9.5v5"/>'), // RNT-310 : le portefeuille en ligne
  crayon: I('<path d="M4 20h4L19 9l-4-4L4 16zM13.5 6.5l4 4"/>'),
  pinceau: I('<path d="M12 3a9 9 0 1 0 0 18c1.4 0 2-1 2-2s-1-1.5-1-2.5 1-1.5 2-1.5h2a4 4 0 0 0 4-4c0-4.4-4-8-9-8z"/><circle cx="7.5" cy="11" r="1.1"/><circle cx="11" cy="7.5" r="1.1"/><circle cx="15.5" cy="8.5" r="1.1"/>'),
  enHaut: I('<path d="M5 4h14M12 20V9M7 13l5-5 5 5"/>'),
  monter: I('<path d="M12 19V6M6 11l6-6 6 6"/>'),
  descendre: I('<path d="M12 5v13M6 13l6 6 6-6"/>'),
  enBas: I('<path d="M5 20h14M12 4v11M7 11l5 5 5-5"/>'),
  croix: I('<circle cx="12" cy="12" r="9"/><path d="M9 9l6 6M15 9l-6 6"/>'),
  aide: I('<circle cx="12" cy="12" r="9"/><path d="M9.6 9.3a2.5 2.5 0 0 1 4.8.9c0 1.7-2.4 2.1-2.4 3.6M12 17v.3"/>'),
  aiguillage: I('<path d="M6 20V9a5 5 0 0 1 5-5h7M15 1l3 3-3 3M6 13a5 5 0 0 0 5 5h7M15 15l3 3-3 3"/>'),
  plus: icones.plus,
  fleches: I('<path d="M4 8h15l-4-4M20 16H5l4 4"/>'),
  fleche: I('<path d="M4 12h15M14 7l5 5-5 5"/>'),
  flocon: I('<path d="M12 2v20M3.3 7l17.4 10M3.3 17 20.7 7M9.5 3.5 12 6l2.5-2.5M9.5 20.5 12 18l2.5 2.5"/>'),
  signature: I('<path d="M3 17c3-1 4-6 6-6s-1 7 2 7 3-5 5-5 1 3 3 3M3 21h18"/>'),
  coche: I('<path d="M5 12.5 10 17l9-10"/>', 'stroke-width="2.6"'),
  cadenas: I('<rect x="5" y="10.5" width="14" height="10" rx="2"/><path d="M8 10.5V8a4 4 0 0 1 8 0v2.5"/>'),
  // D347 : les quatre gestes sous la carte sortie.
  cadenasOuvert: I('<rect x="5" y="10.5" width="14" height="10" rx="2"/><path d="M8 10.5V8a4 4 0 0 1 7.6-1.7"/>'),
  retourner: I('<rect x="4" y="6" width="16" height="12" rx="2.5"/><path d="M4 10h16M9 21l3-3-3-3" transform="translate(0 -1)"/>'),
  jauge: I('<path d="M4 17a8 8 0 1 1 16 0M12 17l4-5"/><circle cx="12" cy="17" r="1.2"/>'),
  envoyer: I('<path d="M4 12 20 4l-5 16-3-7z"/><path d="M12 13l8-9"/>'),
  feuille: I('<path d="M5 19c0-8 5-13 15-14-1 10-6 15-14 15M5 19l7-7"/>'),
  sansContact: I('<path d="M8 8.5a5 5 0 0 1 0 7M11.5 6a8.5 8.5 0 0 1 0 12M15 3.5a12 12 0 0 1 0 17"/>'),
  minuteur: I('<circle cx="12" cy="13" r="8"/><path d="M12 9v4l2.5 2M9.5 2h5"/>'),
  camembert: icones.camembert,
  maison: icones.maison,
  etiquette: I('<path d="M3 12V4h8l10 10-8 8z"/><circle cx="7.5" cy="8.5" r="1.3"/>'),
  courbe: icones.marches,
  boites: I('<path d="M4 21V9l5-3v15M9 21V4l11 4v13M3 21h18M13 11h3M13 15h3"/>'),
  coeur: icones.coeur,
  // D464 : la carte « Tes papiers ».
  bouclier: icones.bouclier,
  colonnes: I('<path d="M3 10h18M5 10v8M9.5 10v8M14.5 10v8M19 10v8M3 20h18M12 3 3 8h18z"/>'),
  parasol: I('<path d="M3 12a9 9 0 0 1 18 0zM12 12v8a2 2 0 0 0 4 0"/>'),
  engrenages: I('<circle cx="9" cy="9" r="3"/><path d="M9 3v2M9 13v2M3 9h2M13 9h2M4.8 4.8l1.4 1.4M11.8 11.8l1.4 1.4M4.8 13.2l1.4-1.4M11.8 6.2l1.4-1.4"/><circle cx="17" cy="17" r="2.2"/><path d="M17 13.5v1.3M17 19.2v1.3M13.5 17h1.3M19.2 17h1.3"/>'),
  plateau: I('<path d="M3 13h5l1.5 3h5L16 13h5v6H3zM12 3v8M8.5 7.5 12 11l3.5-3.5"/>'),
  horloge: I('<path d="M3.5 12a8.5 8.5 0 1 0 2.5-6M3 3v4h4M12 8v4l3 2"/>'),
  personne: icones.personne,
  bouclier: icones.bouclier,
  document: icones.document,
  parasol: I('<path d="M3 12a9 9 0 0 1 18 0zM12 12v8a2 2 0 0 0 4 0"/>'),
  carte: I('<rect x="3" y="5.5" width="18" height="13" rx="3"/><path d="M3 9.5h18"/>'),
  colonnes: I('<path d="M3 9.5 12 4l9 5.5zM5 10v8M9.5 10v8M14.5 10v8M19 10v8M3 20h18"/>'),
  chevron: icones.chevron,
  // RNT-273 : le résumé des prélèvements et la carte d'une ligne.
  cycle: I('<path d="M4 12a8 8 0 0 1 13.7-5.6L20 9M20 4v5h-5M20 12a8 8 0 0 1-13.7 5.6L4 15M4 20v-5h5"/>'),
  carteMini: I('<rect x="3" y="6" width="18" height="13" rx="2.5"/><path d="M3 10.5h18"/>'),
};

// MARK: Styles de carte (StyleCarte, ObjetsBanque.swift) — cosmétique, côté app

/** id → [nom, couleurs du dégradé, motif, mate, encre claire (texte foncé)]. */
const STYLES = {
  minuit: ["Minuit", ["#1B1D2A", "#05060A"], "points"], argent: ["Argent brossé", ["#E4E6EA", "#9DA2AB"], "diagonales", 0, 1],
  ocean: ["Océan", ["#1B6FA8", "#062338"], "vagues"], aurore: ["Aurore", ["#3FBF85", "#173B2E", "#0D1411"], "rayons"], /* D353 : aux couleurs de Ascyrn */
  holo: ["Holographique", ["#E4E3DE", "#CFC6AE", "#C3D2C9", "#E9E4D6"], "cercles", 0, 1], neon: ["Néon", ["#E76FA3", "#141417"], "chevrons"],
  foret: ["Forêt", ["#2F6B4F", "#0B2017"], "guilloche"], carbone: ["Carbone", ["#2A2B2E", "#0E0F10"], "damier", 1],
  givre: ["Givre", ["#EAF4F7", "#A9C6D1"], "points", 0, 1], or: ["Or", ["#F1D58A", "#B8893A"], "guilloche", 0, 1],
  onyx: ["Onyx", ["#111111", "#000000"], "aucun", 1], rose: ["Or rose", ["#F3C9B8", "#C4877A"], "cercles", 0, 1],
  patriote: ["Stars & Stripes", ["#1F3A7A", "#B22234"], "chevrons"], acier: ["Acier", ["#6E7681", "#2B3036"], "diagonales"],
  coucher: ["Coucher de soleil", ["#FFB347", "#E2495B", "#5B2A86"], "rayons"], sable: ["Sable", ["#EAD9B5", "#C2A06B"], "points", 0, 1],
  platine: ["Platine", ["#F4F4F2", "#C9CACC"], "guilloche", 0, 1], encre: ["Encre de Chine", ["#14213D", "#050A14"], "chevrons"],
  sakura: ["Sakura", ["#FFD6E0", "#F2A1B8"], "points", 0, 1], washi: ["Washi", ["#F5EFE3", "#DCCFB4"], "cercles", 1, 1],
  sumi: ["Sumi", ["#2B2B2B", "#111111"], "rayons", 1], lagon: ["Lagon", ["#3CD3C7", "#0E6E7A"], "vagues"],
  nacre: ["Nacre", ["#F7F3EE", "#D8E4F0", "#F0DCEB"], "cercles", 0, 1], corail: ["Corail", ["#FF8C6B", "#C2414B"], "points"],
  bordeaux: ["Bordeaux", ["#7A1F33", "#2E0A12"], "diagonales"], champagne: ["Champagne", ["#F5E6C8", "#D2B98A"], "points", 0, 1],
  marine: ["Bleu marine", ["#1F2F5C", "#0A1128"], "chevrons"], emeraude: ["Émeraude", ["#1E8C5A", "#063A22"], "cercles"],
  terracotta: ["Terre cuite", ["#D27450", "#7A3018"], "damier", 1], jade: ["Jade", ["#6FC2A4", "#1F6B53"], "vagues", 0, 1],
  lavande: ["Lavande", ["#C9B8F2", "#7D67C2"], "rayons", 0, 1], cuivre: ["Cuivre", ["#E09A6B", "#8A4A24"], "diagonales"],
  ivoire: ["Ivoire", ["#FAF6EC", "#E2D9C3"], "guilloche", 0, 1], graphite: ["Graphite", ["#4A4F58", "#1C1F24"], "damier", 1],
  saphir: ["Saphir", ["#2E5BBA", "#0D2058"], "cercles"], rubis: ["Rubis", ["#D3213F", "#5E0717"], "rayons"],
  metal: ["Métal", ["#8E9097", "#3D3F45", "#6C6E74"], "diagonales"], noire: ["Noire", ["#1A1A1D", "#050506", "#2B2B30"], "aucun", 1],
  orMassif: ["Or massif", ["#E9CF8A", "#9C7A35", "#D9B866"], "guilloche", 0, 1], diamant: ["Diamant", ["#F1F3F6", "#BFD7FF", "#A9AFB8", "#F0E6FF"], "rayons", 0, 1],
};
/** Les finitions proposées par une banque, dans son esprit. */
const STYLES_BANQUE = {
  meuse: "minuit argent ocean", nebule: "aurore holo neon", sambre: "foret carbone givre", ardenne: "or onyx rose",
  ironvale: "patriote acier carbone", solstice: "coucher sable or", bellwether: "platine onyx encre", koen: "sakura washi sumi",
  sable: "lagon nacre corail", lumiere: "marine champagne bordeaux", alpenrot: "rubis platine graphite", harrow: "marine bordeaux ivoire",
  nordsee: "graphite saphir acier", tulp: "lavande corail ivoire", solera: "terracotta champagne rubis", doge: "bordeaux or jade",
  oasis: "or champagne onyx", merlion: "jade saphir platine", harbour: "rubis or encre", maple: "rubis ivoire carbone",
  ipe: "emeraude champagne coucher", jacaranda: "lavande lagon sable", hanok: "marine washi jade", alzette: "saphir platine graphite",
  ganga: "cuivre or emeraude", nil: "sable or lagon", savanna: "terracotta emeraude or", bosphore: "rubis cuivre ivoire",
  tianshan: "rubis or jade", jaguar: "emeraude terracotta onyx", neva: "saphir ivoire rubis", emir: "ivoire champagne emeraude",
};
const stylesDe = (banque) => (STYLES_BANQUE[banque] ?? "minuit argent").split(" ");
export const nomStyle = (id) => (id?.startsWith("palier-") && palierDuStyle(id) >= 0 ? `Carte ${PALIERS_FORTUNE[palierDuStyle(id)][1]}`
  : id && STYLES[id] ? STYLES[id][0] : "Couleurs de la banque");

// MARK: Les motifs gravés (FormeMotif)

const motifs = {};
function motif(nom) {
  if (motifs[nom] !== undefined) return motifs[nom];
  const W = 320, H = 202;
  let d = "";
  const r = (x) => x.toFixed(1);
  switch (nom) {
    case "points":
      for (let y = 6; y < H; y += 10) for (let x = Math.floor(y / 10) % 2 === 0 ? 6 : 11; x < W; x += 10) d += `M${r(x)} ${r(y + 0.9)}a.9.9 0 1 0 1.8 0a.9.9 0 1 0-1.8 0`;
      break;
    case "diagonales":
      for (let x = -H; x < W; x += 5) d += `M${x} ${H}L${x + H} 0`;
      break;
    case "vagues": case "guilloche": {
      const n = nom === "vagues" ? 9 : 16;
      for (let k = 0; k < n; k++) {
        const base = H * (0.08 + (0.9 * k) / n);
        const phase = nom === "guilloche" ? k * 0.5 : 0;
        d += `M0 ${r(base)}`;
        for (let x = 0; x <= W; x += 4) d += `L${x} ${r(base + Math.sin((x / W) * Math.PI * (nom === "vagues" ? 4 : 3) + phase) * H * 0.05)}`;
      }
      break;
    }
    case "rayons":
      for (let k = 0; k < 28; k++) { const a = Math.PI + (k / 27) * (Math.PI / 2); d += `M${W} ${H}L${r(W + Math.cos(a) * W * 1.3)} ${r(H + Math.sin(a) * W * 1.3)}`; }
      break;
    case "cercles":
      for (let ray = 12; ray < W * 1.2; ray += 9) d += `M${r(W * 0.85 - ray)} ${r(H * 0.15)}a${ray} ${ray} 0 1 0 ${ray * 2} 0a${ray} ${ray} 0 1 0 ${-ray * 2} 0`;
      break;
    case "chevrons":
      for (let y = 0; y < H + 12; y += 12) { d += `M0 ${y}`; for (let x = 0; x < W; x += 14) d += `L${x + 7} ${y - 6}L${x + 14} ${y}`; }
      break;
    case "damier":
      for (let y = 0, l = 0; y < H; y += 6, l++) for (let x = l % 2 ? 6 : 0; x < W; x += 12) d += `M${x} ${y}h6v6h-6z`;
      break;
    default: d = "";
  }
  motifs[nom] = d;
  return d;
}

// MARK: Logos des banques (LogoBanque, simplifiés)

function logo(banque, taille = 24) {
  const s = (corps, vb = "0 0 24 24") => `<svg class="logo-banque" width="${taille}" height="${taille}" viewBox="${vb}" aria-hidden="true">${corps}</svg>`;
  const sigle = (t) => `<span class="logo-sigle" style="font-size:${Math.round(taille * 0.55)}px">${t}</span>`;
  const cachet = (t, c) => s(`<circle cx="12" cy="12" r="9.6" fill="${c}"/><text x="12" y="16.2" text-anchor="middle" font-size="10.5" font-weight="700" fill="#fff">${t}</text>`);
  switch (banque) {
    case "meuse": return s('<path d="M2.4 14.5a9.6 9.6 0 0 1 19.2 0z" fill="currentColor" transform="translate(0 1)"/><rect x="0" y="16.4" width="24" height="2.2" fill="currentColor"/>');
    case "nebule": return s('<circle cx="11" cy="11" r="7.4" fill="none" stroke="currentColor" stroke-width="3.6"/><path d="M15.5 15.5l5 5" stroke="currentColor" stroke-width="3.8" stroke-linecap="round"/>');
    case "ardenne": return `<span class="logo-sigle cadre" style="font-size:${Math.round(taille * 0.5)}px">V&amp;F</span>`;
    case "bellwether": return sigle("B&amp;C");
    case "harrow": return sigle("H&amp;L");
    case "koen": return cachet("公", "#C8102E");
    case "hanok": return cachet("한", "#1D3A6C");
    case "ganga": return cachet("ग", "#E07B39");
    case "tianshan": return cachet("天", "#C3001A");
    case "solstice": case "solera": case "savanna": return s('<circle cx="12" cy="12" r="4.6" fill="currentColor"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9 7 7M17 17l2.1 2.1M4.9 19.1 7 17M17 7l2.1-2.1" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>');
    case "ironvale": return s('<path d="M12 2 4 5v6c0 5 3.4 8.6 8 11 4.6-2.4 8-6 8-11V5z" fill="none" stroke="currentColor" stroke-width="2"/><path d="M12 2v20c-4.6-2.4-8-6-8-11V5z" fill="currentColor"/>');
    case "sable": case "nordsee": return s('<path d="M2 9c2.5-2 4.5-2 7 0s4.5 2 7 0 4.5-2 6 0M2 15c2.5-2 4.5-2 7 0s4.5 2 7 0 4.5-2 6 0" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/>');
    case "alpenrot": return s('<path d="M1 20 8.5 7l4.5 7.5L16 10l7 10z" fill="currentColor"/>');
    case "doge": case "oasis": return s('<path d="M3 18 2 7l5.5 4L12 4l4.5 7L22 7l-1 11z" fill="currentColor"/>');
    case "maple": case "ipe": return s('<path d="M12 2c4 4 7 8 7 12a7 7 0 0 1-14 0c0-4 3-8 7-12zM12 9v13" fill="currentColor" stroke="currentColor" stroke-width="0.5"/>');
    case "neva": return s('<path d="M12 2v20M3.3 7l17.4 10M3.3 17 20.7 7" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/>');
    case "nil": return s('<path d="M12 3 22 20H2z" fill="currentColor"/>');
    case "alzette": case "emir": return s('<path d="M12 2 21 12 12 22 3 12z" fill="currentColor"/>');
    case "bosphore": return s('<path d="M15 3a9 9 0 1 0 6 13A7.5 7.5 0 0 1 15 3z" fill="currentColor"/>');
    default: return s('<path d="M2.5 9.5 12 3.5l9.5 6zM4.5 10.5h15v1.5h-15zM5.5 13v5.5M9.8 13v5.5M14.2 13v5.5M18.5 13v5.5M3 20h18v1.5H3z" fill="currentColor" stroke="currentColor" stroke-width="1.2"/>');
  }
}

// MARK: Objets dessinés

const puce = (petite = false, argent = false) => `<span class="puce-carte ${petite ? "petite" : ""} ${argent ? "argent" : ""}" aria-hidden="true"><i></i><i></i><b></b></span>`;

/** CarteBancaire : une carte aux couleurs de sa banque (ou de son style), solde dessus. */
function carteBancaire(c, { attrs = "", classe = "", verso = false, cartes = null } = {}) {
  // RNT-276 (D263) : une carte de fortune (« palier-or »), ou une ancienne finition de record, fondue dans son palier.
  const pf = palierDuStyle(c.style);
  if (pf >= 0) {
    injecterCSS();
    const id = PALIERS_FORTUNE[pf][0];
    classe += ` fortune m-${id}`;
  }
  const st = pf < 0 && c.style && STYLES[c.style];
  const couleurs = st ? st[1] : c.couleurs?.length ? c.couleurs : ["#3A3D45", "#17181C"];
  const clair = !!(st && st[4]);
  const mate = !!(st && st[3]);
  const finition = st ? st[2] : STYLES[stylesDe(c.banque)[0]]?.[2] ?? "aucun";
  const encre = clair ? "#1D1C1A" : "#fff";
  const epargne = c.nature === "epargne";
  const fortune = pf >= 0 ? PALIERS_FORTUNE[pf][0] : null;
  // D389 : le style gagné ne se porte que sur UNE carte (celle choisie dans Personnaliser) ; sans la liste (aperçu) : aucune.
  const gagne = cartes && styleCarteEquipe() && porteuseStyleGagne(cartes) === idRef(c.ref) ? styleCarteEquipe() : null;
  // D347 : le verso, pour le style : des numéros de décor (jamais de vraies données).
  if (verso && c.verso) {
    return `<div class="carte-bancaire verso ${classe}" style="--fond:${fortune ? "var(--fond-f)" : `linear-gradient(135deg,${couleurs.join(",")})`};--encre:${fortune ? "var(--encre-f)" : encre}" ${attrs}
      role="${attrs.includes("data-action") ? "button" : "img"}" aria-label="${esc(`Verso de ${c.nom} : numéros de décor`)}">
      ${fortune ? couchesFortune(fortune) : ""}
      <div class="cb-bande" aria-hidden="true"></div>
      <div class="cb-signature" aria-hidden="true"><span></span><b class="chiffres">${esc(c.verso.cryptogramme)}</b></div>
      <div class="cb-v-bas">
        <span class="cb-v-num">${esc(c.verso.numero)}</span>
        <span class="cb-v-champs"><span><small>Expire fin</small><b>${esc(c.verso.expiration)}</b></span><span><small>Décor</small><b>${esc(c.banqueNom)}</b></span></span>
      </div>
    </div>`;
  }
  return `<div class="carte-bancaire ${classe}${c.bloquee ? " bloquee" : ""}" style="${fortune ? "--fond:var(--fond-f);--encre:var(--encre-f)" : `--fond:linear-gradient(135deg,${couleurs.join(",")});--encre:${encre}`}" ${attrs}
      role="${attrs.includes("data-action") ? "button" : "img"}" aria-label="${esc(`${c.nom}, ${c.banqueNom}, ${eurosC(c.solde)}`)}">
    ${!fortune && !epargne && gagne ? styleCarte(gagne, { puce: false }).replace("cz-style-carte", "cz-style-carte carte-style-cosmetique") /* D381 : le style gagné passe avant celui de la banque */
      : fortune ? couchesFortune(fortune) : `<svg class="motif" viewBox="0 0 320 202" preserveAspectRatio="none" aria-hidden="true"><path d="${motif(finition)}" fill="none" stroke="${encre}" stroke-opacity=".09" stroke-width=".8" vector-effect="non-scaling-stroke"/></svg>
    ${mate ? "" : '<div class="reflet"></div>'}`}
    <div class="haut">
      ${logo(c.banque, 24)}
      <div class="noms"><div class="b">${esc(c.banqueNom)}</div><div class="n">${esc(c.nom)}</div></div>
      <div class="solde chiffres ${c.solde < 0 ? "negatif" : ""}">${c.devise && c.devise !== "EUR" ? `${enDevise(c.soldeDevise, c.symbole, { centimes: true })}<small class="bq-equiv">≈ ${eurosC(c.solde)}</small>` : eurosC(c.solde)}</div>
    </div>
    <div class="milieu">${epargne
      ? `<span class="livret">${ic.feuille}<span><b>Livret d'épargne</b><small>${esc(c.detail)}</small></span></span>`
      : `${puce(false, !!fortune && PUCE_ARGENT.has(fortune))}<span class="ondes">${ic.sansContact}</span>`}</div>
    <div class="bas"><span class="numero">${esc(c.numero)}</span><span class="genre">${c.bloquee ? `${ic.cadenas}Bloquée` : epargne ? "Épargne" : "Débit"}</span></div>
  </div>`;
}

/** Les billets de la liasse (Liasse.billets) : au plus `maximum`, du plus gros au plus petit. */
function billets(m, maximum = 5) {
  let reste = Math.floor(Math.max(0, m) / 100);
  const sortie = [];
  for (const c of [500, 200, 100, 50, 20, 10, 5]) {
    if (sortie.length >= maximum) break;
    const n = Math.min(Math.floor(reste / c), maximum - sortie.length);
    for (let i = 0; i < n; i++) sortie.push(c);
    reste -= n * c;
  }
  return sortie;
}
const TEINTES_BILLET = { 500: ["#B49AC8", "#7E6295"], 200: ["#E4CB7E", "#B1924A"], 100: ["#9CC29A", "#678F67"], 50: ["#EDB27A", "#C27D45"], 20: ["#95B1D8", "#5E7DA8"], 10: ["#E19A90", "#AE665D"], 5: ["#BFC3C5", "#8A9093"] };

/** Portefeuille : du cuir surpiqué, les billets qui dépassent. */
function portefeuille(m, { sorti = false, attrs = "", classe = "" } = {}) {
  const b = billets(m, 5);
  const n = b.length;
  const liasse = b.map((v, rang) => {
    const k = rang - Math.floor(n / 2);
    const [c1, c2] = TEINTES_BILLET[v];
    return `<span class="billet" style="--c1:${c1};--c2:${c2};z-index:${n - rang};transform:translate(${k * (sorti ? 20 : 12)}px,${sorti ? -36 + rang * 4 : -11 + rang * 1.5}px) rotate(${k * (sorti ? 4 : 1.5)}deg)"><i>${v}</i></span>`;
  }).join("");
  return `<div class="portefeuille ${sorti ? "sorti" : ""} ${classe}" ${attrs} role="${attrs.includes("data-action") ? "button" : "img"}" aria-label="Portefeuille, ${esc(eurosC(m))} en liquide">
    <div class="liasse">${liasse}</div>
    <div class="cuir">
      <div class="haut"><div class="noms"><div class="b">Portefeuille</div><div class="n">Liquide, invisible au fisc, exposé au vol</div></div><div class="solde chiffres">${eurosC(m)}</div></div>
      <span class="fermoir"><i></i></span>
    </div>
  </div>`;
}

/** MiniCarte : couleurs et puce, sans texte. */
function miniCarte(c) {
  const pf = palierDuStyle(c.style); // RNT-276 : une carte de fortune garde sa matière
  if (pf >= 0) injecterCSS();
  const st = c.style && STYLES[c.style];
  const couleurs = st ? st[1] : c.couleurs;
  return `<span class="mini-carte ${pf >= 0 ? `m-${PALIERS_FORTUNE[pf][0]}` : ""}" style="background:${pf >= 0 ? "var(--fond-f)" : `linear-gradient(135deg,${couleurs.join(",")})`}"><i></i></span>`;
}

// Le papier : contrats, avis, police.
const champPapier = (libelle, valeur, fort = false) =>
  `<div class="champ-papier ${fort ? "fort" : ""}"><span>${libelle}</span><b>${valeur}</b></div>`;
const titrePapier = (titre, sous) => `<div class="titre-papier"><h3>${titre}</h3><div>${sous}</div></div>`;
const talon = (texte, valeur) => `<div class="talon"><span>${texte}</span><b>${valeur}</b></div>`;
const etiquetteEncre = (t) => `<span class="etiquette-encre">${t}<svg viewBox="0 0 24 24" width="10" height="10" fill="none" stroke="currentColor" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"><path d="M9 5l7 7-7 7"/></svg></span>`;

function contratPapier(c, rembourser) {
  const prog = c.capital > 0 ? Math.min(1, Math.max(0, 1 - c.restant / c.capital)) : 0;
  const trace = lireSignature(idContrat(c));
  return `<div class="papier empile">
    <div class="bq-x1 rangee">
      ${titrePapier(`Contrat de ${esc(c.titre.toLowerCase())}`, `Entre ${esc(c.preteur)} et toi`)}
      <span class="tampon-banque" style="background:linear-gradient(${c.couleurs.join(",")})"></span>
    </div>
    <div class="champs-papier">
      ${champPapier("Capital emprunté", euros(c.capital))}
      ${champPapier("Taux", c.taux === 0 ? "sans intérêts" : pct(c.taux, 2))}
      ${champPapier("Échéance", `${euros(c.echeance)} chaque dimanche`)}
      ${champPapier("Échéances restantes", String(c.echeancesRestantes))}
      ${champPapier("Restant dû", euros(c.restant), true)}
    </div>
    <div><div class="rail-papier"><i style="width:${Math.max(1, prog * 100)}%"></i></div><div class="bq-x2 encre2">${pct(prog)} remboursés</div></div>
    <div class="bq-x3 rangee entre">
      <div class="lu"><i>Lu et approuvé</i>${trace ? traceSvg(trace, 130, 46) : ""}<span class="ligne-signature"></span></div>
      ${rembourser ? `<button class="bouton-encre" data-action="rembourser" data-contrat='${esc(JSON.stringify(c))}'>Rembourser</button>` : ""}
    </div>
    ${c.renegociation ? `<div class="bq-x4 rangee entre">${c.renegociation.refus
      ? `<span class="bq-x5 encre2">${esc(c.renegociation.refus)}</span>`
      : `<button class="bouton-encre" data-action="renegocier" data-credit="${c.renegociation.credit}" data-semaines="${c.renegociation.semaines}" data-titre="${esc(c.titre)}">Renégocier</button>`}</div>` : ""}
  </div>`;
}

function policeAssurance(t, invite) {
  const actif = t.categories.some((c) => c.nombre > 0 && (c.niveau ?? 1) > 0);
  const niveau = (c) => (c.niveau == null ? "chacun son niveau" : c.options.find((o) => o.id === c.niveau)?.nom.toLowerCase() ?? "non assuré");
  return `<div class="papier empile">
    <div class="bq-x1 rangee">
      ${titrePapier("Police d'assurance", "Véhicules, biens et boîtes, chaque semaine")}
      <span class="tampon-assure ${actif ? "" : "non"}" aria-hidden="true">${actif ? ic.bouclier : ic.bouclier}<b>${actif ? "Assuré" : "Non assuré"}</b></span>
    </div>
    <div class="champs-papier">${t.categories.map((c) => `<div>${champPapier(esc(c.nom), c.nombre === 0 ? "rien à assurer" : `${euros(c.primeSemaine)} par semaine`)}
      ${c.nombre > 0 ? `<div class="bq-x6 encre2">${esc(c.detail)}, ${esc(niveau(c))}</div>` : ""}</div>`).join("")}</div>
    ${talon("Ce que tu paies vraiment par semaine", euros(t.totalSemaine))}
    <p class="bq-x5 encre2">Véhicules et biens prélevés le dimanche ; chaque boîte paie sa prime dans ses charges.</p>
    ${invite ? `<div class="rangee entre"><span class="bq-x5 encre2">${t.rembourse > 0 ? `${euros(t.rembourse)} pris en charge récemment` : "De la RC à l'omnium total"}</span>${etiquetteEncre("Garanties")}</div>` : ""}
  </div>`;
}

// MARK: Signatures (Signatures.swift : gardées sur l'appareil, par contrat)

const idContrat = (c) => ("credit" in c.nature ? `c${c.nature.credit.id}` : `d${c.nature.dette.rang}`);
function lireSignature(id) {
  try { const t = JSON.parse(lire(`grind.signature.${id}`) ?? "null"); return Array.isArray(t) && t.length ? t : null; } catch { return null; }
}
function traceSvg(traits, w, h) {
  return `<svg class="trace" width="${w}" height="${h}" viewBox="0 0 1 1" preserveAspectRatio="none" aria-hidden="true">${traits.map((t) =>
    `<polyline points="${t.map(([x, y]) => `${x.toFixed(3)},${y.toFixed(3)}`).join(" ")}" fill="none" stroke="#1F3A8A" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" vector-effect="non-scaling-stroke"/>`).join("")}</svg>`;
}

// MARK: État local des écrans (ce que @State garde sur l'iPhone)

const etat = {
  ouverte: null, // la carte sortie de la pile
  verso: null, // D347 : la carte retournée (son verso de décor)
  virement: null, // { etape, source, destination }
  compte: null, // l'ouverture d'un compte
  credit: { montant: null, semaines: null, banque: null, traits: [] },
  impots: { source: null, montant: null, don: 50_000 },
};

// MARK: Page Banque

const boutonsBanque = (t) => `
      ${boutonAide("banque", { grand: true })}
      <span class="pilule-ancre">${piluleAction({ mot: "Versements", libelle: "Où arrive ton argent", action: "versements", icone: ic.aiguillage, cleAide: "banque.versements", discrete: true, desactive: !t })}${bulleAide("banque.versements", "Ici pour choisir sur quel compte arrive chaque rentrée : salaire, loyers, dividendes.", "banque")}</span>
      <span class="pilule-ancre">${piluleAction({ mot: "Ouvrir", libelle: "Ouvrir un compte", action: "ouvrirCompte", cleAide: "banque", desactive: !t })}${bulleAide("banque", "Ici pour ouvrir un compte : courant, épargne, une carte, dans une autre banque.")}</span>`; // D485 : la pilule « + Ouvrir »

const pageBanque = {
  titre: "Banque",
  css: ["banque", "manger"], // lot A : css/pages/banque.css ; RNT-210 : le coffre et le portefeuille (manger.js)

  async donnees(ctx) {
    const [t, a, imp, pf, vie] = await Promise.all([ctx.tableau("banque"), ctx.tableau("assurances"), ctx.tableau("impots"), ctx.tableau("portefeuille"),
      ctx.tableau("trainDeVie")]);
    // RNT-177 : le portefeuille expliqué (plafond, avantages, coffres) sous la carte du liquide.
    if (t) t.pf = pf;
    return { t, a, imp, pf, vie };
  },
  rendu(d) {
    styles();
    const t = d?.t;
    if (!t) return `${enteteRacine("Banque", { droite: boutonsBanque(t) })}<p class="aide">Les comptes s'ouvrent avec ta première saison.</p>`;
    glisse.t = t; // D347 : la pile qu'on glisse
    return `${enteteRacine("Banque", { droite: boutonsBanque(t) })}<div class="banque">${haut(t, d)}${bas(t, d)}</div>`;
  },
  // Lot A, l'exemple du grand écran (docs/web-design.md) : la pile de cartes à gauche, les papiers à droite ;
  // crédit, assurances et impôts s'ouvrent dans le panneau de détail au palier large (`panneau: true`).
  renduLarge(d) {
    styles();
    const t = d?.t;
    if (!t) return pageBanque.rendu(d);
    glisse.t = t;
    return `${enteteRacine("Banque", { droite: boutonsBanque(t) })}${colonnes(`<div class="banque">${haut(t, d)}</div>`, `<div class="banque">${bas(t, d)}</div>`, { classe: "large-gauche" })}`;
  },
  actions: {
    ...actionsCoffre,
    basculer(ctx, el, d) {
      const id = el.dataset.id;
      if (glisse.avale) { glisse.avale = false; return; } // D347 : la carte vient d'être glissée
      etat.ouverte = etat.ouverte === id ? null : id;
      etat.verso = null;
      if (document.getElementById("liste-cartes")) repeindreCartes(d.t); else redessinerPile(d.t);
      majDepensesMois(d.t); // D351
    },
    // RNT-310 : la pile ou la liste compacte (gardée), la recherche, le tri, les sections repliées.
    dispositionCartes(ctx, el) { LL.ecrire("banque.disposition", el.dataset.valeur); ctx.redessiner(); },
    chercherCartes(ctx, el, d) { vueCartes.q = el.value; repeindreCartes(d.t); },
    trierCartes(ctx, el, d) {
      LL.ecrire("banque.tri", el.value);
      const n = el.previousElementSibling; if (n) n.textContent = TRIS_CARTES.find((x) => x.id === el.value)?.nom ?? "";
      repeindreCartes(d.t);
    },
    replierCartes(ctx, el, d) { LL.basculerRepli("banque.replis", el.dataset.id); repeindreCartes(d.t); },
    // D347 : les quatre gestes de la carte sortie.
    bloquerCarte(ctx, el, d) {
      const c = d.t.cartes.find((x) => idRef(x.ref) === el.dataset.id);
      if (!c) return;
      return ctx.decider("banque", { carte: { _0: { bloquer: { carte: cleCarte(c), _1: !c.bloquee } } } },
        { succes: c.bloquee ? `${c.nom} débloquée` : `${c.nom} bloquée : elle ne paie plus rien` });
    },
    retournerCarte(ctx, el, d) {
      const id = el.dataset.id;
      etat.verso = etat.verso === id ? null : id;
      retourner(d.t, id);
    },
    plafondCarte(ctx, el, d) {
      const c = d.t.cartes.find((x) => idRef(x.ref) === el.dataset.id);
      if (c) ouvrirPlafond(ctx, c, d.t);
    },
    envoyerA(ctx, el, d) {
      const x = d.t.envois?.destinataires.find((p) => p.id === el.dataset.id);
      if (x) ouvrirEnvoi(ctx, d.t, x);
    },
    virement: (ctx, el, d) => ouvrirVirement(ctx, d.t),
    ouvrirCompte: (ctx, el, d) => ouvrirCompte(ctx, d.t),
    versements: (ctx, el, d) => ouvrirVersements(ctx, d.t),
    style(ctx, el, d) {
      const c = d.t.cartes.find((x) => idRef(x.ref) === el.dataset.id);
      if (c) ouvrirStyle(ctx, c);
    },
    // RNT-184 : l'appui long sur une carte (ou le clic droit) ouvre ce menu.
    menuCarte(ctx, el, d) {
      const rang = d.t.cartes.findIndex((x) => idRef(x.ref) === el.dataset.id);
      if (rang >= 0) ouvrirMenuCarte(ctx, d.t, rang);
    },
    async fermerCompte(ctx, el, d) {
      const c = d.t.cartes.find((x) => idRef(x.ref) === el.dataset.id);
      if (!c || c.principal) return; // RNT-219 : le compte de départ ne se ferme pas
      etat.ouverte = null;
      await ctx.decider("banque", { fermerCompte: { _0: c.ref.compte._0 } }, { succes: `${c.nom} fermé` });
    },
    async degeler(ctx, el) {
      await ctx.decider("banque", { degeler: { carte: Number(el.dataset.carte) } }, { succes: "Carte dégelée" });
    },
    rembourser(ctx, el, d) {
      const c = JSON.parse(el.dataset.contrat);
      // RNT-219 : n'importe quel moyen peut rembourser (la fenêtre de paiement le demande ensuite).
      const possible = Math.max(0, ...d.t.cartes.filter((x) => x.nature === "courant").map((x) => x.solde), d.t.liquide);
      const operation = (v) => ("credit" in c.nature ? { remboursement: { credit: c.nature.credit.id, montant: v } } : { remboursementDette: { rang: c.nature.dette.rang, montant: v } });
      pave(ctx, {
        titre: `Rembourser : ${c.titre}`,
        maximum: Math.min(c.restant, possible),
        valider: (v) => ctx.decider("banque", operation(v), { succes: `${eurosC(v)} remboursés` }),
      });
    },
    // RNT-303 : renégocier un crédit en cours (une fois) : la durée au choix, les frais, le taux du jour.
    async renegocier(ctx, el) {
      const credit = Number(el.dataset.credit), titre = el.dataset.titre;
      let semaines = Number(el.dataset.semaines);
      let rn = await ctx.tableau("renegociation", { credit, semaines }).catch(() => null);
      const changer = async (c, n) => { semaines = n; rn = await ctx.tableau("renegociation", { credit, semaines }).catch(() => rn); c.redessiner(); };
      ctx.feuille({ titre: `Renégocier : ${titre}`, rendu: () => !rn ? `<p class="aide">Ce crédit n'existe plus.</p>` : `<div class="bq-x7 pile">
        <div class="bq-x8 rangee entre"><span class="bq-x9 chiffres">${rn.semaines} semaine${rn.semaines > 1 ? "s" : ""}</span>
          <span class="bq-x10 rangee">${petit("−", "moins", { desactive: rn.semaines <= 1 })}${petit("+", "plus")}</span></div>
        <p class="aide">Frais de dossier : ${euros(rn.frais)}<br>Taux : ${pct(rn.ancienTaux, 2)} → ${pct(rn.taux, 2)}<br>Échéance : ${euros(rn.ancienneEcheance)} → ${euros(rn.echeance)} par semaine</p>
        <p class="aide">Une seule fois par crédit. Refusée avec une facture impayée ou un casier.</p>
        ${rn.refus ? `<p class="bq-x11 aide">${esc(rn.refus)}</p>` : ""}
        ${bouton("Renégocier", "valider", { desactive: !!rn.refus })}</div>`, actions: {
        moins: (c) => changer(c, Math.max(1, rn.semaines - 1)),
        plus: (c) => changer(c, rn.semaines + 1),
        valider: (c) => c.decider("banque", { renegocier: { credit, semaines: rn.semaines } }, { succes: "Crédit renégocié" }),
      } });
    },
    async conge(ctx) { await ctx.commande("conge", {}, { succes: "Congé pris : profite de ta journée" }); },
    // RNT-219 : une facture se paie par la fenêtre de paiement ; un prélèvement change de carte.
    payerFacture: (ctx, el) => ctx.decider("banque", { payerFacture: { _0: Number(el.dataset.facture) } }, { succes: `${el.dataset.libelle} : payé`, fermer: false }),
    changerPrelevement: (ctx, el, d) => ouvrirPrelevement(ctx, d.t, el.dataset.cle),
  },
};

/** RNT-184 : renommer, déplacer, fermer ; RNT-393 : le style se choisit dans Profil › Personnaliser. */
function ouvrirMenuCarte(ctx, t, rang) {
  const c = t.cartes[rang], n = t.cartes.length;
  const ligne = (action, texte, icone, extra = "") => `<button class="ligne" data-action="${action}" ${extra}><span class="bq-x12">${icone}</span><span class="bq-x13 titre">${texte}</span></button>`;
  const deplacer = (position, texte) => ctx.decider("banque", { deplacerCarte: { _0: c.ref, position } }, { succes: texte });
  ctx.feuille({
    titre: c.nom,
    contenu: `<div class="bq-x14 carte">
        ${ligne("mcRenommer", "Renommer", ic.crayon)}
        ${rang > 0 ? ligne("mcPremier", "En premier", ic.enHaut) + ligne("mcMonter", "Monter", ic.monter) : ""}
        ${rang < n - 1 ? ligne("mcDescendre", "Descendre", ic.descendre) + ligne("mcDernier", "En dernier", ic.enBas) : ""}
        ${c.fermable ? ligne("mcFermer", `<span class="bq-x15">Fermer ce compte</span>`, `<span class="bq-x15">${ic.croix}</span>`) : ""}
      </div>
      <button class="bouton discret" data-action="fermerFeuille">Annuler</button>`,
    actions: {
      mcRenommer: () => ouvrirRenommer(ctx, c),
      mcPremier: () => deplacer(0, `${c.nom} passe en premier`),
      mcMonter: () => deplacer(rang - 1, `${c.nom} déplacée`),
      mcDescendre: () => deplacer(rang + 1, `${c.nom} déplacée`),
      mcDernier: () => deplacer(n - 1, `${c.nom} déplacée`),
      async mcFermer() {
        if (c.principal) return;
        etat.ouverte = null;
        await ctx.decider("banque", { fermerCompte: { _0: c.ref.compte._0 } }, { succes: `${c.nom} fermé` });
      },
    },
  });
}

function ouvrirRenommer(ctx, c) {
  ctx.feuille({
    titre: "Renommer la carte",
    contenu: `<p class="aide">24 caractères au plus. Laisse vide pour revenir au nom d'origine.</p>
      <input class="champ" id="mc-nom" maxlength="24" value="${esc(c.nom)}" aria-label="Nom de la carte" autocomplete="off">
      ${bouton("Renommer", "mcValider")}
      <button class="bouton discret" data-action="fermerFeuille">Annuler</button>`,
    actions: {
      mcValider() {
        const n = (document.getElementById("mc-nom")?.value ?? "").trim();
        return ctx.decider("banque", { renommerCarte: { _0: c.ref, _1: n } }, { succes: n ? `Carte renommée : ${n}` : `${c.nom} reprend son nom` });
      },
    },
  });
  setTimeout(() => { const i = document.getElementById("mc-nom"); i?.focus(); i?.select(); }, 50);
}

// L'appui long (500 ms) ou le clic droit sur une carte de la pile : le menu de la carte.
// Le toucher qui suit un appui long ne sort pas la carte.
if (typeof document !== "undefined") {
  let minuteur = null, depart = null, avale = false;
  const carteSous = (e) => e.target.closest?.("#pile [data-action=basculer][data-id]:not([data-id=liquide]), #liste-cartes [data-action=basculer][data-id]:not([data-id=liquide])");
  const ouvrir = (el) => {
    const b = document.createElement("button");
    b.dataset.action = "menuCarte"; b.dataset.id = el.dataset.id; b.hidden = true;
    el.parentElement.appendChild(b); b.click(); b.remove();
  };
  document.addEventListener("pointerdown", (e) => {
    const el = carteSous(e);
    if (!el || e.button > 0) return;
    depart = [e.clientX, e.clientY];
    minuteur = setTimeout(() => { minuteur = null; avale = true; navigator.vibrate?.(10); ouvrir(el); }, 500);
  });
  const annuler = () => { clearTimeout(minuteur); minuteur = null; };
  document.addEventListener("pointermove", (e) => { if (minuteur && depart && Math.hypot(e.clientX - depart[0], e.clientY - depart[1]) > 8) annuler(); });
  document.addEventListener("pointerup", annuler);
  document.addEventListener("pointercancel", annuler);
  document.addEventListener("click", (e) => { if (avale && carteSous(e)) { e.stopPropagation(); e.preventDefault(); } avale = false; }, true);
  document.addEventListener("contextmenu", (e) => { const el = carteSous(e); if (el) { e.preventDefault(); ouvrir(el); } });
}

function haut(t) {
  // RNT-173 : « Te verser un revenu » n'est plus ici : on se verse depuis la holding (Actifs › Entreprises) ou une boîte.
  return `
  <div class="liquidites"><div class="bq-x16 t2">Liquidités</div><div class="chiffres gros">${euros(liquidites(t))}</div></div>
  ${bouton(`${ic.fleches} Virement, retrait ou dépôt`, "virement", { genre: "secondaire" })}
  ${t.gelJusqua ? `<div class="gel"><span class="bq-x17">${ic.flocon}</span><span class="bq-x13">Compte courant gelé jusqu'à ${heure(t.gelJusqua)} : paie avec une autre carte ou le liquide.</span>
      ${petit("Lever à l'agence", "degeler", { donnees: { carte: -1 } })}</div>` : ""}
  ${sectionAPayer(t.aPayer)}
  ${t.cartes.length >= 3 ? `<div class="rangee entre"><span class="libelle">${t.cartes.length} cartes</span>${selecteurPile(t.cartes.length)}</div>` : ""}
  ${enListeCartes(t) ? `<div class="pz-pile lp-g10" id="liste-cartes">${listeCartes(t)}</div>` : `<div class="pile-cartes" id="pile">${pile(t)}</div>`}
  <div id="bq-dm" ${carteCouranteSortie(t) ? "hidden" : ""}>${depensesDuMois(t) /* D347 : « Dépensé ce mois », par poste ; D351 : une carte sortie montre le sien seul */}</div>
  ${envoiRapide(t) /* D347 : envoyer à un joueur en deux gestes, et le fil */}
  ${carteRevenus(t.revenus) /* RNT-272 (D250) : ce que le livret et les chantiers versent ce soir */}
  ${ligneSalaire(t.salaire, { carte: true }) /* RNT-258 (D261) : le taux du focus et son palier */}`;
}

const ICONES_FACTURE = {
  "building.columns.fill": '<path d="M3 10h18M5 10v8M9.5 10v8M14.5 10v8M19 10v8M3 20h18M12 3 3 8h18z"/>',
  "exclamationmark.triangle.fill": '<path d="M12 3 2 20h20zM12 10v4M12 17v.5"/>',
  "arrow.uturn.left.circle.fill": '<circle cx="12" cy="12" r="9"/><path d="M9 9 6 12l3 3M6 12h8a3 3 0 0 1 0 6h-1"/>',
  "car.fill": '<path d="M5 16V11l2-5h10l2 5v5M3 16h18M7 19v-3M17 19v-3"/>',
  "house.fill": '<path d="M4 11 12 4l8 7v9H4zM10 20v-6h4v6"/>',
  "cross.case.fill": '<rect x="3" y="7" width="18" height="13" rx="2"/><path d="M9 7V4h6v3M12 11v6M9 14h6"/>',
  "hammer.fill": '<path d="M14 4l6 6-3 3-6-6zM11 7 4 14l3 3 7-7"/>',
  "doc.text.fill": '<path d="M6 3h9l4 4v14H6zM9 12h7M9 16h7"/>',
};
const iconeFacture = (n) => `<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONES_FACTURE[n] ?? ICONES_FACTURE["doc.text.fill"]}</svg>`;

/** RNT-219 : les factures à payer, la plus urgente d'abord ; une ligne ouvre la fenêtre de paiement (Banque et cloche). */
const STYLE_A_PAYER = `
  .a-payer { display: flex; flex-direction: column; gap: 10px; }
  .a-payer .facture, .prelevement { display: flex; align-items: center; gap: 12px; width: 100%; padding: 12px 16px; text-align: left; color: var(--texte); min-height: 56px; }
  .a-payer .facture + .facture, .prelevement + .prelevement { border-top: 1px solid var(--filet); }
  .a-payer .facture .titre, .prelevement .titre { display: block; font-size: 15px; font-weight: 600; overflow-wrap: anywhere; }
  .a-payer .facture .aide, .prelevement .aide { display: block; margin: 2px 0 0; }
  .a-payer .facture.retard .aide, .a-payer .facture.retard .pastille-facture { color: var(--alerte); }
  .a-payer .pastille-facture { width: 34px; height: 34px; border-radius: 50%; flex: none; display: grid; place-items: center; background: var(--puce, rgba(255,255,255,.06)); color: var(--texte2); }
  .a-payer .montant-facture { display: flex; flex-direction: column; align-items: flex-end; gap: 2px; flex: none; }
  .a-payer .montant-facture .chiffres { font-size: 15px; letter-spacing: 0; }
  .a-payer .montant-facture .payer { font-size: 12px; font-weight: 600; color: var(--accent); }
  .a-payer .entete-a-payer { align-items: baseline; }
  .a-payer .total-a-payer { font-size: 15px; letter-spacing: 0; }
  .a-payer .total-a-payer.retard { color: var(--alerte); }
  .carte.sans-marge { padding: 0; }
  .ligne .corps-ligne { flex: 1; min-width: 0; }
  .prelevement .par-semaine { font-size: 14px; letter-spacing: 0; }
  .prelevement .chevron-ligne { width: 14px; }
  .ligne .coche-ligne { color: var(--accent); }
`;

function stylesAPayer() {
  if (typeof document === "undefined" || document.getElementById("style-a-payer")) return;
  const s = document.createElement("style");
  s.id = "style-a-payer";
  s.textContent = STYLE_A_PAYER;
  document.head.append(s);
}

export function sectionAPayer(lignes) {
  stylesAPayer();
  if (!lignes?.length) return "";
  const total = lignes.reduce((s, f) => s + f.total, 0);
  const retard = lignes.some((f) => f.enRetard);
  return `<section class="a-payer" aria-label="À payer">
    <div class="rangee entre entete-a-payer"><span class="libelle">À payer</span><span class="chiffres total-a-payer ${retard ? "retard" : ""}">${eurosC(total)}</span></div>
    <div class="carte sans-marge">${lignes.map((f) => `
      <button class="ligne facture ${f.enRetard ? "retard" : ""}" data-action="payerFacture" data-facture="${f.id}" data-libelle="${esc(f.libelle)}" aria-label="${esc(`${f.libelle}, ${eurosC(f.total)}. ${f.texte}. Payer`)}">
        <span class="pastille-facture">${iconeFacture(f.icone)}</span>
        <span class="corps-ligne"><span class="titre">${esc(f.libelle)}</span><span class="aide">${esc(f.texte)}</span></span>
        <span class="montant-facture"><span class="chiffres">${eurosC(f.total)}</span><span class="payer">Payer</span></span>
      </button>`).join("")}</div>
  </section>`;
}

/** RNT-273 : dans la Banque, le résumé des prélèvements ; il ouvre la page Prélèvements. */
function sectionPrelevements(t) {
  stylesAPayer();
  const l = t.prelevements ?? [];
  if (!l.length) return "";
  const total = l.reduce((s, p) => s + p.montantSemaine, 0);
  const risque = l.filter((p) => p.aRisque).length;
  return `<div class="libelle bloc">Prélèvements</div>
    <div class="carte sans-marge"><button class="ligne prelevement resume-pv" data-action="ouvrir" data-page="banque.prelevements"
        aria-label="${esc(`Prélèvements : ${l.length} engagements, ${euros(total)} par semaine${risque ? `, ${risque} à risque` : ""}. Ouvre la page`)}">
      <span class="pastille-pv ${risque ? "risque" : ""}">${ic.cycle}</span>
      <span class="corps-ligne"><span class="titre">${l.length} engagement${l.length > 1 ? "s" : ""}</span>
        <span class="aide ${risque ? "alerte" : ""}">${risque ? `${risque} à risque à la prochaine échéance` : "Chacun sur sa carte, chaque dimanche"}</span></span>
      <span class="chiffres t2 par-semaine">${euros(total)} / sem.</span>
      <span class="t3 chevron-ligne">${ic.chevron}</span>
    </button></div>`;
}

/** Les moyens d'un prélèvement : les comptes courants, puis le portefeuille, avec leur disponible. */
function moyensPrelevement(t) {
  return [...t.cartes.filter((c) => c.nature === "courant").map((c) => ({ cle: "compte" in c.ref ? c.ref.compte._0 : -1, nom: c.nom, detail: c.banqueNom, dispo: Math.max(0, c.solde) })),
    { cle: -2, nom: "Portefeuille", detail: "Liquide en poche", dispo: Math.max(0, t.liquide) }];
}

/** RNT-219, RNT-273 : la fenêtre de choix de la carte, pour un prélèvement ou un lot. Rien de coché d'avance que
 *  l'actuelle (une seule ligne) ; chaque moyen dit ce qu'il a de disponible face au total. Un lot : un seul appel. */
export function ouvrirPrelevement(ctx, t, cles, { apres = null } = {}) {
  const liste = (Array.isArray(cles) ? cles : [cles]).map((c) => t.prelevements.find((x) => x.cle === c)).filter(Boolean);
  if (!liste.length) return;
  const seul = liste.length === 1 ? liste[0] : null;
  const total = liste.reduce((s, p) => s + p.montantSemaine, 0);
  const actuelle = seul ? seul.carte : null;
  ctx.feuille({
    titre: seul ? seul.libelle : `${liste.length} prélèvements`,
    contenu: `<p class="aide">${seul ? "La carte qui paie cet engagement, et elle seule." : `La carte qui paiera ces ${liste.length} engagements${total ? `, ${euros(total)} par semaine` : ""}.`}</p>
      <div class="carte sans-marge" role="radiogroup" aria-label="Carte du prélèvement">${moyensPrelevement(t).map((m) => `
        <button class="ligne" role="radio" aria-checked="${m.cle === actuelle}" data-action="pvChoisir" data-carte="${m.cle}" data-nom="${esc(m.nom)}">
          <span class="corps-ligne"><span class="titre">${esc(m.nom)}</span><span class="aide ${total > m.dispo ? "alerte" : ""}">${esc(m.detail)} · disponible ${euros(m.dispo)}${total > m.dispo ? `, ne couvre pas ${euros(total)}` : ""}</span></span>
          ${m.cle === actuelle ? `<span class="coche-ligne">${ic.coche}</span>` : ""}
        </button>`).join("")}</div>
      <button class="bouton discret" data-action="fermerFeuille">Annuler</button>`,
    actions: {
      async pvChoisir(_c, el) {
        const carte = Number(el.dataset.carte);
        const ok = seul
          ? await ctx.decider("banque", { carteEngagement: { _0: seul.cle, carte } }, { succes: `${seul.libelle} : nouvelle carte` })
          : await ctx.decider("banque", { cartesEngagements: { _0: liste.map((p) => p.cle), carte } }, { succes: `${liste.length} prélèvements sur ${el.dataset.nom}` });
        if (ok && apres) apres();
      },
    },
  });
}

// MARK: Page Prélèvements (RNT-273, D247 : EcranPrelevements)

const CATEGORIES_PV = [["credits", "Crédits"], ["logement", "Logement"], ["vehicules", "Véhicules"], ["abonnements", "Abonnements"],
  ["coffres", "Coffres et montres"], ["prets", "Prêts"], ["encheres", "Enchères"], ["bourse", "Bourse"], ["banque", "Frais bancaires"]];
const CLE_VUE_PV = "grind.prelevements.vue";
/** Filtres et tri gardés sur l'appareil ; la sélection, non. */
const vuePv = (() => {
  const v = { categorie: "", carte: "", risque: false, tri: "montant" };
  try { Object.assign(v, JSON.parse(lire(CLE_VUE_PV) ?? "{}")); } catch { /* vue par défaut */ }
  return v;
})();
const selPv = { actif: false, cles: new Set() };
const garderVuePv = () => ecrire(CLE_VUE_PV, JSON.stringify(vuePv));

function lignesPv(t) {
  const l = t.prelevements ?? [];
  // Un filtre gardé qui ne correspond plus à rien ne filtre plus.
  const cat = l.some((p) => p.categorie === vuePv.categorie) ? vuePv.categorie : "";
  const carte = l.some((p) => String(p.carte) === vuePv.carte) ? vuePv.carte : "";
  const visibles = l.filter((p) => (!cat || p.categorie === cat) && (!carte || String(p.carte) === carte) && (!vuePv.risque || p.aRisque))
    .sort((a, b) => (vuePv.tri === "date" && a.prochaine !== b.prochaine ? a.prochaine - b.prochaine
      : b.montantSemaine - a.montantSemaine || a.libelle.localeCompare(b.libelle, "fr")));
  return { cat, carte, visibles };
}

function lignePv(p) {
  const coche = selPv.cles.has(p.cle);
  const attrs = selPv.actif
    ? `data-action="pvCocher" data-cle="${esc(p.cle)}" role="checkbox" aria-checked="${coche}" aria-label="${esc(`${p.libelle}, ${p.montantSemaine ? euros(p.montantSemaine) : "variable"}, sur ${p.carteNom}`)}"`
    : `data-action="changerPrelevement" data-cle="${esc(p.cle)}" aria-label="${esc(`${p.libelle}, sur ${p.carteNom}${p.aRisque ? ", à risque" : ""}. Changer de carte`)}"`;
  return `<button class="ligne prelevement ${coche ? "coche" : ""}" ${attrs}>
      ${selPv.actif ? `<span class="case-pv" aria-hidden="true">${coche ? ic.coche : ""}</span>` : ""}
      <span class="corps-ligne"><span class="titre">${esc(p.libelle)}</span>
        <span class="aide">${esc(p.frequence)} · ${esc(p.prochaineTexte)}</span>
        <span class="carte-pv ${p.aRisque ? "alerte" : ""}">${ic.carteMini}${esc(p.carteNom)}</span></span>
      <span class="montant-pv"><span class="chiffres ${p.montantSemaine ? "" : "t2"}">${p.montantSemaine ? euros(p.montantSemaine) : "Variable"}</span>
        ${p.aRisque ? `<span class="badge-risque">À risque</span>` : ""}</span>
    </button>`;
}

const pagePrelevements = {
  titre: "Prélèvements",
  css: ["banque"],
  async donnees(ctx) { return { t: await ctx.tableau("banque") }; },
  rendu(d) {
    stylesAPayer();
    const t = d?.t;
    const droite = `<button class="bouton-texte" data-action="pvSelection" ${t?.prelevements?.length ? "" : "disabled"}>${selPv.actif ? "OK" : "Sélectionner"}</button>`;
    if (!t?.prelevements?.length) {
      selPv.actif = false;
      return `${entetePousse("Prélèvements", droite)}<div class="vide">Rien ne se prélève pour l'instant : un crédit, un bail ou un abonnement apparaîtront ici.</div>`;
    }
    const l = t.prelevements;
    const existantes = new Set(l.map((p) => p.cle));
    for (const c of selPv.cles) if (!existantes.has(c)) selPv.cles.delete(c);
    const { cat, carte, visibles } = lignesPv(t);
    const risque = l.filter((p) => p.aRisque).length;
    const total = l.reduce((s, p) => s + p.montantSemaine, 0);
    const cartes = [...new Map(l.map((p) => [String(p.carte), p.carteNom])).entries()];
    const groupes = CATEGORIES_PV.map(([id, nom]) => ({ id, nom, lignes: visibles.filter((p) => p.categorie === id) })).filter((g) => g.lignes.length);
    const tousVisibles = visibles.length > 0 && visibles.every((p) => selPv.cles.has(p.cle));
    return `${entetePousse("Prélèvements", droite)}
    <div class="banque pile page-pv ${selPv.actif ? "en-selection" : ""}">
      <div class="heros-pv">
        <div class="chiffres total-pv" id="pv-total">${euros(total)}</div>
        <div class="sous-pv">par semaine, ${l.length} engagement${l.length > 1 ? "s" : ""}</div>
        ${risque ? `<div class="alerte risque-pv">${risque} à risque à la prochaine échéance</div>` : ""}
      </div>
      <div class="filtres-pv">
        <div class="filtres" role="group" aria-label="Rubrique">
          <button class="filtre" data-action="pvCategorie" data-valeur="" aria-pressed="${!cat}">Tout</button>
          ${CATEGORIES_PV.map(([id, nom]) => [id, nom, l.filter((p) => p.categorie === id).length]).filter((x) => x[2]).map(([id, nom, n]) =>
            `<button class="filtre" data-action="pvCategorie" data-valeur="${id}" aria-pressed="${cat === id}">${esc(nom)} ${n}</button>`).join("")}
        </div>
        <div class="filtres" role="group" aria-label="Carte et risque">
          <button class="filtre" data-action="pvRisque" aria-pressed="${vuePv.risque}">À risque${risque ? ` ${risque}` : ""}</button>
          <span class="separateur-pv" aria-hidden="true"></span>
          <button class="filtre" data-action="pvCarte" data-valeur="" aria-pressed="${!carte}">Toutes les cartes</button>
          ${cartes.map(([id, nom]) => `<button class="filtre" data-action="pvCarte" data-valeur="${esc(id)}" aria-pressed="${carte === id}">${esc(nom)}</button>`).join("")}
        </div>
        <div class="rangee entre tri-pv"><span class="aide">Trier par</span>${segment([["montant", "Montant"], ["date", "Échéance"]], vuePv.tri, "pvTri", { defilant: false })}</div>
      </div>
      ${visibles.length ? "" : `<p class="aide vide-pv">Aucun prélèvement pour ces filtres.</p>`}
      ${groupes.map((g) => {
        const tous = g.lignes.every((p) => selPv.cles.has(p.cle));
        return `<section class="groupe-pv" data-categorie="${g.id}" aria-label="${esc(g.nom)}">
          <div class="rangee entre entete-groupe-pv"><span class="libelle">${esc(g.nom)}</span>
            ${selPv.actif ? `<button class="bouton-texte" data-action="pvGroupe" data-categorie="${g.id}">${tous ? "Aucun" : "Tout"}</button>`
              : `<span class="chiffres t2 sous-total-pv">${euros(g.lignes.reduce((s, p) => s + p.montantSemaine, 0))}</span>`}</div>
          <div class="carte sans-marge">${g.lignes.map(lignePv).join("")}</div>
        </section>`;
      }).join("")}
      <p class="aide note-pv">Chaque engagement est prélevé sur sa carte, et sur elle seule. « À risque » : sa carte n'a pas de quoi couvrir la prochaine échéance ; sans changement, une facture en retard arrivera dans « À payer ».</p>
      ${selPv.actif ? `<div class="bas-colle"><div class="barre-pv" role="toolbar" aria-label="Sélection">
        <span class="corps-ligne"><span class="titre" id="pv-compte">${selPv.cles.size ? `${selPv.cles.size} sélectionné${selPv.cles.size > 1 ? "s" : ""}` : "Rien de coché"}</span>
          <button class="bouton-texte" data-action="pvTout" ${visibles.length ? "" : "disabled"}>${tousVisibles ? "Tout désélectionner" : "Tout sélectionner"}</button></span>
        <button class="bouton" data-action="pvLot" ${selPv.cles.size ? "" : "disabled"}>Changer de carte</button>
      </div></div>` : ""}
    </div>`;
  },
  actions: {
    pvSelection(ctx) { selPv.actif = !selPv.actif; selPv.cles.clear(); ctx.redessiner(); },
    pvCocher(ctx, el) { const c = el.dataset.cle; if (selPv.cles.has(c)) selPv.cles.delete(c); else selPv.cles.add(c); ctx.redessiner(); },
    pvGroupe(ctx, el, d) {
      const l = lignesPv(d.t).visibles.filter((p) => p.categorie === el.dataset.categorie);
      const tous = l.every((p) => selPv.cles.has(p.cle));
      for (const p of l) if (tous) selPv.cles.delete(p.cle); else selPv.cles.add(p.cle);
      ctx.redessiner();
    },
    pvTout(ctx, el, d) {
      const l = lignesPv(d.t).visibles;
      const tous = l.every((p) => selPv.cles.has(p.cle));
      for (const p of l) if (tous) selPv.cles.delete(p.cle); else selPv.cles.add(p.cle);
      ctx.redessiner();
    },
    pvCategorie(ctx, el) { vuePv.categorie = el.dataset.valeur; garderVuePv(); ctx.redessiner(); },
    pvCarte(ctx, el) { vuePv.carte = el.dataset.valeur; garderVuePv(); ctx.redessiner(); },
    pvRisque(ctx) { vuePv.risque = !vuePv.risque; garderVuePv(); ctx.redessiner(); },
    pvTri(ctx, el) { vuePv.tri = el.dataset.valeur === "date" ? "date" : "montant"; garderVuePv(); ctx.redessiner(); },
    pvLot: (ctx, el, d) => ouvrirPrelevement(ctx, d.t, [...selPv.cles], { apres: () => { selPv.actif = false; selPv.cles.clear(); ctx.redessiner(); } }),
    changerPrelevement: (ctx, el, d) => ouvrirPrelevement(ctx, d.t, el.dataset.cle),
  },
};

/** La pile : les cartes, puis le portefeuille ; la carte sortie passe devant, son panneau dessous. */
function pile(t) {
  const elements = [...t.cartes.map((c) => ({ id: idRef(c.ref), c })), { id: "liquide", c: null }];
  const choisie = elements.find((e) => e.id === etat.ouverte);
  if (!choisie) etat.ouverte = null;
  const dessin = (e, classe) => {
    const attrs = `data-action="basculer" data-id="${e.id}" data-cle="${e.id}" tabindex="0" aria-expanded="${etat.ouverte === e.id}"`;
    return e.c ? carteBancaire(e.c, { attrs, classe, verso: classe === "sortie" && etat.verso === e.id, cartes: t.cartes }) : portefeuille(t.liquide, { sorti: etat.ouverte === "liquide", attrs, classe });
  };
  if (!choisie) return elements.map((e, i) => dessin(e, i ? "rangee-pile" : "")).join("");
  const autres = elements.filter((e) => e !== choisie);
  return `${dessin(choisie, "sortie")}<div class="panneau" data-cle="panneau">${panneau(choisie, t)}</div>
    ${autres.map((e, i) => dessin(e, i ? "rangee-pile" : "premiere-rangee")).join("")}`;
}

/** D347 : la clé d'une carte pour le moteur (−1 le compte de départ, sinon l'id du compte). */
const cleCarte = (c) => ("compte" in c.ref ? c.ref.compte._0 : -1);

/** D347 : sous la carte sortie, trois gestes ronds : Bloquer, Détails (le verso), Plafond. D396 : plus de « Style »
 *  (Personnaliser s'ouvre seulement depuis le profil). */
function gestesCarte(c) {
  const courant = c.nature === "courant";
  const geste = (action, icone, texte, { actif = false, desactive = false, page = "" } = {}) => `<button class="geste-carte${actif ? " actif" : ""}" data-action="${action}" ${page ? `data-page="${page}"` : `data-id="${idRef(c.ref)}"`} ${desactive ? "disabled" : ""} aria-pressed="${actif}">
      <span class="rond">${icone}</span><span class="gc-nom">${texte}</span></button>`;
  return `<div class="gestes-carte" role="group" aria-label="Gérer la carte ${esc(c.nom)}">
    ${geste("bloquerCarte", c.bloquee ? ic.cadenasOuvert : ic.cadenas, c.bloquee ? "Débloquer" : "Bloquer", { actif: c.bloquee, desactive: !courant })}
    ${geste("retournerCarte", ic.retourner, "Détails", { actif: etat.verso === idRef(c.ref) })}
    ${geste("plafondCarte", ic.jauge, "Plafond", { actif: c.plafond != null, desactive: !courant })}
  </div>`;
}

/** D347 : ce que la carte a payé ce mois, contre son plafond s'il y en a un. */
function depenseCarte(c, t) {
  if (c.nature !== "courant") return "";
  const part = c.plafond ? Math.min(1, c.depenseMois / c.plafond) : 0;
  const ton = c.plafond && c.depenseMois >= c.plafond ? "perte" : part >= 0.8 ? "alerte" : "";
  return `<div class="depense-carte">
    <div class="rangee entre"><span class="libelle">Dépensé en ${esc(t.nomMois || "ce mois")}</span>
      <span class="chiffres ${ton}">${euros(c.depenseMois)}${c.plafond ? `<span class="t3"> / ${euros(c.plafond)}</span>` : ""}</span></div>
    ${c.plafond ? `<div class="jauge-fine ${ton}" role="img" aria-label="${Math.round(part * 100)} % du plafond du mois"><i style="--part:${part.toFixed(3)}"></i></div>`
      : `<p class="aide">Aucun plafond : touche « Plafond » pour en fixer un.</p>`}
  </div>`;
}

function panneau(e, t) {
  const c = e.c;
  if (!c) return panneauPortefeuille(t.pf);
  const gelee = !c.principal && /^Gelée jusqu'à/.test(c.detail);
  return `
    ${gestesCarte(c)}
    ${c.bloquee ? `<div class="gel">${ic.cadenas}<span>Carte bloquée : elle ne paie plus rien. Les prélèvements, eux, passent.</span></div>` : ""}
    ${depenseCarte(c, t)}
    <p class="aide">${esc(c.detail)}</p>
    ${c.nature === "courant" ? `<div class="palier">
      <div class="bq-x18 rangee entre"><span class="bq-x19">Palier ${esc(c.palier.toLowerCase())}</span><span class="bq-x20">${esc(c.banqueNom)}</span></div>
      ${c.avantages.length ? c.avantages.map((a) => `<div class="avantage">${ic.coche}<span>${esc(a)}</span></div>`).join("") : `<p class="aide">Cette banque n'offre pas d'avantage sur ses cartes.</p>`}
    </div>` : ""}
    <p class="aide">Glisse la carte pour passer à la suivante ; appui long : renommer, déplacer, fermer.</p>
    ${gelee ? `<div class="choix">${petit("Dégeler à l'agence", "degeler", { donnees: { carte: c.ref.compte._0 } })}</div>` : ""}`;
}

// MARK: D347 — retourner, glisser, plafond, « Dépensé ce mois », envoi rapide

/** La carte sortie se retourne : un quart de tour, le verso (ou le recto) dessiné, l'autre quart. */
function retourner(t, id) {
  const el = document.getElementById("pile");
  const redessiner = () => { el.innerHTML = pile(t); };
  const carte = el?.querySelector(`.carte-bancaire.sortie[data-id="${id}"]`);
  if (!el || !carte || matchMedia("(prefers-reduced-motion: reduce)").matches) { if (el) redessiner(); return; }
  const a = carte.animate([{ transform: "perspective(900px) rotateY(0)" }, { transform: "perspective(900px) rotateY(90deg)" }],
    { duration: 140, easing: "cubic-bezier(0.4, 0, 1, 1)", fill: "forwards" });
  a.onfinish = () => {
    redessiner();
    el.querySelector(`.carte-bancaire.sortie[data-id="${id}"]`)?.animate(
      [{ transform: "perspective(900px) rotateY(-90deg)" }, { transform: "perspective(900px) rotateY(0)" }],
      { duration: 200, easing: "cubic-bezier(0.2, 0.9, 0.25, 1)" });
  };
}

/** Glisser la carte sortie : la suivante (ou la précédente) sort à sa place. */
const glisse = { t: null, depart: null, el: null, dx: 0, avale: false };
function voisine(t, sens) {
  const ids = [...t.cartes.map((c) => idRef(c.ref)), "liquide"];
  const i = ids.indexOf(etat.ouverte);
  return i < 0 ? null : ids[(i + sens + ids.length) % ids.length];
}
if (typeof document !== "undefined") {
  document.addEventListener("pointerdown", (e) => {
    const el = e.target.closest?.("#pile > .sortie");
    if (!el || e.button > 0 || !glisse.t) return;
    glisse.depart = [e.clientX, e.clientY]; glisse.el = el; glisse.dx = 0;
  });
  document.addEventListener("pointermove", (e) => {
    if (!glisse.el) return;
    const dx = e.clientX - glisse.depart[0], dy = e.clientY - glisse.depart[1];
    if (Math.abs(dy) > Math.abs(dx) && Math.abs(glisse.dx) < 6) { glisse.el = null; return; } // on fait défiler la page
    glisse.dx = dx;
    if (Math.abs(dx) > 6) glisse.el.style.transform = `translateX(${dx * 0.6}px) rotate(${dx * 0.012}deg)`;
  });
  const lacher = () => {
    const el = glisse.el, dx = glisse.dx;
    glisse.el = null;
    if (!el) return;
    const t = glisse.t;
    if (Math.abs(dx) < 60 || !t) { if (Math.abs(dx) > 6) { glisse.avale = true; setTimeout(() => { glisse.avale = false; }, 300); } el.animate([{ transform: el.style.transform || "none" }, { transform: "none" }], { duration: 220, easing: "cubic-bezier(0.2, 0.9, 0.25, 1)" }); el.style.transform = ""; return; }
    glisse.avale = true; setTimeout(() => { glisse.avale = false; }, 300);
    const id = voisine(t, dx < 0 ? 1 : -1);
    if (!id) return;
    etat.ouverte = id; etat.verso = null;
    const pileEl = document.getElementById("pile");
    if (!pileEl) return;
    pileEl.innerHTML = pile(t);
    majDepensesMois(t); // D351
    navigator.vibrate?.(8);
    if (!matchMedia("(prefers-reduced-motion: reduce)").matches) {
      pileEl.querySelector(".sortie")?.animate([{ transform: `translateX(${dx < 0 ? 36 : -36}px)`, opacity: 0.4 }, { transform: "none", opacity: 1 }],
        { duration: 260, easing: "cubic-bezier(0.2, 0.9, 0.25, 1)" });
    }
  };
  document.addEventListener("pointerup", lacher);
  document.addEventListener("pointercancel", lacher);
}

/** Le plafond du mois d'une carte : au-delà, elle refuse de payer jusqu'au 1er. */
function ouvrirPlafond(ctx, c, t) {
  const k = cleCarte(c);
  pave(ctx, {
    titre: `Plafond : ${c.nom}`,
    aide: "Au-delà, la carte refuse de payer jusqu'au 1er du mois.",
    proposition: c.plafond ?? 0,
    entete: `<p class="aide centre">Déjà payé en ${esc(t.nomMois || "ce mois")} : ${euros(c.depenseMois)}${c.plafond ? `, plafond actuel ${euros(c.plafond)}` : ""}.</p>
      ${c.plafond ? `<div class="choix centre">${petit("Sans plafond", "sansPlafond")}</div>` : ""}`,
    valider: (v) => ctx.decider("banque", { carte: { _0: { plafond: { carte: k, _1: v } } } }, { succes: `Plafond de ${c.nom} : ${euros(v)} par mois` }),
    actions: {
      sansPlafond: () => ctx.decider("banque", { carte: { _0: { plafond: { carte: k } } } }, { succes: `${c.nom} : plus de plafond` }),
    },
  });
}

/** « Dépensé en novembre » : le total payé par carte, une barre par poste, et les plafonds. */
/** D351 : une carte courante sortie de la pile montre son « Dépensé » ; le bloc du mois se cache, pour ne pas le dire deux fois. */
const carteCouranteSortie = (t) => t.cartes.some((c) => idRef(c.ref) === etat.ouverte && c.nature === "courant");
function majDepensesMois(t) { const el = document.getElementById("bq-dm"); if (el) el.hidden = carteCouranteSortie(t); }

function depensesDuMois(t) {
  if (t.saisonTerminee && !t.totalDepenseMois) return "";
  const parts = t.depensesMois ?? [];
  const plafonnees = t.cartes.filter((c) => c.plafond != null);
  const pc = (x) => `${Math.round(x * 100)} %`;
  return `<section class="carte pad depenses-mois" aria-label="Dépensé ce mois">
    <div class="rangee entre"><span class="libelle">Dépensé en ${esc(t.nomMois || "ce mois")}</span><span class="aide">par carte</span></div>
    <div class="chiffres dm-total">${euros(t.totalDepenseMois ?? 0)}</div>
    ${parts.length ? `<div class="dm-barre" role="img" aria-label="${esc(parts.map((p) => `${p.nom} ${pc(p.part)}`).join(", "))}">
        ${parts.map((p) => `<i style="--c:${p.couleur};--part:${p.part.toFixed(4)}"></i>`).join("")}</div>
      <div class="dm-legende">${parts.map((p) => `<div class="dm-ligne"><span class="dm-point" style="--c:${p.couleur}"></span><span class="dm-nom">${esc(p.nom)}</span>
        <span class="chiffres">${euros(p.montant)}</span><span class="dm-pct chiffres">${pc(p.part)}</span></div>`).join("")}</div>`
      : `<p class="aide">Rien de payé par carte ce mois-ci.</p>`}
    ${plafonnees.map((c) => {
      const part = Math.min(1, c.depenseMois / c.plafond);
      const ton = c.depenseMois >= c.plafond ? "perte" : part >= 0.8 ? "alerte" : "";
      return `<div class="dm-plafond"><div class="rangee entre"><span>${esc(c.nom)}</span><span class="chiffres ${ton}">${euros(c.depenseMois)}<span class="t3"> / ${euros(c.plafond)}</span></span></div>
        <div class="jauge-fine ${ton}"><i style="--part:${part.toFixed(3)}"></i></div></div>`;
    }).join("")}
  </section>`;
}

const dateCourte = (ms) => new Date(ms).toLocaleDateString("fr-BE", { day: "numeric", month: "short" });

/** L'envoi rapide : les joueurs du monde (leur pseudo en pilule, D388), le plafond du jour, le fil des reçus et envoyés. */
function envoiRapide(t) {
  const x = t.envois;
  if (!x) return "";
  const fil = x.fil ?? [];
  return `<section class="carte pad envoi-rapide" aria-label="Envoi rapide">
    <div class="rangee entre"><span class="libelle">Envoi rapide</span><span class="aide chiffres">${x.reste > 0 ? `encore ${euros(x.reste)} aujourd'hui` : "plafond du jour atteint"}</span></div>
    ${x.destinataires.length ? `<div class="er-pilules" role="list">${x.destinataires.map((p) => `<button class="er-pilule${p.frais === 0 ? " meme" : ""}" role="listitem" data-action="envoyerA" data-id="${esc(p.id)}" ${x.reste > 0 ? "" : "disabled"} aria-label="Envoyer de l'argent à ${esc(p.pseudo)}">${esc(p.pseudo)}</button>`).join("")}</div>`
      : `<p class="aide">Personne d'autre dans ton monde pour l'instant.</p>`}
    <p class="aide">${esc(x.texteFrais)} Ta banque te laisse envoyer ${euros(x.plafondJour)} par jour.</p>
    ${fil.length ? `<div class="er-fil">${fil.slice(0, 6).map((l) => `<div class="er-ligne">
        <span class="er-sens ${l.montant > 0 ? "recu" : "envoye"}" aria-hidden="true">${l.montant > 0 ? ic.descendre : ic.monter}</span>
        <span class="er-tx"><b>${l.montant > 0 ? "De" : "À"} ${esc(l.pseudo)}</b><small>${esc(l.message || dateCourte(l.date))}${l.frais ? ` · frais ${eurosC(l.frais)}` : ""}</small></span>
        <span class="chiffres ${l.montant > 0 ? "gain" : ""}">${l.montant > 0 ? "+" : "−"}${eurosC(Math.abs(l.montant))}</span></div>`).join("")}</div>` : ""}
  </section>`;
}

/** Deux gestes : le destinataire, le montant (et un mot) ; la fenêtre de paiement demande la carte. */
export function ouvrirEnvoi(ctx, t, x) { // D351 : aussi depuis Échanges › Virement (une seule façon d'envoyer)
  const e = t.envois;
  pave(ctx, {
    titre: `Envoyer à ${x.pseudo}`,
    maximum: e.reste,
    entete: `<div class="er-entete"><span class="aide">${x.frais === 0 ? "Gratuit depuis un compte de sa banque : tu choisis le compte ensuite." : `Frais de la banque du compte choisi ensuite : dès ${eurosC(x.frais)}.`}</span></div>
      <input class="champ" id="er-mot" maxlength="40" placeholder="Un mot (facultatif)" aria-label="Un mot avec l'envoi" autocomplete="off">`,
    valider: (v) => {
      const message = (document.getElementById("er-mot")?.value ?? "").trim();
      return ctx.decider("banque", { envoyer: { _0: { vers: x.id, pseudo: x.pseudo, montant: v, message, de: identite.pseudo || null } } },
        { succes: `${eurosC(v)} envoyés à ${x.pseudo}` });
    },
  });
}

// MARK: RNT-310 — la liste compacte des cartes

const vueCartes = { q: "" };
const TRIS_CARTES = [{ id: "recent", nom: "Ordre de la pile" }, { id: "valeur", nom: "Solde" }, { id: "nom", nom: "Nom" }];
/** RNT-388 : sans choix gardé, la liste à partir de six cartes. */
const dispositionCartes = (n) => LL.lire("banque.disposition", "") || (LL.compactParDefaut(n) ? "liste" : "pile");
const enListeCartes = (t) => t.cartes.length >= 3 && dispositionCartes(t.cartes.length) === "liste";
const ICO_PILE = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="9" width="18" height="11" rx="2.5"/><path d="M5.5 6h13M8 3h8"/></svg>';
const ICO_LISTE = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 6h11M9 12h11M9 18h11"/><circle cx="4.5" cy="6" r="1.1"/><circle cx="4.5" cy="12" r="1.1"/><circle cx="4.5" cy="18" r="1.1"/></svg>';

function selecteurPile(n = 0) {
  const liste = dispositionCartes(n) === "liste";
  return `<div class="disposition" role="group" aria-label="Disposition des cartes">
    <button data-action="dispositionCartes" data-valeur="pile" aria-pressed="${!liste}" aria-label="Pile de cartes">${ICO_PILE}</button>
    <button data-action="dispositionCartes" data-valeur="liste" aria-pressed="${liste}" aria-label="Liste compacte">${ICO_LISTE}</button></div>`;
}

/** Les cartes en lignes : chercher, trier, les comptes courants et l'épargne en sections ; le portefeuille à part. */
function listeCartes(t) {
  const tri = LL.lire("banque.tri", "recent");
  const outils = t.cartes.length >= LL.SEUIL_OUTILS ? `<div class="lp-outils">
      <label class="carte q"><input type="search" value="${esc(vueCartes.q)}" placeholder="Chercher une carte, une banque" data-saisie="chercherCartes" autocomplete="off" aria-label="Chercher une carte"></label>
      ${menuAncre({ libelle: "Trier", options: TRIS_CARTES.map((x) => [x.id, x.nom]), choisie: tri, action: "trierCartes" }) /* D352 : menuAncre (D345) */}</div>` : "";
  return `${outils}<div class="pz-pile lp-g10" id="liste-cartes-corps">${corpsCartes(t)}</div>`;
}

function corpsCartes(t) {
  const rangs = new Map(t.cartes.map((c, i) => [idRef(c.ref), i]));
  const tri = LL.lire("banque.tri", "recent");
  const trouves = LL.filtrer(t.cartes, vueCartes.q, (c) => [c.nom, c.banqueNom, c.numero ?? ""]);
  const tries = LL.trier(trouves, tri, { croissant: tri === "recent" ? true : null, valeur: (c) => c.solde, nom: (c) => c.nom, rang: (c) => rangs.get(idRef(c.ref)) ?? 0 });
  const fermees = LL.lireReplis("banque.replis");
  const secs = LL.sections(tries, (c) => c.nature, ["courant", "epargne"]);
  const lignes = secs.map((x) => {
    const ouverte = secs.length === 1 || !fermees.has(x.id) || !!vueCartes.q.trim();
    const tete = secs.length > 1 ? `<button class="lp-section" data-action="replierCartes" data-id="${x.id}" aria-expanded="${ouverte}">
        <span class="chev">${icones.chevron}</span><span class="n">${x.id === "epargne" ? "Épargne" : "Comptes courants"}</span><span class="c">${x.elements.length}</span>
        <span class="t">${euros(x.elements.reduce((s, c) => s + c.solde, 0))}</span></button>` : "";
    return `${tete}${ouverte ? `<div class="carte">${x.elements.map((c) => ligneCompacte({ id: idRef(c.ref), c }, t)).join("")}</div>` : ""}`;
  }).join("");
  return `${trouves.length ? lignes : `<p class="aide lp-vide">Aucune carte ne correspond à « ${esc(vueCartes.q)} ».</p>`}
    <div class="carte">${ligneCompacte({ id: "liquide", c: null }, t)}</div>`;
}

/** Une carte (ou le portefeuille) en une ligne ; touchée, son panneau s'ouvre dessous, le même que dans la pile. */
function ligneCompacte(e, t) {
  const sortie = etat.ouverte === e.id;
  const vig = e.c ? `<span class="bq-vig">${miniCarte(e.c)}</span>` : `<span class="bq-vig bq-liquide" aria-hidden="true">${ic.billet}</span>`;
  const nom = e.c ? e.c.nom : "Portefeuille";
  const sous = e.c ? (e.c.principal ? `${e.c.banqueNom}, principale` : e.c.banqueNom) : "Liquide en poche";
  return `<div class="bq-ligne-bloc"><button class="bq-ligne" data-action="basculer" data-id="${e.id}" aria-expanded="${sortie}">
      ${vig}<span class="tx"><span class="nom">${esc(nom)}</span><span class="sous">${esc(sous)}</span></span>
      <span class="solde">${euros(e.c ? e.c.solde : t.liquide)}</span><span class="chev">${icones.chevron}</span></button>
    ${sortie ? `<div class="panneau bq-panneau">${panneau(e, t)}</div>` : ""}</div>`;
}

function repeindreCartes(t) { const c = document.getElementById("liste-cartes-corps"); if (c) c.innerHTML = corpsCartes(t); }

/** Redessine la pile seule (sortir/ranger une carte), en animant le déplacement de chaque objet (FLIP). */
function redessinerPile(t) {
  const el = document.getElementById("pile");
  if (!el) return;
  const avant = new Map([...el.querySelectorAll("[data-cle]")].map((x) => [x.dataset.cle, x.getBoundingClientRect().top]));
  el.innerHTML = pile(t);
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  for (const x of el.querySelectorAll("[data-cle]")) {
    const y0 = avant.get(x.dataset.cle);
    const dy = y0 == null ? 0 : y0 - x.getBoundingClientRect().top;
    x.animate(y0 == null ? [{ opacity: 0, transform: "translateY(-8px)" }, { opacity: 1, transform: "none" }]
      : [{ transform: `translateY(${dy}px)` }, { transform: "none" }], { duration: 420, easing: "cubic-bezier(0.2, 0.9, 0.25, 1)" });
  }
}

function bas(t, d) {
  return `
  ${d?.vie ? `<div class="libelle bloc">Train de vie</div>${carteBilanVie(d.vie)}` /* RNT-190 : ce que la vie coûte vraiment */ : ""}
  <div class="libelle bloc">Contrats</div>
  ${listeRepliee(t.contrats.map((c) => contratPapier(c, true)), 2, { classe: "bq-contrats" }) /* RNT-219 : une autre carte peut rembourser ; D464 : deux, puis « Voir les N autres » */}
  ${sectionPrelevements(t)}
  <button class="demande-credit" data-action="ouvrir" data-page="banque.credit" ${t.saisonTerminee ? "disabled" : ""}>
    <span class="bq-x12">${ic.signature}</span>
    <span class="bq-x13"><div class="libelle">Demander un crédit</div><div class="aide">Montant, durée, banque : le contrat se prépare devant toi.</div></span>
    <span class="bq-x21 t3">${ic.chevron}</span>
  </button>
  ${papiers(t, d)}`;
}

/**
 * D464 : la police d'assurance, l'avis d'imposition et les congés faisaient à eux trois un écran entier :
 * une carte « Tes papiers », une ligne chacun ; la police, l'avis et les tickets vivent sur leur page.
 */
function papiers(t, d) {
  const n = t.congesRestants;
  const lignes = [
    d.a ? ligne({ titre: "Assurances", detail: `${euros(d.a.totalSemaine)} par semaine · véhicules, biens et boîtes`, page: "banque.assurances", icone: ic.bouclier, teinte: "var(--controles)" }) : "",
    t.saisonTerminee || !d.imp ? ligne({ titre: "Impôt de la semaine", valeur: euros(t.avis.impotEstime) }) + ligne({ titre: "Revenu de référence", valeur: `${euros(t.avis.revenuReference)} par semaine` })
      : ligne({ titre: "Impôt", detail: `${euros(t.avis.impotEstime)} dû dimanche · revenu de référence ${euros(t.avis.revenuReference)} par semaine`, page: "banque.impots", icone: ic.colonnes, teinte: "var(--argent)" }),
    ligne({ titre: "Congés", detail: t.congeAujourdhui ? `Aujourd'hui est un congé · ${n} sur ${t.congesQuota} restants` : `${n} jour${n > 1 ? "s" : ""} sur ${t.congesQuota} · prendre un jour, cartes postales`,
      page: "banque.conges", icone: ic.parasol, teinte: "var(--image)" }),
  ];
  return `<div class="libelle bloc">Tes papiers</div><div class="carte bq-papiers">${lignes.join("")}</div>`;
}

// MARK: Page Congés (EcranConges, D464)

const pageConges = {
  titre: "Congés",
  css: ["banque"],
  async donnees(ctx) { return { t: await ctx.tableau("banque") }; },
  rendu(d) {
    styles();
    const t = d?.t;
    if (!t) return `${entetePousse("Congés")}<div class="vide">Les congés se prennent pendant une saison.</div>`;
    return `${entetePousse("Congés")}<div class="banque pile">${conges(t)}</div>`;
  },
  actions: {
    async conge(ctx) { await ctx.commande("conge", {}, { succes: "Congé pris : profite de ta journée" }); },
  },
};

/** Les congés : un ticket par jour de la saison, détaché quand il est pris. */
function conges(t) {
  const pris = t.congesQuota - t.congesRestants;
  const tickets = Array.from({ length: Math.max(1, t.congesQuota) }, (_, i) => `<i class="${i < pris ? "pris" : ""}"></i>`).join("");
  return `<div class="carte pad conges">
    <div class="bq-x18 rangee entre"><span class="libelle">Congés</span><span class="bq-x22 chiffres t2">${t.congesRestants} sur ${t.congesQuota}</span></div>
    <div class="tickets" role="img" aria-label="${t.congesRestants} jours de congé restants sur ${t.congesQuota}">${tickets}</div>
    ${resumeConge(t.resumeConge)}
    <p class="aide">${t.congeAujourdhui ? "Aujourd'hui est un congé : ton train de vie ne te coûte pas de plaisir." : "Un congé se déclare le jour même ou à l'avance, jamais après coup."}</p>
    ${t.congeAujourdhui ? "" : bouton("Prendre congé aujourd'hui", "conge", { genre: "secondaire", desactive: t.congesRestants <= 0 || t.saisonTerminee })}
    <div class="explications-conge">${(t.explicationsConge ?? []).map((l) => `<p class="aide">${esc(l)}</p>`).join("")}</div>
    ${cartesPostales(t.cartesPostales ?? [])}
  </div>`;
}

/** RNT-243 (D235) : le résumé au retour d'un congé, en chiffres. */
function resumeConge(r) {
  if (!r) return "";
  return `<div class="resume-conge" role="group" aria-label="${esc(r.titre)}">
    <div class="rc-titre">${esc(r.titre)}</div>
    ${r.lignes.map((l) => `<div class="rc-ligne">${esc(l)}</div>`).join("")}
  </div>`;
}

/** RNT-243 (D235) : les cartes postales des congés en voyage, toutes saisons. */
function cartesPostales(cartes) {
  if (!cartes.length) return "";
  return `<div class="cartes-postales"><span class="libelle">Cartes postales</span>
    <div class="rang">${cartes.map((c) => `<div class="carte-postale"><b>${esc(c.ville)}</b><small>${esc(c.avec ? `avec ${c.avec}` : c.pays)}</small></div>`).join("")}</div>
  </div>`;
}


// MARK: Pavé numérique (PaveNumerique)

/**
 * Une feuille « montant » : titre, en-tête facultatif, le montant en 50, la limite dessous,
 * 25 % / 50 % / Tout, le pavé 3 × 4 (le clavier marche aussi), Valider, Annuler.
 */
function pave(ctx, { titre, aide = "", maximum = null, proposition = 0, entete = "", valider, actions = {}, retour = null }) {
  const id = "pave-montant";
  const texte = () => document.getElementById(id)?.value ?? "";
  const centimes = () => {
    const t = texte().replace(/\s/g, "").replace(",", ".");
    if (!t) return proposition || null;
    const x = Number(t);
    return Number.isFinite(x) ? Math.round(x * 100) : null;
  };
  const maj = () => {
    const champ = document.getElementById(id);
    // Le montant reste centré : le champ prend la largeur de ce qu'il affiche.
    if (champ) champ.style.width = `${Math.max(1, (champ.value || champ.placeholder).length) * 0.6 + 0.1}em`;
    const c = centimes();
    const depasse = maximum != null && c != null && c > maximum;
    const el = document.getElementById(`${id}-aide`);
    if (el) {
      el.textContent = maximum != null ? (depasse ? `Au-delà de ta limite : ${eurosC(maximum)}` : `Au plus ${eurosC(maximum)}`) : aide || " ";
      el.classList.toggle("perte", depasse);
    }
    const v = document.querySelector("[data-action=paveValider]");
    if (v) v.disabled = !(c > 0) || depasse;
  };
  const poser = (s) => { const el = document.getElementById(id); if (el) { el.value = s; maj(); } };
  const touches = ["1", "2", "3", "4", "5", "6", "7", "8", "9", ",", "0", "⌫"];
  ctx.feuille({
    titre,
    contenu: `<div class="pave">
      ${entete}
      <div class="montant-pave"><input id="${id}" inputmode="decimal" autocomplete="off" aria-label="Montant" placeholder="${proposition ? esc(String(proposition / 100).replace(".", ",")) : "0"}" data-saisie="paveSaisie"><span>€</span></div>
      <div id="${id}-aide" class="bq-x23 aide"></div>
      ${maximum != null ? `<div class="choix centre">${petit("25 %", "paveRaccourci", { donnees: { part: 0.25 } })}${petit("50 %", "paveRaccourci", { donnees: { part: 0.5 } })}${petit("Tout", "paveRaccourci", { donnees: { part: 1 } })}</div>` : ""}
      <div class="touches">${touches.map((k) => `<button data-action="paveTouche" data-touche="${k}" aria-label="${k === "⌫" ? "effacer" : k === "," ? "virgule" : k}">${k === "⌫" ? '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round"><path d="M8 5h12v14H8l-6-7zM12 9.5l5 5M17 9.5l-5 5"/></svg>' : k}</button>`).join("")}</div>
      ${bouton("Valider", "paveValider", { desactive: true })}
      <button class="bouton discret" data-action="fermerFeuille">Annuler</button>
    </div>`,
    actions: {
      ...actions,
      paveSaisie: () => maj(),
      paveTouche(_c, el) {
        const k = el.dataset.touche;
        let s = texte();
        if (k === "⌫") s = s.slice(0, -1);
        else if (k === ",") { if (!s.includes(",")) s = (s || "0") + ","; }
        else if (!/,\d\d$/.test(s)) s = s === "0" ? k : s + k;
        poser(s);
      },
      paveRaccourci(_c, el) {
        const v = Math.floor((maximum * Number(el.dataset.part)));
        poser((v / 100).toFixed(2).replace(".", ",").replace(/,00$/, ""));
      },
      async paveValider() {
        const c = centimes();
        if (!(c > 0) || (maximum != null && c > maximum)) return;
        await valider(c);
      },
      paveRetour: () => retour?.(),
    },
  });
  maj();
}

// MARK: Feuille Virement (trois temps : d'où, vers où, combien)

function ouvrirVirement(ctx, t) {
  etat.virement = { etape: 0, source: null, destination: null }; // D351 : plus de carte principale d'avance
  dessinerVirement(ctx, t);
}

function objetsVirement(t, exclu, sansVides) {
  return [...t.cartes.map((c) => idRef(c.ref)), "liquide"].filter((id) => id !== exclu && (!sansVides || soldeDe(id, t) > 0));
}

function dessinerVirement(ctx, t) {
  const v = etat.virement;
  const etapes = `<div class="etapes" role="img" aria-label="Étape ${v.etape + 1} sur 3">${[0, 1, 2].map((i) => `<i class="${i <= v.etape ? "faite" : ""} ${i === v.etape ? "active" : ""}"></i>`).join("")}</div>`;
  if (v.etape === 2) {
    const de = refId(v.source, t), vers = refId(v.destination, t);
    const titre = v.destination === "liquide" ? "Retrait en liquide" : v.source === "liquide" ? "Dépôt de liquide" : "Virement";
    return pave(ctx, {
      titre,
      maximum: soldeDe(v.source, t),
      entete: `${etapes}<button class="trajet" data-action="paveRetour" aria-label="Change le compte d'arrivée"><span>${esc(nomCourt(v.source, t))}</span><span class="bq-x24 t2">${ic.fleche}</span><span>${esc(nomCourt(v.destination, t))}</span></button>`,
      retour: () => { v.etape = 1; dessinerVirement(ctx, t); },
      valider: (m) => ctx.decider("banque", { virement: { de, vers, montant: m } }, { succes: `${eurosC(m)} virés vers ${nomCourt(v.destination, t)}` }),
    });
  }
  const source = v.etape === 0;
  const liste = source ? objetsVirement(t, null, true) : objetsVirement(t, v.source, false);
  const cle = source ? "source" : "destination";
  if (!liste.includes(v[cle])) v[cle] = liste[0] ?? null;
  const choisi = v[cle];
  const objet = (id) => (id === "liquide" ? portefeuille(t.liquide) : carteBancaire(t.cartes.find((c) => idRef(c.ref) === id), { cartes: t.cartes }));
  const legende = (id) => id ? `<div class="libelle">${esc(id === "liquide" ? "Portefeuille" : (() => { const c = t.cartes.find((x) => idRef(x.ref) === id); return `${c.nom}, ${c.banqueNom}`; })())}</div><div class="aide">${eurosC(soldeDe(id, t))} disponibles</div>` : "";
  ctx.feuille({
    titre: source ? "Virement" : "Virement",
    contenu: `${etapes}
      <h3 class="titre-etape">${source ? "D'où part l'argent ?" : "Où va-t-il ?"}</h3>
      <div class="carrousel" id="carrousel-virement" data-saisie-defile="virement">${liste.map((id) => `<div class="diapo ${id === choisi ? "choisie" : ""}" data-id="${id}" data-action="choisirDiapo">${objet(id)}</div>`).join("")}</div>
      <div class="legende-diapo" id="legende-virement">${legende(choisi)}</div>
      <div class="bq-x23 legende">Fais glisser pour changer</div>
      ${bouton("Continuer", "virementSuite", { desactive: source ? soldeDe(choisi, t) <= 0 : !choisi || choisi === v.source })}
      <button class="bouton discret" data-action="virementRecul">${source ? "Annuler" : "Retour"}</button>`,
    actions: {
      choisirDiapo(_c, el) { defiler("carrousel-virement", el.dataset.id); },
      virementSuite() {
        if (v.etape === 0 && (!v.destination || v.destination === v.source)) v.destination = objetsVirement(t, v.source)[0];
        v.etape += 1;
        dessinerVirement(ctx, t);
      },
      virementRecul() { if (v.etape === 0) ctx.fermerFeuille(); else { v.etape -= 1; dessinerVirement(ctx, t); } },
    },
  });
  carrousel("carrousel-virement", choisi, (id) => {
    v[cle] = id;
    document.getElementById("legende-virement").innerHTML = legende(id);
    const b = document.querySelector("#feuille [data-action=virementSuite]");
    if (b) b.disabled = source ? soldeDe(id, t) <= 0 : !id || id === v.source;
  });
}

/** Un carrousel aimanté (scroll-snap) : la diapo au centre est la choisie. */
function carrousel(idEl, choisi, choisir) {
  const el = document.getElementById(idEl);
  if (!el) return;
  const diapo = el.querySelector(`[data-id="${CSS.escape(choisi ?? "")}"]`);
  if (diapo) el.scrollLeft = diapo.offsetLeft - (el.clientWidth - diapo.clientWidth) / 2;
  let minuterie = null;
  el.addEventListener("scroll", () => {
    clearTimeout(minuterie);
    minuterie = setTimeout(() => {
      const centre = el.scrollLeft + el.clientWidth / 2;
      let meilleur = null, ecart = Infinity;
      for (const x of el.children) { const e = Math.abs(x.offsetLeft + x.clientWidth / 2 - centre); if (e < ecart) { ecart = e; meilleur = x; } }
      if (!meilleur) return;
      for (const x of el.children) x.classList.toggle("choisie", x === meilleur);
      choisir(meilleur.dataset.id);
    }, 90);
  }, { passive: true });
}
function defiler(idEl, id) {
  const el = document.getElementById(idEl);
  const d = el?.querySelector(`[data-id="${CSS.escape(id)}"]`);
  if (d) el.scrollTo({ left: d.offsetLeft - (el.clientWidth - d.clientWidth) / 2, behavior: "smooth" });
}

// MARK: Feuille Style de carte (FeuilleStyle, SelecteurStyle)

/** RNT-276 (D263) : les cartes de fortune acquises, à vie (styles « palier-<id> »). */
async function raresDebloquees(ctx) {
  const col = await ctx.tableau("collection");
  return (col?.fortune ?? []).filter((c) => c.acquise).map((c) => c.id);
}

function selecteurStyle(apercu, style, rares, idEl) {
  const choix = ["banque", ...stylesDe(apercu.banque), ...rares];
  const actuel = style ?? "banque";
  return `<div class="carrousel" id="${idEl}">${choix.map((id) => `<div class="diapo ${id === actuel ? "choisie" : ""}" data-id="${id}" data-action="choisirStyleDiapo">${carteBancaire({ ...apercu, style: id === "banque" ? null : id })}</div>`).join("")}</div>
    <div class="bq-x23 aide" id="${idEl}-nom">${esc(nomStyle(style))}</div>`;
}

/** RNT-393 (D320) : ouverte depuis Profil › Personnaliser seulement (plus d'appui long dans Banque). */
export async function ouvrirStyle(ctx, c) {
  const rares = await raresDebloquees(ctx);
  let style = c.style ?? null;
  ctx.feuille({
    titre: "Style de la carte",
    contenu: `${selecteurStyle(c, style, rares, "carrousel-style")}
      ${bouton("Choisir ce style", "choisirStyle")}
      <button class="bouton discret" data-action="fermerFeuille">Annuler</button>`,
    actions: {
      choisirStyleDiapo(_c, el) { defiler("carrousel-style", el.dataset.id); },
      choisirStyle: () => ctx.decider("banque", { styleCarte: { _0: c.ref, _1: style } }, { succes: `Nouvelle carte : ${style ? nomStyle(style) : "couleurs de la banque"}` }),
    },
  });
  carrousel("carrousel-style", style ?? "banque", (id) => {
    style = id === "banque" ? null : id;
    document.getElementById("carrousel-style-nom").textContent = nomStyle(style);
  });
}

// MARK: Feuille Ouvrir un compte (FeuilleOuvrirCompte)

const PALIERS = ["Courant", "Intermédiaire", "Privée", "Premium"];
const TRIS = [["palier", "Par palier"], ["epargne", "Épargne"], ["frais", "Frais"], ["credit", "Crédit"], ["cashback", "Cashback"], ["assurances", "Remise assurances"], ["gel", "Gel réduit"], ["acces", "Accès"], ["nom", "Nom"]];

async function ouvrirCompte(ctx, t) {
  const [balance, rares] = await Promise.all([ctx.balance("banque"), raresDebloquees(ctx)]);
  const principale = t.cartes.find((c) => c.principal)?.banque ?? t.etablissements[0]?.id;
  // D377 : un compte en devise propose d'abord la devise du lieu (le dollar en zone euro).
  const locale = t.devises?.locale && t.devises.locale !== "EUR" ? t.devises.locale : "USD";
  // D442 (FIL) : le tri et les filtres gardés d'une visite à l'autre, comme l'iPhone (« liste.banque.banques »).
  let garde = null;
  try { garde = JSON.parse(LL.lire("liste.banque.banques", "null")); } catch { garde = null; }
  const tri = TRIS.some(([id]) => id === garde?.tri) ? garde.tri : "palier";
  const filtres = new Set(Array.isArray(garde?.filtres) ? garde.filtres.filter((f) => typeof f === "string") : []);
  const ou = new Set(Array.isArray(garde?.ou) ? garde.ou.filter((x) => typeof x === "string") : []); // D462 : les groupes en « Au moins une »
  etat.compte = { banque: principale, nature: "epargne", devise: locale, nom: "", style: null, recherche: "", tri, filtres, ou, balance, rares };
  dessinerOuvrir(ctx, t);
}

function etablissementsFiltres(t) {
  const s = etat.compte;
  const regles = (e) => s.balance?.etablissements?.find((x) => x.id === e.id) ?? {};
  const paliersChoisis = PALIERS.filter((p) => s.filtres.has(`palier:${p}`));
  const q = s.recherche.trim().toLowerCase();
  const liste = t.etablissements
    .filter((e) => !q || [e.nom, e.description, e.palier].some((x) => x.toLowerCase().includes(q)))
    .filter((e) => !paliersChoisis.length || paliersChoisis.includes(e.palier))
    .filter((e) => !s.filtres.has(`!palier:${e.palier}`)) // D453
    // D462 : les tests du groupe « Banque », en « Toutes » ou « Au moins une ».
    .filter((e) => FL.passeTests(s.filtres, [["ouvertes", e.accessible], ["sansFrais", e.fraisParSemaine === 0], ["cliente", e.cliente]], s.ou?.has("Banque")));
  // Les clés de tri de l'iPhone ; « croissant: false » : du plus grand au plus petit.
  const cles = {
    palier: [(e) => PALIERS.indexOf(e.palier), 1], epargne: [(e) => e.tauxEpargne, -1], frais: [(e) => e.fraisParSemaine, 1],
    credit: [(e) => e.ajustementTauxCredit, 1], cashback: [(e) => regles(e).cashback ?? 0, -1], assurances: [(e) => moyenneAssurances(regles(e)), -1],
    gel: [(e) => regles(e).reductionGel ?? 0, -1], acces: [(e) => e.patrimoineMinimum, 1],
  };
  if (s.tri === "nom") return liste.sort((a, b) => a.nom.localeCompare(b.nom, "fr"));
  const [f, sens] = cles[s.tri];
  return liste.sort((a, b) => sens * (f(a) - f(b)) || a.nom.localeCompare(b.nom, "fr"));
}

/**
 * D442 (FIL) : « Filtres · N » et ses pastilles, comme l'iPhone (BarreListe) ; la feuille « Ouvrir un compte » est déjà une
 * feuille : les cases s'ouvrent dans la feuille, groupées (Banque, Palier), plutôt qu'une feuille par-dessus.
 */
function garderBanques(s) {
  const g = { tri: s.tri, filtres: [...s.filtres].sort() };
  g.ou = [...(s.ou ?? [])].sort(); // D462 ; D467 : toujours écrit, comme l'iPhone
  LL.ecrire("liste.banque.banques", JSON.stringify(g));
}
function filtresBanques(s, filtres, n) {
  const choisis = filtres.filter(([v]) => FL.etatCase(s.filtres, v)); // D453 : incluses et exclues
  const groupes = [["Banque", filtres.filter(([v]) => !v.startsWith("palier:"))], ["Palier", filtres.filter(([v]) => v.startsWith("palier:"))]].filter(([, l]) => l.length);
  return `<div class="fl-ligne" role="group" aria-label="Filtres">
      <button class="petit${choisis.length ? " plein" : ""}" data-action="basculerFiltresBanques" aria-expanded="${!!s.filtresOuverts}">${choisis.length ? `Filtres · ${choisis.length}` : "Filtres"}</button>
      ${choisis.length ? `<div class="fl-pastilles">${choisis.map(([v, nom]) => FL.pastilleHtml({ nom, exclu: FL.etatCase(s.filtres, v) === "exclue", id: v,
        attrs: `data-action="filtrerBanques" data-valeur="${esc(v)}" data-retirer="1"` })).join("")}</div>` : ""}
    </div>
    ${s.filtresOuverts ? `<div class="carte pad pile fl-feuille">${FL.aideHtml()}
      ${groupes.map(([g, l]) => FL.groupeHtml(g, l.map(([v, nom]) => FL.caseHtml({ etat: FL.etatCase(s.filtres, v), nom, id: v, attrs: `data-action="filtrerBanques" data-valeur="${esc(v)}"` })),
        { total: filtres.length, choisis: l.filter(([v]) => FL.etatCase(s.filtres, v)).length,
          mode: g === "Banque" && l.length >= 2 ? FL.modeHtml(s.ou?.has(g), `data-action="modeBanques" data-groupe="${esc(g)}"`) : "" })).join("")}
      <div class="rangee" style="gap:8px">
        <button class="bouton secondaire" data-action="effacerFiltresBanques" ${s.filtres.size || s.ou?.size ? "" : "disabled"}>Tout effacer</button>
        <button class="bouton" data-action="basculerFiltresBanques">Voir ${n}</button>
      </div></div>` : ""}`;
}

function dessinerOuvrir(ctx, t, { focus = null } = {}) {
  const s = etat.compte;
  const corps = document.querySelector("#feuille .corps-feuille");
  const garde = { corps: corps?.scrollTop ?? 0, banques: document.getElementById("banques-ouvrir")?.scrollLeft ?? null };
  const paliers = PALIERS.filter((p) => t.etablissements.some((e) => e.palier === p));
  const liste = etablissementsFiltres(t);
  const e = t.etablissements.find((x) => x.id === s.banque);
  const filtres = [["ouvertes", "Ouvertes"], ["sansFrais", "Sans frais"], ["cliente", "Mes banques"], ...paliers.map((p) => [`palier:${p}`, p])];
  const apercu = e && {
    ref: { compte: { _0: -1 } }, banque: e.id, banqueNom: e.nom, nature: s.nature, solde: 0, couleurs: e.couleurs, numero: "•••• 0000", detail: "",
    nom: s.nom || (s.nature === "epargne" ? "Épargne" : "Compte courant"), style: s.style,
  };
  ctx.feuille({
    titre: "Ouvrir un compte",
    contenu: `
      <div class="barre-liste">
        <input class="champ recherche" id="recherche-banque" placeholder="Banque" value="${esc(s.recherche)}" data-saisie="chercherBanque" autocomplete="off" aria-label="Chercher une banque">
        ${menuAncre({ libelle: "Trier", options: TRIS, choisie: s.tri, action: "trierBanques" }) /* D352 : menuAncre (D345) */}
      </div>
      ${filtresBanques(s, filtres, liste.length)}
      <div class="legende">${liste.length} banque${liste.length > 1 ? "s" : ""}</div>
      <div class="defile-x banques" id="banques-ouvrir">${liste.map((x) => miniEtablissement(x, x.id === s.banque)).join("") || `<p class="aide">Aucune banque ne correspond.</p>`}</div>
      ${e ? `<p class="aide">${esc(e.description)}</p>
        ${e.raison ? `<p class="bq-x25">${esc(e.raison)}</p>` : ""}
        <div class="carte">
          ${ligneCarte("Épargne", `${pct(e.tauxEpargne, 1)} par an de jeu`)}
          ${ligneCarte("Frais", e.fraisParSemaine === 0 ? "aucun" : `${eurosC(e.fraisParSemaine)} par semaine`)}
          ${ligneCarte("Crédit", e.ajustementTauxCredit === 0 ? "taux de base" : `${pctSigne(e.ajustementTauxCredit)} sur le taux`)}
          ${e.patrimoineMinimum > 0 ? ligneCarte("Accès", `dès ${euros(e.patrimoineMinimum)} de patrimoine`, e.accessible ? "" : "perte") : ""}
          ${ligneCarte("Palier", esc(e.palier))}
        </div>
        ${e.avantages.length ? `<div class="carte pad"><div class="bq-x26 libelle">Avec un compte chez elle</div>${e.avantages.map((a) => `<div class="avantage">${ic.coche}<span>${esc(a)}</span></div>`).join("")}</div>` : ""}` : ""}
      ${segment([["epargne", "Épargne"], ["courant", "Courant"], ...(t.devises ? [["devise", "En devise"]] : [])], s.nature, "natureCompte")}
      ${s.nature === "devise" && t.devises ? `<div class="libelle">Devise du compte</div>
        <div class="bq-devises defile-x">${t.devises.devises.filter((d) => d.code !== "EUR").map((d) => `<button class="petit ${d.code === s.devise ? "plein" : ""}" data-action="deviseCompte" data-valeur="${esc(d.code)}" aria-pressed="${d.code === s.devise}">${esc(d.symbole)} ${esc(d.code)}</button>`).join("")}</div>
        <p class="aide">${esc(t.devises.devises.find((d) => d.code === s.devise)?.nom ?? s.devise)} : 1 € = ${String((t.devises.devises.find((d) => d.code === s.devise)?.taux ?? 1).toFixed(2)).replace(".", ",")} ${esc(s.devise)} aujourd'hui. Sur place, la carte paie sans frais de change.</p>` : ""}
      ${apercu ? `<div class="libelle">Style de la carte</div>${selecteurStyle(apercu, s.style, s.rares, "carrousel-ouvrir")}` : ""}
      <input class="champ nom-compte" id="nom-compte" value="${esc(s.nom)}" placeholder="${s.nature === "epargne" ? "Nom : Voiture, Vacances…" : "Nom du compte"}" data-saisie="nommerCompte" autocomplete="off" aria-label="Nom du compte">
      ${t.horsAgence ? `<p class="aide">${esc(t.horsAgence)}</p>` : ""}
      ${t.installation ? `<p class="aide" id="banque-installation">${esc(t.installation)}. Ses banques réservées aux résidents t'ouvriront alors un compte.</p>` : ""}
      ${bouton("Ouvrir le compte", "ouvrirLeCompte", { desactive: !e?.accessible || !!t.horsAgence })}
      <button class="bouton discret" data-action="fermerFeuille">Annuler</button>`,
    actions: {
      chercherBanque(_c, el) { s.recherche = el.value; dessinerOuvrir(ctx, t, { focus: "recherche-banque" }); },
      trierBanques(_c, el) { s.tri = el.value; garderBanques(s); dessinerOuvrir(ctx, t); },
      basculerFiltresBanques() { s.filtresOuverts = !s.filtresOuverts; dessinerOuvrir(ctx, t); },
      effacerFiltresBanques() { s.filtres.clear(); s.ou = new Set(); garderBanques(s); dessinerOuvrir(ctx, t); }, // D467 : le mode revient à « Toutes »
      // D462 : « Toutes » ou « Au moins une » pour les cases du groupe « Banque ».
      modeBanques(_c, el) {
        s.ou ??= new Set();
        if (el.dataset.ou === "1") s.ou.add(el.dataset.groupe); else s.ou.delete(el.dataset.groupe);
        garderBanques(s); dessinerOuvrir(ctx, t);
      },
      filtrerBanques(_c, el) { // D453 : la case tourne (vide → incluse → exclue → vide), la pastille retire
        const v = el.dataset.valeur;
        s.filtres = el.dataset.retirer ? FL.retirerCase(s.filtres, v) : FL.basculerCase(s.filtres, v);
        garderBanques(s); dessinerOuvrir(ctx, t);
      },
      choisirBanque(_c, el) { s.banque = el.dataset.id; s.style = null; dessinerOuvrir(ctx, t); },
      natureCompte(_c, el) { s.nature = el.dataset.valeur; dessinerOuvrir(ctx, t); },
      deviseCompte(_c, el) { s.devise = el.dataset.valeur; dessinerOuvrir(ctx, t); },
      nommerCompte(_c, el) {
        s.nom = el.value;
        // L'aperçu porte le nom saisi : on le met à jour sans tout redessiner (le curseur reste).
        for (const n of document.querySelectorAll("#carrousel-ouvrir .noms .n")) n.textContent = s.nom || (s.nature === "epargne" ? "Épargne" : "Compte courant");
      },
      choisirStyleDiapo(_c, el) { defiler("carrousel-ouvrir", el.dataset.id); },
      async ouvrirLeCompte(_c, el) {
        el.disabled = true;
        const op = s.nature === "devise"
          ? { ouvrirCompteDevise: { banque: s.banque, devise: s.devise, nom: s.nom } } // D377
          : { ouvrirCompte: { banque: s.banque, nature: s.nature, nom: s.nom, ...(s.style ? { style: s.style } : {}) } };
        const ok = await ctx.decider("banque", op, { succes: "Compte ouvert" });
        if (!ok) el.disabled = false;
      },
    },
  });
  const nouveau = document.querySelector("#feuille .corps-feuille");
  if (nouveau) nouveau.scrollTop = garde.corps;
  const b = document.getElementById("banques-ouvrir");
  if (b && garde.banques != null) b.scrollLeft = garde.banques;
  if (focus) { const f = document.getElementById(focus); f?.focus({ preventScroll: true }); f?.setSelectionRange?.(f.value.length, f.value.length); }
  if (apercu) carrousel("carrousel-ouvrir", s.style ?? "banque", (id) => {
    s.style = id === "banque" ? null : id;
    document.getElementById("carrousel-ouvrir-nom").textContent = nomStyle(s.style);
  });
}

const ligneCarte = (titre, valeur, couleur = "") => `<div class="ligne"><span class="bq-x27 titre">${titre}</span><span class="valeur ${couleur}">${valeur}</span></div>`;

function miniEtablissement(e, choisie) {
  return `<button class="mini-banque ${choisie ? "choisie" : ""} ${e.accessible ? "" : "fermee"}" style="background:linear-gradient(135deg,${e.couleurs.join(",")})"
      data-action="choisirBanque" data-id="${esc(e.id)}" aria-pressed="${choisie}" aria-label="${esc(e.nom + (e.accessible ? "" : ", inaccessible") + (e.cliente ? ", tu y es client" : ""))}">
    <span class="bq-x28 rangee">${logo(e.id, 18)}<span class="nom">${esc(e.nom)}</span><span class="drapeau">${e.drapeau}</span></span>
    <span class="bq-x3 rangee entre">${puce(true)}<span class="bq-x29 rangee">${e.cliente ? `<span class="marque">${ic.coche}</span>` : ""}${e.accessible ? "" : `<span class="marque">${ic.cadenas}</span>`}</span></span>
  </button>`;
}

// MARK: Feuille Versements (FeuilleVersements)

const SOURCES = [
  ["focus", "Salaire et production", ic.minuteur, false], ["dividendes", "Dividendes", ic.camembert, true],
  ["loyers", "Loyers et locations", ic.maison, false], ["ventes", "Ventes", ic.etiquette, true], ["bourse", "Bourse", ic.courbe, true],
];

async function ouvrirVersements(ctx, t) {
  // TableauBanque ne porte pas encore les règles de versement : on les lit dans la partie exportée.
  const ex = await ctx.jouer("exporter", {}, { silencieux: true });
  const regles = ex?.sauvegarde?.saison?.banque?.versements ?? {};
  const courants = t.cartes.filter((c) => c.nature === "courant");
  const idCompte = (c) => (c.principal ? "principal" : `c:${c.ref.compte._0}`);
  const ligne = ([source, nom, icone, demandable]) => {
    const regle = regles[source] ?? "principal";
    const choisie = regle.startsWith("c:") ? courants.find((c) => idCompte(c) === regle) ?? courants[0] : courants.find((c) => c.principal);
    return `<div class="ligne-versement">
      <span class="rond-icone">${icone}</span>
      <span class="bq-x30"><div class="libelle">${nom}</div><div class="aide">${regle === "demander" ? "Demandé à chaque fois" : esc(choisie?.nom ?? "Compte de départ")}</div></span>
      ${/* D358 : le menu de Ascyrn (menuAncre) à la place du <select> du système. */""}
      <span class="bq-versement">${regle === "demander" ? '<span class="mini-carte demander">?</span>' : choisie ? miniCarte(choisie) : ""}
        ${menuAncre({ libelle: "Compte", etiquette: `Compte de ${nom.toLowerCase()}`, action: "choisirVersement", donnees: { source },
          choisie: regle === "principal" ? idCompte(courants.find((c) => c.principal) ?? courants[0]) : regle,
          options: [...courants.map((c) => [idCompte(c), c.principal ? `${c.nom} (de départ)` : c.nom]), ...(demandable ? [["demander", "Demander à chaque fois"]] : [])] })}</span>
    </div>`;
  };
  ctx.feuille({
    titre: "Où arrive ton argent ?",
    contenu: `<p class="bq-x23 aide">Chaque rentrée sur le compte courant de ton choix.</p>
      ${courants.length < 2 ? `<div class="bq-x31 pile">
          ${courants[0] ? `<span class="bq-x32">${miniCarte(courants[0])}</span>` : ""}
          <p class="aide">Tout arrive sur ton compte de départ. Ouvre un second compte courant pour séparer tes revenus.</p>
          ${bouton("Ouvrir un compte", "versOuvrir")}</div>`
        : `<div class="bq-x33 pile">${SOURCES.map(ligne).join("")}</div>`}`,
    actions: {
      versOuvrir: () => { ctx.fermerFeuille(); ouvrirCompte(ctx, t); },
      async choisirVersement(_c, el) {
        const ok = await ctx.decider("banque", { versement: { _0: el.dataset.source, _1: el.value } }, { fermer: false });
        if (ok) ouvrirVersements(ctx, ctx.etat.donnees?.t ?? t);
      },
    },
  });
}


// MARK: Page Nouveau crédit (EcranNouveauCredit)

const pageCredit = {
  titre: "Nouveau crédit",
  async donnees(ctx) {
    const [t, b, monde] = await Promise.all([ctx.tableau("banque"), ctx.balance("banque"), ctx.tableau("monde")]);
    // D221 (RNT-216) : l'offre comme l'iPhone la calcule (plafond de tous tes prêts, délai de 24 h).
    const s = etat.credit;
    const p = {};
    if (s.montant != null) p.montant = s.montant;
    if (s.semaines != null) p.semaines = s.semaines;
    if (s.banque) p.banque = s.banque;
    const offre = await ctx.tableau("offreCredit", p);
    return { t, b, monde, offre };
  },
  rendu(d) {
    styles();
    if (!d?.t || !d.b) return `${entetePousse("Nouveau crédit")}<div class="vide">La banque prête pendant une saison.</div>`;
    const r = d.b.credit;
    const s = etat.credit;
    const o = d.offre;
    const m = o?.montant ?? s.montant ?? r.montantProposeCentimes;
    const semaines = o?.semaines ?? s.semaines ?? r.dureesSemaines[Math.min(2, r.dureesSemaines.length - 1)];
    // RNT-219 : plus de banque principale : la banque qui prête se choisit, rien n'est choisi d'avance.
    const choisie = (d.t.banquesCredit ?? []).some((e) => e.id === s.banque && e.libre) ? s.banque : null;
    const banque = choisie ?? o?.banque;
    const etab = d.t.etablissements.find((e) => e.id === banque);
    const agence = d.monde?.endroits?.find((x) => x.id === "u:banque");
    return `${entetePousse("Nouveau crédit")}
    <div class="bq-x34 banque pile">
      <div class="centre-credit">
        <div class="bq-x16 t2">Montant emprunté</div>
        <div class="bq-x35 chiffres gros">${euros(m)}</div>
        <button class="pilule-verre" data-action="modifierMontant">Modifier</button>
      </div>
      ${choixBanqueCredit(d.t.banquesCredit, choisie, "banqueCredit")}
      <div class="bq-x36 carte pad pile">
        <div class="libelle">Durée</div>
        ${o?.dureeMax != null ? `<div class="bq-x8 rangee entre">
            <span class="bq-x9 chiffres">${semaines} semaine${semaines > 1 ? "s" : ""}</span>
            <span class="bq-x10 rangee">${petit("−", "dureeCredit", { donnees: { valeur: Math.max(o.dureeMin ?? 1, semaines - 1) }, desactive: semaines <= (o.dureeMin ?? 1) })}${petit("+", "dureeCredit", { donnees: { valeur: Math.min(o.dureeMax, semaines + 1) }, desactive: semaines >= o.dureeMax })}</span></div>
          <p class="aide">D'une semaine à la fin de la saison (${o.dureeMax} sem.) : plus c'est long, plus le taux monte.</p>`
          : segment(r.dureesSemaines.map((x) => [String(x), `${x} sem.`]), String(semaines), "dureeCredit")}
        <p class="aide">Durées compressées : 1 an réel = 1 semaine de jeu.</p>
      </div>
      <div class="papier">
        ${titrePapier("Offre de prêt personnel", esc(etab?.nom ?? ""))}
        <div class="champs-papier">
          ${champPapier("Montant", euros(m))}
          ${champPapier("Durée", `${semaines} semaines`)}
          ${champPapier("Taux de base", pct(r.tauxBase, 2))}
          ${champPapier(`Ajustement ${esc(etab?.nom ?? "")}`, !etab || etab.ajustementTauxCredit === 0 ? "aucun" : pctSigne(etab.ajustementTauxCredit))}
          ${champPapier("Taux selon ton profil", `${pct(r.tauxMinimum, 1).replace("\u00a0%", "")} à ${pct(r.tauxMaximum, 1)}`, true)}
        </div>
        ${o ? `<div class="credit-plafond"><b>${esc(o.texteDisponible)}</b>
          <p class="encre2">${esc(o.textePlafond)}</p>${o.texteConfiance ? `<p class="encre2">${esc(o.texteConfiance)}</p>` : ""}</div>` : ""}
        <p class="bq-x5 encre2">Le taux exact, l'échéance et le coût se fixent à la signature.</p>
        ${o?.refus ? `<p class="refus-credit">${esc(o.refus)}</p>` : ""}
        <div><i class="bq-x37 encre2">Lu et approuvé</i>
          <div class="pad-signature"><canvas id="signature" aria-label="Signe ici avec le doigt ou la souris"></canvas>
            <span class="invite-signature" ${s.traits.length ? "hidden" : ""}>Signe ici</span>
            <button class="recommencer" data-action="effacerSignature" ${s.traits.length ? "" : "hidden"}>Recommencer</button></div></div>
      </div>
      ${agence && !agence.ici ? `<div class="bandeau" style="--c:var(--equipe)"><div><b>À l'agence bancaire.</b> Un prêt personnel se signe sur place : rends-toi à l'${esc(agence.nom.toLowerCase())} (${String(agence.km.toFixed(1)).replace(".", ",")} km) depuis la carte du Monde.</div></div>` : ""}
      ${bouton(!choisie ? "Choisis la banque qui te prête" : s.traits.length ? "Signer le crédit" : "Signe le contrat pour emprunter", "signerCredit", { desactive: !choisie || !s.traits.length || (o && !o.accordee) })}
    </div>`;
  },
  actions: {
    modifierMontant(ctx, el, d) {
      const r = d.b.credit;
      pave(ctx, {
        titre: "Montant du crédit", aide: "Prêt personnel, taux selon ton profil",
        proposition: d.offre?.montant ?? etat.credit.montant ?? r.montantProposeCentimes, maximum: Math.max(d.offre?.disponible ?? 0, 10000),
        valider: (v) => { etat.credit.montant = v; ctx.fermerFeuille(); ctx.rafraichir(); },
      });
    },
    banqueCredit(ctx, el) { etat.credit.banque = el.dataset.banque; ctx.rafraichir(); },
    dureeCredit(ctx, el) { etat.credit.semaines = Number(el.dataset.valeur); ctx.rafraichir(); },
    effacerSignature() { etat.credit.traits = []; dessinerSignature(); majSignature(); },
    async signerCredit(ctx, el, d) {
      const r = d.b.credit;
      const s = etat.credit;
      const m = d.offre?.montant ?? s.montant ?? r.montantProposeCentimes;
      const semaines = d.offre?.semaines ?? s.semaines ?? r.dureesSemaines[Math.min(2, r.dureesSemaines.length - 1)];
      const banque = (d.t.banquesCredit ?? []).some((e) => e.id === s.banque && e.libre) ? s.banque : null;
      if (!banque) return; // RNT-219 : la banque se choisit
      const avant = new Set(d.t.contrats.map(idContrat));
      el.disabled = true;
      // RNT-219 : la carte qui paiera les échéances se choisit en signant (fenêtre de paiement).
      const operation = { emprunt: { montant: m, semaines, banque } };
      const carte = await demanderPaiement(ctx.jouer, "banque", operation);
      if (carte === null) { el.disabled = false; return; }
      const r2 = await ctx.jouer("decider", { famille: "banque", operation, ...(carte !== undefined ? { carte } : {}) });
      if (!r2) { el.disabled = false; return; }
      // Le crédit signé garde sa signature, comme sur l'iPhone.
      const apres = await ctx.tableau("banque");
      const nouveau = apres?.contrats.find((c) => !avant.has(idContrat(c)));
      if (nouveau) ecrire(`grind.signature.${idContrat(nouveau)}`, JSON.stringify(s.traits));
      etat.credit = { montant: null, semaines: null, banque: null, traits: [] };
      ctx.toast(`Crédit signé : ${euros(m)} sur ton compte courant`, "gain");
      ctx.sauvegarder();
      await ctx.retour();
    },
  },
};

/** Le pad de signature : des traits normalisés (0…1), dessinés à l'encre bleue. */
function brancherSignature() {
  const cv = document.getElementById("signature");
  if (!cv || cv.dataset.branche) return;
  cv.dataset.branche = "1";
  dessinerSignature();
  let trait = null;
  const point = (e) => { const r = cv.getBoundingClientRect(); return [Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)), Math.min(1, Math.max(0, (e.clientY - r.top) / r.height))]; };
  cv.addEventListener("pointerdown", (e) => { cv.setPointerCapture(e.pointerId); trait = [point(e)]; etat.credit.traits.push(trait); e.preventDefault(); });
  cv.addEventListener("pointermove", (e) => { if (!trait) return; trait.push(point(e)); dessinerSignature(); });
  const fin = () => { if (!trait) return; if (trait.length < 2) etat.credit.traits.pop(); trait = null; majSignature(); };
  cv.addEventListener("pointerup", fin);
  cv.addEventListener("pointercancel", fin);
}
function dessinerSignature() {
  const cv = document.getElementById("signature");
  if (!cv) return;
  const r = cv.getBoundingClientRect();
  const k = devicePixelRatio || 1;
  if (cv.width !== Math.round(r.width * k)) { cv.width = Math.round(r.width * k); cv.height = Math.round(r.height * k); }
  const g = cv.getContext("2d");
  g.clearRect(0, 0, cv.width, cv.height);
  g.strokeStyle = "#1F3A8A"; g.lineWidth = 2.2 * k; g.lineCap = "round"; g.lineJoin = "round";
  for (const t of etat.credit.traits) {
    g.beginPath();
    t.forEach(([x, y], i) => (i ? g.lineTo(x * cv.width, y * cv.height) : g.moveTo(x * cv.width, y * cv.height)));
    g.stroke();
  }
}
function majSignature() {
  const signe = etat.credit.traits.length > 0;
  document.querySelector(".invite-signature")?.toggleAttribute("hidden", signe);
  document.querySelector(".recommencer")?.toggleAttribute("hidden", !signe);
  const b = document.querySelector("[data-action=signerCredit]");
  if (b) { b.disabled = !signe; b.textContent = signe ? "Signer le crédit" : "Signe le contrat pour emprunter"; }
}
// Le canvas arrive avec la page : on le branche dès qu'il apparaît.
new MutationObserver(() => brancherSignature()).observe(document.documentElement, { childList: true, subtree: true });

// MARK: Page Assurances (EcranAssurances, CarteCategorieAssurance, FeuilleAssuranceElement)

const pageAssurances = {
  titre: "Assurances",
  async donnees(ctx) {
    const [a, t, b] = await Promise.all([ctx.tableau("assurances"), ctx.tableau("banque"), ctx.balance("banque")]);
    return { a, t, b };
  },
  rendu(d) {
    styles();
    if (!d?.a) return `${entetePousse("Assurances")}<div class="vide">Les assurances s'ouvrent avec ta première saison.</div>`;
    const a = d.a;
    return `${entetePousse("Assurances")}
    <div class="bq-x38 banque pile">
      <div class="bq-x39">${policeAssurance(a, false)}</div>
      ${a.categories.map((c) => categorie(c, d)).join("")}
      ${a.sinistres.length ? sinistres(a) : ""}
    </div>`;
  },
  actions: {
    ouvrirElement(ctx, el, d) { feuilleElement(ctx, el.dataset.categorie, el.dataset.element); },
    aligner(ctx, el, d) {
      const c = d.a.categories.find((x) => x.id === el.dataset.categorie);
      ctx.feuille({
        titre: `Tout aligner : ${c.nom.toLowerCase()}`,
        contenu: `<div class="carte">${c.options.map((o) => `<button class="ligne" data-action="alignerNiveau" data-niveau="${o.id}" data-nom="${esc(o.nom)}">
          <span class="bq-x13"><div class="titre">${esc(o.nom)}</div><div class="detail">${esc(o.detail)}</div></span><span class="valeur">${euros(o.primeSemaine)}</span></button>`).join("")}</div>
          <button class="bouton discret" data-action="fermerFeuille">Annuler</button>`,
        actions: {
          alignerNiveau: (_c, b) => ctx.decider("assurances", { choisir: { _0: c.id, niveau: Number(b.dataset.niveau) } }, { succes: `${c.nom} : tout en ${b.dataset.nom.toLowerCase()}` }),
        },
      });
    },
  },
};

function categorie(c, d) {
  const nomNiveau = (e) => e.options.find((o) => o.id === e.assure.niveau)?.nom.toLowerCase() ?? "non assuré";
  const nomBanque = (id) => (id === "" ? "assureur indépendant" : id ? d.b?.etablissements?.find((x) => x.id === id)?.nom ?? "" : "");
  return `<div class="carte pad ${c.nombre > 0 ? "" : "estompee"}">
    <div class="rangee entre" style="align-items:flex-start;padding-bottom:${c.nombre > 0 ? 6 : 0}px">
      <div><div class="libelle">${esc(c.nom)}</div><div class="aide">${esc(c.detail)}</div></div>
      ${c.nombre > 0 ? `<div class="bq-x40"><div class="bq-x16 chiffres">${euros(c.primeSemaine)} par semaine</div>
        ${c.nombre > 1 ? `<button class="lien-discret" data-action="aligner" data-categorie="${c.id}">Tout aligner</button>` : ""}</div>` : ""}
    </div>
    ${c.elements.map((e) => `<button class="ligne-assure" data-action="ouvrirElement" data-categorie="${c.id}" data-element="${esc(e.assure.id)}" aria-label="${esc(e.assure.nom)} : choisir son assurance">
      <span class="bq-x30"><div class="nom">${esc(e.assure.nom)}</div>
        <div class="bq-x5 ${e.assure.niveau === 0 ? "alerte" : "t2"}">${esc([e.assure.detail, nomNiveau(e), nomBanque(e.assure.banque)].filter(Boolean).join(", "))}</div></span>
      <span class="bq-x41 chiffres">${euros(e.assure.primeSemaine)}</span><span class="bq-x42 t3">${ic.chevron}</span>
    </button>`).join("")}
  </div>`;
}

function sinistres(a) {
  const quand = (ms) => new Date(ms).toLocaleString("fr-BE", { weekday: "short", hour: "2-digit", minute: "2-digit" });
  return `<div class="carte pad">
    <div class="bq-x43 rangee entre"><span class="libelle">Derniers sinistres</span>
      ${a.rembourse > 0 ? `<span class="bq-x44 gain">${euros(a.rembourse)} pris en charge</span>` : ""}</div>
    ${a.sinistres.map((s) => `<div class="sinistre">
      <div class="bq-x18 rangee entre"><span class="bq-x45">${esc(s.titre)}</span><span class="bq-x5 t2">${quand(s.date)}</span></div>
      <div class="bq-x46 rangee"><span class="t2">Dégâts ${euros(s.degats)}</span>
        ${s.indemnite > 0 ? `<span class="gain">${esc(s.niveau)} ${euros(s.indemnite)}</span>` : ""}
        ${s.reste > 0 ? `<span class="perte">Pour toi ${euros(s.reste)}</span>` : ""}</div>
      ${s.compensation > 0 ? `<div class="aide">Le fautif a versé ${euros(s.compensation)}</div>` : ""}
    </div>`).join("")}
  </div>`;
}

/** Les niveaux d'un seul véhicule, bien ou boîte, puis la banque qui l'assure. */
function feuilleElement(ctx, idCat, idEl) {
  const d = ctx.etat.donnees;
  const c = d?.a?.categories.find((x) => x.id === idCat);
  const e = c?.elements.find((x) => x.assure.id === idEl);
  if (!e) return ctx.fermerFeuille();
  const clientes = (d.t?.etablissements ?? []).filter((x) => x.cliente);
  // RNT-169 : la remise de la banque sur cette catégorie ; null : elle ne l'assure pas ; négative : une surcharge.
  const remise = (id) => {
    const x = d.b?.etablissements?.find((y) => y.id === id);
    if (!x) return 0;
    if (!x.assurances) return x.remiseAssurances ?? 0;
    return x.assurances[idCat] ?? null;
  };
  const texteRemise = (r) => (r === null ? "n'assure pas" : r > 0 ? `−${pct(r)}` : r < 0 ? `+${pct(-r)}` : "sans remise");
  const classeRemise = (r) => (r === null ? "t3" : r > 0 ? "gain" : r < 0 ? "perte" : "t2");
  const banqueActuelle = e.assure.banque ?? d.t?.cartes.find((x) => x.principal)?.banque;
  const radio = (on) => `<span class="radio ${on ? "on" : ""}" aria-hidden="true"></span>`;
  ctx.feuille({
    titre: e.assure.nom,
    rendu: () => {
      // Redessinée après chaque choix : on relit l'élément à jour.
      const dd = ctx.etat.donnees;
      const cc = dd?.a?.categories.find((x) => x.id === idCat);
      const ee = cc?.elements.find((x) => x.assure.id === idEl) ?? e;
      const actuelle = ee.assure.banque ?? dd?.t?.cartes.find((x) => x.principal)?.banque ?? banqueActuelle;
      return `<p class="aide">${esc(ee.assure.detail ? `${c.nom}, ${ee.assure.detail}` : c.nom)}</p>
      ${ee.options.map((o) => `<button class="option-assurance ${o.id === ee.assure.niveau ? "choisie" : ""}" data-action="reglerNiveau" data-niveau="${o.id}" data-nom="${esc(o.nom)}" aria-pressed="${o.id === ee.assure.niveau}">
        ${radio(o.id === ee.assure.niveau)}
        <span class="bq-x30"><div class="bq-x45">${esc(o.nom)}</div><div class="aide">${esc(o.detail)}</div></span>
        <span class="bq-x47"><div class="bq-x41 chiffres">${euros(o.primeSemaine)} / sem.</div>${o.franchise > 0 ? `<div class="bq-x5 t2">franchise ${euros(o.franchise)}</div>` : ""}</span>
      </button>`).join("")}
      <div class="bq-x48 libelle">Assuré par</div>
      <p class="aide">Chaque banque a sa spécialité : une grosse remise sur une sorte de bien, une surcharge ou un refus sur une autre. Seules celles où tu as un compte peuvent t'assurer.</p>
      <div class="carte">${clientes.map((b) => { const r = remise(b.id); return `<button class="bq-x49 ligne" data-action="assureur" data-banque="${esc(b.id)}" data-nom="${esc(b.nom)}" aria-pressed="${b.id === actuelle}" ${r === null ? 'disabled' : ""}>
        ${radio(b.id === actuelle)}<span class="bq-x50 titre">${esc(b.nom)}</span>
        <span class="bq-x44 ${classeRemise(r)}">${texteRemise(r)}</span></button>`; }).join("")}
        ${actuelle === "" ? `<div class="ligne" aria-current="true">${radio(true)}<span class="bq-x50 titre">Assureur indépendant</span><span class="bq-x44 t2">sans remise</span></div>` : ""}</div>
      ${bouton("OK", "fermerFeuille", { genre: "secondaire" })}`;
    },
    actions: {
      reglerNiveau(_c, b) {
        if (b.getAttribute("aria-pressed") === "true") return;
        return ctx.decider("assurances", { regler: { _0: idCat, element: idEl, niveau: Number(b.dataset.niveau) } }, { succes: `${e.assure.nom} : ${b.dataset.nom.toLowerCase()}`, fermer: false });
      },
      assureur(_c, b) {
        if (b.getAttribute("aria-pressed") === "true") return;
        return ctx.decider("assurances", { banque: { _0: idCat, element: idEl, banque: b.dataset.banque } }, { succes: `${e.assure.nom} : assuré par ${b.dataset.nom}`, fermer: false });
      },
    },
  });
}

/** RNT-169 : la remise moyenne d'une banque sur les trois catégories (refusée : zéro), pour trier. */
function moyenneAssurances(e) {
  if (!e?.assurances) return e?.remiseAssurances ?? 0;
  return ["vehicules", "biens", "boites"].reduce((s, k) => s + (e.assurances[k] ?? 0), 0) / 3;
}

// MARK: Page Impôts (EcranImpots)

const pageImpots = {
  titre: "Impôts",
  css: ["banque"], // D464 : les choix repliés
  async donnees(ctx) { return { i: await ctx.tableau("impots") }; },
  rendu(d) {
    styles();
    const t = d?.i;
    if (!t) return `${entetePousse("Impôts")}<div class="vide">Les impôts se calculent pendant une saison.</div>`;
    return `${entetePousse("Impôts")}
    <div class="bq-x51 banque pile">
      ${herosImpots(t)}
      ${decompte(t)}
      ${t.sources.length ? remuneration(t) : ""}
      ${carteDon(t)}
      ${t.investissements.length ? investir(t) : ""}
      ${t.prevision.boites.some((b) => b.provisionPossible > 0) || t.provisions.length ? provisionner(t) : ""}
      ${t.amortissements.length || t.provisions.length ? courent(t) : ""}
    </div>`;
  },
  actions: {
    // RNT-173 : la page Impôts ne verse plus elle-même ; elle mène à la holding.
    async versHolding(ctx) {
      try { localStorage.setItem("actifs.onglet", "entreprises"); } catch {}
      await ctx.allerOnglet("actifs");
    },
    donMontant(ctx, el) {
      if (el.dataset.valeur === "autre") {
        return pave(ctx, { titre: "Combien donner ?", proposition: etat.impots.don, maximum: ctx.etat.donnees?.i?.disponible ?? null, valider: (v) => { etat.impots.don = v; ctx.fermerFeuille(); ctx.rafraichir(); } });
      }
      etat.impots.don = Number(el.dataset.valeur);
      ctx.rafraichir();
    },
    donner: (ctx) => ctx.decider("fiscalite", { don: { _0: etat.impots.don } }, { succes: `Don de ${euros(etat.impots.don)}, merci` }),
    machines(ctx, el) {
      return ctx.decider("entreprises", { machines: { boite: Number(el.dataset.boite) } }, { succes: `${el.dataset.nom} : machines niveau ${el.dataset.niveau}, amorties sur ${ctx.etat.donnees?.i?.regles?.semainesAmortissement ?? 4} semaines` });
    },
    provision(ctx, el) {
      const m = Number(el.dataset.montant);
      return ctx.decider("fiscalite", { provision: { boite: Number(el.dataset.boite), montant: m } }, { succes: `${euros(m)} provisionnés` });
    },
  },
};

const sourceChoisie = (t) => t.sources.find((s) => s.id === etat.impots.source || idSource(s) === etat.impots.source) ?? t.sources[0];
const idSource = (s) => (s.boite != null ? `b${s.boite}` : "holding");

/** La clôture est minuit : on dit le jour qui se termine. */
const jourCloture = (ms) => `${new Date(ms - 1).toLocaleDateString("fr-BE", { weekday: "long", day: "numeric", month: "long" })} à minuit`;

function herosImpots(t) {
  // PrevisionFiscale.total (calculé côté Swift, pas encore exporté) : impôt des personnes − réduction pour dons + sociétés.
  const total = t.prevision.impotPersonnes - t.prevision.reductionDons + t.prevision.boites.reduce((s, b) => s + b.impot, 0);
  return `<div class="bq-x52">
    <div class="libelle">Dû dimanche à minuit, à ce jour</div>
    <div class="bq-x53 chiffres">${euros(total)}</div>
    <p class="aide">L'exercice se clôt ${jourCloture(t.cloture)}. Tout ce qui suit est légal ; l'effet de chaque choix s'affiche avant de valider.</p>
  </div>`;
}

function decompte(t) {
  const p = t.prevision;
  const total = p.impotPersonnes - p.reductionDons + p.boites.reduce((s, b) => s + b.impot, 0);
  return `<div class="papier empile">
    ${titrePapier("Décompte de l'exercice", `Semaine ${p.semaine + 1}, ce qui est gagné jusqu'ici`)}
    ${t.regime ? `<p class="bq-x54">${esc(t.regime.nom)}. ${esc(t.regime.description)}</p>` : ""}
    <div class="champs-papier">
      ${champPapier("Salaire et production", euros(p.revenus))}
      ${p.salaires > 0 ? champPapier("Salaires de dirigeant, nets", euros(p.salaires)) : ""}
      ${champPapier(`Impôt des personnes, tranche à ${pctImpot(p.tauxMarginal)}`, euros(p.impotPersonnes))}
      ${p.tauxMarginalSalaire != null && p.salaires > 0 ? `<div class="bq-x55 encre2">Tes salaires de dirigeant ont leur propre barème : tranche à ${pctImpot(p.tauxMarginalSalaire)}.</div>` : ""}
      ${p.reductionDons > 0 ? champPapier("Réduction pour dons", variation(-p.reductionDons)) : ""}
      ${listeRepliee(p.boites.map((b) => `<div>${champPapier(`Sociétés, ${esc(b.nom)}`, euros(b.impot))}<div class="bq-x6 encre2">Bénéfice ${euros(b.benefice)}${b.deductions > 0 ? `, déductions ${variation(-b.deductions)}` : ""}${b.reprises > 0 ? `, reprises ${variation(b.reprises)}` : ""}, taux ${pctImpot(b.taux)}</div></div>`),
        3, { classe: "bq-repli-papier" }) /* D464 : trois boîtes, les autres derrière « Voir les N autres » */}
      ${champPapier("Total", euros(total), true)}
    </div>
    <p class="bq-x5 encre2">Part exonérée : ${euros(t.exonereParSemaine)} de revenu par semaine.</p>
  </div>`;
}

/** D464 : chaque choix est une carte repliée (son titre, ce qu'il fait en une ligne) : la page tient en un écran. */
const groupe = (titre, icone, contenu, { resume = "", cle = "" } = {}) => carteRepliable(titre, contenu, { resume, cle, icone, classe: "bq-groupe" });
const avantage = (t) => `<div class="avantage">${ic.coche}<span>${t}</span></div>`;
const limite = (t) => `<div class="avantage limite"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round"><path d="M6 12h12"/></svg><span>${t}</span></div>`;

function remuneration(t) {
  const s = sourceChoisie(t);
  const r = t.regles;
  return groupe("Te verser de l'argent", ic.personne, `
    <p class="aide">${s.taux == null ? "Depuis ta holding : un salaire ne s'y déduit de rien. Il ne vaut la peine que dans ta part exonérée."
      : "Un salaire modéré pour le taux réduit et les tranches basses, le reste en dividendes : c'est le bon dosage."}</p>
    <div class="bq-x33 pile">
      <div class="bq-x57 pile"><div class="sous-titre">Le salaire</div>
        ${r.salaireBaremeSepare ? avantage("Son propre barème : il ne s'ajoute pas à ton focus, les premiers euros sont exonérés") : ""}
        ${r.pensionPart != null ? avantage(`${pctImpot(r.pensionPart)} des cotisations (${pctImpot(r.cotisationsSalaire)}) te reviennent en pension, en fin de saison`) : ""}
        ${r.salaireMinimumTauxReduitCentimes != null && r.reductionIsocSalaire != null && s.boite != null ? avantage(s.tauxReduit
          ? `Taux réduit obtenu : ${pctImpot(r.reductionIsocSalaire)} d'impôt des sociétés en moins cette semaine`
          : `Dès ${euros(r.salaireMinimumTauxReduitCentimes)} (ou son bénéfice), la boîte paie ${pctImpot(r.reductionIsocSalaire)} d'impôt des sociétés en moins`) : ""}
        ${avantage("La banque le compte dans ton revenu : plus de crédit")}
        ${r.partDeductibleSalaire != null && r.partDeductibleSalaire < 1 && s.boite != null ? limite(`Déduit à ${pctImpot(r.partDeductibleSalaire)} seulement : la boîte reste imposée sur le reste`) : ""}
      </div>
      <div class="bq-x57 pile"><div class="sous-titre">Le dividende</div>
        ${avantage(`${pctImpot(s.precompte)} de précompte, rien d'autre : ni cotisations ni barème, même sur un gros montant`)}
        ${r.precompteReduit != null && r.joursPrecompteReduit != null && s.boite != null ? (s.precompte <= r.precompteReduit
          ? avantage(`Boîte installée : précompte réduit à ${pctImpot(r.precompteReduit)}`)
          : limite(`Précompte réduit à ${pctImpot(r.precompteReduit)} une fois la boîte ouverte depuis ${r.joursPrecompteReduit} jours`)) : ""}
        ${limite("Partagé avec les investisseurs de la boîte")}
      </div>
    </div>
    ${bouton("Te verser depuis ta holding", "versHolding", { genre: "teinte", teinte: "var(--argent)" })}
    <p class="aide">Le versement se fait depuis ta holding (Actifs › Entreprises) ou une boîte : le meilleur partage y est calculé pour toi.</p>`,
  { resume: "Salaire ou dividende : ce qu'il te reste de chacun après dimanche", cle: "remuneration" });
}

function carteDon(t) {
  const don = etat.impots.don;
  const choix = [10_000, 50_000, 100_000];
  return groupe("Faire un don", ic.coeur, `
    <p class="aide">${pctImpot(t.regles.reductionDon)} du don reviennent en réduction d'impôt, pour des dons jusqu'à ${pctImpot(t.regles.plafondDonPart)} de ton revenu de la semaine. Tes boîtes y gagnent en réputation.</p>
    <div class="grille-don">${choix.map((m) => `<button class="petit ${don === m ? "plein" : ""}" data-action="donMontant" data-valeur="${m}" aria-pressed="${don === m}">${euros(m)}</button>`).join("")}
      <button class="petit ${choix.includes(don) ? "" : "plein"}" data-action="donMontant" data-valeur="autre">${choix.includes(don) ? "Autre" : euros(don)}</button></div>
    ${bouton(`Donner ${euros(don)}`, "donner", { genre: "secondaire", desactive: don <= 0 || don > t.disponible })}`,
  { resume: `${pctImpot(t.regles.reductionDon)} du don en réduction d'impôt, et de la réputation`, cle: "don" });
}

function investir(t) {
  return groupe("Investir dans une boîte", ic.engrenages, `
    <p class="aide">Des machines : la boîte produit plus, et leur coût se déduit de son bénéfice, par quarts, ${t.regles.semainesAmortissement} dimanches de suite.</p>
    ${t.investissements.map((i) => `<div class="bq-x1 rangee">
      <div class="bq-x30"><div class="libelle">${esc(i.nom)}, machines niveau ${i.niveau}</div>
        <div class="bq-x5 t2">${euros(i.cout)}, ${euros(i.deductionSemaine)} déduits chaque dimanche</div>
        ${i.refus ? `<div class="bq-x5 t2">${esc(i.refus)}</div>` : i.economie > 0 ? `<div class="bq-x58 gain">Impôt de dimanche ${variation(-i.economie)}</div>` : ""}</div>
      ${i.refus ? "" : petit("Investir", "machines", { donnees: { boite: i.id, nom: i.nom, niveau: i.niveau } })}
    </div>`).join("")}`,
  { resume: `Des machines, déduites en ${t.regles.semainesAmortissement} dimanches · ${t.investissements.length} possible${t.investissements.length > 1 ? "s" : ""}`, cle: "investir" });
}

function provisionner(t) {
  const r = t.regles;
  return groupe("Provisionner", ic.plateau, `
    <p class="aide">${t.derniereSemaine ? "Dernière semaine de la saison : une provision serait reprise dimanche même, elle ne ferait rien gagner."
      : `Mettre de côté jusqu'à ${pctImpot(r.provisionMaxPart)} du bénéfice de la semaine : déduit dimanche, repris dans ${r.semainesProvision} semaines (ou au dernier dimanche de la saison). L'argent reste dans la boîte.`}</p>
    ${t.prevision.boites.filter((b) => b.provisionPossible > 0).map((b) => `<div class="bq-x1 rangee">
      <div class="bq-x30"><div class="libelle">${esc(b.nom)}</div><div class="bq-x5 t2">Jusqu'à ${euros(b.provisionPossible)}</div></div>
      ${petit("Provisionner", "provision", { donnees: { boite: b.id, montant: b.provisionPossible } })}
    </div>`).join("")}`,
  { resume: t.derniereSemaine ? "Rien à gagner la dernière semaine" : `Jusqu'à ${pctImpot(r.provisionMaxPart)} du bénéfice, déduit dimanche`, cle: "provision" });
}

function courent(t) {
  return groupe("Ce qui court", ic.horloge, [...t.amortissements, ...t.provisions].map((l) =>
    `<div><div class="bq-x45">${esc(l.titre)}</div><div class="bq-x5 t2">${esc(l.detail)}</div></div>`).join(""),
  { resume: `${t.amortissements.length + t.provisions.length} déduction${t.amortissements.length + t.provisions.length > 1 ? "s" : ""} en cours`, cle: "courent" });
}

// MARK: Les pages de la zone

// Lot A : au palier large, les pages de détail s'ouvrent à droite de la Banque (liste + détail).
export const pages = {
  banque: pageBanque,
  "banque.credit": { ...pageCredit, panneau: true },
  "banque.assurances": { ...pageAssurances, panneau: true },
  assurances: pageAssurances,
  "banque.impots": { ...pageImpots, panneau: true },
  "banque.prelevements": { ...pagePrelevements, panneau: true }, // RNT-273
  "banque.conges": { ...pageConges, panneau: true }, // D464 : les congés, sur leur page
};

// MARK: Styles locaux (fiche Graphite, objets de la banque)

function styles() {
  if (document.getElementById("styles-banque")) return;
  const s = document.createElement("style");
  s.id = "styles-banque";
  s.textContent = CSS_BANQUE;
  document.head.append(s);
}

const CSS_BANQUE = `
.rond.grand { width: 40px; height: 40px; }
.rond.grand svg { width: 19px; height: 19px; }
.banque { display: flex; flex-direction: column; gap: 18px; }
.banque .liquidites .gros, .centre-credit .gros { font-size: 48px; line-height: 1.05; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.banque .bouton svg { width: 18px; height: 18px; }
.banque .libelle.bloc { margin-top: 8px; margin-bottom: -6px; }
.ligne-revenu { display: flex; align-items: center; gap: 12px; padding: 12px 16px; width: 100%; text-align: left; }
.gel { display: flex; align-items: center; gap: 10px; padding: 12px 16px; border-radius: 16px; font-size: 14px; font-weight: 600; color: var(--alerte); background: color-mix(in srgb, var(--alerte) 12%, transparent); }
.gel .petit { color: var(--alerte); border-color: color-mix(in srgb, var(--alerte) 40%, transparent); }

/* La pile de cartes : chaque objet couvre le précédent, sauf une bande de ${BANDE} px. */
.pile-cartes { display: flex; flex-direction: column; }
.pile-cartes > .rangee-pile { margin-top: calc(${BANDE}px - ${(100 / RAPPORT).toFixed(3)}%); }
.pile-cartes > .premiere-rangee { margin-top: 18px; }
.pile-cartes > .carte-bancaire, .pile-cartes > .portefeuille { cursor: pointer; position: relative; }
.pile-cartes > .panneau { margin-top: 14px; display: flex; flex-direction: column; gap: 12px; }
.palier { padding: 14px; border-radius: 14px; background: rgba(255,255,255,.04); display: flex; flex-direction: column; gap: 8px; }
.avantage { display: flex; gap: 8px; align-items: flex-start; font-size: 13px; line-height: 1.4; }
.avantage svg { width: 12px; height: 12px; flex: none; margin-top: 3px; color: var(--gain); }
.avantage.limite { color: var(--texte2); } .avantage.limite svg { color: var(--texte3); }

/* CarteBancaire */
.carte-bancaire {
  position: relative; width: 100%; aspect-ratio: ${RAPPORT}; border-radius: 18px; padding: 18px; color: var(--encre);
  background: var(--fond); box-shadow: 0 8px 28px rgba(0,0,0,.45); border: 1px solid rgba(255,255,255,.14);
  display: flex; flex-direction: column; justify-content: space-between; overflow: hidden; isolation: isolate; text-align: left;
}
.carte-bancaire .motif { position: absolute; inset: 0; width: 100%; height: 100%; z-index: -1; }
.carte-bancaire .reflet { position: absolute; inset: 0; z-index: -1; background: linear-gradient(135deg, transparent 25%, rgba(255,255,255,.13) 45%, transparent 62%); }
.carte-bancaire .haut, .portefeuille .haut { display: flex; align-items: center; gap: 10px; }
.carte-bancaire .noms, .portefeuille .noms { flex: 1; min-width: 0; }
.carte-bancaire .noms .b, .portefeuille .noms .b { font-size: 14px; font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.carte-bancaire .noms .n, .portefeuille .noms .n { font-size: 12px; font-weight: 500; opacity: .72; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.carte-bancaire .solde, .portefeuille .solde { font-size: 19px; white-space: nowrap; }
.carte-bancaire .solde.negatif { color: var(--perte); }
.carte-bancaire .solde .bq-equiv { display: block; font-size: 11px; opacity: .7; text-align: right; }
.bq-devises { display: flex; flex-wrap: wrap; gap: 6px; }
.carte-bancaire .milieu { display: flex; align-items: center; justify-content: space-between; }
.carte-bancaire .ondes { width: 22px; opacity: .7; }
.carte-bancaire .livret { display: flex; align-items: center; gap: 10px; }
.carte-bancaire .livret > svg { width: 22px; height: 22px; }
.carte-bancaire .livret b { display: block; font: 600 15px/1.2 Georgia, "Times New Roman", serif; }
.carte-bancaire .livret small { display: block; font-size: 11px; font-weight: 500; opacity: .7; }
.carte-bancaire .bas { display: flex; align-items: baseline; justify-content: space-between; }
.carte-bancaire .numero { font: 500 14px ui-monospace, "SF Mono", Menlo, monospace; opacity: .85; }
.carte-bancaire .genre { font-size: 12px; font-weight: 600; opacity: .6; }
.logo-banque { flex: none; display: block; }
.logo-sigle { font: 700 13px Georgia, "Times New Roman", serif; letter-spacing: .06em; flex: none; line-height: 1; }
.logo-sigle.cadre { border: 1px solid currentColor; padding: 2px 4px; font-weight: 600; }
.puce-carte { position: relative; width: 42px; height: 32px; border-radius: 6px; flex: none; background: linear-gradient(135deg, #E9D18A, #B08D3E); }
.puce-carte i { position: absolute; left: 6px; right: 6px; height: 1px; background: rgba(0,0,0,.18); top: 11px; }
.puce-carte i + i { top: 19px; }
.puce-carte b { position: absolute; top: 6px; bottom: 6px; left: 50%; width: 1px; background: rgba(0,0,0,.18); }
.puce-carte.petite { width: 25px; height: 19px; border-radius: 4px; }
.puce-carte.petite i { left: 4px; right: 4px; top: 6px; } .puce-carte.petite i + i { top: 12px; } .puce-carte.petite b { top: 4px; bottom: 4px; }

/* Portefeuille */
.portefeuille { position: relative; width: 100%; aspect-ratio: ${RAPPORT}; padding-top: 16px; text-align: left; }
.portefeuille .liasse { position: absolute; left: 34px; right: 34px; top: 16px; height: 70px; }
.portefeuille .billet { position: absolute; inset: 0; border-radius: 5px; background: linear-gradient(135deg, var(--c1), var(--c2)); border: .5px solid rgba(255,255,255,.25); box-shadow: 0 1px 2px rgba(0,0,0,.2); transition: transform .45s cubic-bezier(.2,.9,.25,1); }
.portefeuille .billet i { position: absolute; right: 9px; top: 6px; font: 800 16px ui-rounded, system-ui, sans-serif; font-style: normal; color: rgba(0,0,0,.3); }
.portefeuille .cuir {
  position: relative; height: 100%; border-radius: 20px; padding: 18px; color: #F3E6D6; display: flex; flex-direction: column; justify-content: space-between;
  background: linear-gradient(#6B4529, #3A2414); box-shadow: 0 8px 28px rgba(0,0,0,.45);
}
.portefeuille .cuir::before { content: ""; position: absolute; inset: 6px; border-radius: 15px; border: 1px dashed rgba(232,201,155,.35); pointer-events: none; }
.portefeuille .noms .n { opacity: .65; }
.portefeuille .fermoir { align-self: flex-end; width: 46px; height: 14px; border-radius: 99px; background: #2A1A0F; display: grid; place-items: center; }
.portefeuille .fermoir i { width: 8px; height: 8px; border-radius: 50%; background: #C9A15B; }

/* Papier */
.papier { position: relative; background: #F1EEE7; color: #1D1C1A; border-radius: 10px; padding: 18px; display: flex; flex-direction: column; gap: 14px; box-shadow: 0 6px 20px rgba(0,0,0,.35); text-align: left; width: 100%; }
.papier.empile::before { content: ""; position: absolute; inset: 0; z-index: -1; border-radius: 10px; background: rgba(241,238,231,.55); transform: translateY(4px) rotate(1.4deg); }
.papier .encre2, .encre2 { color: #6B675F; }
.titre-papier { flex: 1; min-width: 0; }
.titre-papier h3 { font: 600 20px/1.2 Georgia, "Times New Roman", serif; }
.titre-papier div { font: 400 12px/1.35 var(--police); color: #6B675F; margin-top: 2px; }
.champ-papier span { flex: none; }
.champs-papier { display: flex; flex-direction: column; gap: 9px; }
.champ-papier { display: flex; align-items: baseline; justify-content: space-between; gap: 8px; padding-bottom: 7px; border-bottom: 1px solid rgba(29,28,26,.12); }
.champ-papier span { font-size: 13px; color: #6B675F; }
.champ-papier b { font-size: 14px; font-weight: 600; font-variant-numeric: tabular-nums; text-align: right; }
.champ-papier.fort b { font-size: 17px; font-weight: 700; }
.talon { display: flex; align-items: baseline; justify-content: space-between; gap: 8px; padding-top: 10px; border-top: 1px dashed rgba(29,28,26,.3); }
.talon span { font-size: 13px; color: #6B675F; }
.talon b { font: 700 24px Georgia, "Times New Roman", serif; font-variant-numeric: tabular-nums; white-space: nowrap; }
.tampon-banque { width: 26px; height: 26px; border-radius: 50%; flex: none; border: 1px solid rgba(29,28,26,.25); }
.tampon-assure { width: 58px; height: 58px; flex: none; border-radius: 50%; border: 1.5px solid rgba(31,58,138,.6); color: rgba(31,58,138,.75); display: grid; place-content: center; justify-items: center; transform: rotate(-10deg); }
.tampon-assure svg { width: 16px; height: 16px; }
.tampon-assure b { font: 700 9px Georgia, serif; }
.tampon-assure.non { border-color: rgba(155,44,44,.6); color: rgba(155,44,44,.75); }
.rail-papier { height: 3px; border-radius: 99px; background: rgba(29,28,26,.12); overflow: hidden; }
.rail-papier i { display: block; height: 100%; background: #1D1C1A; border-radius: 99px; }
.lu { display: flex; flex-direction: column; gap: 2px; }
.lu i { font: italic 13px Georgia, serif; color: #6B675F; }
.lu .ligne-signature { width: 130px; height: 1px; background: rgba(29,28,26,.4); }
.bouton-encre, .etiquette-encre { display: inline-flex; align-items: center; gap: 4px; padding: 0 16px; min-height: 36px; border-radius: 99px; font-size: 13px; font-weight: 600; color: #F1EEE7; background: #1D1C1A; flex: none; }
.etiquette-encre { min-height: 32px; padding: 0 14px; }
.lien-papier { display: block; width: 100%; padding: 0; }
.lien-papier:active .papier { transform: scale(.99); }
.demande-credit { display: flex; align-items: center; gap: 12px; padding: 16px; border-radius: 12px; border: 1.2px dashed var(--filet2); width: 100%; text-align: left; }

/* Congés */
.conges { display: flex; flex-direction: column; gap: 14px; }
.tickets { display: flex; gap: 5px; }
.tickets i { flex: 1; height: 26px; border-radius: 5px; background: var(--accent); opacity: .9; }
.tickets i.pris { background: var(--puce); border: 1px dashed var(--filet2); opacity: 1; }
.explications-conge { display: flex; flex-direction: column; gap: 4px; }
.resume-conge { display: flex; flex-direction: column; gap: 6px; padding: 12px; border-radius: 12px; background: rgba(255,255,255,.04); }
.resume-conge .rc-titre { font-size: 14px; font-weight: 600; color: var(--texte); }
.resume-conge .rc-ligne { font-size: 13px; color: var(--texte2); }
.cartes-postales { display: flex; flex-direction: column; gap: 8px; }
.cartes-postales .rang { display: flex; gap: 8px; overflow-x: auto; scrollbar-width: none; }
.carte-postale { display: flex; flex-direction: column; gap: 2px; min-width: 96px; padding: 10px; border-radius: 10px; border: 1px dashed var(--filet2); }
.carte-postale b { font-size: 13px; color: var(--texte); }
.carte-postale small { font-size: 11px; color: var(--texte2); }

/* Feuilles : rien ne s'écrase dans la colonne (un défilement horizontal y rétrécirait). */
#feuille .corps-feuille > * { flex-shrink: 0; }
.fiche-aide { display: flex; gap: 12px; align-items: flex-start; }
.fiche-aide .exemple { font-size: 13px; color: var(--texte); margin-top: 6px; padding: 10px 12px; border-radius: 12px; background: var(--puce); }
.etapes { display: flex; gap: 6px; justify-content: center; }
.etapes i { width: 8px; height: 8px; border-radius: 99px; background: var(--puce2); transition: width .3s var(--courbe-graphite), background .3s; }
.etapes i.faite { background: var(--accent); } .etapes i.active { width: 22px; }
.titre-etape { font-size: 20px; font-weight: 600; text-align: center; }
.carrousel { display: flex; gap: 14px; overflow-x: auto; scroll-snap-type: x mandatory; padding: 10px 28px 18px; margin: 0 -20px; scrollbar-width: none; }
.carrousel::-webkit-scrollbar { display: none; }
.carrousel .diapo { flex: 0 0 calc(100% - 56px); scroll-snap-align: center; transition: transform .3s var(--courbe-graphite), opacity .3s; transform: scale(.9); opacity: .6; cursor: pointer; }
.carrousel .diapo.choisie { transform: none; opacity: 1; }
.legende-diapo { text-align: center; min-height: 40px; }
.trajet { display: inline-flex; align-self: center; align-items: center; gap: 10px; min-height: 44px; padding: 0 16px; border-radius: 99px; border: 1px solid var(--filet2); font-size: 15px; font-weight: 600; max-width: 100%; }
.trajet span { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.pave { display: flex; flex-direction: column; gap: 14px; }
.montant-pave { display: flex; align-items: baseline; justify-content: center; gap: 6px; }
.montant-pave input { min-width: 0; max-width: 78%; text-align: center; padding: 0; background: none; border: 0; outline: none; font-size: 50px; font-weight: 600; letter-spacing: -.05em; font-variant-numeric: tabular-nums; color: var(--texte); caret-color: var(--accent); }
.montant-pave input::placeholder { color: var(--texte2); }
.montant-pave span { font-size: 24px; font-weight: 600; color: var(--texte2); flex: none; }
.choix.centre { justify-content: center; }
.touches { display: grid; grid-template-columns: repeat(3, 1fr); gap: 8px; }
.touches button { min-height: 54px; border-radius: 16px; background: rgba(255,255,255,.05); font-size: 26px; font-weight: 500; text-align: center; display: grid; place-items: center; font-variant-numeric: tabular-nums; transition: transform .12s, background .12s; }
.touches button:active { transform: scale(.96); background: rgba(255,255,255,.1); }
.barre-liste { display: flex; gap: 8px; }
.barre-liste .recherche { flex: 1; min-height: 44px; font-size: 15px; font-weight: 500; }
.barre-liste .tri { width: auto; min-height: 44px; font-size: 14px; font-weight: 600; background-position: calc(100% - 20px) 19px, calc(100% - 15px) 19px; }
.defile-x { display: flex; gap: 8px; overflow-x: auto; margin: 0 -20px; padding: 2px 20px; scrollbar-width: none; }
.defile-x::-webkit-scrollbar { display: none; }
.defile-x.banques { gap: 12px; padding: 6px 20px; }
.mini-banque { flex: none; width: 150px; aspect-ratio: ${RAPPORT}; border-radius: 12px; padding: 12px; color: #fff; display: flex; flex-direction: column; justify-content: space-between; border: 1px solid rgba(255,255,255,.12); transform: scale(.94); transition: transform .25s var(--courbe-graphite); text-align: left; }
.mini-banque.choisie { transform: none; border: 2.5px solid var(--accent); }
.mini-banque.fermee { opacity: .6; }
.mini-banque .nom { font-size: 13px; font-weight: 600; flex: 1; line-height: 1.2; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
.mini-banque .drapeau { font-size: 15px; line-height: 1; }
.mini-banque .marque { width: 14px; height: 14px; display: grid; }
.mini-banque .marque svg { width: 14px; height: 14px; }
.nom-compte { font-size: 16px; font-weight: 500; min-height: 48px; border-radius: 14px; background: none; }
.bq-ligne-bloc + .bq-ligne-bloc { border-top: 1px solid var(--filet); }
.bq-ligne { display: flex; align-items: center; gap: 12px; width: 100%; padding: 12px 16px; text-align: left; min-width: 0; }
.bq-vig { width: 46px; flex: none; display: block; }
.bq-liquide { height: 30px; border-radius: 6px; display: grid; place-items: center; color: #fff; background: linear-gradient(135deg, var(--argent), color-mix(in srgb, var(--argent) 70%, #000)); }
.bq-liquide svg { width: 16px; height: 16px; }
.bq-ligne .tx { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 2px; }
.bq-ligne .nom { font-size: 15px; font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.bq-ligne .sous { font-size: 12px; font-weight: 500; color: var(--texte2); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.bq-ligne .solde { font-size: 15px; font-weight: 600; font-variant-numeric: tabular-nums; white-space: nowrap; }
.bq-ligne .chev { width: 13px; height: 13px; display: grid; color: var(--texte2); transition: transform .2s ease; }
.bq-ligne .chev svg, .lp-section .chev svg { width: 13px; height: 13px; }
.bq-ligne[aria-expanded="true"] .chev { transform: rotate(90deg); }
.bq-panneau { padding: 0 16px 14px; }
.mini-carte { position: relative; display: block; width: 100%; aspect-ratio: ${RAPPORT}; border-radius: 7px; border: .6px solid rgba(255,255,255,.18); box-shadow: 0 2px 6px rgba(0,0,0,.35); }
.mini-carte i { position: absolute; left: 11%; top: 14%; width: 17%; height: 19%; border-radius: 2px; background: linear-gradient(#E9D9A6, #B8995A); }
.mini-carte.demander { display: grid; place-items: center; border: 1.2px dashed var(--filet2); box-shadow: none; font-weight: 700; color: var(--texte2); font-size: 13px; }
.ligne-versement { display: flex; align-items: center; gap: 14px; padding: 14px; border-radius: 20px; background: rgba(255,255,255,.03); border: 1px solid var(--filet2); }
.rond-icone { width: 42px; height: 42px; flex: none; border-radius: 50%; display: grid; place-items: center; background: rgba(255,255,255,.05); color: var(--accent); }
.rond-icone svg { width: 18px; height: 18px; }
.menu-carte { position: relative; width: 64px; flex: none; cursor: pointer; }
.menu-carte select { position: absolute; inset: 0; opacity: 0; cursor: pointer; width: 100%; }
.centre-credit { display: flex; flex-direction: column; align-items: center; gap: 8px; padding-top: 4px; }
.credit-plafond { display: flex; flex-direction: column; gap: 4px; font-size: 14px; }
.credit-plafond p { font-size: 12px; }
.refus-credit { font-size: 13px; font-weight: 600; color: #B3401F; }
.pilule-verre { min-height: 30px; padding: 0 12px; border-radius: 99px; font-size: 13px; font-weight: 600; background: rgba(255,255,255,.07); border: 1px solid var(--filet2); }
.pad-signature { position: relative; margin-top: 4px; height: 96px; border-radius: 8px; border: 1px dashed rgba(29,28,26,.3); background: rgba(255,255,255,.35); }
.pad-signature canvas { position: absolute; inset: 0; width: 100%; height: 100%; touch-action: none; cursor: crosshair; }
.invite-signature { position: absolute; left: 12px; bottom: 10px; font: italic 13px Georgia, serif; color: rgba(29,28,26,.35); pointer-events: none; }
.recommencer { position: absolute; right: 8px; top: 6px; font-size: 12px; font-weight: 600; color: #6B675F; padding: 4px 8px; }
.trace { display: block; }

/* Assurances */
.estompee { opacity: .6; }
.lien-discret { font-size: 12px; font-weight: 500; color: var(--texte2); padding: 2px 0; }
.ligne-assure { display: flex; align-items: center; gap: 12px; width: 100%; padding: 12px 0; border-top: 1px solid var(--filet); text-align: left; }
.ligne-assure .nom { font-size: 14px; font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.sinistre { display: flex; flex-direction: column; gap: 4px; padding: 10px 0; }
.sinistre + .sinistre { border-top: 1px solid var(--filet2); }
.option-assurance { display: flex; align-items: flex-start; gap: 12px; width: 100%; padding: 14px; border-radius: 14px; background: var(--puce); text-align: left; }
.option-assurance.choisie { background: var(--puce2); }
.radio { width: 20px; height: 20px; border-radius: 50%; border: 1.6px solid var(--texte3); flex: none; margin-top: 1px; display: grid; place-items: center; }
.radio.on { border-color: var(--accent); }
.radio.on::after { content: ""; width: 10px; height: 10px; border-radius: 50%; background: var(--accent); }

/* Impôts */
.sous-titre { font-size: 13px; font-weight: 600; color: var(--texte2); }
.champ-bouton { text-align: left; display: flex; align-items: center; }
.grille-don { display: grid; grid-template-columns: repeat(4, 1fr); gap: 8px; }
.grille-don .petit { padding: 0 6px; }
`;
