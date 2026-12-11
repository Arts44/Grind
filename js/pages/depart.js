// ══════════════════════════════════════════════════════════════════════
//  Avant le jeu (D186) : chargement du moteur, compte, code de récupération,
//  choix du profil. Ces écrans n'ont pas d'onglets.
// ══════════════════════════════════════════════════════════════════════
import { montant, esc } from "../format.js?v=38a94b47";
import { entetePousse } from "../ui.js?v=38a94b47";
import { metaProfil, secteursProfil } from "../profil-depart.js?v=38a94b47";
import { poserStyles } from "./index.js?v=38a94b47";
export { montant, entetePousse };

// Les écrans d'avant le jeu ne sont pas des pages (pas de `css:`) : Bienvenue prend les styles des
// réglages (l'accent) par le même mécanisme (pages/index.js, poserStyles).
poserStyles(["reglages", "compte"]);

export function ecran(etat) {
  switch (etat.ecran) {
    case "erreur": return erreur(etat.erreur);
    case "format": return formatPlusRecent(etat.messageFormat, etat.formatPlusRecent);
    case "compte": return etat.codeAMontrer ? codeRecuperation(etat.codeAMontrer) : compte(etat);
    case "profils": return profils(etat);
    default: return chargement();
  }
}

/**
 * 1.19.57 (la règle d'Arthur, comme l'iPhone : RenteCore, EcranChargement) : un chargement rapide ne montre rien ; au-delà de
 * 400 ms, le logo ; au-delà de 2 s, la barre et son texte : « Mise à jour de ta partie… » après une mise à jour du site,
 * « Chargement… » sinon (réponse d'Arthur du 27/11). La barre suit le téléchargement et la compilation du moteur.
 * La phase se lit sur `data-phase` (css/composants.css, .chargement) ; `suivreChargement` la fait avancer.
 */
export const SEUIL_LOGO_MS = 400;
export const SEUIL_PROGRESSION_MS = 2000;
export const TEXTE_MISE_A_JOUR = "Mise à jour de ta partie…";
export const TEXTE_CHARGEMENT = "Chargement…";
let apresMiseAJour = false;
let minuterie = null;

export function phaseChargement(ms = performance.now()) {
  return ms >= SEUIL_PROGRESSION_MS ? "progression" : ms >= SEUIL_LOGO_MS ? "logo" : "rien";
}

export const texteChargement = () => (apresMiseAJour ? TEXTE_MISE_A_JOUR : TEXTE_CHARGEMENT);

export const chargement = () => `
  <div class="accueil-vide chargement" id="chargement" data-phase="${phaseChargement()}" role="status">
    <div class="logo">Ascyrn<span>.</span></div>
    <div class="chargement-suite">
      <div class="rail chargement-rail"><i id="chargement-barre"></i></div>
      <p class="aide" id="chargement-texte">${texteChargement()}</p>
    </div>
  </div>`;

/** Fait avancer la phase de l'écran de chargement tant qu'il est là (`maj` : le premier chargement après une mise à jour). */
export function suivreChargement(maj) {
  apresMiseAJour = !!maj;
  clearInterval(minuterie);
  const poser = () => {
    const el = document.getElementById("chargement");
    if (!el) { clearInterval(minuterie); minuterie = null; return; }
    el.dataset.phase = phaseChargement();
  };
  poser();
  minuterie = setInterval(poser, 100);
}

/** L'avancement du premier chargement (le téléchargement du moteur, puis sa compilation) : la barre seule, le texte reste. */
export function majChargement(p) {
  const barre = document.getElementById("chargement-barre");
  if (!barre) return;
  const part = (x) => barre.style.setProperty("--part", `${Math.max(4, Math.round(x * 100))}%`);
  if (p.phase === "compilation") return part(0.85);
  // Content-Length compte les octets compressés, `recu` les octets décompressés : on plafonne.
  part((p.total ? Math.min(1, p.recu / p.total) : 0) * 0.8);
}

const erreur = (m) => `
  <div class="accueil-vide">
    <div class="logo">Ascyrn<span>.</span></div>
    <p class="aide">${esc(m)}</p>
    <button class="bouton secondaire" onclick="location.reload()">Réessayer</button>
  </div>`;

/**
 * D489 (M1) : la partie vient d'une version plus récente de Ascyrn (format plus récent que ce moteur). Lecture seule :
 * rien n'est écrit, ni dans le navigateur ni sur le serveur (app.js, lectureSeule). « Recharger » demande d'abord la
 * version à jour du site au service worker (sw.js : skipWaiting), puis recharge. Jamais tout seul : pas de boucle ;
 * l'écran reste tant que le site n'est pas à jour.
 */
const formatPlusRecent = (message, format) => `
  <div class="accueil-vide" data-ecran="format" role="alert">
    <div class="logo">Ascyrn<span>.</span></div>
    <h1 class="titre-format">Mets à jour Ascyrn</h1>
    <p class="aide">${esc(message ?? `Cette partie vient d'une version plus récente de Ascyrn (format ${format}). Mets à jour Ascyrn pour la reprendre.`)}</p>
    <p class="aide">Lecture seule : ta partie est intacte.</p>
    <button class="bouton secondaire" onclick="Promise.resolve(navigator.serviceWorker?.getRegistration()).then((r) => r?.update()).catch(() => {}).finally(() => location.reload())">Recharger</button>
  </div>`;

// MARK: Compte

function compte(etat) {
  const creer = etat.modeCompte !== "reprendre";
  return `
  <div class="pile bv-page" style="padding-top:6vh">
    <div class="logo" style="text-align:center">Ascyrn<span>.</span></div>
    <p class="aide" style="text-align:center;margin-bottom:12px">Ton argent avance quand tu te concentres. Le même jeu que sur iPhone, dans ton navigateur.</p>
    <div class="choix" role="tablist" style="justify-content:center">
      <button class="petit ${creer ? "actif" : ""}" data-action="modeCompte" data-mode="creer" role="tab" aria-selected="${creer}">Nouveau joueur</button>
      <button class="petit ${creer ? "" : "actif"}" data-action="modeCompte" data-mode="reprendre" role="tab" aria-selected="${!creer}">J'ai déjà un compte</button>
    </div>
    ${creer ? bienvenue() : ""}
    <form class="carte pad pile" style="margin-top:8px">
      <label class="libelle" for="pseudo" style="margin-top:0">Ton pseudo</label>
      <input class="champ" id="pseudo" autocomplete="username" autocapitalize="off" spellcheck="false" maxlength="20" placeholder="Celui que verront tes amis">
      ${creer ? `
        ${identite()}
        <p class="aide">Un code de récupération t'est donné à la création : il te permet de retrouver ton compte sur un autre appareil.</p>
        <button class="bouton" data-action="creerCompte" disabled>Créer mon compte</button>
      ` : `
        <label class="libelle" for="code">Code de récupération</label>
        <input class="champ code" id="code" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="ABCD EFGH JKMN">
        <p class="aide">Les 12 caractères notés à la création du compte. Ils sont aussi dans Réglages › Compte › Code de récupération, sur l'appareil où ton compte est ouvert.</p>
        ${codeGarde() ? `<button type="button" class="petit" data-action="codeGarde" style="align-self:flex-start">Utiliser le code gardé dans ce navigateur</button>` : ""}
        <p class="aide">Ton compte s'ouvre ici, et se ferme sur l'appareil où il était (ton iPhone, par exemple). Tu peux le reprendre là-bas de la même façon.</p>
        <button class="bouton" data-action="reprendreCompte" disabled>Reprendre mon compte</button>
      `}
    </form>
  </div>`;
}

// MARK: Bienvenue (Bienvenue.swift) : qui tu es — le pseudo (D388 : plus d'avatar ; D393 : la couleur dans Personnaliser)

/** La carte de membre en aperçu : elle suit le pseudo tapé. */
function bienvenue() {
  return `<div class="bv-tete"><h1 class="titre-entete">Bienvenue dans Ascyrn</h1>
    <p class="aide">Ton focus devient ton salaire, puis ta fortune. D'abord, qui es-tu ?</p></div>
    <div class="cl-membre" role="img" aria-label="Ta carte de membre">
      <span class="cl-membre-haut"><span class="bv-piece" aria-hidden="true">A</span><span class="cl-mot">Membre</span></span>
      <span class="cl-membre-pseudo" id="bv-pseudo">Choisis un pseudo</span>
      <span class="cl-membre-bas"><span>Aucune saison</span><span class="chiffres">Pas encore de record</span></span>
    </div>`;
}

/** D393 (Arthur 16/11) : ni couleur ni avatar à choisir ici, tout passe par Personnaliser mon profil (comme l'iPhone). */
function identite() {
  return `<p class="aide">Ton avatar et la couleur de l'app se choisissent ensuite dans Profil, « Personnaliser mon profil ».</p>`;
}

// La carte de membre de Bienvenue suit le pseudo tapé, sans redessiner l'écran.
if (typeof document !== "undefined") {
  document.addEventListener("input", (ev) => {
    if (ev.target.id !== "pseudo") return;
    const p = document.getElementById("bv-pseudo");
    if (p) p.textContent = ev.target.value.trim() || "Choisis un pseudo";
  });
}

/** RNT-220 : le code de récupération que ce navigateur garde encore (il a déjà tenu le compte), ou "". */
function codeGarde() {
  try { return localStorage.getItem("grind.recuperation") ?? ""; } catch { return ""; }
}

const codeRecuperation = (code) => `
  <div class="pile" style="padding-top:8vh">
    <h1 style="font-size:26px">Note ton code</h1>
    <p class="aide">C'est la seule façon de retrouver ton compte sur un autre appareil. Il ne sera plus affiché.</p>
    <div class="carte" style="text-align:center;padding:26px 16px">
      <div class="code chiffres" style="font-size:28px;font-weight:700">${esc(code.replace(/(.{4})(?=.)/g, "$1 "))}</div>
    </div>
    <button class="bouton" data-action="codeNote">Je l'ai noté</button>
  </div>`;

// MARK: Profils


function profils(etat) {
  const liste = etat.profils ?? [];
  const paliers = [...new Set(liste.map((p) => p.palierEffectif))].sort();
  const choisi = liste.find((p) => p.id === etat.profilChoisi);
  return `
  <div class="entete"><div><h1>Ton départ</h1><div class="sous">Solo. Les mondes en ligne arrivent dans la prochaine version web.</div></div></div>
  ${paliers.map((n) => {
    const groupe = liste.filter((p) => p.palierEffectif === n);
    return `
    <div class="libelle">${esc(groupe[0]?.nomPalier ?? "")}</div>
    <div class="pile">${groupe.map((p) => carteProfil(p, p.id === etat.profilChoisi)).join("")}</div>`;
  }).join("")}
  <div class="bas-colle">
    <button class="bouton" data-action="commencer" ${choisi?.debloque ? "" : "disabled"}>
      ${choisi ? (choisi.debloque ? `Commencer : ${esc(choisi.nom)}` : `Se débloque au niveau ${choisi.niveauEffectif}`) : "Choisis un profil"}
    </button>
  </div>`;
}

/** D342 : le secteur choisi sur cet écran (remis à zéro quand on change de profil). */
export const etatSecteur = { choisi: null };

function carteProfil(p, choisi) {
  const parHeure = (p.salaireCentimesParMinute ?? 0) * 60;
  return `
  <button class="carte profil ${p.debloque ? "" : "ferme"} ${choisi ? "choisi" : ""}" data-action="choisirProfil" data-id="${esc(p.id)}" aria-pressed="${choisi}">
    <div style="display:flex;justify-content:space-between;align-items:center;gap:8px">
      <span class="nom">${esc(p.nom)}</span>
      ${p.debloque ? `<span class="chip chiffres">${montant(parHeure)} / h</span>` : `<span class="chip">🔒 Niveau ${p.niveauEffectif}</span>`}
    </div>
    ${metaProfil(p)}
    <p class="aide" style="margin-top:4px">${esc(p.description)}</p>
    ${choisi ? `
      <div style="margin-top:10px">
        ${(p.atouts ?? []).map((a) => `<div class="atout">${esc(a)}</div>`).join("")}
        ${(p.defauts ?? []).map((d) => `<div class="defaut">${esc(d)}</div>`).join("")}
      </div>` : ""}
  </button>${choisi && p.debloque ? secteursProfil(p, etatSecteur.choisi, "choisirSecteurDepart") : ""}`;
}

