// ══════════════════════════════════════════════════════════════════════
//  La salle des ventes unique (RNT-221) — EcranEncheres.swift, écran pour
//  écran :
//    encheres  ← EcranEncheres   (toutes les familles, un filtre, « Mes
//                                 ventes », « Mes mises », en cours, à
//                                 venir, terminées ; la photo de l'actif)
//    la feuille d'une vente ← FeuilleEnchere (la mise EXACTE ; en option,
//                                 « Enchérir pour moi jusqu'à »)
//
//  Le moteur rend le tableau « encheres » (TableauEncheres), le même que
//  l'iPhone. RNT-248 : une seule entrée, la ligne en tête d'Actifs (plus de
//  lignes « Enchères » dans les familles) ; « on t'a dépassé » et la fiche d'un
//  actif en vente l'ouvrent sur la vente (p.vente). p.famille reste pour les essais.
// ══════════════════════════════════════════════════════════════════════
import { montant, pourcent, esc, variation } from "../format.js?v=38a94b47";
import { carte, entetePousse, bouton, petit, interrupteur, ligneValeur, lienJoueur } from "../ui.js?v=38a94b47";
import { chargerPhotos } from "./catalogues.js?v=38a94b47";
import { facade, etatDe, ico } from "./immobilier.js?v=38a94b47";
import { vitrine, choixRubrique, RUBRIQUES } from "./vehicules.js?v=38a94b47";
import { vitrineMontre } from "./montres.js?v=38a94b47";
import * as FL from "../filtres-listes.js?v=38a94b47"; // D442 (FIL) : les filtres des listes

// MARK: - La photo de l'actif

/** VignetteVente : la photo de la fiche (bien, véhicule), le dessin d'une montre, un symbole sinon. */
function vignette(v, hauteur, largeur = "") {
  if (v.apparence) return vitrineMontre(v.apparence, { hauteur, largeur });
  if (v.photoSorte === "vehicule") return vitrine({ forme: v.silhouette ?? "sportive", teinte: v.teinte ?? "#8A8F98", rarete: v.rarete, hauteur, largeur, photo: v.photo ?? "" });
  if (v.photoSorte === "bien") return facade({ icone: v.icone, rarete: v.rarete, hauteur, largeur, photo: v.photo ?? "" });
  return `<span class="ec-symbole" aria-hidden="true">${ico.marteau}</span>`;
}

// MARK: - Le temps

const fr = (ms, o) => new Date(ms).toLocaleString("fr-BE", o);
/** « 2 h 05 », « 4:12 », « ouvre mardi 14:00 », « Adjugée ». */
export function temps(v, m) {
  if (m < v.debut) return `Ouvre ${fr(v.debut, { weekday: "long", hour: "2-digit", minute: "2-digit" })}`;
  if (v.terminee || m >= v.fin) return v.invendue ? "Invendue" : "Adjugée";
  const s = Math.max(0, Math.floor((v.fin - m) / 1000));
  return s >= 3600 ? `${Math.floor(s / 3600)} h ${String(Math.floor((s % 3600) / 60)).padStart(2, "0")}` : `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}
const horloge = (v, m) => `<span class="ec-temps chiffres" data-debut="${v.debut}" data-fin="${v.fin}" data-terminee="${v.terminee}" data-invendue="${v.invendue}">${esc(temps(v, m))}</span>`;

// MARK: - La maison (RNT-255, D272)

/** « Genève, sur place », « Salle de Paris, par téléphone », « Monaco, sur place seulement ». */
function texteMaison(v) {
  if (!v.maison) return "";
  const ou = v.surPlace ? "tu y es" : v.elite || v.sansTelephone ? "sur place seulement" : "ou par téléphone";
  return `${v.maisonPrestige ? `Maison de ${v.maison}` : v.maison}, ${ou}`;
}

// MARK: - La salle

export function ligneVente(v, m) {
  const statut = v.maMise != null && !v.aMoi
    ? `<div class="ec-statut ${v.meneurToi ? "gain" : "perte"}">${v.meneurToi ? `Tu mènes : ${montant(v.maMise)}` : `Dépassé : ta mise ${montant(v.maMise)}`}</div>` : "";
  return `<button class="ec-ligne" data-action="vente" data-id="${esc(v.id)}" data-cle="${esc(v.id)}">
    <span class="ec-vignette">${vignette(v, 52, 52)}</span>
    <span class="ec-corps"><span class="ec-nom">${esc(v.nom)}</span>
      <span class="ec-detail">${esc(v.lieu ? `${v.natureTexte}, ${v.lieu}` : v.natureTexte)}</span>
      ${v.maison ? `<span class="ec-detail">${esc(texteMaison(v))}</span>` : ""}${statut}</span>
    <span class="ec-droite"><span class="ec-prix chiffres">${montant(v.prix)}</span>${horloge(v, m)}</span>
  </button>`;
}

function sectionVentes(titre, l, m, vide = "") {
  if (!l.length && !vide) return "";
  return `<section class="ec-section"><h2 class="ec-titre">${esc(titre)}</h2>
    ${carte(l.length ? l.map((v) => ligneVente(v, m)).join(`<div class="filet"></div>`) : `<p class="aide ec-vide">${esc(vide)}</p>`)}</section>`;
}

/** 1.19.57 : le filtre de la salle est une famille (immobilier, montres, entreprises ; « vehicules », « bateaux » : les liens
 *  d'avant) ou une rubrique de véhicules (voitures, motos, course, aerien, bateaux) : TableauEncheres.passe. */
const passeFiltre = (v, f) => !f || v.famille === f || v.rubrique === f;

function rendreSalle(d, ctx, p) {
  const t = d.t;
  if (!t) return `${entetePousse("Salle des ventes")}<p class="aide">La salle des ventes s'ouvre avec ta première saison.</p>`;
  const e = etatDe(p, "encheres", { famille: p?.famille ?? "" });
  const m = ctx.maintenant();
  // D442 (FIL) : « Filtres · N » sous les familles ; les cases se combinent avec la famille choisie.
  // D484 : les nombres des cases se comptent dans la famille choisie (les pilules du dessus).
  const coches = FL.preparer("encheres", d.filtres, { parmi: () => (e.famille ? new Set([...t.mesVentes, ...t.mesMises, ...t.enCours, ...t.terminees].filter((v) => passeFiltre(v, e.famille)).map((v) => v.id)) : null) });
  const garde = (l) => l.filter((v) => passeFiltre(v, e.famille) && FL.garde(d.filtres, v.id, coches));
  const sansResultat = FL.messageVide(d.filtres, coches);
  // 1.19.57 (Arthur : « on choisit la rubrique SANS défiler ») : le sélecteur de rubrique de Véhicules, le même composant,
  // avec les familles autour ; les explications passent sous la liste (le début de la liste dans le premier écran).
  const comptes = Object.fromEntries(t.familles.map((f) => [f.id, f.nombre]));
  return `${entetePousse("Salle des ventes")}
  <div class="ec-page">
    ${choixRubrique(e.famille, comptes, { avant: [["", "Tout"], ["immobilier", "Biens"]], apres: [["montres", "Montres"], ["entreprises", "Boîtes"]], action: "familleVentes" } /* 1.19.57 : deux rangées à 390 px */)}
    ${FL.barreFiltres("encheres")}
    ${sansResultat ? `<p class="aide">${esc(sansResultat)}</p>` : ""}
    ${!e.famille || e.famille === "entreprises" ? `<button class="carte ec-lien-rachat" data-action="ouvrir" data-page="reprises">
      <span class="ec-corps"><span class="ec-nom">Racheter une boîte</span>
        <span class="ec-detail">${t.boitesARacheter ? `${t.boitesARacheter} en vente : faillites et boîtes des joueurs` : "En activité, en faillite, chez les joueurs"}</span></span>
      <span class="t2">›</span></button>` /* RNT-344 (D402) : les boîtes ont leur page */ : ""}
    ${sectionVentes("Mes ventes", garde(t.mesVentes), m)}
    ${sectionVentes("Mes mises", garde(t.mesMises), m)}
    ${sectionVentes("En cours", garde(t.enCours), m, "Aucune vente en ce moment.")}
    ${"" /* 17/11 (Arthur) : plus de section « À venir » : les ventes restent une surprise. */}
    ${sectionVentes("Terminées", garde(t.terminees), m)}
    <p class="aide">Tape ta mise : c'est elle qui compte, au centime. Coche « Enchérir pour moi » pour monter d'un pas au-dessus des autres, jusqu'au plafond que tu fixes.</p>
    <p class="aide">Chaque lot passe dans une maison : les pièces rares à Genève, Monaco, New York, Londres ou Hong Kong, le reste dans la salle d'une ville. On mise sur place, ou par téléphone, plus cher et avec un temps de retard. L'élite (♛) se mise sur place seulement.</p>
  </div>`;
}

// MARK: - La feuille d'une vente

/** L'état de la feuille ouverte (une à la fois) : la vente relue, la mise et le plafond saisis. */
const F = { id: null, v: null, mise: 0, plafond: 0, auto: false, telephone: false, touche: false, enCours: false, message: null, restes: null };

const euros = (c) => String(Math.round((c ?? 0) / 100));
const lireEuros = (texte) => {
  const t = String(texte ?? "").replace(/\s|€/g, "").replace(",", ".");
  const v = Math.round(Number(t) * 100);
  return t && Number.isFinite(v) && v > 0 ? v : 0;
};

/** Le minimum suit le prix ; une mise tapée à la main n'est relevée que si elle passe dessous. */
function suivreMinimum() {
  const v = F.v;
  if (!v) return;
  if (!F.touche || F.mise < v.miseMinimum) { F.mise = v.miseMinimum; F.touche = false; }
  if (F.plafond <= F.mise) F.plafond = F.mise + v.pas * 5;
}

function detailRestes(r) {
  if (!r) return "";
  return `${carte([
    ligneValeur("Métier", `${esc(r.metier)}, ${esc(r.ville)}`),
    r.entiere ? ligneValeur("Équipe", `${r.equipe} personne${r.equipe > 1 ? "s" : ""}`) : "", // D435 : une boîte entière
    r.entiere && r.beneficeSemaine != null ? ligneValeur("Bénéfice estimé", `${variation(r.beneficeSemaine)}/sem.`) : "",
    ligneValeur("Matériel", `${montant(r.materiel)}${r.machines > 0 ? `, ${r.machines} machine${r.machines > 1 ? "s" : ""}` : ""}`),
    ligneValeur("Local", esc(r.local)),
    r.entiere ? "" : ligneValeur("À l'adjudication, en plus", `${montant(r.roulement)} de salaires`),
    r.coutNeuf != null ? ligneValeur("La même, neuve", montant(r.coutNeuf)) : "",
    r.dette != null ? ligneValeur("Ses dettes", montant(r.dette)) : "",
  ].filter(Boolean).join(`<div class="filet"></div>`))}
  <p class="aide">${r.entiere ? "Son patron la vend entière : la gagner, c'est la reprendre telle quelle, avec son équipe, sa clientèle et sa caisse."
    : r.dette == null ? `Gagner ces restes rouvre ${esc(r.nom)} : même métier, même ville, son matériel et sa clientèle, avec une équipe neuve.`
    : "Les restes de ta boîte. La vente rembourse d'abord ses dettes ; le reste éventuel te revient. Tu peux aussi miser pour la reprendre."}</p>`;
}

function panneauMise(v) {
  // D350 : une pièce ♛ Absolue : assez de pièces de la même marque d'abord.
  if (v.regleMarque && v.regleMarque.possedees < v.regleMarque.requises && v.maMise == null) {
    const r = v.regleMarque;
    return carte(`<p class="libelle">Pièce Légendaire ou Mythique</p><p class="aide" id="ec-regle-marque">Il te faut ${r.requises} pièce${r.requises > 1 ? "s" : ""} ${esc(r.marque)} : tu en as ${r.possedees}. Achète d'abord d'autres pièces ${esc(r.marque)} (une pièce revendue compte encore).</p>`, { classe: "ec-mise" });
  }
  // RNT-255 : l'élite d'ailleurs ne se mise pas ; ailleurs, le téléphone.
  if (v.maison && !v.surPlace && (v.elite || v.sansTelephone)) { // RNT-302 : Monaco refuse toujours le téléphone
    return carte(`<p class="aide">${v.elite ? "Lot d'élite : on ne mise que sur place" : "Pas de mise par téléphone dans cette maison : on mise sur place"}, à ${esc(v.maisonVille)}${v.maisonPrestige ? ` (maison de ${esc(v.maison)})` : ""}. Va là-bas pour enchérir.</p>`, { classe: "ec-mise" });
  }
  const distance = v.maison && !v.surPlace;
  const etatMise = v.maMise != null
    ? `<div class="ec-ma-mise"><span class="${v.meneurToi ? "gain" : "perte"}">${v.meneurToi ? "Tu mènes" : "On t'a dépassé"}</span>
        <span class="chiffres">Ta mise : ${montant(v.maMise)}${v.monPlafond != null ? `, plafond : ${montant(v.monPlafond)}` : ""}${v.monTelephone ? ", par téléphone" : ""}</span></div>
      ${v.enAttente ? `<p class="aide">Ta mise par téléphone arrive dans quelques minutes.</p>` : ""}` : "";
  const pret = F.mise >= v.miseMinimum && (!F.auto || F.plafond > F.mise) && (!distance || F.telephone);
  const frais = pourcent(v.fraisTelephone ?? 0);
  const tel = distance ? `${interrupteur({ titre: `Miser par téléphone (+${frais})`, detail: `Tu n'es pas à ${v.maisonVille}. Ta mise arrive après ${v.delaiTelephoneMinutes} minutes ; si tu gagnes, ${frais} de frais en plus du prix.`, actif: F.telephone, action: "telephoneMise" })}` : "";
  const regle = v.regleMarque ? `<p class="aide" id="ec-regle-marque">Pièce Légendaire ou Mythique : ${v.regleMarque.requises} pièces ${esc(v.regleMarque.marque)} demandées, tu en as ${v.regleMarque.possedees}.</p>` : ""; // D350
  return carte(`${regle}${etatMise}
    <label class="ec-libelle" for="ec-mise">Ta mise</label>
    <div class="ec-champ"><input id="ec-mise" class="chiffres" inputmode="decimal" autocomplete="off" data-saisie="saisieMise" value="${euros(F.mise)}" aria-label="Ta mise en euros"><span>€</span></div>
    <div class="ec-pas">${[1, 5, 10].map((k) => petit(`+${montant(v.pas * k)}`, "pasMise", { donnees: { k } })).join("")}${petit("Minimum", "miseMinimum")}</div>
    ${interrupteur({ titre: "Enchérir pour moi", detail: "Si on te dépasse, ta mise monte d'un pas au-dessus, jamais plus, jusqu'à ton plafond.", actif: F.auto, action: "autoMise" })}
    ${F.auto ? `<label class="ec-libelle" for="ec-plafond">Plafond</label>
      <div class="ec-champ"><input id="ec-plafond" class="chiffres" inputmode="decimal" autocomplete="off" data-saisie="saisiePlafond" value="${euros(F.plafond)}" aria-label="Plafond en euros"><span>€</span></div>` : ""}
    <div class="ec-resume"><div><span>Ta mise</span><b class="chiffres">${montant(F.mise)}</b></div>
      ${F.auto ? `<div><span>Plafond</span><b class="chiffres">${montant(F.plafond)}</b></div>` : ""}</div>
    ${tel}
    <p class="aide">Au moins ${montant(v.miseMinimum)}. ${v.vendeur
      ? `La vente de ${esc(v.vendeur)} : ta mise (ou ton plafond) est déposée en misant${v.depot ? ` (déjà ${montant(v.depot)})` : ""} ; si tu perds, elle te revient.`
      : "Il faut l'avoir sur une de tes cartes ou en liquide ; tu ne paies que si tu gagnes."}</p>
    ${bouton(F.enCours ? "Envoi…" : `Miser ${montant(F.mise)}`, "miserVente", { desactive: F.enCours || !pret })}`, { classe: "ec-mise" });
}

function rendreFeuille(ctx) {
  const v = F.v;
  if (!v) return `<p class="aide">Cette vente n'est plus en salle.</p>`;
  const m = ctx.maintenant();
  const enTete = v.terminee ? (v.invendue ? "Invendue" : "Adjugée à") : v.invendue ? "Mise à prix" : "Prix actuel";
  // D499 : le meneur (un joueur du monde) et le vendeur ouvrent leur fiche.
  const meneur = lienJoueur(v.meneurJoueur, esc(v.meneur), { pseudo: v.meneur });
  const qui = v.terminee ? meneur : v.invendue ? `Personne n'a encore misé, ${horloge(v, m)}` : `${meneur} mène, ${horloge(v, m)}`;
  let bas = "";
  if (v.aMoi) {
    bas = `${v.retirable ? petit(F.enCours ? "Retrait…" : "Retirer la vente", "retirerVente", { desactive: F.enCours }) : ""}
      <p class="aide">Ta vente court jusqu'à la fin. Au-dessus de ton prix de réserve (la mise à prix), l'actif part au meilleur enchérisseur, frais de la maison déduits.</p>`;
  } else if (v.ouverte) bas = panneauMise(v);
  else if (m < v.debut) bas = `<p class="aide">La vente ouvre ${esc(fr(v.debut, { weekday: "long", day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" }))}. Reviens à ce moment-là pour miser.</p>`;
  return `<div class="ec-feuille">
    <div class="ec-photo">${vignette(v, 190)}</div>
    <div><div class="aide">${lienJoueur(v.vendeurJoueur, esc(v.lieu ? `${v.natureTexte}, ${v.lieu}` : v.natureTexte), { pseudo: v.vendeur ?? "" })}</div><div class="ec-nom-grand">${esc(v.nom)}</div></div>
    <div class="ec-heros"><div class="aide">${enTete}</div><div class="ec-prix-grand chiffres">${montant(v.prix)}</div>
      <div class="ec-qui ${v.meneurToi ? "gain" : ""}">${qui}</div></div>
    ${carte([
      ligneValeur("Estimation", montant(v.estimation)),
      ligneValeur("Mise à prix", montant(v.miseAPrix)),
      ligneValeur("Pas minimum", montant(v.pas)),
      ligneValeur("État", v.etat != null ? pourcent(v.etat) : "inconnu : on achète sans visiter"),
      v.maison ? ligneValeur("Maison", esc(`${v.maisonPrestige ? `Maison de ${v.maison}` : v.maison}, à ${v.maisonVille}`)) : "",
    ].filter(Boolean).join(`<div class="filet"></div>`))}
    ${v.nature === "restes" ? detailRestes(F.restes) : ""}
    ${bas}
    ${F.message ? `<p class="ec-message ${F.message[1] ? "gain" : "perte"}">${esc(F.message[0])}</p>` : ""}
  </div>`;
}

async function relireVente(ctx) {
  if (!F.id) return;
  F.v = await ctx.tableau("venteEnchere", { id: F.id });
  suivreMinimum();
}

export async function ouvrirVente(ctx, id) {
  Object.assign(F, { id, v: null, mise: 0, plafond: 0, auto: false, telephone: false, touche: false, enCours: false, message: null, restes: null });
  await relireVente(ctx);
  if (!F.v) return ctx.toast("Cette vente n'est plus en salle.", "info");
  if (F.v.nature === "restes") F.restes = await ctx.tableau("restes", { id });
  const majChamp = (id, c) => { const el = document.getElementById(id); if (el && document.activeElement !== el) el.value = euros(c); };
  ctx.feuille({
    titre: "Enchère",
    rendu: () => rendreFeuille(ctx),
    actions: {
      saisieMise(c, el) { F.mise = lireEuros(el.value); F.touche = true; ctx.redessiner(); },
      saisiePlafond(c, el) { F.plafond = lireEuros(el.value); ctx.redessiner(); },
      pasMise(c, b) { F.mise += F.v.pas * Number(b.dataset.k); F.touche = true; majChamp("ec-mise", F.mise); ctx.redessiner(); },
      miseMinimum() { F.mise = F.v.miseMinimum; F.touche = false; majChamp("ec-mise", F.mise); ctx.redessiner(); },
      autoMise() { F.auto = !F.auto; if (F.plafond <= F.mise) F.plafond = F.mise + F.v.pas * 5; ctx.redessiner(); },
      telephoneMise() { F.telephone = !F.telephone; ctx.redessiner(); },
      async miserVente() {
        if (F.enCours) return;
        F.enCours = true; F.message = null; ctx.redessiner();
        const tel = F.v.maison && !F.v.surPlace && F.telephone;
        const ok = await ctx.commande("encheres.miser", { vente: F.id, mise: F.mise, ...(F.auto ? { plafond: F.plafond } : {}), ...(tel ? { telephone: true } : {}) }, { fermer: false });
        F.enCours = false;
        // Refusée : le refus est dit par le toast (moteur ou serveur) ; rien d'ancien ne reste affiché.
        F.message = ok ? ["C'est noté. Si on te dépasse, tu seras prévenu.", true] : null;
        if (ok) F.touche = false;
        await relireVente(ctx);
        majChamp("ec-mise", F.mise);
        ctx.redessiner();
      },
      async retirerVente() {
        F.enCours = true; ctx.redessiner();
        const ok = await ctx.commande("encheres.retirer", { vente: F.id }, { succes: "Vente retirée" });
        F.enCours = false;
        if (!ok) ctx.redessiner();
      },
    },
  });
}

// MARK: - La page

let luA = 0;

export const pages = {
  encheres: {
    titre: "Salle des ventes",
    css: ["encheres", "catalogues"],
    async donnees(ctx, p) {
      // 1.19.57 : une rubrique de véhicules choisie : ses filtres à elle (le type : catégorie de course, type d'avion…).
      const f = etatDe(p, "encheres", { famille: p?.famille ?? "" }).famille;
      const liste = RUBRIQUES.some(([id]) => id === f) ? `encheres.${f}` : "encheres";
      const [t, filtres] = await Promise.all([ctx.tableau("encheres"), ctx.tableau("filtresListe", { liste }), chargerPhotos()]);
      return { t, filtres };
    },
    rendu: rendreSalle,
    /** La notification « on t'a dépassé » ouvre la salle sur la vente. */
    apres(ctx, d, p) {
      if (p?.vente && !p.__ouverte) { p.__ouverte = true; ouvrirVente(ctx, p.vente); }
    },
    /** Chaque seconde, les comptes à rebours ; toutes les cinq, les prix (et la feuille ouverte). */
    async tic(ctx, d) {
      const m = ctx.maintenant();
      for (const el of document.querySelectorAll(".ec-temps")) {
        el.textContent = temps({ debut: Number(el.dataset.debut), fin: Number(el.dataset.fin), terminee: el.dataset.terminee === "true", invendue: el.dataset.invendue === "true" }, m);
      }
      if (Date.now() - luA < 5000 || ctx.etat.decisions) return;
      luA = Date.now();
      if (F.id && ctx.etat.feuille) await relireVente(ctx);
      ctx.rafraichir();
    },
    actions: {
      ...FL.actionsFiltres, // D442 (FIL)
      familleVentes(ctx, b, d, p) { etatDe(p, "encheres", {}).famille = b.dataset.valeur; ctx.rafraichir(); }, // 1.19.57 : relit les filtres de la rubrique
      vente: (ctx, b) => ouvrirVente(ctx, b.dataset.id),
    },
  },
};
