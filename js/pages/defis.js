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
import { montant as montantBrut, esc } from "../format.js?v=2c32ab4c";
import { entetePousse, carte, segment, bouton, teintes, lienJoueur } from "../ui.js?v=2c32ab4c";
import { apercu } from "../cosmetiques.js?v=2c32ab4c";
import { jouerEffet, prechargerEffets, vibrer } from "../sons.js?v=2c32ab4c"; // D479 : l'ouverture des coffres
import { noter } from "../mesures.js?v=2c32ab4c"; // 1.19.57 : le temps entre les paliers d'une ouverture

const montant = (c) => montantBrut(c).replace("-", "−");
let onglet = "succes";
let classementComplet = false;
/** 1.19.57 (Arthur, le spoiler) : les coffres en cours d'ouverture. Le gain est acquis, mais « Derniers ouverts » ne les montre
 *  qu'après la révélation (ou quand la feuille se ferme), jamais pendant. EcranDefis.swift fait pareil. */
const enOuverture = new Set();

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

// MARK: Les coffres

const couleurCoffre = (r) => (r >= 3 ? "df-c-epique" : r === 2 ? "df-c-rare" : "df-c-commun");

function coffres(t) {
  const fermes = t.coffresFermes.length ? t.coffresFermes.map((c) => carte(`<div class="df-coffre"><span class="df-coffre-i ${couleurCoffre(c.rarete)}">${COFFRE}</span>
      <span class="df-s-corps"><b>${esc(c.nom)}</b><small>${esc(c.source)}</small></span>
      <button class="df-ouvrir ${couleurCoffre(c.rarete)}" data-action="ouvrirCoffre" data-id="${esc(c.id)}">Ouvrir</button></div>`, { pad: true })).join("")
    : '<div class="vide">Aucun coffre à ouvrir pour l\'instant.</div>';
  const liste = t.coffresOuverts.filter((c) => !enOuverture.has(c.id)); // 1.19.57 : rien avant la révélation
  const ouverts = liste.length ? `<div><div class="section">Derniers ouverts</div>${liste.map((c) => carte(`<div class="df-coffre">
      ${c.piece ? `<span class="df-ouvert-p">${apercu(c.piece)}</span>` : ""}
      <span class="df-s-corps"><b>${esc(c.piece?.nom ?? `${c.prestige ?? 0} points de prestige`)}</b><small>${esc(c.nom)}</small></span>
      ${c.piece ? rarete(c.piece) : ""}</div>`, { pad: true })).join("")}</div>` : "";
  return `<p class="aide">Jamais à vendre : de longues séries de focus, les défis de la semaine et tes cartes de fortune en donnent. Chacun cache une pièce que tu n'as pas.</p>
    ${fermes}${ouverts}`;
}

function revelation(c) {
  if (!c) return "";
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
const COULEURS = ["#E3C46B", "#C9CDD3", "#7FB2EC", "#B4A6FF", "#E3C46B", "#FF8A9A", "#7FE7D8"];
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
  // 1.19.57 : la mesure entre les paliers (mesures.js : « Grind · Coffre · retard de palier » dans l'onglet Performance) :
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
      try { performance.measure(`Grind · Coffre · palier ${r.e.genre}`, { start: t0 + r.e.debutMs, duration: retard }); } catch {}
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
    async donnees(ctx) { return { t: await ctx.tableau("defis") }; },
    rendu(d) {
      const t = d.t;
      if (!t) return `${entetePousse("Défis")}<div class="vide">Les défis se chargent…</div>`;
      const corps = onglet === "coffres" ? coffres(t) : onglet === "duels" ? ongletDuels(t) : succes(t);
      return `${entetePousse("Défis")}
      <div class="pile df-page">
        ${segment([["succes", "Succès"], ["coffres", "Coffres"], ["duels", "Duels"]], onglet, "onglet", { defilant: false })}
        ${corps}
      </div>`;
    },
    actions: {
      onglet: (ctx, b) => { onglet = b.dataset.valeur; ctx.redessiner(); },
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
