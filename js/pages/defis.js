// ══════════════════════════════════════════════════════════════════════
//  Les défis (1.19.5, D381) : EcranDefis.swift.
//
//  Tout vient du tableau « defis » du moteur (TableauDefis.swift), le
//  même que l'iPhone, en trois segments pour tenir en deux écrans : les
//  Succès (par catégorie, repliés ; une famille montre son prochain
//  succès), les Coffres (à ouvrir, puis les derniers ouverts) et les
//  Duels. D403 (1.19.21) : la semaine vit dans Objectifs (un seul tableau
//  de buts) ; `blocSemaine` la dessine là-bas, chaque défi s'y épingle.
//  Un duel passe par la famille « liens » (OperationLiens.duel) ; un
//  coffre, par la commande « coffre.ouvrir ».
// ══════════════════════════════════════════════════════════════════════
import { montant as montantBrut, esc } from "../format.js?v=38a94b47";
import { entetePousse, carte, segment, bouton, teintes, lienJoueur } from "../ui.js?v=38a94b47";
import { apercu } from "../cosmetiques.js?v=38a94b47";
import { jouerEffet, prechargerEffets, vibrer } from "../sons.js?v=38a94b47"; // D479 : l'ouverture des coffres
import { noter } from "../mesures.js?v=38a94b47"; // 1.19.57 : le temps entre les paliers d'une ouverture
import { appeler } from "../serveur.js?v=38a94b47"; // GRD-85 : les événements de la console
import * as L from "../enligne.js?v=38a94b47"; // GRD-89 : mes amis et l'envoi d'un Cadeau
import { REICON } from "../icones-reicon.js?v=38a94b47"; // GRD-85 : les icônes des bonus (Reicon d'abord)

const montant = (c) => montantBrut(c).replace("-", "−");
let onglet = "succes";
let classementComplet = false;
/** 1.19.57 (Arthur, le spoiler) : les coffres en cours d'ouverture. Le gain est acquis, mais « Derniers ouverts » ne les montre
 *  qu'après la révélation (ou quand la feuille se ferme), jamais pendant. EcranDefis.swift fait pareil. */
const enOuverture = new Set();
let evenementsLus = false;

const rarete = (p) => `<span class="cz-rarete" data-r="${p.rarete}">${esc(p.rareteNom)}</span>`;
const pc = (x) => `${Math.round(x * 100)} %`;
const I = (d) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
const DRAPEAU = I('<path d="M5 21V4M5 4h11l-2 4 2 4H5"/>');
const COFFRE = I('<rect x="3.5" y="8" width="17" height="11.5" rx="2"/><path d="M3.5 12.5h17M10 12.5v2.5h4v-2.5M6 8l1.5-3.5h9L18 8"/>');

/** La tuile de l'accueil (TuileDefis). */
export function tuileDefis(t) {
  if (!t) return "";
  const l = [];
  if (t.coffresFermes.length) l.push(`${t.coffresFermes.length} coffre${t.coffresFermes.length > 1 ? "s" : ""} à ouvrir`);
  if (!l.length) l.push(`${t.succesObtenus} succès sur ${t.succesTotal}`);
  const detail = l.join(" · ");
  return `<button class="tuile tuile-defis" data-action="ouvrir" data-page="defis" aria-label="${esc(`Succès et coffres : ${detail}`)}">
    <span class="pastille df-pastille" style="--c:${teintes.equipe}">${DRAPEAU}</span>
    <span class="df-tuile-corps"><span class="df-tuile-l">Succès et coffres</span><span class="df-tuile-d">${esc(detail)}</span></span>
    ${t.coffresFermes.length ? `<span class="df-compte">${t.coffresFermes.length}</span>` : ""}
    <span class="chevron" aria-hidden="true">›</span></button>`;
}

// MARK: La semaine

function carteDefi(d, epingler) {
  return carte(`<div class="df-defi ${d.fait ? "fait" : ""}">
    <div class="df-rangee"><span class="df-genre">${esc(d.genreNom)}</span><span class="df-difficulte" data-d="${d.difficulte}">${esc(d.difficulteNom)}</span></div>
    <div class="df-rangee"><span class="df-nom">${esc(d.nom)}</span>${d.fait ? '<span class="df-coche" aria-label="Réussi">✓</span>' : ""}</div>
    <div class="df-detail">${esc(d.detail)}</div>
    <progress class="df-barre" max="100" value="${Math.round(d.progression * 100)}"></progress>
    <div class="df-rangee"><span class="df-avancement chiffres">${esc(d.avancement)}</span>
      <span class="df-recompense">+${montant(d.recompense.argent)} · ${d.recompense.prestige} prestige · ${esc(d.recompense.coffre)}</span></div>
    ${!d.fait && epingler ? `<div class="df-epingler">${epingler({ sorte: "defi", cible: d.id })}</div>` : ""}
  </div>`, { pad: true });
}

function lesTrois(s) {
  return carte(`<div class="df-trois">
    ${s.piece ? `<span class="df-trois-piece">${apercu(s.piece, { ferme: !s.complete })}</span>` : ""}
    <span class="df-trois-corps"><b>${s.complete ? "Semaine parfaite" : "Les trois défis"}</b>
      ${s.piece ? `<span class="df-trois-p">${esc(s.piece.nom)} ${rarete(s.piece)}</span>` : ""}
      <span class="aide">+${pc(s.bonusFocus)} sur ton focus la semaine prochaine, +${s.prestigeComplet} prestige</span></span>
  </div>`, { pad: true });
}

function classement(s) {
  const lignes = classementComplet ? s.classement : s.classement.slice(0, 5);
  return `<div><div class="section">Classement du monde</div>${carte(`<ol class="df-classement">${lignes.map((l) => `<li class="${l.moi ? "moi" : ""}">
      <span class="df-rang ${l.rang === 1 ? "or" : ""}">${l.rang}</span><span class="df-pseudo">${l.moi ? esc(l.pseudo) : lienJoueur(l.id, esc(l.pseudo), { pseudo: l.pseudo })}</span><span class="df-l-detail">${esc(l.detail)}</span></li>`).join("")}</ol>
    ${s.classement.length > 5 ? `<button class="lien df-plus" data-action="plus">${classementComplet ? "Voir moins" : "Voir plus"}</button>` : ""}`, { pad: true })}</div>`;
}

function duels(t) {
  const o = t.optionsDuel;
  const cartes = t.duels.map((c) => carte(`<div class="df-duel">
    <div class="df-rangee"><span class="df-nom">${esc(c.titre)}</span><span class="df-statut ${c.aRepondre ? "a-repondre" : ""}">${esc(c.statutNom)}</span></div>
    ${c.detail ? `<div class="df-detail">${esc(c.detail)}</div>` : ""}
    ${c.lignes.length ? `<dl class="df-lignes">${c.lignes.map((l) => `<div><dt>${esc(l.libelle)}</dt><dd class="${l.ton === "bon" ? "gain" : l.ton === "mauvais" ? "perte" : ""}">${esc(l.valeur)}</dd></div>`).join("")}</dl>` : ""}
    ${c.gestes.filter((g) => !g.saisie).map((g) => `<button class="df-geste" data-action="geste" data-id="${esc(g.id)}" ${g.raison ? `disabled title="${esc(g.raison)}"` : ""}>${esc(g.libelle)}</button>`).join("")}
  </div>`, { pad: true })).join("");
  const lancer = o ? `${bouton("Lancer un duel", "duel", { desactive: !!o.raison || !o.adversaires.length })}
    ${o.raison ? `<p class="aide">${esc(o.raison)}</p>` : !o.adversaires.length ? '<p class="aide">Personne d\'autre dans ton monde pour l\'instant.</p>' : ""}` : "";
  return `<div class="pile df-duels"><div class="section">Duels</div>${cartes}${lancer}</div>`;
}

/** D403 : la semaine, dessinée dans Objectifs ; `epingler(but)` rend le bouton « Épingler » d'un défi. */
export function blocSemaine(s, epingler) {
  return s ? `<div class="df-tete"><div class="df-rangee"><span class="df-titre">${esc(s.titre)}</span><span class="aide chiffres">${esc(s.reste)}</span></div>
      <p class="aide">Les mêmes pour tous les joueurs de ton monde. Un nouveau tirage chaque lundi.</p>
      ${s.bonusActif ? `<p class="df-bonus">+${pc(s.bonusActif)} sur ton focus cette semaine</p>` : ""}</div>
    ${s.defis.map((d) => carteDefi(d, epingler)).join("")}${lesTrois(s)}${s.classement.length ? classement(s) : ""}`
    : '<div class="vide">Les défis de la semaine se jouent pendant une saison.</div>';
}

/** « Voir plus » du classement de la semaine. */
export function basculerClassement() { classementComplet = !classementComplet; }

/** D403 : l'onglet Duels, avec le chemin vers la semaine (dans Objectifs). */
function ongletDuels(t) {
  const s = t.semaine;
  const lien = `<button class="tuile tuile-defis" data-action="ouvrir" data-page="objectifs">
    <span class="pastille df-pastille" style="--c:${teintes.equipe}">${DRAPEAU}</span>
    <span class="df-tuile-corps"><span class="df-tuile-l">Les défis de la semaine</span>
      <span class="df-tuile-d">${esc(s ? `${s.faits} / ${s.defis.length} · dans Objectifs` : "Dans Objectifs, avec tes buts")}</span></span>
    <span class="chevron" aria-hidden="true">›</span></button>`;
  return lien + (t.optionsDuel || t.duels.length ? duels(t) : '<p class="aide df-centre">Les duels se lancent entre joueurs d\'un monde en ligne.</p>');
}

// MARK: Les succès

function ligneSucces(s) {
  const c = esc(s.couleurs[0] ?? "#C9CDD3");
  return `<li class="df-succes ${s.obtenu ? "obtenu" : ""}" style="--c1:${c}"><i class="df-point"></i>
    <span class="df-s-corps"><b>${esc(s.nom)}</b><small>${esc(s.detail)}</small></span>
    ${s.piece ? rarete(s.piece) : ""}<span class="df-palier">${esc(s.palierNom)}</span></li>`;
}

function famille(f) {
  const p = f.prochain;
  return `<details class="df-famille"><summary><span class="df-rangee"><b>${esc(f.nom)}</b><span class="aide chiffres">${f.obtenus} / ${f.total}</span></span>
      ${p ? `<progress class="df-barre" max="100" value="${Math.round(p.progression * 100)}" style="--c1:${esc(p.couleurs[0] ?? "#C9CDD3")}"></progress><small class="df-prochain">${esc(p.nom)} · ${esc(p.avancement)}</small>` : ""}</summary>
    <ul class="df-liste">${f.succes.map(ligneSucces).join("")}</ul></details>`;
}

function succes(t) {
  return `${carte(`<div class="df-rangee df-prestige"><span><b class="chiffres">${t.prestige}</b><span class="aide">points de prestige</span></span>
      <span class="df-droite"><b class="chiffres">${t.succesObtenus} / ${t.succesTotal}</b><span class="aide">succès à vie</span></span></div>`, { pad: true })}
    ${t.categories.map((c) => carte(`<details class="df-categorie"><summary class="df-rangee"><b>${esc(c.nom)}</b><span class="aide chiffres">${c.obtenus} / ${c.total}</span></summary>
      <div class="pile df-familles">${c.familles.map(famille).join("")}</div></details>`, { pad: true })).join("")}`;
}

// MARK: GRD-85 : les bonus (maquettes Bo4-1 et Bo5-1)

/** L'icône d'un bonus (son symbole iOS) : Reicon d'abord, sinon un tracé du jeu. */
function iconeBonus(sym) {
  const r = (n) => `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${REICON[n].map((d) => `<path d="${d}"/>`).join("")}</svg>`;
  if (/fork|carrot|cup|frying|flame|takeoutbag/.test(sym ?? "")) return r("repas");
  if (/arrow\.counterclockwise/.test(sym ?? "")) return r("combines");
  if (/scale\.3d|eye\.slash|checkmark\.seal/.test(sym ?? "")) return r("combines");
  if (/briefcase/.test(sym ?? "")) return r("actifs");
  if (/forward|checkmark\.circle/.test(sym ?? "")) return r("objectif");
  if (/graduationcap/.test(sym ?? "")) return r("objectif");
  if (/bicycle|suitcase|carseat|ticket|truck/.test(sym ?? "")) return r("voyager");
  if (/bed\./.test(sym ?? "")) return I('<path d="M3 18v-8M21 18v-5a3 3 0 0 0-3-3h-8v8M3 15h18"/><circle cx="6.5" cy="12" r="1.5"/>');
  if (/cross\.case/.test(sym ?? "")) return I('<rect x="3.5" y="7" width="17" height="13" rx="3"/><path d="M9 7V5h6v2M12 10.5v6M9 13.5h6"/>');
  if (/timer|scope/.test(sym ?? "")) return r("focus");
  if (/hourglass/.test(sym ?? "")) return I('<path d="M6.5 3h11M6.5 21h11M7.5 3c0 5 9 5 9 9s-9 4-9 9M16.5 3c0 5-9 5-9 9s9 4 9 9"/>');
  if (/envelope/.test(sym ?? "")) return r("envoyer");
  if (/suit\.|eyeglasses/.test(sym ?? "")) return r("plaisir");
  if (/chart|dollarsign/.test(sym ?? "")) return r("banque");
  if (/building\.columns|doc\.text|clock/.test(sym ?? "")) return r("banque");
  if (/shield/.test(sym ?? "")) return I('<path d="M12 3 5 6v5.5c0 4.4 3 7.7 7 9.5 4-1.8 7-5.1 7-9.5V6z"/>');
  if (/sun\./.test(sym ?? "")) return I('<circle cx="12" cy="12" r="4"/><path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4"/>');
  if (/watch/.test(sym ?? "")) return I('<circle cx="12" cy="12" r="5.5"/><path d="M9 6.8 9.6 3h4.8l.6 3.8M9 17.2l.6 3.8h4.8l.6-3.8M12 10v2.2l1.4 1"/>');
  if (/magnifyingglass/.test(sym ?? "")) return r("chercher");
  if (/calendar/.test(sym ?? "")) return I('<rect x="3.5" y="5" width="17" height="15" rx="3"/><path d="M8 3v4M16 3v4M3.5 10h17M12 13v5M9.5 15.5h5"/>');
  if (/plus\.circle|sparkles/.test(sym ?? "")) return r("ajouter");
  if (/figure/.test(sym ?? "")) return r("joueurs");
  if (/heart|leaf|hands/.test(sym ?? "")) return I('<path d="M12 20s-7.5-4.6-7.5-10A4.3 4.3 0 0 1 12 7.4 4.3 4.3 0 0 1 19.5 10c0 5.4-7.5 10-7.5 10z"/>');
  if (/hammer|paint|key|person/.test(sym ?? "")) return r("actifs");
  if (/shippingbox/.test(sym ?? "")) return COFFRE;
  if (/crown/.test(sym ?? "")) return I('<path d="M3.5 8.5 8 12l4-6.5 4 6.5 4.5-3.5-1.8 9.5H5.3z"/>');
  if (/airplane|car|map|arrow|gauge|flag/.test(sym ?? "")) return r("voyager");
  return r("plaisir");
}

/** « 1 j 14:22 », « 3 h 05 », « 12 min » ; null : sans date. */
function resteBonus(expire) {
  if (expire == null) return null;
  const s = Math.max(0, expire - Date.now() / 1000);
  const j = Math.floor(s / 86400), h = Math.floor((s % 86400) / 3600), m = Math.floor((s % 3600) / 60);
  return j > 0 ? `${j} j ${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}` : h > 0 ? `${h} h ${String(m).padStart(2, "0")}` : `${m} min`;
}

function bonusPage(b) {
  if (!b) return '<div class="vide">Les bonus se chargent…</div>';
  // Bo4-1 : le plafond de la saison en barres, en tête.
  const plafond = carte(`<div class="bn-plafond"><b>Cette saison, dans ce monde</b>${b.plafonds.map((p) => `<div class="bn-ligne">
      <span style="color:${esc(p.couleur)}">${esc(p.nom)}</span>
      <span class="bn-barres">${Array.from({ length: p.plafond }, (_, i) => `<i style="${i < p.utilises ? `background:${esc(p.couleur)}` : ""}"></i>`).join("")}</span>
      <span class="aide chiffres">${p.utilises}/${p.plafond}</span></div>`).join("")}</div>`, { pad: true });
  if (!b.total) return `${plafond}<div class="vide">Aucun bonus pour l'instant. Ils viennent des événements, de certains défis et de la console.</div>`;
  // Une rangée qui défile par famille, du moins rare au plus fort ; chaque carte avec son compteur.
  const familles = b.familles.map((f) => `<div class="bn-famille"><div class="bn-tete"><b>${esc(f.nom)}</b><span class="aide">${f.cartes.length} bonus</span></div>
    <div class="bn-rangee">${f.cartes.map((c) => `<button class="bn-carte${c.coupe ? " bn-coupe" : ""}" style="--rc:${esc(c.couleur)}" data-action="bonusVoir" data-id="${esc(c.id)}">
      <span class="bn-i">${iconeBonus(c.symbole)}</span><b>${esc(c.nom)}</b>
      <span class="bn-bas"><small>${esc(c.court)}</small><em class="chiffres">${c.coupe ? "Coupé" : `×${c.nombre}`}</em></span></button>`).join("")}</div></div>`).join("");
  return `<p class="aide">Ils te suivent de saison en saison. Le plafond compte par saison et par monde.</p>${plafond}${familles}`;
}

/** Bo5-1 : le bon à détacher, son compte à rebours en pied. */
function bonBonus(c) {
  const reste = resteBonus(c.expire);
  return `<div class="bn-bon" style="--rc:${esc(c.couleur)}">
    <div class="bn-bon-haut"><span class="bn-bon-r">BON · ${esc(c.rareteNom.toUpperCase())}</span><span class="bn-i">${iconeBonus(c.symbole)}</span></div>
    <div class="bn-bon-nom">${esc(c.nom)}</div><div class="bn-bon-court">${esc(c.court)}</div>
    <p class="bn-bon-detail">${esc(c.detail)}</p>
    <div class="bn-bon-pied">${reste ? `<span>EXPIRE DANS</span><b class="chiffres">${esc(reste)}</b>` : `<span>${esc(c.source.toUpperCase())}</span><span>SANS LIMITE</span>`}</div>
  </div>${c.refus ? `<p class="bn-refus">${esc(c.refus)}</p>` : ""}${c.nombre > 1 ? `<p class="aide">Tu en as ${c.nombre}.</p>` : ""}`;
}

// MARK: GRD-85 : les événements (Ev3-1)

const joursTexte = (e) => (e.joursRestants > 0 ? `Plus que ${e.joursRestants} jour${e.joursRestants > 1 ? "s" : ""}` : "C'est le jour");
function bandeauEvenement(e) {
  return `<button class="ev-bandeau carte" data-action="evenementVoir" data-id="${esc(e.id)}"><span class="ev-i">${e.modele === "avent" ? "❄" : "★"}</span>
    <span class="df-s-corps"><b>${esc(e.nom)}</b><small>${esc(joursTexte(e))}</small></span>${e.aOuvrir ? '<span class="ev-ouvrir">Ouvrir</span>' : ""}</button>`;
}
function caseEvenement(c) {
  if (c.etat === "ouverte") return `<div class="ev-case ouverte" style="--rc:${esc(c.couleur ?? "#E3C46B")}"><small>${c.jour}</small><span>${esc(c.nom ?? "")}</span></div>`;
  return `<div class="ev-case ${esc(c.etat)}">${c.jour}</div>`;
}
// GRD-90 : les Millésimes (Mi3-1) : la frise de l'année, le billet du mois (pièce, compte à rebours), les défis en barres.
const resteMi = (s) => { const x = Math.max(0, Math.floor(s)), j = Math.floor(x / 86400), h = Math.floor(x % 86400 / 3600), m = Math.floor(x % 3600 / 60), k = x % 60;
  const p = (n) => String(n).padStart(2, "0"); return (j > 0 ? `${j} j ` : "") + `${p(h)}:${p(m)}:${p(k)}`; };
function carteMillesimes(t) {
  if (!t || (!t.enCours.length && !t.mois.length)) return "";
  const frise = `<div class="mi-an">${t.mois.map((m) => `<i class="${esc(m.etat)}" title="${esc(m.nom)}">${esc(m.court)}</i>`).join("")}</div>`;
  const billets = t.enCours.map((e) => `<div class="mi-billet"><div class="mi-billet-g"><span class="mi-tag">${esc(e.numero)}</span><b class="mi-nom">${esc(e.nom)}</b>
      <small>Ferme dans</small><span class="mi-rebours" data-fin="${e.fin}">${resteMi(e.fin - Date.now() / 1000)}</span></div><div class="mi-piece" aria-hidden="true"></div></div>
    <div class="mi-defis">${e.defis.map((x) => `<div class="mi-defi"><div class="mi-defi-l"><span>${esc(x.libelle)}</span><small>${esc(x.texte)}</small></div>
      <div class="mi-barre"><i class="${x.reussi ? "ok" : ""}" style="width:${x.pourcent}%"></i></div></div>`).join("")}</div>
    <div class="mi-rec">${e.recompenses.map((r) => esc(r.nom)).join(" + ")}</div>
    ${e.gagne ? '<div class="mi-gagne">Gagné</div>' : e.peutReclamer ? bouton("Réclamer", "millesimeReclamer", { donnees: { id: e.id } })
      : `<p class="aide">${e.reussis} défi${e.reussis > 1 ? "s" : ""} sur ${e.defis.length}, il en faut ${e.requis}. Raté, il ne reviendra jamais.</p>`}`).join("");
  const vitrine = (t.trophees ?? []).length ? `<div class="mi-vitrine">${t.trophees.map((x) => `<div class="mi-trophee ${esc(x.type)}"><i aria-hidden="true"></i><span>${esc(x.nom)}</span></div>`).join("")}</div>` : "";
  return `<div class="carte mi-carte"><div class="mi-tete"><b>Millésimes ${t.annee}</b><small>${t.gagnes} sur ${t.mois.length}</small></div>${frise}${vitrine}${billets}</div>`;
}
if (!globalThis.__miRebours) {
  globalThis.__miRebours = setInterval(() => document.querySelectorAll(".mi-rebours[data-fin]").forEach((el) => { el.textContent = resteMi(+el.dataset.fin - Date.now() / 1000); }), 1000);
}

function pageEvenement(e) {
  const neige = e.modele === "avent" ? Array.from({ length: 30 }, (_, k) => `<i style="--x:${(k * 37) % 100}%;--d:${3 + (k % 5)}s;--r:-${k * 0.3}s"></i>`).join("") : "";
  return `<div class="ev-tete">${neige}<b>${esc(e.joursRestants > 0 ? joursTexte(e) : e.nom)}</b><small>${esc(e.joursRestants > 0 ? `avant le ${e.jourPhare}` : "C'est le jour")}</small></div>
    <div class="ev-grille">${e.cases.map(caseEvenement).join("")}</div>
    ${e.aOuvrir ? `<p class="aide">${esc(e.condition ?? "")}</p>${bouton(`Ouvrir la case du ${e.jour}`, "evenementOuvrir", { donnees: { id: e.id } })}` : ""}`;
}

// MARK: Les coffres

const couleurCoffre = (r) => (r >= 3 ? "df-c-epique" : r === 2 ? "df-c-rare" : "df-c-commun");

function coffres(t) {
  const fermes = t.coffresFermes.length ? t.coffresFermes.map((c) => carte(`<div class="df-coffre"><span class="df-coffre-i ${couleurCoffre(c.rarete)}">${COFFRE}</span>
      <span class="df-s-corps"><b>${esc(c.nom)}</b><small>${esc(c.source)}</small></span>
      <button class="df-ouvrir ${couleurCoffre(c.rarete)}" data-action="ouvrirCoffre" data-id="${esc(c.id)}">Ouvrir</button></div>${barreChances(c.chances)}`, { pad: true })).join("")
    : '<div class="vide">Aucun coffre à ouvrir pour l\'instant.</div>';
  const liste = t.coffresOuverts.filter((c) => !enOuverture.has(c.id)); // 1.19.57 : rien avant la révélation
  const ouverts = liste.length ? `<div><div class="section">Derniers ouverts</div>${liste.map((c) => carte(`<div class="df-coffre">
      ${c.piece ? `<span class="df-ouvert-p">${apercu(c.piece)}</span>` : ""}
      <span class="df-s-corps"><b>${esc((c.pieces?.length ?? 0) > 1 ? [...c.pieces].sort((a, b) => b.rarete - a.rarete).map((p) => p.nom).join(", ") : c.piece?.nom ?? `${c.prestige ?? 0} points de prestige`)}</b><small>${esc(c.nom + ((c.prestige ?? 0) > 0 && c.piece ? ` · +${c.prestige} de prestige` : ""))}</small></span>
      ${c.piece ? rarete(c.piece) : ""}</div>`, { pad: true })).join("")}</div>` : "";
  return `<p class="aide">Jamais à vendre : de longues séries de focus, les défis de la semaine et tes cartes de fortune en donnent. Chacun cache trois pièces que tu n'as pas, dont une Rare au moins.</p>
    ${fermes}${ouverts}`;
}

/** GRD-84 (Co1-1) : la barre des chances d'un coffre, chaque cran sa part, la légende en pastilles à contour. */
const NOMS_CRANS = ["Commun", "Rare", "Épique", "Légendaire", "Mythique"];
const pct = (x) => (Number.isInteger(x) ? String(x) : String(x).replace(".", ","));
function barreChances(ch) {
  if (!ch || ch.length !== 5) return "";
  return `<div class="df-chances" role="img" aria-label="Chances : ${esc(ch.map((x, k) => `${NOMS_CRANS[k]} ${pct(x)} %`).join(", "))}">
    <div class="df-chances-barre">${ch.map((x, k) => `<i style="flex:${x};background:${COULEURS[k + 1]}"></i>`).join("")}</div>
    <div class="df-chances-l">${ch.map((x, k) => `<span style="--c:${COULEURS[k + 1]}">${NOMS_CRANS[k]} ${pct(x)} %</span>`).join("")}</div>
    <small class="aide">Trois pièces, dont une Rare au moins ; jamais une que tu as.</small></div>`;
}

function revelation(c) {
  if (!c) return "";
  if ((c.pieces?.length ?? 0) > 1) {
    // GRD-84 : les trois pièces, la plus rare au milieu.
    const l = [...c.pieces].sort((a, b) => b.rarete - a.rarete);
    const ordre = l.length === 3 ? [l[1], l[0], l[2]] : l;
    return `<div class="pile df-revele">
      <span class="df-revele-t">${esc(c.nom.toUpperCase())}</span>
      <div class="df-revele-trois">${ordre.map((p, k) => `<div class="df-revele-une${p === l[0] ? " haute" : ""}" style="animation-delay:${k * 0.15}s">${apercu(p, { grand: p === l[0] })}<b>${esc(p.nom)}</b><span class="cz-rarete" data-r="${p.rarete}">${esc(p.rareteNom)}</span></div>`).join("")}</div>
      ${(c.prestige ?? 0) > 0 ? `<p class="aide">+${c.prestige} points de prestige pour ce que tu avais déjà.</p>` : ""}
      ${c.bonus ? `<p class="df-revele-bonus">Et un bonus : ${esc(c.bonus)}. Il t'attend dans l'onglet Bonus.</p>` : ""}
      <p class="aide">À équiper dans Personnaliser.</p>
    </div>`;
  }
  return `<div class="pile df-revele">
    <span class="df-revele-t">${esc(c.nom.toUpperCase())}</span>
    ${c.piece ? `<span class="df-revele-p">${apercu(c.piece, { grand: true })}</span><b class="df-revele-n">${esc(c.piece.nom)}</b>
      <span class="cz-rarete" data-r="${c.piece.rarete}">${esc(c.piece.rareteNom)} · ${esc(c.piece.sorteNom)}</span><p class="aide">À équiper dans Personnaliser.</p>`
      : `<b class="df-revele-prestige chiffres">+${c.prestige ?? 0}</b><p class="aide">points de prestige : tu as déjà tout ce que ce coffre pouvait donner.</p>`}
  </div>`;
}

// MARK: L'ouverture d'un coffre (D479, OuvertureCoffreVue.swift)
//
// Le scénario vient du moteur (OuvertureCoffre, `c.ouverture` et `c.ouvertureCourte`) : le coffre tremble,
// s'illumine de la couleur du palier, monte palier par palier (une fausse alerte parfois : tout retombe, puis
// repart), puis éclate et montre la pièce. Les sons suivent (jouerEffet), la vibration aussi quand le navigateur
// sait vibrer. La première ouverture se regarde jusqu'au bout ; ensuite, un toucher passe. « Réduire les
// animations » : la version courte. docs/recherches/coffres-animation.md.

const CLE_VUE = "coffres.ouvertureVue";
const ouvertureVue = () => { try { return localStorage.getItem(CLE_VUE) === "1"; } catch { return false; } };
const noterVue = () => { try { localStorage.setItem(CLE_VUE, "1"); } catch {} };
const mouvementReduit = () => { try { return matchMedia("(prefers-reduced-motion: reduce)").matches; } catch { return false; } };
/** Les couleurs des raretés (cz-rarete) ; 0 : l'or du prestige. */
const COULEURS = ["#E3C46B", "#A9AEB6", "#4F8CF0", "#9B6BEA", "#F2A93B", "#D7334A", "#2FD6B0"]; // GRD-83 : 0 l'or du prestige, 1 à 5 l'échelle, 6 l'éphémère
const couleurR = (r) => COULEURS[Math.min(6, Math.max(0, r ?? 1))];
/** Plus aigu à chaque palier (Sons.jouerEffet). */
const VITESSE = [1, 1, 1, 1.12, 1.26, 1.41, 1.33];
const COFFRE_GRAND = `<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M5.5 8h13l-1.6-3.6a1 1 0 0 0-.9-.6H8a1 1 0 0 0-.9.6Z"/><rect x="3.5" y="8.6" width="17" height="11" rx="2"/><path d="M3.5 12.6h17" stroke="rgba(0,0,0,.35)" stroke-width="1.1"/><rect x="10" y="11.6" width="4" height="3.2" rx=".6" fill="rgba(0,0,0,.35)"/></svg>`;

function scenarioDe(c) {
  const r = c.piece?.rarete ?? 0;
  const s = mouvementReduit() ? c.ouvertureCourte : c.ouverture;
  return s ?? { rarete: r, dureeMs: 650, fausseAlerte: false, etapes: [{ genre: "monte", rarete: r, debutMs: 0, dureeMs: 350, intensite: 0 }, { genre: "eclat", rarete: r, debutMs: 350, dureeMs: 300, intensite: 0.5 }] };
}

function sceneOuverture(c) {
  return `<div class="df-ouverture" data-action="passerOuverture" role="${ouvertureVue() ? "button" : "img"}" aria-label="${esc(`${c.nom}, ouverture en cours`)}">
    <span class="df-revele-t">${esc(c.nom.toUpperCase())}</span>
    <span class="df-ouv-scene"><span class="df-ouv-halo"></span><span class="df-ouv-anneau"></span><span class="df-ouv-coffre">${COFFRE_GRAND}</span><span class="df-ouv-eclair"></span></span>
    <span class="aide df-ouv-passer">${ouvertureVue() ? "Touche pour passer" : "&nbsp;"}</span>
  </div>`;
}

/** Ce que montre l'instant `ms` (le même calcul que OuvertureCoffreVue.Rendu). */
function rendu(s, ms, calme) {
  const etapes = s.etapes;
  const i = Math.max(0, etapes.findLastIndex((e) => e.debutMs <= ms));
  const e = etapes[i];
  const avant = i > 0 ? etapes[i - 1] : e;
  const p = Math.min(1, Math.max(0, (ms - e.debutMs) / Math.max(1, e.dureeMs)));
  const fige = e.genre === "pause"; // D484 : l'instant figé avant l'éclat
  const fondu = e.genre === "retombe" ? Math.min(1, p * 1.5) : fige ? 1 : Math.min(1, p * 4);
  let lumiere;
  if (e.genre === "attente") lumiere = 0.2 + 0.25 * e.intensite + 0.06 * Math.sin(ms / 180);
  else if (e.genre === "monte" || e.genre === "relance") lumiere = Math.min(1, 0.35 + 0.5 * e.intensite + 0.5 * Math.max(0, 1 - p * 5) + 0.05 * Math.sin(ms / 140));
  else if (e.genre === "retombe") lumiere = 0.5 * (1 - p) + 0.08;
  else if (fige) lumiere = Math.min(1, 0.35 + 0.5 * avant.intensite);
  else lumiere = Math.min(1, 0.7 + 0.6 * p);
  let amplitude = e.genre === "retombe" ? 4 * e.intensite * (1 - p) : 2 + 9 * e.intensite;
  if (e.genre === "eclat") amplitude = 6 * (1 - p);
  if (calme || fige) amplitude = 0;
  const f = 0.045 + 0.05 * e.intensite;
  return {
    e, p, lumiere, c0: couleurR(avant.rarete), c1: couleurR(e.rarete), fondu,
    dx: amplitude * Math.sin(ms * f), dy: amplitude * 0.35 * Math.sin(ms * f * 1.7 + 1), rot: calme ? 0 : amplitude * 0.45 * Math.sin(ms * f * 0.8 + 2),
    echelle: e.genre === "eclat" && !calme ? 1 + 0.3 * p : 1 + (calme ? 0 : 0.04 * (fige ? avant.intensite : e.intensite)),
  };
}

/**
 * D484 : les vibrations du moteur ({ debutMs, dureeMs (0 : un coup), intensite }) en motif de navigator.vibrate : [vibre, pause,
 * vibre…] en ms. Un coup dure de 8 à 30 ms selon l'intensité ; deux moments qui se chevauchent se fondent.
 */
export function motifVibration(s) {
  const v = [...(s?.vibrations ?? [])].sort((a, b) => a.debutMs - b.debutMs);
  if (!v.length) return 0;
  const motif = []; // indices pairs : vibre ; impairs : attend
  let curseur = 0;
  for (const x of v) {
    const duree = x.dureeMs > 0 ? x.dureeMs : Math.round(8 + 22 * x.intensite);
    const debut = Math.max(curseur, x.debutMs);
    const fin = Math.max(debut, x.debutMs + duree);
    if (fin <= debut) continue; // tout entier dans le précédent
    if (!motif.length) { if (debut > 0) motif.push(0, debut); motif.push(fin - debut); }
    else if (debut === curseur) motif[motif.length - 1] += fin - debut; // collé au précédent : une seule vibration
    else motif.push(debut - curseur, fin - debut);
    curseur = fin;
  }
  return motif;
}

/** Joue l'ouverture dans la feuille, puis montre la pièce. Rend une fonction « passer ». */
function jouerOuverture(c, fin, libere = () => {}) {
  const s = scenarioDe(c);
  const calme = mouvementReduit();
  const t0 = performance.now();
  let fini = false;
  const minuteries = [];
  const plus = (ms, f) => minuteries.push(setTimeout(() => { if (!fini) f(); }, Math.max(0, ms)));
  prechargerEffets();
  for (const e of s.etapes) {
    if (e.genre === "attente" || e.genre === "monte" || e.genre === "relance") {
      if (calme) continue;
      if (e.genre !== "attente") plus(e.debutMs, () => jouerEffet("coffre-monte", 0.5 + 0.3 * e.intensite, VITESSE[e.rarete] ?? 1));
      for (let k = e.debutMs + (e.genre === "attente" ? 0 : 210); k < e.debutMs + e.dureeMs - 120; k += 420) {
        plus(k, () => jouerEffet("coffre-coup", 0.25 + 0.45 * e.intensite, 0.9 + 0.3 * e.intensite));
      }
    } else if (e.genre === "retombe") plus(e.debutMs, () => jouerEffet("coffre-retombe", 0.5));
    else if (e.genre === "eclat") plus(e.debutMs, () => jouerEffet("coffre-eclat", 0.75));
    // D484 : « pause », l'instant figé : en silence.
  }
  // D484 : la vibration du moteur (OuvertureCoffre.vibrations, la même que l'iPhone), d'un seul motif : les pulsations de plus
  // en plus serrées du légendaire, le continu de la dernière seconde, rien pendant l'instant figé. Sans vibreur : rien.
  vibrer(motifVibration(s));
  const arreter = () => { fini = true; minuteries.forEach(clearTimeout); vibrer(0); };
  const montrer = () => {
    if (fini) return;
    arreter();
    fin();
    libere(); // 1.19.57 : la pièce est montrée : la page peut la lister
  };
  // 1.19.57 : la mesure entre les paliers (mesures.js : « Ascyrn · Coffre · retard de palier » dans l'onglet Performance) :
  // le retard de la première image de chaque palier sur le scénario. Un retard qui grimpe : le fil principal était pris.
  let palier = -1;
  plus(s.dureeMs, () => { noterVue(); montrer(); });
  const image = () => {
    if (fini) return;
    const el = document.querySelector("dialog#feuille[open] .df-ouverture");
    if (!el) { if (performance.now() - t0 > 500) { arreter(); libere(); } else requestAnimationFrame(image); return; } // la feuille fermée : on s'arrête (1.19.57 : et la page liste le coffre)
    const ms = performance.now() - t0;
    const r = rendu(s, ms, calme);
    const i = s.etapes.indexOf(r.e);
    if (i > palier) {
      palier = i;
      const retard = Math.max(0, ms - r.e.debutMs);
      try { performance.measure(`Ascyrn · Coffre · palier ${r.e.genre}`, { start: t0 + r.e.debutMs, duration: retard }); } catch {}
      noter("Coffre · retard de palier", retard, `${r.e.genre}, rareté ${s.rarete}`);
    }
    el.style.setProperty("--c0", r.c0);
    el.style.setProperty("--c1", r.c1);
    el.style.setProperty("--fondu", `${Math.round(r.fondu * 100)}%`);
    el.style.setProperty("--lumiere", r.lumiere.toFixed(3));
    el.dataset.genre = r.e.genre;
    const coffre = el.querySelector(".df-ouv-coffre");
    coffre.style.transform = `translate(${r.dx.toFixed(2)}px, ${r.dy.toFixed(2)}px) rotate(${r.rot.toFixed(2)}deg) scale(${r.echelle.toFixed(3)})`;
    coffre.style.opacity = r.e.genre === "eclat" ? String(1 - Math.max(0, r.p - 0.55) / 0.45) : "1";
    const anneau = el.querySelector(".df-ouv-anneau");
    anneau.style.opacity = r.e.genre === "eclat" ? String(1 - r.p) : "0";
    anneau.style.transform = `scale(${(0.35 + 0.75 * (r.e.genre === "eclat" ? r.p : 0)).toFixed(3)})`;
    el.querySelector(".df-ouv-eclair").style.opacity = r.e.genre === "eclat" && !calme ? String(Math.max(0, 0.85 - Math.abs(r.p - 0.3) * 3)) : "0";
    requestAnimationFrame(image);
  };
  requestAnimationFrame(image);
  return () => { if (ouvertureVue()) montrer(); };
}

function feuilleDuel(ctx, o) {
  const options = (l) => l.map(([v, t]) => `<option value="${esc(String(v))}">${esc(t)}</option>`).join("");
  return ctx.feuille({
    titre: "Un duel",
    contenu: `<div class="pile">
      <label class="champ"><span class="etiquette">Contre</span><select id="df-adv">${options(o.adversaires.map((a) => [a.id, a.pseudo]))}</select></label>
      <label class="champ"><span class="etiquette">Objectif</span><select id="df-obj">${options(o.objectifs.map((x) => [x.id, x.nom]))}</select></label>
      <p class="aide" id="df-obj-d">${esc(o.objectifs[0]?.detail ?? "")}</p>
      <label class="champ"><span class="etiquette">Durée</span><select id="df-jours">${options(o.jours.map((j, i) => [j, o.joursNoms[i]]))}</select></label>
      <label class="champ"><span class="etiquette">Mise</span><select id="df-mise">${options(o.mises.map((m) => [m, m === 0 ? "Sans mise" : montant(m)]))}</select></label>
      <p class="aide">Vous misez la même somme ; le gagnant rafle tout. À égalité, chacun reprend la sienne.</p>
      ${bouton("Lancer le duel", "lancer")}</div>`,
    actions: {
      lancer: () => {
        const v = (id) => document.getElementById(id)?.value ?? "";
        const a = o.adversaires.find((x) => x.id === v("df-adv"));
        if (!a) return null;
        return ctx.decider("liens", { duel: { joueur: a.id, pseudo: a.pseudo, objectif: v("df-obj"), jours: Number(v("df-jours")), mise: Number(v("df-mise")) } },
          { succes: `Duel lancé contre ${a.pseudo}` });
      },
    },
  });
}

export const pages = {
  defis: {
    titre: "Défis",
    css: ["cosmetiques", "defis"],
    async donnees(ctx) {
      // GRD-85 : les événements publiés par la console, relus une fois par visite (le moteur les garde).
      if (!evenementsLus) {
        evenementsLus = true;
        const l = await appeler("evenements_actifs").catch(() => null);
        if (Array.isArray(l)) await ctx.jouer("evenements.recevoir", { liste: l });
      }
      return { t: await ctx.tableau("defis"), b: onglet === "bonus" ? await ctx.tableau("bonus") : null, ev: (await ctx.tableau("calendriers")) ?? [], mi: await ctx.tableau("millesimes").catch(() => null) };
    },
    rendu(d) {
      const t = d.t;
      if (!t) return `${entetePousse("Défis")}<div class="vide">Les défis se chargent…</div>`;
      const corps = onglet === "coffres" ? coffres(t) : onglet === "duels" ? ongletDuels(t) : onglet === "bonus" ? bonusPage(d.b) : succes(t);
      return `${entetePousse("Défis")}
      <div class="pile df-page">
        ${(d.ev ?? []).map(bandeauEvenement).join("")}${carteMillesimes(d.mi)}
        ${segment([["succes", "Succès"], ["coffres", "Coffres"], ["bonus", "Bonus"], ["duels", "Duels"]], onglet, "onglet", { defilant: false })}
        ${corps}
      </div>`;
    },
    actions: {
      onglet: (ctx, b) => { onglet = b.dataset.valeur; return onglet === "bonus" ? ctx.rafraichir() : ctx.redessiner(); },
      // GRD-85 : la page d'un événement ; l'ouverture comme un coffre, non passable (Arthur 11/12).
      async millesimeReclamer(ctx, b) { // GRD-90
        const r = await ctx.jouer("millesime.reclamer", { id: b.dataset.id });
        if (!r) return null;
        ctx.toast("Millésime gagné : ta récompense t'attend.", "gain");
        return ctx.rafraichir();
      },
      evenementVoir: (ctx, b, d) => {
        let e = d.ev?.find((x) => x.id === b.dataset.id);
        if (!e) return null;
        let ouverture = null;
        return ctx.feuille({
          titre: e.nom,
          rendu: () => (ouverture ? `<div class="ev-ouverture${ouverture.fin ? " fin" : ""}"><div class="ev-boite">${e.jour}</div>${ouverture.fin ? `<b>${esc(ouverture.nom)}</b>${bouton("Continuer", "evenementContinuer")}` : ""}</div>` : pageEvenement(e)),
          actions: {
            async evenementOuvrir(ctx2, b2) {
              const r = await ctx.jouer("evenement.ouvrir", { id: b2.dataset.id });
              if (!r) return null;
              const l = (await ctx.tableau("calendriers")) ?? [];
              e = l.find((x) => x.id === b2.dataset.id) ?? e;
              ouverture = { nom: e.cases.find((c) => c.jour === e.jour)?.nom ?? "Ta récompense", fin: false };
              ctx.redessiner();
              setTimeout(() => { ouverture.fin = true; ctx.redessiner(); }, 2300);
              return null;
            },
            evenementContinuer(ctx2) { ouverture = null; ctx.redessiner(); return ctx.rafraichir(); },
          },
        });
      },
      // GRD-85 : le bon d'un bonus, puis « Détacher et utiliser ».
      bonusVoir: async (ctx, b, d) => {
        const c = d.b?.familles.flatMap((f) => f.cartes).find((x) => x.id === b.dataset.id);
        if (!c) return null;
        // GRD-89 : le Cadeau : un ami, puis le bonus Commun à lui offrir.
        const amis = c.demande === "cadeau" ? ((await L.chargerAmis().catch(() => null))?.amis ?? []) : [];
        return ctx.feuille({
          titre: c.nom,
          rendu: () => `${bonBonus(c)}${c.refus ? "" : c.demande === "cadeau"
            ? (amis.length ? `<label class="aide" for="bn-ami">À quel ami ?</label><select id="bn-ami" class="champ">${amis.map((a) => `<option value="${esc(a.id)}">${esc(a.pseudo)}</option>`).join("")}</select>
              <label class="aide" for="bn-ville">Quel bonus lui offrir ?</label><select id="bn-ville" class="champ">${(c.choix ?? []).map((v) => `<option value="${esc(v.id)}">${esc(v.nom)} · ${esc(v.pays)}</option>`).join("")}</select>
              ${bouton("Offrir", "bonusOffrir", { donnees: { uid: c.uid } })}` : `<p class="aide">Ajoute d'abord un ami : le Cadeau ne part qu'à un ami.</p>`)
            : c.demande === "ville" || c.demande === "bonus"
            ? `<label class="aide" for="bn-ville">${c.demande === "bonus" ? "Que devient-il ?" : "Où veux-tu aller ?"}</label><select id="bn-ville" class="champ">${(c.choix ?? d.b?.villes ?? []).map((v) => `<option value="${esc(v.id)}">${esc(v.nom)}${c.demande === "bonus" ? ` · ${esc(v.pays)}` : ""}</option>`).join("")}</select>${bouton(c.demande === "bonus" ? "Le transformer" : "Se téléporter", "bonusUtiliser", { donnees: { uid: c.uid } })}`
            : c.demande === "profil" ? `<p class="aide">Elle s'utilise depuis le profil du joueur à observer.</p>` // GRD-88
            : bouton("Détacher et utiliser", "bonusUtiliser", { donnees: { uid: c.uid } })}`,
          actions: {
            async bonusOffrir(ctx2, b2) { // GRD-89 : vérifié, envoyé au serveur, puis compté
              const ami = document.getElementById("bn-ami")?.value, bonus = document.getElementById("bn-ville")?.value;
              if (!ami || !bonus) return null;
              if (!(await ctx.jouer("bonus.preparerCadeau", { uid: b2.dataset.uid, bonus }))) return null;
              try { await L.offrirBonus(ami, bonus); } catch (e) { return ctx.toast(e?.message ?? "Le cadeau n'est pas parti.", "refus"); }
              const r = await ctx.jouer("bonus.utiliser", { uid: b2.dataset.uid, cible: bonus });
              ctx.fermerFeuille();
              ctx.toast(r?.resultat ?? "Cadeau envoyé.", "gain");
              return ctx.rafraichir();
            },
            async bonusUtiliser(ctx2, b2) {
              const cible = document.getElementById("bn-ville")?.value;
              const r = await ctx.jouer("bonus.utiliser", { uid: b2.dataset.uid, ...(cible ? { cible } : {}) });
              if (!r) return null;
              ctx.fermerFeuille();
              ctx.toast(r.resultat ?? "Bonus utilisé.", "gain");
              return ctx.rafraichir();
            },
          },
        });
      },
      plus: (ctx) => { classementComplet = !classementComplet; ctx.redessiner(); },
      duel: (ctx, b, d) => (d.t?.optionsDuel ? feuilleDuel(ctx, d.t.optionsDuel) : null),
      geste: (ctx, b, d) => {
        const g = d.t?.duels.flatMap((c) => c.gestes).find((x) => x.id === b.dataset.id);
        return g && !g.raison ? ctx.decider("liens", g.operation, { succes: g.libelle }) : null;
      },
      async ouvrirCoffre(ctx, b) {
        const r = await ctx.jouer("coffre.ouvrir", { id: b.dataset.id });
        if (!r) return;
        const t = await ctx.tableau("defis");
        const c = t?.coffresOuverts.find((x) => x.id === b.dataset.id);
        if (c) enOuverture.add(c.id); // 1.19.57 : avant le rafraîchissement, sinon la page montre la pièce sous la feuille
        await ctx.rafraichir();
        if (!c) return;
        const libere = () => { if (enOuverture.delete(c.id)) ctx.redessiner(); };
        // D479 : l'ouverture d'abord (le suspense), la pièce ensuite, dans la même feuille.
        let vu = false;
        let passer = () => {};
        ctx.feuille({
          titre: c.nom,
          rendu: () => (vu ? revelation(c) : sceneOuverture(c)),
          actions: { passerOuverture: () => { passer(); return null; } },
        });
        passer = jouerOuverture(c, () => {
          vu = true;
          const el = document.querySelector("dialog#feuille[open] .df-ouverture");
          if (el) el.outerHTML = revelation(c);
        }, libere);
      },
    },
  },
};
