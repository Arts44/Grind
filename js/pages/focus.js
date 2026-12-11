// ══════════════════════════════════════════════════════════════════════
//  Onglet Focus (EcranFocus.swift, SessionImmersive.swift, FeuilleExamens.swift,
//  ObjetsFocus.swift) — lot B du 3e temps (docs/inventaire-web.md § 2.3).
//
//  Trois temps, comme l'iPhone :
//   1. Préparer : le type (quatre tuiles), la durée (l'anneau AnneauDuree,
//      les durées courantes et ± 5 min, jusqu'à 12 h), ce que ça rapporte
//      (une carte d'aperçu), le rythme, les règles repliées, les examens ;
//      un seul bouton, collé en bas.
//   2. Tenir : la session en plein écran (piles de pièces, chrono, barre,
//      bonus visé), qu'on peut réduire ; « Arrêter » demande confirmation.
//   3. Encaisser : le reçu, un ticket de caisse dentelé, puis l'éclat.
//
//  D364 : sur le web, quitter l'onglet n'ouvre plus d'infraction (le
//  navigateur ne distingue pas l'écran verrouillé d'une autre app). Les styles sont dans
//  web/css/pages/focus.css (déclaré par `css:`).
// ══════════════════════════════════════════════════════════════════════
import * as Z from "../cosmetiques.js?v=38a94b47"; // RNT-231 : l'ambiance de la session, le reçu habillé
import { montant, duree, esc } from "../format.js?v=38a94b47";
import { enteteRacine, segment, confirmer, boutonAide, compteur } from "../ui.js?v=38a94b47";
import { poserStyles } from "./index.js?v=38a94b47";
import { vibrer } from "../sons.js?v=38a94b47";
import { ligneSalaire } from "./salaire.js?v=38a94b47"; // RNT-258
import { controlePresenceActif } from "../compte-local.js?v=38a94b47"; // RNT-217

// MARK: Réglages et outils

/** Un tour d'anneau (AnneauDuree) : D358, les 12 h du plafond (EcranFocus.dureeMax) ; le pas des ±. */
const PLAGE = 480, PAS = 5, MAX = 720; // Arthur 15/11 : un tour = 8 h, le « + » va jusqu'à 12 h

/** L'état propre à la page, hors moteur. */
const local = {
  charge: false,
  reduite: null, // l'identifiant de la session dont le plein écran est réduit
  partAffichee: null, // pour animer l'anneau d'un dessin au suivant
  semaines: 2,
  fenetre: 180, // fenetrePresenceSecondes (Balance › infractions)
  minuteLue: -1, // la minute de session pour laquelle le moteur a été relu
  basSignature: "",
  enCours: false, // un appel à la fois (un double appui ne lance pas deux sessions)
  geste: null, // la durée sous le doigt pendant un geste sur l'anneau (un rafraîchissement la garde)
  m: null, // la durée que l'anneau montre
  cadran: null, // { ctx, f, m0 } : la dernière préparation dessinée (lue par les gestes)
  d: null, // D360 : les dernières données de la page (la feuille du détail les relit à chaque redessin)
};

const sessionDe = (f) => (f?.session && !f.session.arretVolontaire ? f.session : null);
/**
 * RNT-400 (D343) : les plages de pause (SessionFocus.plagesPause) : celles du Pomodoro, prévues d'avance, ou les
 * pauses libres prises. La fin de la session et ses minutes de travail en tiennent compte, comme le moteur.
 */
export function plagesDe(s) {
  const p = s?.pomodoro;
  if (p?.travail > 0 && p?.pause > 0) {
    const blocs = Math.ceil(s.minutesPrevues / p.travail);
    return Array.from({ length: Math.max(0, blocs - 1) }, (_, i) => {
      const k = i + 1, d = s.debut + (k * p.travail + (k - 1) * p.pause) * 60_000;
      return { debut: d, fin: d + p.pause * 60_000 };
    });
  }
  return [...(s?.pauses ?? [])].sort((a, b) => a.debut - b.debut);
}
export const finSession = (s) => s.debut + s.minutesPrevues * 60_000 + plagesDe(s).reduce((a, p) => a + Math.max(0, p.fin - p.debut), 0);
const finDe = finSession;
/** Les minutes de travail faites à l'instant t (pauses ôtées). */
const travailFait = (s, t) => {
  const pauses = plagesDe(s).reduce((a, p) => a + Math.max(0, Math.min(t, p.fin) - Math.max(s.debut, p.debut)), 0);
  return Math.min(s.minutesPrevues, Math.max(0, Math.floor((t - s.debut - pauses) / 60_000)));
};
const pauseA = (s, t) => plagesDe(s).find((p) => p.debut <= t && t < p.fin) ?? null;
const lire = (k) => { try { return localStorage.getItem(k); } catch { return null; } };
const ecrire = (k, v) => { try { localStorage.setItem(k, v); } catch {} };

/** « 25 min », « 1 h 30 », « 3 h » (les pastilles et les paliers de l'iPhone). */
const dureePastille = (d) => (d >= 60 ? `${Math.floor(d / 60)} h${d % 60 ? ` ${d % 60}` : ""}` : `${d} min`);
/** « 45 min », « 1 h 05 » (ce que l'anneau dit à VoiceOver). */
const dureeCadran = (d) => (d >= 60 ? `${Math.floor(d / 60)} h ${String(d % 60).padStart(2, "0")}` : `${d} min`);
const pct = (x, signe = true) => `${signe && x > 0 ? "+" : ""}${Math.round(x * 100)} %`;
const dec = (x, n = 2) => x.toFixed(n).replace(".", ",");
const heure = (ms) => new Date(ms).toLocaleTimeString("fr-BE", { hour: "2-digit", minute: "2-digit" });
/** Le compte à rebours de SwiftUI : « 24:05 », « 1:02:03 ». */
function rebours(ms) {
  const t = Math.max(0, Math.ceil(ms / 1000));
  const h = Math.floor(t / 3600), m = Math.floor((t % 3600) / 60), s = t % 60;
  const ss = String(s).padStart(2, "0");
  return h ? `${h}:${String(m).padStart(2, "0")}:${ss}` : `${m}:${ss}`;
}
const tauxPour = (f, m) => Math.max(0, ...f.paliers.filter((p) => m >= p.minutes).map((p) => p.bonus));
const multHumeur = (f) => f.multiplicateurHumeur * (f.burnout ? 0.5 : 1);

// MARK: Icônes (traits, 24 × 24, comme ui.js)

const I = (d) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
const ic = {
  travail: I('<rect x="3" y="7.5" width="18" height="12" rx="2.5"/><path d="M8.5 7.5V6a2 2 0 0 1 2-2h3a2 2 0 0 1 2 2v1.5M3 13h18"/>'),
  revision: I('<path d="M5 4.5A1.5 1.5 0 0 1 6.5 3H19v15H6.5A1.5 1.5 0 0 0 5 19.5zM5 19.5A1.5 1.5 0 0 0 6.5 21H19v-3"/>'),
  lecture: I('<path d="M5 4.5A1.5 1.5 0 0 1 6.5 3H19v15H6.5A1.5 1.5 0 0 0 5 19.5zM5 19.5A1.5 1.5 0 0 0 6.5 21H19v-3M9 7.5h6M9 11h6"/>'),
  sport: I('<circle cx="14.5" cy="4.5" r="1.8"/><path d="M8 21l3-5.5 3 2.5 1.5 3M11 15.5 12.5 9l-3.5 1.5L7 13.5M12.5 9l3 3 3-1"/>'),
  medaille: I('<path d="M8 3l2.5 6M16 3l-2.5 6"/><circle cx="12" cy="14.5" r="5.5"/><path d="M12 12v5"/>'),
  coeur: I('<path d="M12 20s-7-4.5-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.5-7 10-7 10z"/>'),
  coeurBarre: I('<path d="M12 20s-7-4.5-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.5-7 10-7 10zM4 4l16 16"/>'),
  maitrise: I('<path d="M3 17l5.5-5.5 4 4L21 7M15 7h6v6"/>'),
  bouclier: I('<path d="M12 3 5 6v6c0 4.5 3 7.5 7 9 4-1.5 7-4.5 7-9V6z"/><path d="M9 12l2.2 2.2L15.5 10"/>'),
  alerte: I('<path d="M12 3.5 2.5 20h19z"/><path d="M12 10v4.5M12 17.2v.3"/>'),
  lune: I('<path d="M19.5 14.5A8 8 0 0 1 9.5 4.5a8 8 0 1 0 10 10z"/><path d="M15 3h4l-4 4h4"/>'),
  verrou: I('<rect x="5" y="10.5" width="14" height="10" rx="2"/><path d="M8 10.5V8a4 4 0 0 1 8 0v2.5"/>'),
  toque: I('<path d="M2.5 9 12 4.5 21.5 9 12 13.5z"/><path d="M6.5 11v4.5c1.5 1.5 3.5 2 5.5 2s4-.5 5.5-2V11M21.5 9v5"/>'),
  moins: I('<path d="M5 12h14"/>'),
  plus: I('<path d="M12 5v14M5 12h14"/>'),
  bas: I('<path d="M6 9l6 6 6-6"/>'),
  droite: I('<path d="M9 6l6 6-6 6"/>'),
  haut: I('<path d="M6 15l6-6 6 6"/>'),
  sablier: I('<path d="M7 3h10M7 21h10M8 3c0 5 8 5 8 9s-8 4-8 9M16 3c0 5-8 5-8 9s8 4 8 9"/>'),
  main: I('<path d="M8 13V6.5a1.5 1.5 0 0 1 3 0V12M11 11V5a1.5 1.5 0 0 1 3 0v6M14 11V6.5a1.5 1.5 0 0 1 3 0V14c0 4-2.5 7-6 7-2.5 0-4-1.2-5.5-3.5L3.5 14a1.5 1.5 0 0 1 2.5-1.6L8 15"/>'),
  cloche: I('<path d="M6 16V11a6 6 0 0 1 9.5-4.9M18 11v5l1.5 2h-15M10 20a2 2 0 0 0 4 0M3 3l18 18"/>'),
  sac: I('<path d="M5 8h14l-1 12H6zM9 8V6.5a3 3 0 0 1 6 0V8"/>'),
  onglet: I('<rect x="3" y="5" width="18" height="15" rx="2.5"/><path d="M3 9.5h18M7 5v4.5"/>'),
  plein: I('<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>'),
  sortir: I('<path d="M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5"/>'),
};
const iconeType = (t) => ic[t?.id] ?? ({ "briefcase.fill": ic.travail, "book.closed.fill": ic.revision, "text.book.closed.fill": ic.lecture, "figure.run": ic.sport })[t?.icone] ?? ic.travail;
const pastille = (icone, teinte) => `<span class="pastille fp-pastille" style="--c:${teinte}">${icone}</span>`;

// MARK: La page

export const pages = {
  focus: {
    titre: "Focus",
    css: "focus", // lot A : web/css/pages/focus.css, posé avec la page
    async donnees(ctx) {
      const e = ctx.etat;
      if (!local.charge) {
        // Comme @AppStorage : la durée et le type choisis restent d'une visite à l'autre.
        local.charge = true;
        const m = Number(lire("grind.focus.duree"));
        if (m >= PAS && m <= MAX) e.apercu.minutes = m;
        const t = lire("grind.focus.type");
        if (t) e.apercu.type = t;
        const inf = await ctx.balance("infractions");
        if (inf?.fenetrePresenceSecondes) local.fenetre = inf.fenetrePresenceSecondes;
      }
      e.apercu.pomodoro = lire("grind.focus.pomodoro") || null; // RNT-400
      await ctx.jouer("etat", { minutes: e.apercu.minutes, type: e.apercu.type, pomodoro: e.apercu.pomodoro }, { silencieux: true });
      const examens = await ctx.tableau("examens");
      const rythme = await ctx.tableau("rythme");
      const stats = await ctx.tableau("statsFocus"); // RNT-375 (D378)
      return { f: e.jeu?.focus, examens, rythme, stats };
    },
    rendu(d, ctx) {
      const f = d.f;
      if (!f) return `${enteteRacine("Focus", { droite: boutonAide("focus") })}<div class="vide">Le focus n'est pas prêt.</div>`;
      const s = sessionDe(f);
      const examens = d.examens;
      return `<div class="fp ${s ? "fp-pendant" : "fp-avant"}">
        ${enteteRacine("Focus", { droite: boutonAide("focus") })}
        ${examens?.enCours ? bandeauExamens(examens) : ""}
        ${s ? sessionReduite(f, s, ctx.maintenant()) + carteSanctions(f) : preparation(f, ctx.etat.apercu, d)}
      </div>`;
    },
    // Lot A : au palier moyen et large, la page a toute la largeur (.page.ample) ; la grille cadran | réglages
    // vient des requêtes de conteneur de focus.css.
    renduLarge(d, ctx, p) { return pages.focus.rendu(d, ctx, p); },
    apres(ctx, d) {
      local.d = d;
      brancherCadran(ctx, d);
      animerCadran();
      majImmersive(ctx);
    },
    tic(ctx) {
      ticImmersive(ctx);
      ticReduite(ctx);
      ticPresence(ctx);
    },
    actions: {
      typeFocus: (ctx, b) => choisirType(ctx, b.dataset.type),
      moins: (ctx) => choisirDuree(ctx, Math.max(PAS, ctx.etat.apercu.minutes - PAS)),
      plus: (ctx) => choisirDuree(ctx, Math.min(MAX, ctx.etat.apercu.minutes + PAS)),
      pasDuree: (ctx, b) => choisirDuree(ctx, Math.max(PAS, Math.min(MAX, ctx.etat.apercu.minutes + Number(b.dataset.pas) * PAS))), // D353 : le compteur
      lancerFocus: (ctx, b, d) => une(() => lancer(ctx, d)),
      detailFocus: (ctx, b, d) => ouvrirDetail(ctx, d), // D360 : la ligne de résumé ouvre le détail
      statsJours: (ctx) => { statsParSemaine = false; ctx.redessiner(); },
      statsSemaines: (ctx) => { statsParSemaine = true; ctx.redessiner(); },
      // RNT-400 (D343) : le rythme (libre ou un cycle Pomodoro), « Ne pas déranger », la pause et la reprise.
      rythmeFocus: async (ctx, b) => {
        const id = b.dataset.cycle || "";
        ecrire("grind.focus.pomodoro", id);
        ctx.etat.apercu.pomodoro = id || null;
        await ctx.rafraichir();
      },
      nePasDeranger: async (ctx, b) => {
        ecrire("grind.focus.npd", b.getAttribute("aria-checked") === "true" ? "0" : "1");
        await ctx.rafraichir();
      },
      pauseFocus: (ctx) => une(() => pause(ctx, "focus.pause")),
      reprendreFocus: (ctx) => une(() => pause(ctx, "focus.reprendre")),
      // La session en plein écran (ses boutons vivent hors de #app, mais la page est au sommet).
      reduire: (ctx) => { local.reduite = sessionDe(ctx.etat.jeu?.focus)?.id ?? null; majImmersive(ctx); },
      revenir: (ctx) => { local.reduite = null; majImmersive(ctx); },
      arreterFocus: (ctx) => une(() => arreter(ctx)),
      encaisserFin: (ctx) => une(async () => {
        // Session finie mais pas encore close (verdict en attente) : le moteur rattrape et paie.
        await ctx.jouer("actif");
        await ctx.rafraichir();
        verifierRecu(ctx, { neuf: true });
        ctx.sauvegarder();
      }),
      pleinEcran: () => basculerPleinEcran(),
      // Les examens (RNT-117).
      arreterExamens: (ctx) => ctx.commande("examens.arreter", {}, { succes: "Les examens s'arrêtent ce soir.", fermer: false }),
      declarerExamens: (ctx, b, d) => ouvrirExamens(ctx, (d ?? local.d)?.examens),
    },
  },
};

/** Un seul appel à la fois. */
async function une(travail) {
  if (local.enCours) return;
  local.enCours = true;
  try { await travail(); } finally { local.enCours = false; }
}

async function choisirType(ctx, type) {
  ctx.etat.apercu.type = type;
  ecrire("grind.focus.type", type);
  await ctx.rafraichir();
}

async function choisirDuree(ctx, m) {
  clearTimeout(local.clavier); // un autre choix l'emporte sur les flèches en attente
  m = Math.max(PAS, Math.min(MAX, Math.round(m / PAS) * PAS));
  ctx.etat.apercu.minutes = m;
  ecrire("grind.focus.duree", String(m));
  await ctx.rafraichir();
}

async function lancer(ctx, d) {
  const f = d.f;
  const { minutes, type } = ctx.etat.apercu;
  const t = f.types.find((x) => x.id === type) ?? f.type;
  // Une révision sans permis choisi révise le premier en cours.
  const permis = f.permisRevise == null ? f.permisEnCours?.[0] : null;
  if (t.revision && permis) await ctx.jouer("decider", { famille: "garage", operation: { reviser: { permis } } }, { silencieux: true });
  local.reduite = null;
  // RNT-217 : le réglage « Toujours là ? » (Réglages › Focus) ; la règle d'un monde privé l'emporte dans le moteur.
  const pomodoro = lire("grind.focus.pomodoro") || null;
  const npd = lire("grind.focus.npd") === "1";
  if (!(await ctx.jouer("focus.demarrer", { minutes, type, controle: controlePresenceActif(), pomodoro, nePasDeranger: npd }))) return;
  if (npd) ctx.toast("Ne pas déranger : tes notifications attendront la fin de la session.", "info");
  await ctx.rafraichir();
  ctx.sauvegarder();
}

/** RNT-400 : « Pause » ou « Reprendre » ; refusé, le moteur dit pourquoi. */
async function pause(ctx, cmd) {
  const r = await ctx.jouer(cmd);
  if (r?.refusPause) ctx.toast(r.refusPause, "refus");
  local.basSignature = "";
  await ctx.rafraichir();
  ctx.sauvegarder();
}

async function arreter(ctx) {
  const f = ctx.etat.jeu?.focus;
  const s = sessionDe(f);
  if (!s) return;
  const faites = travailFait(s, ctx.maintenant()); // RNT-400 : les pauses ne comptent pas
  const ok = await confirmer({
    titre: "Arrêter la session ?",
    texte: f.tauxBonus > 0 ? "Les minutes faites sont payées, mais le bonus de tenue est perdu." : "Les minutes faites sont payées.",
    oui: `Arrêter et encaisser ${faites} min`,
    non: "Continuer",
    danger: true,
  });
  if (!ok || !sessionDe(ctx.etat.jeu?.focus)) return;
  await ctx.jouer("focus.arreter");
  await ctx.rafraichir();
  verifierRecu(ctx, { neuf: true });
  ctx.sauvegarder();
}

// MARK: Préparer

function preparation(f, apercu, d) {
  const enExamens = !!d.examens?.enCours;
  const bloque = f.type.revision && !(f.permisEnCours?.length) && !enExamens;
  // D360 (Arthur 15/11 01:10) : tout tient sur UN écran à 390 px : les catégories, le cadran (et en petit dessous la
  // description et l'aide du permis), le « − / + », une ligne de résumé (le détail s'ouvre en feuille), puis le bouton.
  return `
    <div class="fp-grille">
      <div class="fp-col-cadran">
        ${cadran(f, local.geste ?? apercu.minutes)}
        ${notesCadran(f, enExamens)}
        ${durees(local.geste ?? apercu.minutes)}
      </div>
      <div class="fp-col-reglages">
        ${choixType(f)}
        ${ligneResume(f)}
        <div class="fp-lancer">
          ${f.saisonEnCours ? "" : `<p class="aide fp-centre">Sans saison en cours, une session ne rapporte rien.</p>`}
          <button class="bouton" data-action="lancerFocus" ${bloque ? "disabled" : ""}>Lancer la session</button>
        </div>
      </div>
    </div>`;
}

/** D360 : UNE ligne de résumé (« +27 240 € de bonus · humeur ×1,18 › ») ; la toucher ouvre le détail. */
function ligneResume(f) {
  const h = multHumeur(f);
  const bonus = f.bonusPrevu > 0 ? `+${montant(f.bonusPrevu)} de bonus`
    : f.tauxBonus > 0 ? `Bonus ${pct(f.tauxBonus)}` : `Pas de bonus sous ${dureePastille(f.paliers[0]?.minutes ?? 25)}`;
  const humeur = f.burnout ? `burnout ×${dec(h)}` : h === 1 ? "humeur normale" : `humeur ×${dec(h)}`;
  const alerte = f.plaisirPrevu < 0 || f.echecsSemaine > 0;
  return `<button class="carte fp-resume chiffres" id="fp-resume" data-action="detailFocus" aria-haspopup="dialog" aria-label="${esc(`${bonus}, ${humeur}. Ouvrir le détail`)}">
    <span class="${f.bonusPrevu > 0 ? "gain" : ""}">${esc(bonus)}</span><span class="t3" aria-hidden="true">·</span>
    <span class="${h > 1 ? "gain" : h < 1 ? "alerte" : "t2"}">${esc(humeur)}</span>
    ${alerte ? `<span class="fp-resume-alerte alerte" aria-hidden="true">${ic.alerte}</span>` : ""}
    <span class="fp-resume-suite" aria-hidden="true">${ic.droite}</span>
  </button>`;
}

/** D360 : la feuille du détail : ce que la session rapporte, le rythme et « Ne pas déranger », les règles, les examens. */
function ouvrirDetail(ctx, d) {
  if (d) local.d = d;
  ctx.feuille({
    titre: "Ce que rapporte la session",
    rendu: () => {
      const x = local.d, f = x?.f;
      if (!f || sessionDe(f)) return `<p class="aide">La session a commencé.</p>`;
      return `<div class="fp-detail">
        ${carteApercu(f, ctx.etat.apercu.minutes)}
        ${choixRythme(f)}
        ${rythme(x.rythme)}
        ${regles(f)}
        ${x.examens && !x.examens.enCours ? carteExamens(x.examens) : ""}
        ${x.stats ? carteStats(x.stats) : ""}
      </div>`;
    },
  });
}

/** RNT-375 (D378) : l'historique (jours ou semaines), la série et son bonus, le titre, les accès réservés. */
let statsParSemaine = false;
function carteStats(t) {
  const barres = statsParSemaine ? t.semaines : t.jours;
  const haut = Math.max(1, ...barres.map((b) => b.minutes));
  const chiffre = (v, l) => `<div class="fp-stat"><b class="chiffres">${esc(v)}</b><span>${esc(l)}</span></div>`;
  return `<div class="carte fp-stats">
    <div class="rangee entre"><b>Tes statistiques</b>
      <span class="segment-mini"><button data-action="statsJours" class="${statsParSemaine ? "" : "choisi"}">Jours</button><button data-action="statsSemaines" class="${statsParSemaine ? "choisi" : ""}">Semaines</button></span></div>
    <div class="fp-barres">${barres.map((b) => `<div class="fp-barre" title="${esc(b.libelle)} : ${b.minutes} min"><i style="height:${Math.max(3, Math.round(90 * b.minutes / haut))}px" class="${b.minutes ? "plein" : ""}"></i><span>${esc(b.libelle)}</span></div>`).join("")}</div>
    <div class="fp-chiffres">${chiffre(`${t.serie} j`, `série${t.bonusSerie ? ` · ${t.bonusSerie}` : ""}`)}${chiffre(`${t.meilleureSerie} j`, "record")}${chiffre(`${t.heures} h`, "cette saison")}${chiffre(`${t.moyenneJour} min`, "par jour")}</div>
    ${t.titre ? `<p class="aide">Titre : ${esc(t.titre)}${t.prochainTitre ? ` · prochain : ${esc(t.prochainTitre)}` : ""}</p>` : t.prochainTitre ? `<p class="aide">Premier titre : ${esc(t.prochainTitre)}</p>` : ""}
    ${t.acces.length ? `<p class="aide">Réservé aux grands travailleurs</p>${t.acces.map((a) => `<div class="rangee entre fp-acces ${a.ouvert ? "ouvert" : ""}"><span>${a.ouvert ? "🔓" : "🔒"} ${esc(a.nom)}</span><span class="chiffres t3">${a.heures} h</span></div>`).join("")}` : ""}
  </div>`;
}

/** Les quatre types en tuiles égales (D360 : leur description passe sous le cadran, en petit). */
function choixType(f) {
  const tuiles = f.types.map((t) => {
    const choisi = t.id === f.type.id;
    return `<button class="fp-tuile ${choisi ? "choisie" : ""}" data-action="typeFocus" data-type="${esc(t.id)}" aria-pressed="${choisi}" aria-label="${esc(t.nom)}">
      <span class="fp-tuile-icone">${iconeType(t)}</span>
      <span class="fp-tuile-nom">${esc(t.nom.split(" /")[0])}</span>
    </button>`;
  }).join("");
  return `<div class="fp-types">
    <div class="fp-tuiles" role="group" aria-label="Type de session">${tuiles}</div>
  </div>`;
}

/** D360 (Arthur 15/11 01:10) : la description de la catégorie et l'aide du permis, en petit sous le cadran. */
function notesCadran(f, enExamens) {
  // D462 : « au permis B », « à la Super licence ».
  const vers = f.revisionVers ?? `au permis ${f.permisRevise ?? f.permisEnCours?.[0]}`;
  let note = "";
  if (f.type.revision && enExamens) {
    note = `<p class="fp-note gain">${ic.toque}<span>Examens : la révision est payée comme du travail${f.permisEnCours?.length ? `, et ses heures vont ${esc(vers)}` : ""}.</span></p>`;
  } else if (f.type.revision) {
    note = f.permisEnCours?.length
      ? `<p class="fp-note t2">${ic.toque}<span>Les heures iront ${esc(vers)}.</span></p>`
      : `<p class="fp-note alerte">${ic.verrou}<span>Inscris-toi d'abord à un permis, dans Actifs › Permis.</span></p>`;
  }
  return `<div class="fp-notes" id="fp-notes"><p class="legende">${esc(f.type.description)}</p>${note}</div>`;
}

/**
 * L'anneau de la durée (AnneauDuree, RNT-140) : une seule poignée à faire tourner, un tour vaut
 * huit heures (Arthur 15/11), par pas de cinq minutes ; les ± affinent. Ce que la session
 * rapportera s'inscrit au centre.
 */
/** D381 : le fond du Focus équipé (Personnaliser › Interface), sobre, derrière le cadran ; immobile en mouvement réduit ou en mode économie (CSS). */
function fondCadran() {
  const amb = Z.piece(Z.equipement().ambiance);
  if (!amb?.motif) return "";
  return `<div class="fp-fond-cadran cz-ambiance-dessin" data-ambiance="${esc(amb.motif)}" style="--c1:${esc(amb.couleurs[0])};--c2:${esc(amb.couleurs[1] ?? amb.couleurs[0])}" aria-hidden="true">${Z.particules(amb.motif, 18)}</div>`;
}

function cadran(f, m) {
  const part = Math.min(1, m / PLAGE);
  const n = PLAGE / 15;
  // D353 (inspirations 3 et 4) : un anneau très fin, des graduations d'un trait, une aiguille, le disque
  // intérieur plein noir ; pas de lueur ni de dégradé. Le trait parcouru est clair, la poignée un point d'accent.
  const graduations = Array.from({ length: n }, (_, i) => {
    const heure = i % 4 === 0;
    return `<rect class="${heure ? "h" : ""}" x="149.5" y="${heure ? 21 : 23}" width="1" height="${heure ? 9 : 5}" transform="rotate(${(i / n) * 360} 150 150)"/>`;
  }).join("");
  // D358 : les heures en chiffres légers aux quatre points cardinaux (D360 : 8, 2, 4, 6 sur un tour de 8 h).
  const heures = PLAGE / 60, pasH = heures % 4 === 0 ? Math.max(1, heures / 4) : 3;
  const chiffres = Array.from({ length: Math.ceil(heures / pasH) }, (_, k) => {
    const h = k * pasH, a = (h / heures) * 2 * Math.PI - Math.PI / 2;
    return `<text x="${(150 + Math.cos(a) * 110).toFixed(1)}" y="${(150 + Math.sin(a) * 110).toFixed(1)}">${h || heures}</text>`;
  }).join("");
  return `<div class="fp-cadran" id="fp-cadran" role="slider" tabindex="0" aria-label="Durée" aria-valuemin="${PAS}" aria-valuemax="${MAX}"
      aria-valuenow="${m}" aria-valuetext="${esc(dureeCadran(m))}" style="--fp-part:${part}" data-part="${part}">
    ${fondCadran()}
    <svg viewBox="0 0 300 300" aria-hidden="true">
      <circle class="fp-piste" cx="150" cy="150" r="138"/>
      <g class="fp-graduations">${graduations}</g>
      <g class="fp-heures">${chiffres}</g>
      <circle class="fp-trace" cx="150" cy="150" r="138" pathLength="1" transform="rotate(-90 150 150)"/>
    </svg>
    <div class="fp-bras"><i class="fp-aiguille"></i><i class="fp-poignee"></i></div>
    <div class="fp-disque"></div>
    ${"" /* D416 (17/11, Arthur) : plus rien au centre du cadran, ni durée ni montant. */}
  </div>`;
}

/** D358 (Arthur 15/11 00:31) : plus de durées toutes faites : l'aiguille du cadran, et ± 5 min (jusqu'à 12 h) sur sa ligne. */
function durees(m) {
  return `<div class="fp-durees">
    ${compteur({ valeur: m, texte: dureePastille(m), action: "pasDuree", min: PAS, max: MAX, moins: "Cinq minutes de moins", plus: "Cinq minutes de plus", largeur: 62 })}
  </div>`;
}

/** Ce que la session rapporte : le bonus de tenue, l'humeur, la maîtrise, l'alerte des 4 h. */
function carteApercu(f, m) {
  const h = multHumeur(f);
  const suivant = f.paliers.find((p) => p.minutes > m);
  const premier = f.paliers[0]?.minutes ?? 25;
  return `<div class="carte fp-apercu" id="fp-apercu">
    <div class="fp-ligne">
      ${pastille(ic.medaille, "var(--argent)")}
      <div class="fp-ligne-corps">
        <div class="libelle">${f.tauxBonus > 0 ? `Bonus de tenue ${pct(f.tauxBonus)}` : `Pas de bonus sous ${dureePastille(premier)}`}</div>
        ${suivant ? `<div class="aide">${pct(suivant.bonus)} dès ${dureePastille(suivant.minutes)}</div>` : ""}
      </div>
      ${f.bonusPrevu > 0 ? `<span class="fp-valeur gain chiffres">+${montant(f.bonusPrevu)}</span>` : ""}
    </div>
    <div class="filet"></div>
    <div class="fp-ligne">
      ${pastille(f.burnout ? ic.coeurBarre : ic.coeur, "var(--image)")}
      <div class="fp-ligne-corps"><div class="libelle">Humeur : ${esc(f.etatJauge)}${f.burnout ? ", burnout" : ""}</div></div>
      <span class="fp-valeur chiffres ${h > 1 ? "gain" : h < 1 ? "alerte" : "t2"}">${h === 1 ? "salaire normal" : `salaire ×${dec(h)}`}</span>
    </div>
    ${f.maitrise ? `<div class="filet"></div>${ligneMaitrise(f.maitrise)}` : ""}
    ${f.salairePalier ? `<div class="filet"></div>${ligneSalaire(f.salairePalier, { pad: true })}` : "" /* RNT-258 (D261) */}
    ${f.plaisirPrevu < 0 ? `<div class="filet"></div><p class="fp-note alerte fp-pad">${ic.alerte}<span>Au-delà de 4 h de travail aujourd'hui, cette session coûtera ${dec(-f.plaisirPrevu, 1)} points d'humeur.</span></p>` : ""}
  </div>`;
}

/** D213 : la maîtrise, les heures de focus de la saison qui font grossir le capital et les boîtes. */
function ligneMaitrise(m) {
  return `<div class="fp-ligne fp-haut fp-maitrise">
    ${pastille(ic.maitrise, "var(--grandir)")}
    <div class="fp-ligne-corps">
      <div class="fp-entre"><span class="libelle">${esc(m.titre)}</span><span class="fp-valeur chiffres ${m.active ? "gain" : "t2"}">${esc(m.valeur)}</span></div>
      ${m.active ? "" : `<div class="rail fp-rail" role="progressbar" aria-valuemin="0" aria-valuemax="${m.seuilHeures}" aria-valuenow="${m.heures}" style="--c:var(--gain);--part:${m.part}"><i></i></div>`}
      <div class="aide">${esc(m.detail)}</div>
    </div>
  </div>`;
}

/** D101 : au-delà de 8 h dans la journée, ou d'un rythme improbable sur la semaine. */
/** RNT-400 (D343) : le rythme de la session (libre, avec une pause de 5 min toutes les 25 ; ou un Pomodoro) et « Ne pas déranger ». */
function choixRythme(f) {
  if (!f.cycles?.length) return "";
  const choisi = lire("grind.focus.pomodoro") || "";
  const npd = lire("grind.focus.npd") === "1";
  const pilule = (id, nom) => `<button class="petit ${id === choisi ? "plein" : ""}" data-action="rythmeFocus" data-cycle="${esc(id)}" aria-pressed="${id === choisi}">${esc(nom)}</button>`;
  const cycle = f.cycles.find((c) => c.id === choisi);
  const aide = cycle
    ? `Pomodoro : ${cycle.travail} min de travail, ${cycle.pause} min de pause, à la suite. Au moins un bloc tenu : ${pct(f.bonusPomodoro ?? 0)}${f.bonusPomodoroPrevu > 0 ? `, ${montant(f.bonusPomodoroPrevu)}` : ""}.`
    : `Libre : une pause de ${f.pauseMinutes ?? 5} min se gagne toutes les ${f.pauseToutesLesMinutes ?? 25} min, la série et le bonus tiennent.`;
  return `<div class="carte fp-rythme">
    <div class="libelle">Rythme</div>
    <div class="fp-pilules fp-rythme-pilules" role="group" aria-label="Rythme de la session">${pilule("", "Libre")}${f.cycles.map((c) => pilule(c.id, c.travail + "/" + c.pause)).join("")}</div>
    <p class="aide">${esc(aide)}</p>
    <div class="filet"></div>
    <button class="interrupteur fp-npd" role="switch" aria-checked="${npd}" data-action="nePasDeranger">
      ${pastille(ic.lune, "var(--controles)")}
      <span class="ligne-corps"><span class="titre">Ne pas déranger</span>
        <span class="detail">Tes notifications Ascyrn se taisent et se résument à la fin ; les autres joueurs ne peuvent rien te demander.</span></span>
      <span class="bascule" aria-hidden="true"></span>
    </button>
  </div>`;
}

function rythme(r) {
  if (!r) return "";
  if (r.improbable) return `<p class="fp-note alerte">${ic.alerte}<span>Rythme improbable : plus de 10 h par jour en moyenne cette semaine. Tes gains sont réduits à ${Math.round(r.facteur * 100)} % jusqu'à un rythme normal.</span></p>`;
  if (r.minutesAujourdhui >= 8 * 60) return `<p class="fp-note t2">${ic.lune}<span>Déjà ${Math.floor(r.minutesAujourdhui / 60)} h aujourd'hui : au-delà de 8 h, chaque minute rapporte moins, et plus rien après 12 h.</span></p>`;
  return "";
}

/** Les échecs de la semaine et l'onglet surveillé, repliés : on les ouvre quand on veut. */
function regles(f) {
  const n = f.echecsSemaine;
  return `<details class="carte fp-regles">
    <summary class="fp-ligne">
      ${pastille(ic.bouclier, n > 0 ? "var(--c-danger)" : "var(--controles)")}
      <div class="fp-ligne-corps">
        <div class="libelle">Règles de la session</div>
        <div class="aide ${n > 0 ? "alerte" : ""}">${n === 0 ? "Aucun échec cette semaine" : `${n} échec${n > 1 ? "s" : ""} cette semaine`}</div>
      </div>
      <span class="fp-chevron">${ic.bas}</span>
    </summary>
    <div class="fp-regles-corps">${carteSanctions(f)}</div>
  </details>`;
}

/** Les cartons d'arbitre (CartonsEchecs) : jaune, orange, rouge, comme la sanction qui suit. */
const cartons = (n) => `<div class="fp-cartons" role="img" aria-label="${n} échec${n > 1 ? "s" : ""} cette semaine">${[0, 1, 2].map((i) => `<i class="${i < n ? "retourne" : ""}" style="--i:${i - 1}"></i>`).join("")}</div>`;

function carteSanctions(f) {
  const n = f.echecsSemaine;
  return `<div class="carte fp-sanctions">
    <div class="fp-ligne fp-pad">
      ${cartons(n)}
      <div class="fp-ligne-corps">
        <div class="libelle ${n > 0 ? "alerte" : ""}">${n === 0 ? "Aucun échec cette semaine" : `${n} échec${n > 1 ? "s" : ""} cette semaine`}</div>
        <div class="aide">${esc(f.prochaineSanction)}</div>
      </div>
    </div>
    ${f.gelJusqua ? `<div class="filet"></div><p class="fp-note alerte fp-pad fp-fort">${ic.verrou}<span>Compte gelé jusqu'à ${heure(f.gelJusqua)}</span></p>` : ""}
    <div class="filet"></div>
    <p class="fp-note t2 fp-pad">${ic.onglet}<span>Sur le web, l'onglet n'est pas surveillé : verrouiller le téléphone ou changer d'app ne coupe pas la session. L'app iPhone, elle, surveille tes apps avec Temps d'écran.</span></p>
  </div>`;
}

/** Le plein écran a été réduit : une carte pour y revenir. */
function sessionReduite(f, s, maintenant) {
  const finie = maintenant >= finDe(s);
  return `<button class="carte fp-reduite" data-action="revenir">
    <span class="fp-reduite-icone">${iconeType(f.type)}</span>
    <span class="fp-ligne-corps">
      <span class="libelle">${esc(f.type.nom)} en cours</span>
      <span class="fp-reduite-temps ${finie ? "gain" : ""}" id="fp-reduite-temps">${finie ? "Terminée, à encaisser" : rebours(finDe(s) - maintenant)}</span>
    </span>
    <span class="fp-reduite-revenir">Revenir ${ic.haut}</span>
  </button>`;
}

// MARK: L'anneau : le doigt, la souris, le clavier

function brancherCadran(ctx, d) {
  const el = document.getElementById("fp-cadran");
  if (!el || !d?.f) return;
  // L'anneau reste le même élément d'un rafraîchissement à l'autre (patcher, lot A) : ses gestes se branchent
  // une fois ; ils lisent la dernière partie dessinée (local.cadran) et la durée en cours de geste (local.geste),
  // qu'un rafraîchissement pendant le geste redessine telle quelle.
  local.cadran = { ctx, f: d.f, m0: ctx.etat.apercu.minutes };
  if (local.geste == null) local.m = ctx.etat.apercu.minutes;
  if (el.__branche) return;
  el.__branche = true;
  let glisse = false;
  /** Pendant le geste, l'anneau et le centre suivent sans attendre le moteur. */
  const montrer = (x) => {
    const { f, m0 } = local.cadran;
    local.m = x;
    if (glisse) local.geste = x;
    const part = Math.min(1, x / PLAGE);
    el.style.setProperty("--fp-part", part);
    local.partAffichee = part;
    el.setAttribute("aria-valuenow", x);
    el.setAttribute("aria-valuetext", dureeCadran(x));
    // 17/11 (Arthur) : la durée ne s'écrit plus au centre, mais dessous, sur le « − / + », et suit le doigt.
    const vg = document.querySelector(".fp-durees .vg > span");
    if (vg) vg.textContent = dureePastille(x);
    // D416 : plus de montant au centre à faire suivre ; le moteur recalcule au lâcher.
  };
  const depuis = (ev) => {
    const r = el.getBoundingClientRect();
    let a = Math.atan2(ev.clientY - (r.top + r.height / 2), ev.clientX - (r.left + r.width / 2)) + Math.PI / 2;
    if (a < 0) a += 2 * Math.PI;
    let x = Math.round(((a / (2 * Math.PI)) * PLAGE) / PAS) * PAS;
    const m = local.m;
    // Pas de saut d'un bout à l'autre en passant par midi.
    if (m > (PLAGE * 3) / 4 && x < PLAGE / 4) x = PLAGE;
    if (m < PLAGE / 4 && x > (PLAGE * 3) / 4) x = PAS;
    x = Math.max(PAS, Math.min(PLAGE, x));
    if (x !== m) { montrer(x); vibrer(4); }
  };
  el.addEventListener("pointerdown", (ev) => {
    if (ev.button !== 0) return;
    glisse = true;
    el.setPointerCapture(ev.pointerId);
    el.classList.add("glisse");
    depuis(ev);
    ev.preventDefault();
  });
  el.addEventListener("pointermove", (ev) => { if (glisse) depuis(ev); });
  const fin = () => {
    if (!glisse) return;
    glisse = false;
    el.classList.remove("glisse");
    const { ctx } = local.cadran;
    const m = local.m;
    local.geste = null;
    if (m !== ctx.etat.apercu.minutes) choisirDuree(ctx, m);
  };
  el.addEventListener("pointerup", fin);
  el.addEventListener("pointercancel", fin);
  el.addEventListener("keydown", (ev) => {
    const { ctx } = local.cadran;
    const m = local.m;
    const pas = { ArrowUp: PAS, ArrowRight: PAS, ArrowDown: -PAS, ArrowLeft: -PAS, PageUp: 15, PageDown: -15 }[ev.key];
    let x = pas ? m + pas : ev.key === "Home" ? PAS : ev.key === "End" ? PLAGE : null;
    if (x == null) return;
    ev.preventDefault();
    x = Math.max(PAS, Math.min(MAX, x));
    if (x === m) return;
    montrer(x);
    clearTimeout(local.clavier);
    local.clavier = setTimeout(() => choisirDuree(ctx, local.m).then(() => document.getElementById("fp-cadran")?.focus({ preventScroll: true })), 280);
  });
}

/** L'anneau part de sa position précédente et glisse jusqu'à la nouvelle (la page vient d'être redessinée). */
function animerCadran() {
  const el = document.getElementById("fp-cadran");
  if (!el) return;
  const cible = Number(el.dataset.part);
  if (local.partAffichee != null && local.partAffichee !== cible) {
    el.classList.add("sans-transition");
    el.style.setProperty("--fp-part", local.partAffichee);
    el.getBoundingClientRect();
    el.classList.remove("sans-transition");
    requestAnimationFrame(() => el.style.setProperty("--fp-part", cible));
  }
  local.partAffichee = cible;
}

// MARK: Tenir : la session en plein écran

/** Une pièce par minute ; au-delà de deux heures, une pièce pour plusieurs minutes. */
const pasPieces = (prevues) => Math.max(1, Math.ceil(prevues / 120));
const COLONNES = 6;

/** Le plein écran suit la page : ouvert pendant une session (sauf s'il a été réduit), fermé sinon. */
function majImmersive(ctx) {
  const f = ctx.etat.jeu?.focus;
  const s = sessionDe(f);
  const pageFocus = !!document.querySelector("#app .fp");
  let el = document.getElementById("fp-immersive");
  if (!s || !pageFocus || local.reduite === s.id) {
    if (el) fermerImmersive(el);
    return;
  }
  if (el && el.dataset.session === s.id) return ticImmersive(ctx);
  el?.remove();
  el = document.createElement("div");
  el.id = "fp-immersive";
  el.className = "fp-immersive";
  el.dataset.session = s.id;
  el.setAttribute("role", "dialog");
  el.setAttribute("aria-modal", "true");
  el.setAttribute("aria-label", `${f.type.nom}, session de ${duree(s.minutesPrevues)}`);
  el.innerHTML = htmlImmersive(f, s);
  const amb = Z.piece(Z.equipement().ambiance);
  if (amb?.motif) el.insertAdjacentHTML("afterbegin", `<div class="cz-ambiance-session" data-ambiance="${esc(amb.motif)}" style="--c1:${esc(amb.couleurs[0])};--c2:${esc(amb.couleurs[1] ?? amb.couleurs[0])}" aria-hidden="true">${Z.particules(amb.motif, 28)}</div>`);
  document.body.append(el);
  document.body.classList.add("fp-plein-ecran");
  local.basSignature = "";
  local.minuteLue = -1;
  ticImmersive(ctx, { premier: true });
  el.querySelector("[data-action=reduire]")?.focus({ preventScroll: true });
  observerApp();
}

function fermerImmersive(el) {
  document.body.classList.remove("fp-plein-ecran");
  if (document.fullscreenElement) document.exitFullscreen?.().catch(() => {});
  el.classList.add("sort");
  setTimeout(() => el.remove(), 260);
}

/** Si une autre page remplace le Focus (un onglet, un lien), le plein écran s'en va avec lui. */
let observateur = null;
function observerApp() {
  if (observateur) return;
  observateur = new MutationObserver(() => {
    if (!document.querySelector("#app .fp")) {
      const el = document.getElementById("fp-immersive");
      if (el) fermerImmersive(el);
    }
  });
  observateur.observe(document.getElementById("app"), { childList: true });
}

function htmlImmersive(f, s) {
  return `<div class="fp-im-cadre">
    <header class="fp-im-tete">
      <span class="fp-im-type">${iconeType(f.type)}${esc(f.type.nom)}</span>
      <span class="fp-im-boutons">
        ${document.fullscreenEnabled ? `<button class="fp-im-rond" data-action="pleinEcran" aria-label="Plein écran">${ic.plein}</button>` : ""}
        <button class="fp-im-rond" data-action="reduire" aria-label="Réduire">${ic.bas}</button>
      </span>
    </header>
    <div class="fp-im-corps">
      <div class="fp-im-chrono" role="timer" aria-live="off">
        <div class="fp-im-temps" id="chrono">${rebours(finDe(s) - Date.now())}</div>
        <div class="fp-im-gain chiffres" id="fp-im-gain"></div>
        <div class="fp-im-barre"><i id="fp-im-barre"></i></div>
      </div>
      <div class="fp-piles" id="fp-piles" role="img">${Array.from({ length: COLONNES }, () => `<div class="fp-colonne"></div>`).join("")}</div>
      <div class="fp-im-bas" id="fp-im-bas"></div>
    </div>
    <p class="fp-im-pied">L’écran reste allumé pendant la session. Tu peux verrouiller le téléphone : la session continue.</p>
  </div>`;
}

/** Chaque seconde : le chrono, le gain, la barre, les pièces ; le bas seulement quand il change. */
function ticImmersive(ctx, { premier = false } = {}) {
  const el = document.getElementById("fp-immersive");
  const f = ctx.etat.jeu?.focus;
  const s = sessionDe(f);
  if (!el || !s || el.dataset.session !== s.id) return;
  const t = ctx.maintenant();
  const fin = finDe(s);
  const finie = t >= fin;
  const ecoulees = travailFait(s, t); // RNT-400 : les pauses ne comptent pas
  const enPause = pauseA(s, t);
  // Le moteur compte le gain en minutes entières (D31) : relu une fois par minute (et à chaque début ou fin
  // de pause, RNT-400), sans redessiner la page.
  const cle = `${ecoulees}|${enPause ? enPause.fin : 0}`;
  if (cle !== local.minuteLue && !premier) {
    local.minuteLue = cle;
    ctx.jouer("etat", { minutes: ctx.etat.apercu.minutes, type: ctx.etat.apercu.type }, { silencieux: true }).then(() => ticImmersive(ctx, { premier: true }));
  }
  if (premier) local.minuteLue = cle;
  el.querySelector("#chrono").textContent = finie ? "Terminé" : enPause ? `Pause · ${rebours(enPause.fin - t)}` : rebours(fin - t);
  el.classList.toggle("en-pause", !!enPause);
  const gain = el.querySelector("#fp-im-gain");
  const texteGain = f.type.partSalaire > 0
    ? montant(f.gainEcoule, { centimes: true })
    : `+${Math.round((f.plaisirPrevu * ecoulees) / Math.max(1, s.minutesPrevues))} plaisir`;
  if (gain.textContent !== texteGain) {
    gain.textContent = texteGain;
    if (!premier) { gain.classList.remove("roule"); gain.getBoundingClientRect(); gain.classList.add("roule"); }
  }
  el.querySelector("#fp-im-barre").style.setProperty("--part", Math.min(1, Math.max(0, (t - s.debut) / Math.max(1, fin - s.debut))).toFixed(4));
  const pas = pasPieces(s.minutesPrevues);
  majPiles(el.querySelector("#fp-piles"), Math.floor(ecoulees / pas), Math.floor(s.minutesPrevues / pas), !premier);
  // Le bas : les infractions, le bonus visé, les boutons.
  const verdict = finie && f.infractions?.length ? Math.max(...f.infractions.map((i) => i.echeance)) : null;
  const signature = JSON.stringify([finie, f.infractions?.map((i) => [i.app, i.echeance]), f.tauxBonus, f.bonusPrevu, verdict, ecoulees, !!enPause, f.phase]);
  if (signature !== local.basSignature) {
    local.basSignature = signature;
    el.querySelector("#fp-im-bas").innerHTML = htmlBas(f, s, finie, verdict, enPause);
  }
  for (const r of el.querySelectorAll("[data-echeance]")) {
    const e = Number(r.dataset.echeance);
    r.textContent = e > t ? rebours(e - t) : "échue";
  }
}

function htmlBas(f, s, finie, verdict, enPause) {
  const alertes = (f.infractions ?? []).map((i) => `<div class="fp-im-alerte">${ic.alerte}<span>Ferme ${esc(i.app)}</span><span class="chiffres" data-echeance="${i.echeance}"></span></div>`).join("");
  const bonus = f.tauxBonus > 0 && !finie
    ? `<p class="fp-im-bonus"><span class="or">${ic.medaille}</span>Tiens jusqu'à ${heure(finDe(s))} : bonus de tenue ${pct(f.tauxBonus)}${f.bonusPrevu > 0 ? `, ${montant(f.bonusPrevu)}` : ""}</p>` : "";
  const boutons = finie
    ? `${verdict ? `<p class="fp-note alerte fp-centre">${ic.sablier}<span>Une app interdite est ouverte : verdict à ${heure(verdict)}. Ferme-la pour encaisser.</span></p>` : ""}
       <button class="bouton" data-action="encaisserFin">Encaisser</button>`
    : `${pauseBoutons(f, s, enPause)}<button class="bouton secondaire" data-action="arreterFocus">Arrêter</button>`;
  return `${alertes}${phaseTexte(f, s, finie)}${bonus}${boutons}`;
}

/** RNT-400 (D343) : où en est la session (pause, bloc du Pomodoro), en une ligne, et « Ne pas déranger ». */
function phaseTexte(f, s, finie) {
  if (finie) return "";
  const l = [f.phase?.texte, s.nePasDeranger ? "Ne pas déranger" : "", s.pomodoro && f.bonusPomodoroPrevu > 0 ? `Pomodoro : +${montant(f.bonusPomodoroPrevu)} dès le premier bloc` : ""].filter(Boolean);
  return l.length ? `<p class="fp-im-phase">${ic.sablier}<span>${l.map(esc).join(" · ")}</span></p>` : "";
}

/** RNT-400 : la pause libre (5 min gagnées toutes les 25) et sa reprise ; en Pomodoro, les pauses viennent seules. */
function pauseBoutons(f, s, enPause) {
  if (s.pomodoro) return "";
  if (enPause) return `<button class="bouton" data-action="reprendreFocus">Reprendre</button>`;
  return f.phase?.pausesDisponibles > 0 ? `<button class="bouton secondaire" data-action="pauseFocus">Pause ${f.pauseMinutes ?? 5} min</button>` : "";
}

/** Les piles : six colonnes qui montent, une pièce par minute payée ; la nouvelle tombe d'en haut. */
function majPiles(piles, pieces, total, animer) {
  if (!piles) return;
  const parColonne = Math.max(1, Math.ceil(Math.max(total, 1) / COLONNES));
  piles.style.setProperty("--par-colonne", parColonne);
  piles.setAttribute("aria-label", `${pieces} pièce${pieces > 1 ? "s" : ""}`);
  let ajout = false;
  [...piles.children].forEach((col, c) => {
    const n = Math.max(0, Math.min(parColonne, pieces - c * parColonne));
    while (col.children.length > n) col.lastElementChild.remove();
    while (col.children.length < n) {
      const p = document.createElement("i");
      p.className = `fp-piece${animer ? " tombe" : ""}`;
      col.append(p);
      ajout = true;
    }
  });
  if (ajout && animer) navigator.vibrate?.(8);
}

function ticReduite(ctx) {
  const el = document.getElementById("fp-reduite-temps");
  const s = sessionDe(ctx.etat.jeu?.focus);
  if (!el || !s) return;
  const reste = finDe(s) - ctx.maintenant();
  el.textContent = reste > 0 ? rebours(reste) : "Terminée, à encaisser";
  el.classList.toggle("gain", reste <= 0);
}

async function basculerPleinEcran() {
  try {
    if (document.fullscreenElement) await document.exitFullscreen();
    else await document.documentElement.requestFullscreen({ navigationUI: "hide" });
  } catch {}
  const b = document.querySelector("#fp-immersive [data-action=pleinEcran]");
  if (b) b.innerHTML = document.fullscreenElement ? ic.sortir : ic.plein;
}

/**
 * D101 : « Toujours là ? » avec le temps qu'il reste pour répondre (AlertePresence). La question
 * elle-même est posée par app.js (verifierPresence) ; la page lui donne la mise en scène de l'iPhone.
 */
function ticPresence(ctx) {
  const d = document.getElementById("presence");
  if (!d?.open) return;
  const s = sessionDe(ctx.etat.jeu?.focus);
  const controles = ctx.etat.jeu?.controlesPresence ?? [];
  const c = s ? controles[s.presencesConfirmees ?? 0] : null;
  if (!d.querySelector(".fp-presence")) {
    d.classList.add("fp-presence-dialogue");
    d.innerHTML = `<div class="fp-presence">
      <span class="or">${ic.main}</span>
      <div class="fp-ligne-corps"><div class="fp-presence-titre">Toujours là ?</div><div class="chiffres fp-presence-reste" id="fp-presence-reste"></div></div>
      <button class="petit plein" data-action="presence">Je suis là</button>
    </div>
    <p class="aide">Confirme que tu es toujours concentré, sinon la session s'arrête ici.</p>`;
  }
  const r = document.getElementById("fp-presence-reste");
  // RNT-217 : l'échéance vient du moteur (la question plus la fenêtre) ; à zéro, app.js arrête la session.
  const fin = ctx.etat.jeu?.coupure ?? (c != null ? c + local.fenetre * 1000 : null);
  if (r && fin != null) r.textContent = rebours(Math.max(0, fin - ctx.maintenant()));
}

// MARK: Examens (RNT-117)

function bandeauExamens(t) {
  const fin = t.finPeriode ? new Date(t.finPeriode - 1000).toLocaleDateString("fr-BE", { weekday: "long", day: "numeric", month: "long" }) : "";
  return `<div class="carte fp-examens-bandeau">
    <span class="fp-reduite-icone">${ic.toque}</span>
    <div class="fp-ligne-corps">
      <div class="libelle">${t.joursRestants > 1 ? `Examens : encore ${t.joursRestants} jours` : "Examens : dernier jour"}</div>
      <div class="aide">Révision payée comme du travail, aucun événement, pas de burnout.</div>
      ${fin ? `<div class="aide">Jusqu'à ${esc(fin)} soir.</div>` : ""}
    </div>
    <button class="petit" data-action="arreterExamens">Arrêter</button>
  </div>`;
}

function carteExamens(t) {
  return `<div class="carte pad fp-examens">
    <div class="fp-entre"><span class="fp-examens-titre">${ic.toque}<span class="libelle">Mode examens</span></span><span class="legende">${t.utilisees} sur ${t.maxParSaison} cette saison</span></div>
    <p class="aide">Tu révises pour de vrai ? Déclare ta période : le jeu se met en retrait pendant que tu étudies.</p>
    ${t.refus ? `<p class="fp-refus">${esc(t.refus)}</p>` : `<button class="bouton secondaire" data-action="declarerExamens">Déclarer mes examens</button>`}
  </div>`;
}

function ouvrirExamens(ctx, t) {
  if (!t) return;
  const [min, max] = Array.isArray(t.semaines) ? t.semaines : [1, 4];
  local.semaines = Math.min(Math.max(local.semaines, min), max);
  const effet = (icone, titre, detail) => `<div class="fp-effet">
      <span class="fp-effet-icone">${icone}</span>
      <div><div class="libelle">${titre}</div><div class="aide">${detail}</div></div>
    </div>`;
  ctx.feuille({
    titre: "Mode examens",
    rendu: () => `<div class="fp-feuille-examens">
      <div class="carte pad fp-pile-petite">
        <div class="libelle">Combien de temps ?</div>
        ${segment(Array.from({ length: max - min + 1 }, (_, i) => [String(min + i), `${min + i} sem.`]), String(local.semaines), "semainesExamens")}
        <p class="aide">${local.semaines > t.semainesRestantes ? "La saison se termine avant : la période s'arrêtera avec elle." : `À partir d'aujourd'hui, ${local.semaines * 7} jours.`}</p>
      </div>
      <div class="carte pad fp-pile">
        ${effet(ic.revision, "Révision mieux payée", `${pct(t.partRevision, false)} du salaire au lieu de ${pct(t.partRevisionHabituelle, false)}, permis ou pas.`)}
        ${effet(ic.cloche, "Aucun événement", "Ni tuile ni coup du sort : ceux d'aujourd'hui qui ne sont pas tombés sont annulés.")}
        ${effet(ic.coeur, "Pas de burnout", `Ta jauge ne descend pas sous ${Math.round(t.plancher)}.`)}
        ${effet(ic.sac, "Vivre chichement sans pénalité", "Dépense moins pour tenir : le dimanche, ta jauge n'en souffre pas.")}
      </div>
      <p class="aide">${t.maxParSaison === 1 ? "Une seule période par saison. Tu peux l'arrêter avant la fin ; elle compte quand même."
        : `Au plus ${t.maxParSaison} périodes par saison, ${t.delaiJours} jours d'écart. Arrêtée avant la fin, elle compte quand même.`}</p>
      <button class="bouton" data-action="commencerExamens">Commencer aujourd'hui</button>
    </div>`,
    actions: {
      semainesExamens(c, b) { local.semaines = Number(b.dataset.valeur); c.redessiner(); },
      commencerExamens: (c) => une(() => c.commande("examens.declarer", { semaines: local.semaines }, { succes: "Bonnes révisions : le jeu se met en retrait." })),
    },
  });
}

// MARK: Encaisser : le reçu (RNT-172)

/**
 * Le ticket d'une session payée, comme SessionImmersive sur l'iPhone. Il s'ouvre tout seul quand la
 * session se termine (onglet visible), au retour sur l'onglet après une session payée, et au
 * lancement si un reçu n'a pas encore été vu. « Encaisser » le range (une seule fois par reçu).
 */
const CLE_RECU = "grind.recuVu";
const lireVu = () => lire(CLE_RECU);
const ecrireVu = (id) => ecrire(CLE_RECU, id);

export function verifierRecu(ctx, { neuf = false } = {}) {
  const f = ctx.etat.jeu?.focus;
  const recu = f?.dernierRecu;
  if (!recu || sessionDe(f)) return false;
  const vu = lireVu();
  // Premier passage sur ce navigateur : l'ancien reçu ne ressort pas, sauf s'il vient d'arriver.
  if (vu == null && !neuf) { ecrireVu(recu.id); return false; }
  if (vu === recu.id) return false;
  if (document.getElementById("fp-recu")?.dataset.recu === recu.id) return true;
  // Le reçu peut sortir avant toute visite du Focus : ses styles (css: "focus") d'abord.
  poserStyles(["focus"]).then(() => ouvrirRecu(ctx, recu, f));
  return true;
}

const plaisirTexte = (x) => Math.abs(x).toLocaleString("fr-BE", { maximumFractionDigits: 1 });

function ticket(r, type) {
  const ligne = (l, v) => `<div class="fp-t-ligne"><span>${esc(l)}</span><span>${v}</span></div>`;
  const c = r.calcul;
  const lignes = [
    ligne("Session", esc(type?.nom ?? "Focus")),
    ligne("Durée", r.complete ? `${r.minutes} min` : `${r.minutes} / ${r.minutesPrevues} min`),
  ];
  if (r.salaire > 0) lignes.push(ligne("Salaire", montant(r.salaire, { centimes: true })));
  // RNT-55 : ce qui a changé le salaire se lit sur le ticket, pas seulement son montant.
  if (c) {
    if (c.part !== 1 && c.part > 0) lignes.push(ligne(`Part ${(type?.nom ?? "").toLowerCase()}`, partTexte(c.part)));
    if (Math.abs(c.humeur - 1) > 0.001) lignes.push(ligne("Humeur", `×${dec(c.humeur)}`));
    if (c.burnout) lignes.push(ligne("Burnout", "÷2"));
  }
  if (r.bonus > 0) lignes.push(ligne("Bonus de tenue", montant(r.bonus, { centimes: true })));
  else if (!r.complete) lignes.push(ligne("Bonus de tenue", "perdu"));
  if (r.plaisir) lignes.push(ligne(r.plaisir > 0 ? "Plaisir" : "Fatigue", `${r.plaisir > 0 ? "+" : "−"}${plaisirTexte(r.plaisir)}`));
  if (r.heuresRevision > 0) lignes.push(ligne("Révision du permis", `+${dec(r.heuresRevision, 1)} h`));
  const total = r.salaire + r.bonus;
  // Une séance de sport ne paie pas : son total, c'est le plaisir gagné.
  const totalTexte = total > 0 || r.plaisir <= 0 ? montant(total, { centimes: true }) : `+${plaisirTexte(r.plaisir)} plaisir`;
  const date = new Date(r.debut).toLocaleString("fr-BE", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
  const pf = Z.piece(Z.equipement().finSession);
  const fin = pf?.motif ?? "";
  // GRD-84 : le ruban, le tampon et le sceau prennent les couleurs de la pièce.
  const finStyle = pf ? ` style="--fin1:${esc(pf.couleurs[0])};--fin2:${esc(pf.couleurs[1] ?? pf.couleurs[0])}"` : "";
  return `<div class="fp-ticket-ombre"><div class="fp-ticket" id="recu-ticket" ${fin ? `data-fin="${esc(fin)}"` : ""}${finStyle}>
    <div class="fp-t-tete"><span class="fp-embleme" aria-hidden="true">A</span><b>ASCYRN</b><span class="fp-t-date">${esc(date)}</span></div>
    <hr>${lignes.join("")}<hr>
    <div class="fp-t-total"><b>TOTAL</b><b>${totalTexte}</b></div>
    <p class="fp-t-merci">${r.complete ? "Session tenue jusqu'au bout. Merci." : "Session arrêtée avant la fin."}</p>
  </div></div>`;
}

function partTexte(p) {
  if (Math.abs(p - 0.5) < 0.001) return "½ salaire";
  if (Math.abs(p - 0.25) < 0.001) return "¼ salaire";
  if (Math.abs(p - 0.75) < 0.001) return "¾ salaire";
  return `${Math.round(p * 100)} % du salaire`;
}

function ouvrirRecu(ctx, r, f) {
  document.getElementById("fp-recu")?.remove();
  const type = f.types?.find((t) => t.id === r.type) ?? f.type;
  const total = r.salaire + r.bonus;
  const d = document.createElement("dialog");
  d.id = "fp-recu";
  d.className = "fp-recu";
  d.dataset.recu = r.id;
  d.setAttribute("aria-label", r.complete ? "Session tenue" : "Session arrêtée");
  const eclat = `<div class="fp-eclat" aria-live="polite">${Array.from({ length: 10 }, (_, i) => `<span class="fp-embleme" style="--a:${(i / 10) * 360}deg">A</span>`).join("")}<b>${total > 0 ? `+${montant(total)}` : "Rangé"}</b></div>`;
  // RNT-233 : un reçu plus haut que la fenêtre défile ; « Encaisser » reste collé en bas.
  d.innerHTML = `<div class="fp-recu-cadre">
      <div class="ticket-defile fp-recu-defile"><div class="fp-recu-scene">${ticket(r, type)}${eclat}</div></div>
      <button class="bouton" data-fp="encaisser">${total > 0 ? `Encaisser ${montant(total)}` : "Ranger le reçu"}</button>
    </div>`;
  let parti = false;
  d.addEventListener("click", (ev) => {
    ev.stopPropagation();
    if (!ev.target.closest("[data-fp=encaisser]") || parti) return;
    parti = true;
    ev.target.closest("button").disabled = true;
    navigator.vibrate?.([12, 40, 18]);
    d.classList.add("encaisse");
    const reduit = matchMedia("(prefers-reduced-motion: reduce)").matches;
    setTimeout(() => {
      ecrireVu(r.id);
      d.classList.add("sort");
      setTimeout(() => { d.close(); d.remove(); }, 220);
    }, reduit ? 300 : 950);
  });
  d.addEventListener("cancel", (ev) => ev.preventDefault()); // comme le plein écran de l'iPhone : on encaisse pour sortir
  document.body.append(d);
  d.showModal();
  d.querySelector("[data-fp=encaisser]").focus({ preventScroll: true });
}
