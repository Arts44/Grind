// ══════════════════════════════════════════════════════════════════════
//  Course (D445, 1.20) : EcranCourse.swift.
//
//  Tout vient du tableau « circuits » du moteur (TableauCircuits.swift),
//  le même que l'iPhone : le pilote et sa licence, rouler ici (journée
//  piste), les séries de la semaine (s'inscrire, calendrier, classement),
//  les derniers résultats, les circuits du monde. Les gestes partent dans
//  la famille « circuits ».
//  D446 : l'onglet Écurie (pilotes engagés, mécanos, sponsors) ; une série
//  peut être courue par un pilote de l'écurie.
//  D452 (docs/recherches/course.md : Gran Turismo, F1 Manager) : en haut,
//  la chose à faire (la prochaine manche, sinon réserver une session) ou,
//  en piste, l'écran en direct (Rentrer au stand toujours visible) ; tout
//  avant de payer (le jour et son tarif, les tours estimés, le risque) ;
//  les résultats en podium ; l'onglet Records (par circuit, par voiture).
//  D465 : l'onglet Séries en cinq cartes (Circuit, Rallye, NASCAR, Drift,
//  Karting), chacune vers sa page ; Rouler sur un rallye (les spéciales, les
//  reconnaissances avec le copilote), sur un lieu de drift, au karting avec
//  son propre kart.
// ══════════════════════════════════════════════════════════════════════
import { montant, esc } from "../format.js?v=38a94b47";
import { entetePousse, carte, ligne, bouton, petit, segment, rail, vide, jaugeFine, lienJoueur, lienPilote } from "../ui.js?v=38a94b47";
import { etatDe } from "./immobilier.js?v=38a94b47";
import { traceDe, positionTrace, svgCarte, svgTrace, svgVignette, placerPions, zonesDe, zonesFiche } from "../trace-circuit.js?v=38a94b47"; // D498 : le seul composant de tracé (D469 : © OpenStreetMap contributors, ODbL)
export { traceDe, positionTrace, blocDirect }; // blocDirect : le harnais des captures (scripts/d498-captures)
import { chezToi, decalage } from "../fuseau.js?v=38a94b47";
// D487 (1.19.58-59) : les écrans de l'écurie (le marché, la fiche, les sponsors et la contre-offre, la livrée, les pièces, le
// bureau d'études, la seconde voiture, les constructeurs) : course-ecurie.js.
import { accueilD487, blocMarche, blocFichePilote, blocSponsorsD487, blocOffre, blocLivree, blocBureau, blocStock, blocConcevoir, blocPieces, blocSeconde, blocSponsoring, blocNom, blocConstructeurs, actionsEcurie } from "./course-ecurie.js?v=38a94b47"; // D485 : l'heure du monde, et la tienne quand elle diffère

const vue = (p) => etatDe(p, "course", { onglet: "piste", circuit: null, vehicule: null, formule: "1h", tousVehicules: false, voiture: {}, pilote: {}, nomEcurie: "", instructeur: false, reglages: {}, monKart: null });
const DISC = { kart: "Karting", coupe: "Coupe", gt4: "GT4", gt3: "GT3", endurance: "Endurance", monoplace: "Monoplace", moto: "Moto" };
// D465 : les groupes à l'écran (ReglesCircuits.nomGroupe) et leurs pastilles.
const GROUPES = { circuit: "Circuit", rallye: "Rallye", nascar: "NASCAR", drift: "Drift", karting: "Karting" };
const ICONES = { circuit: "🏁", rallye: "⛰", nascar: "⭕", drift: "💨", karting: "🏎" };
const etiquette = (s) => (s.groupe && s.groupe !== "circuit" ? GROUPES[s.groupe] : DISC[s.discipline] ?? s.discipline);
const heure = (d) => new Date(d).toLocaleString("fr-BE", { weekday: "short", day: "numeric", hour: "2-digit", minute: "2-digit" });
/** D485 (Arthur, question 12) : « Dim. 15:00 · 9:00 chez toi » : l'heure du monde, puis la tienne quand elle diffère. */
export const heureCourse = (m) => {
  if (!m?.heure) return heure(m?.date);
  const ici = chezToi(enMs(m.date), m.minutesMonde);
  return ici ? `${m.heure} · ${ici}` : m.heure;
};

function blocPilote(t, v) {
  const p = t.pilote;
  // 1.19.57 (Arthur : pas deux écrans pour la même chose) : la prochaine licence, ses conditions et sa théorie sont dans
  // Permis › En course ; ici, un lien, et le bouton de l'examen pratique (sur un circuit, onglet Rouler).
  const lic = `<div class="co-section">${bouton("Licences de pilote", "", { genre: "secondaire", page: "permis", p: { famille: "course" } })}
      ${p.examenOuvert && v.onglet !== "piste" ? `<div>${petit("Passer l'examen sur un circuit", "allerRouler", { plein: true, donnees: { id: "" } })}</div>` : ""}</div>`;
  return carte(`<div class="co-pilote">
      <div class="co-niveau"><span class="chiffres">${p.niveau}</span><span class="aide">/ 100</span></div>
      <div class="co-pilote-corps"><div class="titre">Ton niveau de pilote</div>
        ${rail(p.niveau / 100)}
        <div class="aide">${p.licence ? `Licence ${esc(p.licence)}` : "Sans licence"} · ${p.tours} tours · ${p.courses} courses · ${p.podiums} podiums${p.titres ? ` · ${p.titres} titres` : ""}</div>
      </div></div>${lic}`, { pad: true });
}

// D452 : « 12:34 » (ou « 1 h 05 ») : le temps qui reste.
const reste = (sec) => {
  const x = Math.max(0, Math.round(sec));
  const h = Math.floor(x / 3600), m = Math.floor((x % 3600) / 60), s = x % 60;
  return h ? `${h} h ${String(m).padStart(2, "0")}` : `${m}:${String(s).padStart(2, "0")}`;
};

/** Une date du moteur : les tableaux la donnent en millisecondes (PontWeb, millisecondsSince1970) ; Date.parse ne lit que du texte. */
const enMs = (v) => (typeof v === "number" ? v : Date.parse(v));
// ══ D469 : le direct (DirectCourse.swift, CourseDirect.swift) ═══════════
// Le moteur a tout calculé (les tours à venir, leurs secteurs, la manche de chacun) : ici, on interpole à l'heure, au plus dix
// fois par seconde (requestAnimationFrame borné), seulement quand la carte est à l'écran et l'onglet visible.

const maintenantMs = () => window.__grind?.maintenant?.() ?? Date.now();
/** « 1:23,4 » : le chrono du tour en cours, au dixième. */
const chronoDixieme = (s) => {
  const d = Math.floor(Math.max(0, s) * 10), m = Math.floor(d / 600), r = d % 600;
  return m ? `${m}:${String(Math.floor(r / 10)).padStart(2, "0")},${r % 10}` : `${Math.floor(r / 10)},${r % 10}`;
};
/** « 1:58,321 » : un chrono au millième (MoteurEconomie.texteChrono3). */
const chrono3 = (s) => {
  const ms = Math.round(s * 1000), m = Math.floor(ms / 60000), r = ms % 60000;
  const x = `${String(Math.floor(r / 1000)).padStart(2, "0")},${String(r % 1000).padStart(3, "0")}`;
  return m ? `${m}:${x}` : x;
};
const chronoLong = (s) => (s < 3600 ? chrono3(s) : `${Math.floor(s / 3600)} h ${String(Math.floor((s % 3600) / 60)).padStart(2, "0")} min ${String(Math.round(s % 60)).padStart(2, "0")} s`);
/** « +0,312 », « −0,840 » : l'écart en direct. */
const texteEcart = (x) => `${x < 0 ? "−" : "+"}${Math.abs(x).toFixed(3).replace(".", ",")}`;
const note1 = (x) => (Math.round(x * 10) / 10).toString().replace(".", ",");
const NOM_COULEUR = { mauve: "meilleur de la session", vert: "ton meilleur", jaune: "plus lent" }; // D472 : mauve, le meilleur de la session

/** D472 : la part de la longueur de chaque secteur d'un tour (les vrais secteurs du circuit, sinon égaux) : TourDirect.longueurs. */
export function longueursSecteurs(tour) {
  const n = Math.max(1, tour.secteurs.length);
  return tour.parts?.length === n ? tour.parts : Array(n).fill(1 / n);
}
const somme = (l) => l.reduce((a, b) => a + b, 0);
/** Où en est un tour à `t` (ms) : TourDirect.instant (D472 : chaque secteur a sa longueur). */
export function instantTour(tour, t) {
  const s = tour.secteurs, n = Math.max(1, s.length), l = longueursSecteurs(tour);
  const e = Math.min(Math.max(0, (t - enMs(tour.debut)) / 1000), tour.temps);
  let cumul = 0, k = 0;
  while (k < n - 1 && e > cumul + s[k]) { cumul += s[k]; k += 1; }
  const dans = s[k] > 0 ? Math.min(1, (e - cumul) / s[k]) : 0;
  const f = Math.min(1, somme(l.slice(0, k)) + dans * l[k]);
  let ecart = null;
  const r = tour.reference;
  if (r && r.length === n) {
    let kr = 0, avant = 0;
    while (kr < n - 1 && f > avant + l[kr]) { avant += l[kr]; kr += 1; }
    const part = l[kr] <= 0 ? 0 : Math.min(1, Math.max(0, (f - avant) / l[kr]));
    ecart = e - (somme(r.slice(0, kr)) + part * r[kr]);
  }
  return { ecoule: e, fraction: f, secteur: k, ecart };
}
export function secteursFinis(tour, t) {
  let e = (t - enMs(tour.debut)) / 1000, k = 0;
  for (const x of tour.secteurs) { if (e >= x) { k += 1; e -= x; } else break; }
  return k;
}
/** MancheDirect.progression : les tours faits plus la part du tour en cours ; arrivé ; abandonné. */
export function progression(m, k, t) {
  const x = m.concurrents[k], debut = enMs(m.debut);
  if (m.drift) {
    const d = m.drift;
    let faits = 0;
    x.tours.forEach((_, p) => {
      const e = (t - (debut + (p * d.pilotes + k) * d.passageSec * 1000)) / 1000;
      faits += e >= d.passageSec ? 1 : e > 0 ? e / d.passageSec : 0;
    });
    return { tours: faits, arrive: faits >= x.tours.length, abandon: false };
  }
  if (m.departs?.length) { // D485 (A) : le rallye du week-end : chaque étape part à son heure
    const dp = m.departs.map(enMs), at = (j) => dp[Math.min(j, dp.length - 1)];
    let faits = 0;
    for (let j = 0; j < x.tours.length; j += 1) {
      const e = (t - at(j)) / 1000, d = x.tours[j];
      if (e >= d) faits += 1; else { faits += Math.max(0, e) / Math.max(0.001, d); break; }
    }
    const finX = x.tours.length ? at(x.tours.length - 1) + x.tours[x.tours.length - 1] * 1000 : debut, fini = t >= finX;
    return { tours: faits, arrive: fini && !x.abandon, abandon: fini && x.abandon };
  }
  let e = (t - debut) / 1000, faits = 0;
  for (const d of x.tours) { if (e >= d) { faits += 1; e -= d; } else { faits += Math.max(0, e) / Math.max(0.001, d); break; } }
  const total = x.tours.reduce((a, b) => a + b, 0), fini = (t - debut) / 1000 >= total;
  return { tours: faits, arrive: fini && !x.abandon, abandon: fini && x.abandon };
}
/** D485 : MancheDirect.tempsCourse : le temps de course à `t` (un rallye du week-end : le temps en spéciale seulement). */
export function tempsCourse(m, k, t) {
  const x = m.concurrents[k]?.tours ?? [];
  if (!m.departs?.length) return Math.min(Math.max(0, (t - enMs(m.debut)) / 1000), somme(x));
  const dp = m.departs.map(enMs);
  return x.reduce((s, d, j) => s + Math.min(d, Math.max(0, (t - dp[Math.min(j, dp.length - 1)]) / 1000)), 0);
}
/** D485 (A) : MancheDirect.etapeA : l'étape en cours (attente false) ou la prochaine (attente true) ; null : toutes courues. */
export function etapeA(m, t) {
  if (!m.departs?.length) return null;
  const dp = m.departs.map(enMs);
  for (let j = 0; j < dp.length; j += 1) {
    const fin = Math.max(dp[j], ...m.concurrents.filter((x) => j < x.tours.length).map((x) => dp[j] + x.tours[j] * 1000));
    if (t < dp[j]) return { indice: j, attente: true };
    if (t < fin) return { indice: j, attente: false };
  }
  return null;
}
export function noteDrift(m, k, t) {
  const d = m.drift, notes = m.concurrents[k]?.notes;
  if (!d || !notes) return null;
  const faites = notes.filter((_, p) => t >= enMs(m.debut) + (p * d.pilotes + k + 1) * d.passageSec * 1000);
  return faites.length ? Math.max(...faites) : null;
}
/** D472 : l'heure (s depuis le départ) où le concurrent `k` est passé à `d` tours : MancheDirect.ecoule. */
const ecouleA = (m, k, d) => {
  const x = m.concurrents[k].tours, e = Math.max(0, Math.floor(d));
  return e >= x.length ? somme(x) : somme(x.slice(0, e)) + (d - e) * x[e];
};
/** D472 : l'écart au premier (« +3,421 », « 1 tour ») : MancheDirect.texteEcart ; le premier, un abandon, le drift : null. */
export function texteEcartPremier(m, k, t, ordre) {
  if (m.drift || !ordre.length || k === ordre[0]) return null;
  const premier = ordre[0], p = progression(m, k, t), q = progression(m, premier, t);
  if (p.abandon) return null;
  const tot = (i) => somme(m.concurrents[i].tours);
  let sec;
  if (p.arrive && q.arrive) sec = tot(k) - tot(premier);
  else {
    const retard = Math.floor(q.tours - p.tours);
    if (retard >= 1 && m.discipline !== "rallye") return retard === 1 ? "1 tour" : `${retard} tours`;
    sec = Math.max(0, tempsCourse(m, k, t) - ecouleA(m, premier, p.tours)); // D485 : le temps en spéciale
  }
  const ms = Math.round(sec * 1000), mi = Math.floor(ms / 60000), r = ms % 60000;
  const s3 = String(r % 1000).padStart(3, "0");
  return `+${mi > 0 ? `${mi}:${String(Math.floor(r / 1000)).padStart(2, "0")},${s3}` : `${Math.floor(r / 1000)},${s3}`}`;
}
/** MancheDirect.classement : les indices des concurrents, du premier au dernier. */
export function classementDirect(m, t) {
  const k = m.concurrents.map((_, i) => i);
  if (m.drift) {
    return k.sort((a, b) => {
      const na = noteDrift(m, a, t) ?? -1, nb = noteDrift(m, b, t) ?? -1;
      if (na !== nb) return nb - na;
      if (m.concurrents[a].moi !== m.concurrents[b].moi) return m.concurrents[a].moi ? -1 : 1;
      return a - b;
    });
  }
  const p = k.map((i) => progression(m, i, t));
  const total = (i) => m.concurrents[i].tours.reduce((a, b) => a + b, 0);
  return k.sort((a, b) => {
    const x = p[a], y = p[b];
    if (x.abandon !== y.abandon) return x.abandon ? 1 : -1;
    if (x.arrive && y.arrive) return total(a) !== total(b) ? total(a) - total(b) : (m.concurrents[a].moi ? -1 : m.concurrents[b].moi ? 1 : 0);
    if (x.tours !== y.tours) return y.tours - x.tours;
    return a - b;
  });
}

const casesSecteurs = (tour, finis, textes = true) => `<div class="co-secteurs">${Array.from({ length: tour?.secteurs?.length ?? 3 }, (_, k) => {
  const fini = tour && k < finis;
  return `<span class="co-secteur${fini ? ` co-s-${tour.couleurs[k]}` : ""}" title="${fini ? NOM_COULEUR[tour.couleurs[k]] : ""}">${fini && textes ? esc(tour.textesSecteurs[k]) : `S${k + 1}`}</span>`;
}).join("")}</div>`;
const jaugePneus = (tours, max) => {
  const r = Math.max(0, 1 - tours / Math.max(1, max));
  return `<div class="co-jauge-pneus"><span class="aide">Pneus</span>${rail(r, r > 0.5 ? "var(--gain)" : r > 0.2 ? "var(--or, #E3C46B)" : "var(--perte)")}<span class="chiffres">${Math.round(r * 100)} %</span></div>`;
};
const ligneTour = (x) => `<div class="co-ligne-tour"><span class="aide">${esc(x.nom ?? String(x.numero))}</span><span class="chiffres${x.meilleur ? " co-meilleur" : ""}${x.mauve ? " co-mauve" : ""}">${esc(x.texte)}${x.arret ? `<span class="aide" title="Arrêt au stand : ${esc(x.arret)}"> · stand</span>` : ""}</span>${casesSecteurs(x, x.secteurs.length, false)}</div>`;
const tableauTours = (titre, tours, legende) => (tours.length
  ? `<details class="co-repli co-tableau-tours"><summary class="libelle">${esc(titre)} · ${tours.length}</summary>${tours.map(ligneTour).join("")}<div class="aide">${legende}</div></details>` : "");

/** Ce que l'animation lit : la session et la manche à l'écran. */
const direct = { session: null, manche: null };

/** D452, D469 : la session en cours, en direct : la mini-carte, le chrono du tour, l'écart, les secteurs, les pneus, le tableau des tours. */
function blocDirect(x) {
  direct.session = x;
  const fin = enMs(x.fin);
  const t = maintenantMs();
  const tombes = (x.aVenir ?? []).filter((y) => enMs(y.fin) <= t);
  const faits = [...tombes].reverse().concat(x.toursFaits ?? []);
  const meilleur = faits.length ? Math.min(...faits.map((y) => y.temps)) : null;
  const record = x.recordBattu && x.nombreTours ? `<span class="co-record">Record personnel battu</span>` : x.record ? `Ton record ${esc(x.record)}` : "Premier passage ici";
  const trace = traceDe(x.trace);
  // Course fidèle : le cadre de la session montre une vue à la fois (chrono, courbe, secteurs, carte), gardée par appareil.
  const lue = lireVue("course.vueSession"), vu = VUES_SESSION.some(([v]) => v === lue) ? lue : "chrono";
  const cadre = {
    chrono: `<div class="co-direct-haut">
        ${svgCarte(trace, [{ moi: true }], { taille: "mini" })}
        <div class="co-direct-chrono">
          <div class="aide" data-tour>—</div>
          <div class="chiffres co-chrono" data-chrono>0,0</div>
          <div class="chiffres co-ecart" data-ecart></div>
          <div data-secteurs>${casesSecteurs(null, 0)}</div>
        </div>
      </div>`,
    courbe: `<div class="co-courbe-ecart cf-courbe-grande" data-courbe aria-hidden="true"></div>`,
    secteurs: faits.length ? `<div>${faits.slice(0, 12).map(ligneTour).join("")}</div>` : `<div class="aide">Les secteurs s'affichent à la fin de ton premier tour.</div>`,
    carte: `<div class="cf-carte-grande">${svgCarte(trace, [{ moi: true }], { zones: zonesDe(x.serie), legende: true })}</div>`, // D498 suite : la catégorie du véhicule (F1, F2 : les zones)
  }[vu];
  const corps = x.reco ? `<div class="aide co-fort co-vif">🗺 ${esc(x.reco)}</div>
      <div class="co-chiffres"><div><span class="chiffres" data-reste>${reste(x.restantSec)}</span><span class="aide">reste</span></div></div>
      ${rail(x.part)}` : `${cadre}
      ${pilulesVues(VUES_SESSION, vu, "course.vueSession")}
      <div class="co-chiffres">
        <div><span class="chiffres" data-tours>${x.nombreTours + tombes.length}</span><span class="aide">tours</span></div>
        <div><span class="chiffres">${meilleur ? chrono3(meilleur) : "—"}</span><span class="aide">meilleur</span></div>
        <div><span class="chiffres" data-reste>${reste(x.restantSec)}</span><span class="aide">reste</span></div>
      </div>
      ${x.pneusAvant != null && x.pneusMax ? `<div data-pneus>${jaugePneus(x.pneusAvant + x.nombreTours + tombes.length, x.pneusMax)}</div>` : ""}
      <div class="aide">${record}${x.toursRestants > 0 ? ` · encore ${x.toursRestants} tours environ` : ""}${x.accident ? " · Accrochage : la session s'arrête là." : ""}</div>`;
  return carte(`<div class="co-section co-direct" id="co-direct" data-fin="${fin}">
      <div class="co-serie-tete"><div class="titre">En piste · ${esc(x.circuitNom)}</div><span class="co-disc co-vif">${x.finie ? "Fini" : "En direct"}</span></div>
      <div class="aide">${esc(x.vehicule)} · ${esc(x.formule)}${x.instructeur ? " · avec un instructeur" : ""}</div>
      ${x.briefingJusqua && enMs(x.briefingJusqua) > t ? `<div class="aide">Briefing de sécurité jusqu'à ${new Date(enMs(x.briefingJusqua)).toLocaleTimeString("fr-BE", { hour: "2-digit", minute: "2-digit" })} : les tours partent après.</div>` : ""}
      ${x.examen ? `<div class="aide co-fort">${esc(x.examen)}</div>` : ""}
      ${x.meteo ? `<div class="aide co-fort co-meteo">☂ ${esc(x.meteo)}</div>` : ""}
      ${corps}
      ${bouton(`<span class="co-long">Rentrer au stand</span><span class="co-court">Au stand</span>`, "stand", { genre: "secondaire", desactive: x.finie })}
      <div class="aide">Pendant la session, tu restes au circuit : pas de trajet, pas de session de travail. Rentrer plus tôt ne rembourse rien.</div>
    </div>`, { pad: true });
}

/** D472 : la météo qui tourne (dite quand elle tourne) et l'arrêt au stand : les pneus à monter, le temps perdu ; fait, ce qui a
 *  été monté. Le tour se met à jour à chaque image (`data-arret-tour`). */
function blocStand(m, t, v) {
  const moi = m.concurrents.findIndex((c) => c.moi);
  const ou = moi >= 0 ? Math.floor(progression(m, moi, t).tours) : 0;
  const ch = m.changement && ou + 1 >= m.changement.tour
    ? `<div class="aide co-fort co-meteo">☂ ${esc(m.changement.meteo)} depuis le tour ${m.changement.tour} · ${esc(minuscule(m.changement.pneus))} conseillés</div>` : "";
  const a = m.arret;
  if (!a) return ch;
  // D477 : plusieurs arrêts : ceux déjà faits, puis le bouton pour le suivant (un par tour au plus).
  const faits = (a.faits ?? []).length ? a.faits.map((f, i) => `<div class="aide">Arrêt au stand au tour ${f} : ${esc(minuscule(a.montes?.[i] ?? "pneus neufs"))}</div>`).join("")
    : a.fait ? `<div class="aide">Arrêt au stand au tour ${a.fait} : ${esc(minuscule(a.monte ?? "pneus neufs"))}</div>` : "";
  if (t >= enMs(m.fin) || ou + 1 > a.dernierTour || m.concurrents[moi]?.abandon || (a.faits ?? []).includes(ou + 1)) return ch + faits;
  const choisis = (v.pneusArret && a.pneus.some((x) => x.id === v.pneusArret) ? v.pneusArret : null) ?? a.pneus.find((x) => x.conseille)?.id ?? a.pneus[0]?.id;
  return `${ch}${faits}<div class="co-pneus"><div class="libelle">Arrêt au stand · environ ${Math.round(a.perteSec)} s</div>
      ${selecteurPneus(a.pneus, choisis, "choisirPneusArret", { alerte: a.regle ?? "" })}
      ${bouton(`<span class="co-long">S'arrêter à la fin du tour <span data-arret-tour>${ou + 1}</span></span><span class="co-court">Au stand</span>`, "arretStand", { genre: "secondaire", donnees: { pneus: choisis ?? "" }, desactive: !choisis })}
      <div class="aide">Au départ : ${esc(minuscule(a.depart))}. Autant d'arrêts que tu veux, chacun coûte son temps ; les pilotes simulés s'arrêtent chacun à leur tour quand la météo tourne.</div></div>`;
}

/** Une image du direct : la session (le tour en cours) et la manche (chacun à sa place). */
function imageDirect(t) {
  const el = document.getElementById("co-direct");
  const x = direct.session;
  if (el && x && !x.reco) {
    const tombes = (x.aVenir ?? []).filter((y) => enMs(y.fin) <= t);
    const courant = x.finie ? null : (x.aVenir ?? []).find((y) => enMs(y.debut) <= t && t < enMs(y.fin));
    const i = courant ? instantTour(courant, t) : null;
    const rien = () => document.createElement("span"); // la vue « Chrono » n'est pas forcément à l'écran
    (el.querySelector("[data-tour]") ?? rien()).textContent = courant ? `Tour ${courant.numero}` : x.finie ? "Retour au stand" : "Sortie des stands";
    (el.querySelector("[data-chrono]") ?? rien()).textContent = chronoDixieme(i?.ecoule ?? 0);
    const ec = el.querySelector("[data-ecart]") ?? rien();
    ec.textContent = i?.ecart != null ? texteEcart(i.ecart) : "Pas encore de tour de référence";
    ec.className = `chiffres co-ecart${i?.ecart != null ? (i.ecart < 0 ? " co-e-vert" : " co-e-jaune") : " aide"}`;
    majHtml(el.querySelector("[data-secteurs]"), casesSecteurs(courant, courant ? secteursFinis(courant, t) : 0));
    dessinerCourbe(el.querySelector("[data-courbe]"), courant, t); // D485 : la courbe de l'écart pendant le tour
    el.querySelector("[data-tours]").textContent = String(x.nombreTours + tombes.length);
    placerPions(el, traceDe(x.trace), [{ fraction: i?.fraction ?? 0 }]);
  }
  if (el) {
    const r = el.querySelector("[data-reste]");
    if (r) r.textContent = reste((Number(el.dataset.fin) - t) / 1000);
  }
  const em = document.getElementById("co-manche");
  const m = direct.manche;
  if (em && m) imageMancheFidele(em, m, t);
}

/** D485 (piste 3 de la maquette, retenue par Arthur) : la courbe de ton écart au meilleur tour pendant le tour en cours (sous la
 *  ligne : tu gagnes, en vert ; au-dessus : tu perds, en jaune), avec les lignes des secteurs ; échantillonnée à 40 points. */
export function pointsCourbe(tour, t, n = 40) {
  if (!tour?.reference) return [];
  const debut = enMs(tour.debut), e = Math.min(Math.max(0, (t - debut) / 1000), tour.temps);
  const l = [];
  for (let k = 0; k <= n; k += 1) {
    const x = instantTour(tour, debut + (e * k / n) * 1000);
    if (x.ecart != null) l.push([x.fraction, x.ecart]);
  }
  return l;
}
function dessinerCourbe(el, tour, t) {
  if (!el) return;
  const l = pointsCourbe(tour, t);
  if (l.length < 2) { if (el.dataset.vide !== "1") { el.innerHTML = ""; el.dataset.vide = "1"; } return; }
  el.dataset.vide = "0";
  const W = 300, H = 56, m = Math.max(0.2, ...l.map((p) => Math.abs(p[1])));
  const X = (f) => (f * W).toFixed(1), Y = (e) => (H / 2 + (e / m) * (H / 2 - 4)).toFixed(1);
  const d = l.map((p, i) => `${i ? "L" : "M"}${X(p[0])} ${Y(p[1])}`).join(" ");
  const fin = l[l.length - 1];
  const parts = longueursSecteurs(tour);
  let cumul = 0;
  const reperes = parts.slice(0, -1).map((p) => { cumul += p; return `<line class="co-courbe-sep" x1="${X(cumul)}" x2="${X(cumul)}" y1="0" y2="${H}"/>`; }).join("");
  el.innerHTML = `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none"><line class="co-courbe-zero" x1="0" x2="${W}" y1="${H / 2}" y2="${H / 2}"/>${reperes}
    <path class="co-courbe-aire ${fin[1] < 0 ? "co-e-vert" : "co-e-jaune"}" d="${d} L${X(fin[0])} ${H / 2} L${X(l[0][0])} ${H / 2} Z"/><path class="co-courbe-ligne ${fin[1] < 0 ? "co-e-vert" : "co-e-jaune"}" d="${d}"/></svg>`;
}

/** D452, D469 : l'animation du direct, bornée à dix images par seconde ; arrêtée quand le direct n'est plus à l'écran ; la page
 *  se redessine toutes les 5 s pendant une session (de nouveaux tours d'avance), toutes les 30 s pendant une manche. */
let directBoucle = null;
/** La carte du direct est-elle à l'écran (même partiellement) ? Sinon, pas d'image : la batterie compte. */
const aLEcran = (el) => { const r = el.getBoundingClientRect(); return r.bottom > 0 && r.top < (window.innerHeight || 800); };
function directAVue() {
  if (typeof window === "undefined" || directBoucle) return;
  let derniere = 0, rafraichi = maintenantMs();
  const cible = () => document.getElementById("co-direct") ?? document.getElementById("co-manche");
  const pas = (ms) => {
    const el = cible();
    if (!el) { directBoucle = null; direct.session = null; direct.manche = null; return; }
    if (ms - derniere >= 100 && document.visibilityState === "visible" && aLEcran(el)) {
      derniere = ms;
      const t = maintenantMs();
      imageDirect(t);
      const periode = document.getElementById("co-direct") ? 5000 : 30000;
      const finS = Number(document.getElementById("co-direct")?.dataset.fin ?? Infinity);
      const finM = direct.manche ? enMs(direct.manche.fin) : Infinity;
      const passe = (t >= finS && rafraichi < finS) || (t >= finM && rafraichi < finM);
      if ((t - rafraichi >= periode || passe) && !document.querySelector("dialog[open]")) { rafraichi = t; window.__grind?.rafraichir?.(); }
    }
    directBoucle = requestAnimationFrame(pas);
  };
  directBoucle = requestAnimationFrame(pas);
}

const PODIUM = { 1: "co-p1", 2: "co-p2", 3: "co-p3" };
/** D452 (recherches) : les résultats en podium clair (P1, P2, P3 en or, argent, bronze). */
function blocResultats(t) {
  if (!t.resultats.length) return vide("Pas encore de course : inscris-toi à une série.");
  // D477 : chaque manche courue ouvre son détail (classement complet, tour par tour, événements).
  // D485 E : la place en pastille (or, argent, bronze) d'abord.
  const corps = (r) => `${pastille(r.position, "—").replace("co-pos", "co-pos co-pos-grand")}<div class="co-ecurie-corps"><div class="titre">${esc(r.titre)}</div><div class="aide">${esc(r.detail)}</div></div>${r.id ? `<span class="co-chev" aria-hidden="true">›</span>` : ""}`;
  return carte(`<div class="co-section">${t.resultats.map((r) => (r.id
    ? `<button class="co-ecurie-ligne co-resultat co-lien" data-action="ouvrir" data-page="courseManche" data-p='${esc(JSON.stringify({ id: r.id }))}'>${corps(r)}</button>`
    : `<div class="co-ecurie-ligne co-resultat">${corps(r)}</div>`)).join("")}</div>`, { pad: true });
}

/** D458 : les records : tes records du monde, puis une ligne par circuit (ses records, le tien) vers sa fiche. */
function blocRecords(t) {
  const tous = [...t.ici, ...t.ailleurs].sort((a, b) => (!a.monRecord - !b.monRecord) || a.villeNom.localeCompare(b.villeNom) || a.nom.localeCompare(b.nom));
  const miens = (t.mesRecords ?? []).length ? carte(`<div class="co-section"><div class="titre">Tes records du monde</div>${t.mesRecords.map((x) => `<div class="aide co-fort">⏱ ${esc(x)}</div>`).join("")}</div>`, { pad: true }) : "";
  return `${miens}${carte(tous.map((c) => ligne({ titre: esc(c.nom), vignette: vignetteCircuit(c), // D498 suite : le tracé en vignette
    detail: `${esc(c.villeNom)} · ${c.records.length ? `${c.records.length} records` : "pas de record"}${c.records.some((x) => x.moi) ? " · dont à toi" : ""}`,
    valeur: c.monRecord ? esc(c.monRecord) : "", page: "courseCircuit", p: { id: c.id } })).join(""))}`;
}

/** D498 suite (Arthur, 28/11) : la vignette d'un circuit dans une liste : son tracé en petit (un rallye : sa première spéciale). */
function vignetteCircuit(c) {
  if (c.discipline === "rallye") return c.speciales?.length ? svgVignette(traceDe(c.speciales[0].id, true)) : "";
  return svgVignette(traceDe(c.id.startsWith("karting:") ? "karting" : c.id));
}

/** D498 (Arthur, 28/11) : la vignette d'une manche du calendrier (son tracé, piste blanche) ; rien sans tracé connu. */
const vignetteManche = (m) => (m.trace && traceDe(m.trace).id === m.trace ? `<span class="co-manche-trace">${svgVignette(traceDe(m.trace))}</span>` : "");

/** D498 : le tracé en tête de la fiche : la carte du circuit (les virages, le DRS et le speed trap de la F1 et de la F2) ;
 *  un rallye : ses spéciales, chacune en version simple. */
function carteTraceFiche(c) {
  if (c.discipline === "rallye") {
    if (!c.speciales?.length) return "";
    return carte(`<div class="tc-grille">${c.speciales.map((x) => `<div class="tc-case">${svgCarte(traceDe(x.id, true), [], { taille: "mini" })}<div class="aide">${esc(x.nom)}</div></div>`).join("")}</div>`, { pad: true });
  }
  const t = traceDe(c.id.startsWith("karting:") ? "karting" : c.id);
  return carte(`<div class="tc-fiche">${svgCarte(t, [], { zones: zonesFiche(t), legende: true })}</div>`, { pad: true }); // toujours les zones (Arthur, 28/11)
}

/** D458 : la fiche d'un circuit : ses records par catégorie (le monde, l'absolu s'il est ailleurs), tes tours, la règle du tour parfait. */
function blocFiche(c, t) {
  const recs = c.records.length ? c.records.map((x) => `<div class="co-record-ligne">${x.speciale ? `<div class="aide co-fort">${esc(x.speciale)}</div>` : ""}<div class="co-manche"><span class="co-fort">${esc(x.nom)}</span><span>${x.ancien ? `<s class="aide chiffres co-ancien">${esc(x.ancien)}</s> ` : ""}<span class="chiffres${x.moi ? " co-fort co-ici" : ""}">${esc(x.chrono)}</span></span></div>
      <div class="aide">${lienJoueur(x.joueur, esc(x.qui), { pseudo: x.qui })}${x.absolu ? ` · ${esc(x.absolu)}` : ""}</div></div>`).join("") // D499 : le détenteur
    : `<div class="aide">Aucun record sourcé ici : le premier tour parfait en course le fixe.</div>`;
  const miens = c.parVoiture.length ? c.parVoiture.map((x) => `<div class="co-manche"><span>${esc(x.vehicule)}</span><span class="chiffres">${esc(x.chrono)}</span></div>`).join("")
    : `<div class="aide">Tu n'y as pas encore roulé : va au circuit, un lieu du plan de ${esc(c.villeNom)}.</div>`;
  const tete = c.discipline === "rallye" ? `${esc(c.villeNom)} · ${c.speciales.length} spéciales · ${esc(c.km)} chronométrés` : `${esc(c.villeNom)} · ${esc(c.km)} · ${c.virages} virages`;
  const pris = (c.occupations ?? []).map((x) => `<div class="aide co-fort co-occupe">🏁 ${esc(x)}</div>`).join(""); // D477
  return `${carteTraceFiche(c)}${carte(`<div class="co-section"><div class="aide">${tete}</div>${pris}${c.meilleureNote ? `<div class="aide co-fort co-vif">${esc(c.meilleureNote)}</div>` : ""}${recs}</div>`, { pad: true })}
    ${carte(`<div class="co-section"><div class="titre">Tes tours ici</div>${miens}${t.reglesRecord ? `<div class="aide">${esc(t.reglesRecord)}</div>` : ""}</div>`, { pad: true })}`;
}

/** D452 suite + D458 : la voiture choisie : l'usure, sa catégorie, ce qui manque pour un tour parfait. Course fidèle : l'état
 *  d'une voiture de course vit sur sa page du garage (l'atelier y est) : ici, un lien ; une voiture de route garde l'atelier. */
function blocVoiture(w, t) {
  const auGarage = (t?.garage ?? []).some((x) => x.id === w.id);
  return `<div class="co-ecurie-ligne"><div class="co-ecurie-corps"><div class="titre">${esc(w.nom)} · ${esc(w.categorie)}</div>
      <div class="aide">${esc(w.usure ?? "Pneus et freins neufs")}</div><div class="aide">${esc(w.tourParfait)}</div></div>
      ${auGarage ? `<button class="petit" data-action="ouvrir" data-page="courseVoiture" data-p='${esc(JSON.stringify({ id: w.id }))}'>Au garage</button>`
        : w.atelier != null ? petit(w.atelier > 0 ? `Atelier · ${montant(w.atelier)}` : "Atelier", "atelier", { donnees: { id: String(w.id) } }) : ""}</div>`;
}

/** D461 : « Pluie l'après-midi » → « pluie l'après-midi ». */
const minuscule = (x) => (x ? x[0].toLowerCase() + x.slice(1) : "");

/** D461 : la météo, lisible avant de réserver : en ce moment (les pneus montés), puis les jours qui viennent. */
function blocMeteo(c, kart) {
  const icone = c.meteoMouillee ? "☂" : "☀";
  return `<div class="co-meteo${c.meteoMouillee ? " co-mouillee" : ""}"><div class="aide${c.meteoMouillee ? " co-fort" : ""}">${icone} ${esc(c.meteo)}${c.meteoMouillee && !kart ? " · pas de record possible" : ""}</div>
      <div class="aide">${(c.prevision ?? []).map((x) => `${esc(x.jour)} : ${esc(minuscule(x.texte))}`).join(" · ")}</div></div>`;
}

/** D461 : la carte des réglages de la voiture choisie pour ce circuit : le résumé, l'avis du mécano ; elle ouvre leur page.
 *  D468 : la confiance. */
function carteReglages(w, c) {
  const g = w.reglages;
  if (!g) return "";
  return ligne({ titre: `Réglages pour ${esc(c.nom)}`, detail: `${esc(g.base ? "Réglage de base · à affiner en roulant" : g.resume)}${g.confiance ? `<br><span class="co-fort co-vif">Confiance ${g.confiance} %</span>` : ""}${g.retour[0] ? `<br>${esc(g.retour[0])}` : ""}`,
    icone: "reglages", page: "courseReglages", p: { circuit: c.id, vehicule: w.id } });
}

/** Course fidèle (Arthur : « un seul sélecteur ») : LE choix des pneus du jeu, au départ (la page du circuit, avant de partir)
 *  et à l'arrêt au stand (le direct) ; les gommes ont leur pastille de couleur (rouge tendre, jaune medium, blanc dur, vert
 *  inter, bleu pluie). `choix` : [{ id, nom, conseille }] ; `donnees` : les data-* de chaque bouton. iPhone : SelecteurPneus. */
export function selecteurPneus(choix, choisi, action, { donnees = {}, alerte = "" } = {}) {
  if (!(choix ?? []).length) return "";
  const d = Object.entries(donnees).map(([k, v]) => ` data-${k}="${esc(String(v))}"`).join("");
  return `<div class="co-pneus"><div class="libelle">Pneus</div>
      <div class="filtres" role="group" aria-label="Pneus">${choix.map((x) => `<button class="filtre" data-action="${action}" data-id="${esc(x.id)}"${d} aria-pressed="${x.id === choisi}"><i class="co-gomme co-g-${esc(x.id)}" aria-hidden="true"></i>${esc(x.nom)}${x.conseille ? " · conseillés" : ""}</button>`).join("")}</div>
      ${choix.length > 1 && choix.some((x) => x.id === "slicks") ? `<div class="aide">Une seule gomme sèche dans cette catégorie, comme en vrai : tendres, medium et durs, c'est en F1, F2, LMP et MotoGP.</div>` : ""}
      ${alerte ? `<div class="aide co-fort co-alerte">⚠ ${esc(alerte)}</div>` : ""}</div>`;
}
const blocPneus = (w, c) => selecteurPneus(w.pneus, w.pneus?.find((x) => x.monte)?.id, "monterPneus", { donnees: { circuit: c.id, vehicule: w.id }, alerte: w.alertePneus });

/** D461 : la page des réglages : cinq curseurs (0 à 10, ce que chacun fait ; D468 : la pression ; le kart a les siens), la météo
 *  et la piste du jour, la confiance et l'avis du mécano, les pneus. L'idéal n'est jamais affiché. */
function blocReglages(t, c, w, v) {
  const g = w.reglages;
  const cle = `${c.id}|${w.id}`;
  const valeurs = v.reglages?.[cle] ?? g.valeurs;
  const change = valeurs.some((x, i) => x !== g.valeurs[i]);
  const base = g.valeurs.map(() => Math.floor(g.crans / 2));
  const liste = g.kart ? (t.curseursKart ?? t.curseurs) : t.curseurs;
  // Course fidèle : la météo une seule fois (en une ligne) et les pneus montés, en lecture : ils se choisissent sur la page du circuit.
  const avis = carte(`<div class="co-section"><div class="aide">${esc([c.meteo, c.temperature, `${g.pneusNom ?? "Pneus"} montés`].filter(Boolean).join(" · "))}</div>
      <div class="co-manche"><span class="libelle">Confiance</span><span class="chiffres co-vif">${g.confiance ?? 0} %</span></div>
      ${rail((g.confiance ?? 0) / 100)}
      <div class="aide">${esc(g.confianceTexte ?? "")}</div>
      ${g.retour.length ? `<div class="libelle">L'avis du mécano</div>${g.retour.map((x) => `<div class="co-avis">🔧 ${esc(x)}</div>`).join("")}` : ""}
      ${g.retourSur ? `<div class="aide">${esc(g.retourSur)}</div>` : ""}</div>`, { pad: true });
  const curseurs = carte(`<div class="co-section co-curseurs">${liste.map((x, i) => `<div class="co-curseur">
      <div class="co-manche"><span class="co-fort">${esc(x.nom)}</span><span class="chiffres co-vif" data-valeur-curseur="${i}">${valeurs[i]} / ${g.crans}</span></div>
      <input type="range" class="co-glissiere" min="0" max="${g.crans}" step="1" value="${valeurs[i]}" data-saisie="reglerCurseur" data-i="${i}" aria-label="${esc(x.nom)}"${g.enPiste ? " disabled" : ""}>
      <div class="co-manche aide"><span>${esc(x.gauche)}</span><span>${esc(x.droite)}</span></div>
      <div class="aide">${esc(x.phrase)}</div></div>`).join("")}</div>`, { pad: true });
  const gestes = `${g.enPiste ? `<div class="aide">Elle est en piste : rentre au stand pour la régler.</div>` : ""}
    <div class="co-boutons">${bouton("Enregistrer", "enregistrerReglages", { desactive: !change || g.enPiste, donnees: { circuit: c.id, vehicule: String(w.id) } })}
      ${bouton("Réglage de base", "reglageDeBase", { genre: "secondaire", desactive: g.enPiste || valeurs.every((x, i) => x === base[i]), donnees: { cle: `${c.id}|${w.id}`, base: base.join(",") } })}</div>`;
  return `${avis}${curseurs}${gestes}`;
}

/** D457 : l'examen de la licence suivante, ici, avec la voiture choisie : un tour sous le temps cible. */
function blocExamen(ex, c, w) {
  return `<div class="co-section"><div class="titre">Examen ${esc(ex.nom)}</div>
      <div class="aide">${w?.cibleExamen ? `Un tour sous ${esc(w.cibleExamen)} avec ${esc(w.nom)}, en ${ex.minutes} min de piste. Raté : nouvel essai dans 3 jours.` : "Il faut ta voiture au circuit."}</div>
      ${ex.refus ? `<div class="aide co-refus">${esc(ex.refus)}</div>` : ""}
      <div>${petit(`Passer l'examen · ${ex.prix ? montant(ex.prix) : "gratuit"}`, "examen", { plein: true, donnees: { licence: ex.licence, circuit: c.id, vehicule: w ? String(w.id) : "" }, desactive: !!ex.refus || !w || !c.surPlace })}</div></div>`;
}

function ligneVehicule(w, choisi) {
  if (w.present) return "";
  const gestes = [w.conduire ? petit(`Conduire · ${esc(w.conduireTexte ?? "")}`, "conduire", { donnees: { id: String(w.id) } }) : "",
    w.porterMode ? petit(`Faire porter · ${montant(w.porterPrix)}`, "porter", { plein: !w.conduire, donnees: { id: String(w.id) } }) : ""].join("");
  return `<div class="co-ecurie-ligne"><div class="co-ecurie-corps"><div class="titre">${esc(w.nom)}</div>
      <div class="aide">${esc(w.refus ?? (w.porterTexte ? `${w.detail} · porte-voitures : ${w.porterTexte}` : w.detail))}</div></div>
      <div class="co-gestes">${gestes}</div></div>`;
}

function blocPiste(t, v) {
  if (t.session && !t.session.finie) return `<p class="aide">Tu es en piste (${esc(t.session.circuitNom)}) : la session est en haut, en direct.</p>`;
  if (!t.ici.length) return carte(`<p class="aide">Tu es en route : rouler se fait sur place.</p>`, { pad: true });
  const c = t.ici.find((x) => x.id === v.circuit) ?? t.ici[0];
  const kart = c.type === "karting";
  const rallye = c.discipline === "rallye"; // D465 : pas de session libre, les reconnaissances
  const presents = c.vehicules.filter((w) => w.present);
  // D465 : au karting, le kart de location sauf si tu choisis le tien.
  const choisi = kart ? presents.find((w) => w.id === v.monKart) : (presents.find((w) => w.id === v.vehicule) ?? presents[0]);
  const loue = kart && !choisi;
  const absents = c.vehicules.filter((w) => !w.present);
  const montres = v.tousVehicules ? absents : absents.slice(0, 3);
  const f = c.formules.find((x) => x.id === v.formule) ?? c.formules[1] ?? c.formules[0];
  const ou = c.surPlace ? `<div class="aide co-ici">Tu es au circuit.</div>`
    : `<div class="co-ecurie-ligne"><div class="co-ecurie-corps"><div class="titre">Tu n'es pas au circuit</div><div class="aide">${esc(c.trajet ?? "On roule sur place.")}</div></div>
        ${c.allerY ? petit("Y aller", "allerCircuit", { plein: true, donnees: { id: c.id } }) : ""}</div>`;
  const liste = `${montres.map((w) => ligneVehicule(w, choisi)).join("")}
      ${absents.length > 3 && !v.tousVehicules ? `<div>${petit(`Tous mes véhicules (${absents.length})`, "tousVehicules")}</div>` : ""}`;
  const karts = presents.length
    ? `<div class="filtres" role="group"><button class="filtre" data-action="choisirKart" data-id="" aria-pressed="${loue}">Kart de location</button>${presents.map((x) => `<button class="filtre" data-action="choisirKart" data-id="${x.id}" aria-pressed="${x.id === choisi?.id}">${esc(x.nom)}</button>`).join("")}</div>`
    : `<div class="aide">Kart de location fourni.</div>`;
  const choixVeh = kart ? `${karts}${liste}`
    : rallye ? `<div class="aide">${presents.length ? `Au parc d'assistance : ${presents.map((x) => esc(x.nom)).join(", ")}.` : "Pour les manches, amène ta voiture de rallye au parc d'assistance."}</div>${liste}`
    : `${presents.length
    ? `<div class="filtres" role="group">${presents.map((x) => `<button class="filtre" data-action="choisirVehicule" data-id="${x.id}" aria-pressed="${x.id === choisi?.id}">${esc(x.nom)}</button>`).join("")}</div>`
    : `<div class="aide">Aucun de tes véhicules n'est au circuit : amènes-en un.</div>`}
      ${montres.map((w) => ligneVehicule(w, choisi)).join("")}
      ${absents.length > 3 && !v.tousVehicules ? `<div>${petit(`Tous mes véhicules (${absents.length})`, "tousVehicules")}</div>` : ""}`;
  const possible = c.surPlace && (kart || !!choisi);
  const fRefus = (c.formules.find((x) => x.id === v.formule) ?? c.formules[1] ?? c.formules[0])?.refus; // D477 : jusqu'à quand le circuit est pris
  // Les sessions : le prix, le prix à l'heure, les tours que la voiture choisie (ou le kart) y fera.
  const tours = loue ? c.toursKart : (choisi?.tours ?? []);
  const usures = loue ? [] : (choisi?.usureFormules ?? []);
  const prix = (x) => (v.instructeur ? x.prixInstructeur : x.prix);
  const sessions = `<div class="co-sessions" role="radiogroup" aria-label="Session">${c.formules.map((x, i) => `<button type="button" class="co-session" role="radio" data-action="choisirFormule" data-valeur="${esc(x.id)}" aria-checked="${x.id === f?.id}">
      <span class="co-session-corps"><span class="titre">${esc(x.nom)}</span><span class="aide">${esc(x.detail)}${i < tours.length ? ` · environ ${tours[i]} tours` : ""}${usures[i] > 0 ? ` · usure ≈ ${montant(usures[i])}` : ""}</span>${x.refus ? `<span class="aide co-refus">Pas maintenant : une manche prend le circuit</span>` : ""}</span>
      <span class="chiffres co-session-prix">${montant(prix(x))}</span></button>`).join("")}</div>`;
  // D452 suite : l'instructeur en option (+50 %, le niveau monte 1,5 fois plus vite).
  const instr = `<div class="filtres" role="group"><button class="filtre" data-action="instructeur" aria-pressed="${!!v.instructeur}">Avec un instructeur · +50 %, niveau ×1,5</button></div>`;
  const dj = t.session ?? null;
  const derniere = t.derniereJournee;
  const resultat = derniere && !dj ? carte(`<div class="co-journee"><div class="titre">Dernière session · ${esc(derniere.vehicule)} · ${esc((t.ici.find((x) => x.id === derniere.circuit) ?? t.ailleurs.find((x) => x.id === derniere.circuit))?.nom ?? "")}</div>
      <div class="co-tours">${t.derniereJourneeTours.slice(-12).map((x, i, a) => `<span class="chiffres${derniere.tours[derniere.tours.length - a.length + i] === Math.min(...derniere.tours) ? " co-meilleur" : ""}">${esc(x)}</span>`).join("")}</div>
      <div class="aide">${derniere.tours.length} tours · ${derniere.accident ? "Accrochage : la session s'est arrêtée là, le véhicule est abîmé." : derniere.recordBattu ? "Record personnel battu." : "Tours chronométrés."}${derniere.meteo === "pluie" ? " Sous la pluie." : derniere.meteo === "humide" ? " Sur piste humide." : ""}</div>
      ${(derniere.retour ?? []).map((x) => `<div class="co-avis">🔧 ${esc(x)}</div>`).join("")}</div>`, { pad: true }) : "";
  return `${dj ? blocDirect(dj) : ""}${carte(`<div class="co-section">
      <div class="filtres" role="group">${t.ici.map((x) => `<button class="filtre" data-action="choisirCircuit" data-id="${esc(x.id)}" aria-pressed="${x.id === c.id}">${esc(x.nom)}</button>`).join("")}</div>
      <div class="aide">${rallye ? `${c.speciales.length} spéciales, courues deux fois · ${esc(c.km)} chronométrés · référence ${esc(c.recordReel)}`
        : `${esc(c.km)} · ${c.virages} virages · record ${esc(c.recordReel)}${c.monRecord ? ` · ton record ${esc(c.monRecord)}` : ""}`}</div>
      ${c.regle ? `<div class="aide">${esc(c.regle)}</div>` : ""}
      ${c.meilleureNote ? `<div class="aide co-fort co-vif">★ ${esc(c.meilleureNote)}</div>` : ""}
      ${ou}
      <div class="aide co-jour">${esc(c.jourTexte)}</div>
      ${(c.occupations ?? []).map((x) => `<div class="aide co-fort co-occupe">🏁 ${esc(x)}</div>`).join("")}
      ${blocMeteo(c, kart)}
      ${c.briefing ? `<div class="aide">${esc(c.briefing)}</div>` : ""}
      ${rallye ? blocRallye(c) : sessions}
      ${choixVeh}
      ${choisi ? blocVoiture(choisi, t) + blocPneus(choisi, c) + carteReglages(choisi, c) : ""}
      ${rallye ? `<div class="aide">${esc(c.risque)}</div>` : `${instr}
      <div class="aide">${esc(c.risque)}${choisi?.chronoEstime ? ` Ton tour attendu : ${esc(choisi.chronoEstime)}.` : ""}</div>
      ${fRefus ? `<div class="aide co-refus" id="co-circuit-pris">${esc(fRefus)}</div>` : ""}
      ${bouton(`En piste · ${montant(f ? prix(f) : 0)}`, "enPiste", { desactive: !possible || !!fRefus, donnees: { circuit: c.id, kart: loue ? "1" : "", formule: f?.id ?? "", vehicule: choisi ? String(choisi.id) : "" } })}`}
      ${c.examen && !kart ? blocExamen(c.examen, c, choisi) : ""}
    </div>`, { pad: true })}${resultat}`;
}

/** D465 : un rallye ici : ses spéciales (courues deux fois), puis les reconnaissances de la semaine avec ton copilote. */
function blocRallye(c) {
  const es = `<div class="co-speciales">${c.speciales.map((x) => `<div class="co-manche"><span>${esc(x.nom)}</span><span class="aide chiffres">${esc(x.km)}</span></div>`).join("")}</div>`;
  const r = c.reco;
  const parc = c.parc ? `<div class="aide co-parc">🔧 ${esc(c.parc)}</div>` : ""; // D469 : le vrai parc d'assistance
  if (!r) return parc + es;
  return `${parc}${es}<div class="co-reco">
      <div class="co-manche"><span class="co-fort">Reconnaissances</span><span class="chiffres co-fort${r.faites >= r.maximum ? " co-ici" : ""}">${r.faites} sur ${r.maximum}</span></div>
      <div class="aide">Une passe : toutes les spéciales à petite vitesse (${r.minutes} min), ton copilote écrit les notes. ${esc(r.effet)}</div>
      ${r.refus ? `<div class="aide">${esc(r.refus)}</div>` : ""}
      ${bouton(`<span class="co-long">Partir en reconnaissance · ${montant(r.prix)}</span><span class="co-court">Reconnaissance · ${montant(r.prix)}</span>`, "reconnaissance", { desactive: !!r.refus, donnees: { id: c.id } })}
    </div>`;
}

/** D465 : l'onglet Séries : une carte par discipline (Circuit, Rallye, NASCAR, Drift, Karting), chacune vers sa page. */
function blocDisciplines(t) {
  if (!(t.disciplines ?? []).length) return carte(t.series.map(ligneSerie).join(""));
  return t.disciplines.map((d) => carte(ligne({ titre: esc(d.nom), icone: ICONES[d.id] ?? "🏁",
    detail: `<span class="${d.inscrit ? "co-fort co-vif" : ""}">${esc(d.resume)}</span><br>${esc(d.echelle)}`, page: "courseDiscipline", p: { id: d.id } }), { classe: "co-discipline" })).join("");
}

/** D452 (des pages courtes) : une série en une ligne (nom, résumé), le détail sur sa page. */
const ligneSerie = (s) => ligne({ titre: esc(s.nom), detail: esc(s.resume), valeur: s.inscrit ? "Inscrit" : esc(etiquette(s)), couleurValeur: s.inscrit ? "or" : "t2", page: "courseSerie", p: { id: s.id } });

/** D465 : la page d'une discipline : comment on y est classé, son échelle, puis ses séries. */
function blocDiscipline(d, t) {
  return `${carte(`<div class="co-section"><div class="titre">${ICONES[d.id] ?? ""} ${esc(d.nom)}</div><div class="aide">${esc(d.regle)}</div><div class="co-fort">${esc(d.echelle)}</div></div>`, { pad: true })}
    ${carte(t.series.filter((s) => s.groupe === d.id).map(ligneSerie).join(""))}`;
}

function carteSerie(s, v) {
  const choisie = v.voiture[s.id] ?? s.vehicules[0]?.id;
  // Inscrit : le calendrier manche par manche ; sinon une ligne (le premier départ, les circuits), pour tenir en deux écrans.
  const cal = !s.inscrit ? (!s.ouverte ? "" : `<div class="aide">Départ ${esc(heureCourse(s.calendrier[0]))} · ${esc([...new Set(s.calendrier.map((m) => m.circuit))].join(", "))}</div>`) : s.calendrier.map((m) => `<div class="co-manche">${vignetteManche(m)}<span>${m.numero}. ${esc(m.circuit)}${m.villeNom ? `, ${esc(m.villeNom)}` : ""}</span>
      <span class="aide">${m.resultat ? esc(m.resultat) : esc(heureCourse(m))}${m.meteo ? ` · ${esc(m.meteo)}` : ""}</span></div>${!m.resultat && m.etapes ? `<div class="aide co-etapes">${m.etapes.map(esc).join(" · ")}</div>` : ""}`).join("");
  const cl = s.classement.length ? `<div class="co-classement">${s.classement.map((x, i) => `<div class="co-classe${x.moi ? " co-moi" : ""}"><span>${i + 1}. ${lienPilote(x.pilote, esc(x.nom), { pseudo: x.nom })}</span><span class="chiffres">${x.points} pts</span></div>`).join("")}</div>` : ""; // D499
  const voitures = !s.fournie && s.vehicules.length && s.ouverte
    ? `<div class="filtres" role="group">${s.vehicules.map((x) => `<button class="filtre" data-action="choisirVoiture" data-serie="${esc(s.id)}" data-id="${x.id}" aria-pressed="${x.id === choisie}">${esc(x.nom)}</button>`).join("")}</div>` : "";
  // D477 : déjà pris pendant une manche (une autre série en même temps). D484 : le pilote libre n'est plus choisi d'office ;
  // il est proposé, avec son salaire, et un bouton l'inscrit d'un toucher (EcranCourse, iPhone).
  const qui = s.pilotes.find((x) => x.id === v.pilote[s.id]);
  const gene = s.gene && !s.inscrit && s.ouverte ? `<div class="aide${s.personneLibre ? " co-refus" : ""}" id="co-gene">📅 ${esc(s.gene)}${s.personneLibre ? " Personne n'est libre : ni toi, ni un pilote de ton écurie." : s.proposition ? ` ${esc(s.proposition)}` : ""}</div>` : "";
  const proposer = s.gene && !qui && s.remplacant && s.remplacantNom;
  const pilotes = s.pilotes.length && s.ouverte && !s.inscrit
    ? `<div class="filtres" role="group">${s.gene ? "" : `<button class="filtre" data-action="choisirPiloteSerie" data-serie="${esc(s.id)}" data-id="" aria-pressed="${!qui}">Toi</button>`}${s.pilotes.map((x) => `<button class="filtre" data-action="choisirPiloteSerie" data-serie="${esc(s.id)}" data-id="${esc(x.id)}" aria-pressed="${qui?.id === x.id}">${esc(x.nom)} (${x.niveau})</button>`).join("")}</div>` : "";
  const refus = qui || s.gene ? null : s.refus;
  const geste = s.inscrit ? (s.finale ? `<div class="co-finale">${esc(s.finale)}</div>` : `<div class="aide">${s.pilote ? `${esc(s.pilote)} court pour ton écurie, où que tu sois.` : esc(s.consigne ? `Inscrit. ${s.consigne}` : "Inscrit : sois sur le circuit à chaque départ (absent : forfait).")}</div>`)
    : s.ouverte ? `${voitures}${gene}${pilotes}${refus ? `<div class="aide co-refus">${esc(refus)}</div>` : ""}${proposer
      ? `${petit(`Inscrire ${esc(s.remplacantNom)} · ${montant(s.prix)}` /* court : « à ta place » est dit au-dessus, rien de coupé à 390 px */, "inscrire", { plein: true, donnees: { serie: s.id, pilote: s.remplacant } })}${s.remplacantSalaire != null ? `<div class="aide">Puis ${esc(montant(s.remplacantSalaire))} de salaire à chaque manche.</div>` : ""}`
      : petit(`S'inscrire · ${montant(s.prix)}`, "inscrire", { plein: true, donnees: { serie: s.id, pilote: qui?.id ?? "" }, desactive: !!refus || (!qui && (!!s.personneLibre || !!s.gene)) })}`
      : `<div class="aide">La première manche est partie : nouvelle édition lundi.</div>`;
  return carte(`<div class="co-serie">
      <div class="co-serie-tete"><div class="titre">${esc(s.nom)}</div><span class="co-disc">${esc(etiquette(s))}</span></div>
      <div class="aide">${s.manches} manches · ${esc(s.conditions)}</div>
      ${s.prerequis ? `<div class="aide${s.prerequisOk ? " co-ici" : ""}">${s.prerequisOk ? "✓" : "🔒"} ${esc(s.prerequis)}</div>` : ""}
      ${cal}${cl}${geste}
      ${bouton("Le détail du championnat", "", { genre: "secondaire", page: "courseChampionnat", p: { serie: s.id, edition: s.edition } })}</div>`, { pad: true });
}

/** « 2:04,1 à Spa » → « 2:04,1 » ; « potentiel drift 94/100 » → « 94/100 ». */
const court = (x) => (x?.startsWith("potentiel drift ") ? x.slice(16) : (x ?? "").split(" ")[0]);

/** Une ligne de la langue piste 1 : une pastille (facultative), le titre, l'aide, une valeur, le chevron quand elle ouvre. */
export const ligneCf = ({ pastille: pa = "", titre, aide = "", valeur = "", page = "", p = null, moi = false, droite = "", long = false, gauche = "" }) => {
  const corps = `${gauche}${pa ? `<span class="co-pos co-pos-grand chiffres">${pa}</span>` : ""}<span class="cf-pile"><span class="cf-lib">${titre}</span>${aide ? `<span class="cf-aide${long ? " cf-2l" : ""}">${aide}</span>` : ""}</span>${valeur ? `<span class="cf-valeur chiffres">${valeur}</span>` : ""}${droite}${page ? svgChev : ""}`;
  return page ? `<button class="cf-ligne${moi ? " cf-moi" : ""}" data-action="ouvrir" data-page="${page}"${p ? ` data-p='${esc(JSON.stringify(p))}'` : ""}>${corps}</button>`
    : `<div class="cf-ligne${moi ? " cf-moi" : ""}">${corps}</div>`;
};
export const carteLignes = (titre, lignes, id = "") => carte(`<div class="cf-lignes"${id ? ` id="${id}"` : ""}>${titre ? `<div class="cf-ligne cf-ligne-t"><span class="cf-lib">${titre}</span></div>` : ""}${lignes.join("")}</div>`);
export const initiales = (nom) => String(nom).split(" ").map((x) => x[0]).slice(0, 2).join("");

/** D485 E, aligné sur la piste 1 : le garage de course : le nombre en grand, tes pilotes, tes voitures (chacune vers sa page). */
// Arthur (30/11 : « séparer par catégorie », un sélecteur en haut) : les voitures d'une catégorie à la fois.
let categorieGarage = null;
function blocGarage(t) {
  const tout = t.garage ?? [], engagees = tout.filter((v) => v.engagee).length;
  const categories = [...new Set(tout.map((v) => v.categorie))];
  const choisie = categories.includes(categorieGarage) ? categorieGarage : categories[0];
  const g = tout.filter((v) => v.categorie === choisie);
  const p = t.pilote;
  return `${carte(placeGrande(tout.length, "", tout.length > 1 ? "voitures de course" : "voiture de course", engagees ? `${engagees} engagée${engagees > 1 ? "s" : ""} en série` : "Aucune engagée en série"))}
    ${carteLignes("Pilotes", [ligneCf({ pastille: "T", titre: "Toi", aide: esc([p.licence ? `Licence ${p.licence}` : "Sans licence", `${p.courses} courses`, `${p.podiums} podiums`].join(", ")), valeur: `${p.niveau}/100`, moi: true, page: "courseEcurie", p: { vue: "fiche", id: "moi" } }), // D487 : ta fiche (ecran-1)
      // Course fidèle : les pilotes de l'écurie ont leur page (Écurie › Pilotes) : une ligne y mène, pas une seconde liste.
      ...(t.ecurie?.fondee ? [ligneCf({ pastille: `${t.ecurie.pilotes.length}/${t.ecurie.pilotesMax}`, titre: "Les pilotes de l'écurie", aide: esc(t.ecurie.pilotes.length ? t.ecurie.pilotes.map((x) => x.nom).join(", ") : "Aucun : engage un pilote libre"), page: "courseEcurie", p: { vue: "pilotes" } })] : [])], "cf-garage-pilotes")}
    ${categories.length > 1 ? segment(categories.map((x) => [x, x]), choisie, "categorieGarage") : ""}
    ${g.length ? carteLignes("Tes voitures", g.map((v) => ligneCf({ titre: esc(v.nom), aide: esc(`${v.categorie}, ${minuscule(v.engagee ?? v.ou)}`), valeur: esc(court(v.performance)), page: "courseVoiture", p: { id: v.id } })), "cf-garage-voitures")
      : carte(`<div class="cf-ligne cf-sans-filet"><span class="cf-pile"><span class="cf-lib">Pas encore de voiture de course</span><span class="cf-aide cf-2l">La concession en vend (Véhicules › Course). Le karting prête ses karts.</span></span></div>`)}`;
}

/** D485 E : une voiture : son chrono en grand, où elle est, son état (l'atelier), ses réglages circuit par circuit. */
function blocVoitureGarage(v) {
  const perf = v.performance ?? "";
  return `${carte(`<div class="cf-heros"><div class="cf-serie">${esc(v.categorie)}, ${esc(v.detail)}</div>
      <div class="cf-quand"><span class="cf-heure chiffres">${esc(court(perf) || "—")}</span><span class="cf-pile"><span class="cf-jour">${perf.startsWith("potentiel") ? "Potentiel drift" : perf ? "Tour de référence" : ""}</span><span class="cf-aide">${perf.startsWith("potentiel") ? "la note des juges au mieux" : esc(perf.split(" ").slice(1).join(" "))}</span></span></div>
      <div class="cf-chips cf-chips-bas">${puce(esc(v.ou))}${v.engagee ? puce(esc(v.engagee)) : ""}</div></div>`)}
    ${carte(`<div class="cf-ligne cf-sans-filet"><span class="cf-pile"><span class="cf-lib">${v.usure ? "Pneus et freins usés" : "Pneus et freins neufs"}</span><span class="cf-aide cf-2l">${esc(v.usure ?? "Prête à rouler.")}</span></span>
      ${v.atelier != null ? boutonCf(v.atelier > 0 ? `Atelier · ${montant(v.atelier)}` : "Atelier", { action: "atelier", plein: true, petit: true, donnees: { id: String(v.id) } }) : ""}</div>`)}
    ${v.reglages.length ? carteLignes("Réglages par circuit", v.reglages.map((g) => ligneCf({ titre: esc(g.circuitNom), aide: esc(g.resume), long: true, valeur: `${g.confiance} %`, ...(g.ici ? { page: "courseReglages", p: { circuit: g.circuit, vehicule: v.id } } : {}) })))
      + `<p class="cf-note">Le pourcentage : la confiance dans ces réglages. Les circuits de ta ville s'ouvrent pour les changer.</p>`
      : carte(`<div class="cf-ligne cf-sans-filet"><span class="cf-pile"><span class="cf-lib">Pas encore réglée</span><span class="cf-aide cf-2l">Sur un circuit, ses réglages se gardent pour ce circuit (Course › Rouler).</span></span></div>`)}`;
}

/** D485 E, aligné sur la piste 1 : l'écurie : le solde en grand, la visibilité ; Pilotes et Sponsors (leur page) ; les
 *  mécanos ; qui court pour toi. D487 (1.19.58-59) : la notoriété et l'image, la livrée, le bureau, les pièces, les secondes
 *  voitures, le nom (course-ecurie.js). `vue` : « pilotes », « sponsors », « marche », « fiche », « offre », « livree »,
 *  « bureau », « concevoir », « pieces », « seconde », « sponsoring », « nom » ; `p` : les paramètres de la page ; `f` : la fiche. */
function blocEcurie(t, v, vue, p = {}, f = null) {
  const e = t.ecurie;
  if (!e) return vide("Pas d'écurie dans ce monde.");
  if (!e.fondee) {
    return carte(`<div class="cf-heros"><div class="cf-serie"><span class="cf-vivant"></span>Ta propre écurie</div><h2 class="cf-h2">Fonde ton écurie</h2>
      <div class="cf-ou cf-2l">Des pilotes qui courent à ta place, des mécanos qui font gagner des dixièmes, des sponsors qui paient chaque manche.</div>
      <input class="champ" id="co-nom-ecurie" maxlength="30" placeholder="Le nom de l'écurie" value="${esc(v.nomEcurie)}">
      <div class="co-boutons">${boutonCf(`Fonder · ${montant(e.prixFondation)}`, { plein: true, action: "fonderEcurie" })}</div></div>`);
  }
  if (vue === "sponsoring") return blocSponsoring(t, v);
  if (vue === "fiche") return blocFichePilote(f, e);
  if (e.d487) {
    const d487 = { marche: () => blocMarche(e, v), offre: () => blocOffre(e, p.id, v), livree: () => blocLivree(e), bureau: () => blocBureau(e, v), stock: () => blocStock(e, v),
      concevoir: () => blocConcevoir(e, p, v), pieces: () => blocPieces(e, p.id), seconde: () => blocSeconde(e, p.serie, v), nom: () => blocNom(e, v),
      sponsors: () => blocSponsorsD487(e) }[vue];
    if (d487) return d487();
  }
  if (vue === "pilotes") {
    const plein = e.pilotes.length >= e.pilotesMax;
    return `${carte(placeGrande(e.pilotes.length, `/${e.pilotesMax}`, "pilotes engagés", "Ils courent à ta place, où que tu sois."))}
      ${e.pilotes.length ? carteLignes("", e.pilotes.map((x) => ligneCf({ pastille: x.niveau, titre: esc(x.nom), aide: esc(x.detail), droite: boutonCf("Renvoyer", { action: "renvoyerPilote", petit: true, donnees: { id: x.id } }), ...(e.d487 && x.id.startsWith("s") ? { page: "courseEcurie", p: { vue: "fiche", id: x.id } } : {}) }))) : ""}
      ${e.d487 ? carteLignes("", [ligneCf({ titre: "Marché des pilotes", aide: esc(`${e.d487.marche.length} libres ou en fin de contrat · salaire selon la série`), page: "courseEcurie", p: { vue: "marche" } })])
      : e.candidats.length ? carteLignes("Pilotes libres cette semaine", e.candidats.map((p) => ligneCf({ pastille: p.niveau, titre: esc(p.nom), aide: esc(p.detail), droite: boutonCf("Engager", { action: "engagerPilote", plein: true, petit: true, donnees: { id: p.id }, desactive: plein }) })))
        + (plein ? `<p class="cf-note">Tes ${e.pilotesMax} places sont prises : renvoie un pilote pour en engager un autre.</p>` : "")
        : `<p class="cf-note">Pas de pilote libre cette semaine : de nouveaux arrivent lundi.</p>`}`;
  }
  if (vue === "sponsors") {
    // 1.19.58 : plus d'offres de D446 (une seule liste : celles de D487, page Sponsors de l'écurie) ; ses contrats vont à leur fin.
    return `${carte(placeGrande(montant(e.sponsorsParManche ?? 0), "", "par manche", `${e.sponsors.length} sponsor${e.sponsors.length > 1 ? "s" : ""} sur ${e.sponsorsMax}`, "cf-n-moyen"))}
      ${e.sponsors.length ? carteLignes("Tes sponsors", e.sponsors.map((s) => ligneCf({ pastille: esc(initiales(s.nom)), titre: esc(s.nom), aide: esc(s.detail), long: true }))) : ""}
      <p class="cf-note">Les offres de sponsors sont sur la page Sponsors de l'écurie ; ces contrats-ci vont jusqu'à leur fin.</p>`;
  }
  const solde = e.solde ?? 0;
  const d = accueilD487(e);
  return `${carte(`<div class="cf-heros"><div class="cf-serie">Solde de l'écurie</div>
      <div class="cf-solde chiffres ${solde >= 0 ? "cf-gain" : "cf-perte"}">${solde >= 0 ? "+" : "−"}${montant(Math.abs(solde))}</div>
      ${d.stats ? `</div>${d.stats(t)}<div class="cf-heros ek-suite">` : ""}${d.stats ? "" : `<div class="cf-aide chiffres">Recettes ${montant(e.recettes ?? 0)}, dépenses ${montant(e.depenses ?? 0)}</div>`}
      ${d.jauges || `<div class="cf-jauge-ch">${jaugeFine(Math.min(100, Math.max(0, e.visibilite)) / 100)}<div class="cf-bouts"><span>Visibilité</span><span class="chiffres">${e.visibilite} / 100</span></div></div>`}</div>`)}
    ${d.cartes}
    ${carteLignes("", [ligneCf({ pastille: `${e.pilotes.length}/${e.pilotesMax}`, titre: "Pilotes", aide: esc(e.pilotes.length ? e.pilotes.map((p) => p.nom).join(", ") : "Aucun : engage un pilote libre"), page: "courseEcurie", p: { vue: "pilotes" } }),
      e.d487 ? "" : ligneCf({ pastille: `${e.sponsors.length}/${e.sponsorsMax}`, titre: "Sponsors", aide: esc(e.sponsors.length ? `${montant(e.sponsorsParManche ?? 0)} par manche` : "Aucun contrat"), page: "courseEcurie", p: { vue: "sponsors" } }), // D487 : la carte Sponsors, plus haut
      ligneCf({ pastille: `${e.mecanos}/${e.mecanosMax}`, titre: "Mécanos", aide: esc(`${e.gainMecano} chacun, ${montant(e.mecanosParManche ?? 0)} par manche`), long: true,
        droite: `<span class="cf-pm">${boutonCf("−", { action: "mecanos", petit: true, donnees: { n: String(e.mecanos - 1) }, desactive: e.mecanos <= 0 })}${boutonCf("+", { action: "mecanos", plein: true, petit: true, donnees: { n: String(e.mecanos + 1) }, desactive: e.mecanos >= e.mecanosMax })}</span>` })], "cf-ecurie")}
    ${(e.engages ?? []).length ? carteLignes("En course pour toi", e.engages.map((x) => ligneCf({ titre: esc(x) }))) : ""}
    ${carteLignes("", [ligneCf({ titre: "Le nom", aide: esc(e.nom ?? ""), page: "courseEcurie", p: { vue: "nom" } }),
      ...((t.sponsoring ?? []).length ? [ligneCf({ titre: "Sponsoring de tes boîtes", aide: esc(t.sponsoring.map((x) => x.nom).join(", ")), page: "courseEcurie", p: { vue: "sponsoring" } })] : [])])}`;
}

// ══ Course fidèle aux maquettes (piste 1 « Graphite Chrono », docs/maquettes/course-d485/piste-1.html) ══════════
// L'accueil (piste-1-1) : la prochaine manche en grand, la bande de la semaine, tes championnats, les tuiles ; le direct
// (piste-1-2) sur sa page ; le résultat (piste-1-3) et le championnat (piste-1-4) alignés ; le garage et l'écurie dans la
// même langue. iPhone : EcranCourse.swift, DirectCourse.swift, EcranDetailCourse.swift, EcransCourseGarage.swift.

const JOURS_LONGS = ["Dimanche", "Lundi", "Mardi", "Mercredi", "Jeudi", "Vendredi", "Samedi"];
const MOIS = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"];
/** L'heure murale du monde d'un instant (une Date à lire en UTC) : le décalage donné par le moteur, sinon Bruxelles. */
const murMonde = (ms, minutes) => new Date(ms + (minutes ?? decalage("Europe/Brussels", ms)) * 60000);
/** « Samedi 28 novembre », à l'heure du monde. */
export const jourMonde = (ms, minutes) => { const d = murMonde(ms, minutes); return `${JOURS_LONGS[d.getUTCDay()]} ${d.getUTCDate()} ${MOIS[d.getUTCMonth()]}`; };
/** « 11:00 » : l'heure du monde seule (le moteur dit « Sam. 11:00 »). */
const heureSeule = (m) => (m?.heure ? m.heure.split(" ").pop() : (() => { const d = murMonde(enMs(m.date), m?.minutesMonde); return `${d.getUTCHours()}:${String(d.getUTCMinutes()).padStart(2, "0")}`; })());
/** « Départ dans 1 j 13 h », « dans 2 h 05 », « dans 12 min ». */
export function texteRebours(sec) {
  const s = Math.max(0, Math.round(sec)), j = Math.floor(s / 86400), h = Math.floor((s % 86400) / 3600), m = Math.floor((s % 3600) / 60);
  return j ? `${j} j ${h} h` : h ? `${h} h ${String(m).padStart(2, "0")}` : `${Math.max(1, m)} min`;
}
/** « Formule 3 » → « F3 » (la bande de la semaine). */
const serieCourte = (nom) => nom.replace(/^Formule (\w+)/, "F$1").replace(/^Rallye /, "");
/** « Spa-Francorchamps » → « Spa » ; « Autodromo Nazionale Monza » → « Monza » (sa ville quand le moteur la donne). */
export const lieuCourt = (circuit, ville) => (ville && ville.length <= 14 ? ville : String(circuit ?? "").replace(/^(Circuit|Autodromo|Autódromo)( Nazionale| de| du| di| of)? /i, "").replace(/ (Circuit|Raceway|Speedway|International)$/i, "").split(/[-–,]/)[0].trim());

/** Ta place dans une série (le moteur : `maPlace` ; avant lui, le rang de « Toi » dans le classement court). */
export function placeSerie(s) {
  if (s.maPlace != null) return s.maPlace;
  const i = (s.classement ?? []).findIndex((x) => x.moi);
  return i >= 0 && i < 4 ? i + 1 : null;
}

/** La prochaine manche à courir (toi ou ton écurie), la plus proche : { s, m, ms }. */
export function prochaineMancheDe(t, maintenant) {
  let best = null;
  for (const s of t.series ?? []) {
    if (!s.inscrit) continue;
    for (const m of s.calendrier ?? []) {
      const ms = enMs(m.date);
      if (ms <= maintenant || (m.resultat && !/Présence/.test(m.resultat))) continue;
      if (!best || ms < best.ms) best = { s, m, ms };
      break;
    }
  }
  return best;
}

const svgCoche = `<svg viewBox="0 0 10 8" aria-hidden="true"><path d="M1 4l3 3 5-6"/></svg>`;
export const svgChev = `<svg class="cf-chev" viewBox="0 0 8 13" aria-hidden="true"><path d="M1 1l5 5.5L1 12"/></svg>`;
const ICONES_TUILES = {
  rouler: '<circle cx="10" cy="10" r="7.5"/><path d="M10 5.5V10l3 2"/>',
  series: '<path d="M4 17V3.5M4 4h10l-2 3.5 2 3.5H4"/>',
  garage: '<path d="M3 9.5 10 4l7 5.5V16H3z"/><path d="M7 16v-4h6v4"/>',
  ecurie: '<circle cx="7" cy="7.5" r="2.5"/><circle cx="13.5" cy="8.5" r="2"/><path d="M2.5 16c.6-2.6 2.4-4 4.5-4s3.9 1.4 4.5 4M11.5 13.2c.6-.8 1.3-1.2 2-1.2 1.8 0 3 1.3 3.5 4"/>',
  resultats: '<path d="M6 3h8v4a4 4 0 0 1-8 0zM10 11v3M7 17h6M6 5H3.5a2.5 2.5 0 0 0 2.6 3M14 5h2.5a2.5 2.5 0 0 1-2.6 3"/>',
  records: '<circle cx="10" cy="11" r="6"/><path d="M10 11V8M8.5 2.5h3M15 5.5l1.2-1.2"/>',
};
/** Une entrée de la navigation de l'accueil (proposition B, Arthur) : une ligne, son icône en pastille, son aide, le chevron. */
const entreeCourse = (cle, titre, aide, page, p) => `<button class="cf-ligne" data-action="ouvrir" data-page="${page}"${p ? ` data-p='${esc(JSON.stringify(p))}'` : ""}><span class="co-pos co-pos-grand cf-ic" aria-hidden="true"><svg viewBox="0 0 20 20">${ICONES_TUILES[cle]}</svg></span><span class="cf-pile"><span class="cf-lib">${titre}</span><span class="cf-aide">${esc(aide)}</span></span>${svgChev}</button>`;
/** Les boutons partagés (ui.js) : plein = « bouton » (l'accent), contour = « bouton secondaire », petit = « petit ». */
export const boutonCf = (texte, { plein = false, page = "", p = null, action = "", donnees = {}, petit: pt = false, desactive = false } = {}) =>
  (pt ? petit(texte, action, { plein, donnees, desactive }) : bouton(texte, action, { genre: plein ? "primaire" : "secondaire", page, p, donnees, desactive }));

/** Piste-1-1 : la carte de la prochaine manche (ou du direct, de la session en cours, de la session à réserver). */
function herosCourse(t, maintenant) {
  if (t.session && !t.session.finie) {
    const x = t.session;
    return carte(`<div class="cf-heros" id="cf-heros"><div class="cf-serie"><span class="cf-vivant cf-rouge"></span>En piste</div>
      <h2 class="cf-h2">${esc(x.circuitNom)}</h2>
      <div class="cf-ou">${esc(x.vehicule)} · ${esc(x.formule)}</div>
      <div class="co-boutons">${boutonCf("Voir la session", { plein: true, page: "courseOnglet", p: { onglet: "piste" } })}</div></div>`);
  }
  if (t.manche && !t.manche.finie) {
    const m = t.manche;
    return carte(`<div class="cf-heros" id="cf-heros"><div class="cf-serie"><span class="cf-vivant cf-rouge"></span>En direct · ${esc(m.serieNom)}, manche ${m.manche}</div>
      <h2 class="cf-h2">${esc(m.circuitNom)}</h2>
      <div class="cf-ou">${esc(m.meteo ?? "")}${m.meteo ? " · " : ""}${m.tours} ${m.discipline === "rallye" ? "spéciales" : m.drift ? "passages" : "tours"}, ${m.partants} partants</div>
      <div class="co-boutons">${boutonCf("Suivre le direct", { plein: true, page: "courseDirect" })}${boutonCf("Championnat", { page: "courseChampionnat", p: { serie: m.serie } })}</div></div>`);
  }
  const pm = prochaineMancheDe(t, maintenant);
  if (!pm) {
    const a = t.aFaire;
    return carte(`<div class="cf-heros" id="cf-heros"><div class="cf-serie"><span class="cf-vivant"></span>Pas de manche cette semaine</div>
      <h2 class="cf-h2">${esc(a?.detail?.split(" · ")[0] ?? "Rouler")}</h2>
      ${a ? `<div class="cf-ou">${a.pret ? `<span class="cf-coche">${svgCoche}</span>` : ""}${esc(a.etat)}</div>` : ""}
      <div class="co-boutons">${boutonCf("Rouler", { plein: true, page: "courseOnglet", p: { onglet: "piste" } })}${boutonCf("Les séries", { page: "courseOnglet", p: { onglet: "series" } })}</div></div>`);
  }
  const { s, m, ms } = pm;
  const a = t.aFaire && t.aFaire.date != null && Math.abs(enMs(t.aFaire.date) - ms) < 60000 ? t.aFaire : null;
  const etat = s.pilote ? `${s.pilote} court pour toi` : a?.etat ?? "";
  const pret = s.pilote ? true : !!a?.pret;
  const ici = chezToi(ms, m.minutesMonde);
  // Les réglages : la voiture de la manche, sur ce circuit de ta ville (sinon le championnat).
  const c = a?.circuit ? (t.ici ?? []).find((x) => x.id === a.circuit) : null;
  const w = c ? (c.vehicules ?? []).find((x) => (a.vehicule != null ? x.id === a.vehicule : x.present) && x.reglages) : null;
  const second = c && w && !s.pilote ? boutonCf("Réglages", { page: "courseReglages", p: { circuit: c.id, vehicule: w.id } })
    : boutonCf("Championnat", { page: "courseChampionnat", p: { serie: s.id, edition: s.edition } });
  return carte(`<div class="cf-heros" id="cf-heros"><div class="cf-serie"><span class="cf-vivant"></span>${esc(s.nom)}, manche ${m.numero} sur ${s.calendrier.length}</div>
      <h2 class="cf-h2">${esc(m.circuit)}</h2>
      <div class="cf-quand"><span class="cf-heure chiffres">${esc(heureSeule(m))}</span><span class="cf-pile"><span class="cf-jour">${esc(jourMonde(ms, m.minutesMonde))}</span><span class="cf-aide chiffres" data-rebours="${ms}">Départ dans ${texteRebours((ms - maintenant) / 1000)}${ici ? ` · ${esc(ici)}` : ""}</span></span></div>
      ${etat ? `<div class="cf-ou">${pret ? `<span class="cf-coche">${svgCoche}</span>` : `<span class="cf-coche cf-coche-non" aria-hidden="true">!</span>`}<span class="cf-ou-t">${esc(etat)}</span></div>` : ""}
      <div class="co-boutons">${boutonCf("Voir la manche", { plein: true, page: "courseSerie", p: { id: s.id } })}${second}</div></div>`);
}

/** Les événements de la semaine (lundi-dimanche, à l'heure du monde) : mercredi, samedi, dimanche. */
export function bandeSemaine(t, maintenant) {
  const lundi = (() => { const d = murMonde(maintenant); d.setUTCHours(0, 0, 0, 0); return d.getTime() - ((d.getUTCDay() + 6) % 7) * 86400000; })();
  const jours = { 2: [], 5: [], 6: [] };
  const ajouter = (ms, min, ev) => {
    const d = murMonde(ms, min), j = Math.floor((Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()) - lundi) / 86400000);
    if (jours[j]) jours[j].push({ ...ev, tri: d.getUTCHours() * 60 + d.getUTCMinutes() });
  };
  for (const s of t.series ?? []) {
    if (!s.inscrit) continue;
    for (const m of s.calendrier ?? []) {
      const ms = enMs(m.date), fait = m.resultat && !/Présence|En course/.test(m.resultat);
      const rallye = s.groupe === "rallye" || s.discipline === "rallye";
      const titre = rallye ? m.circuit : `${serieCourte(s.nom)} ${lieuCourt(m.circuit, m.villeNom)}`;
      const place = fait ? m.resultat.replace(/ sur \d+$/, "") : "";
      const resultat = fait ? (m.points != null && place !== "Forfait" ? `${place}, +${m.points} pts` : place) : "";
      if (rallye && m.etapes?.length && !fait) {
        // Les étapes du week-end (« ES1 Sam. 9:00 », « Power Stage Dim. 13:00 ») : la première et la Power Stage.
        m.etapes.forEach((e, k) => {
          if (k > 0 && k < m.etapes.length - 1) return;
          const x = e.match(/^(.*?) (Lun|Mar|Mer|Jeu|Ven|Sam|Dim)\. (\d+:\d\d)$/);
          if (!x) return;
          const j = ["Lun", "Mar", "Mer", "Jeu", "Ven", "Sam", "Dim"].indexOf(x[2]);
          if (jours[j] && ms >= lundi - 86400000 && ms < lundi + 8 * 86400000) {
            const [h, mi] = x[3].split(":").map(Number);
            jours[j].push(k === 0 ? { titre, detail: `${x[1]} ${x[3]}`, tri: h * 60 + mi } : { titre: x[1], detail: x[3], tri: h * 60 + mi });
          }
        });
        continue;
      }
      if (ms < lundi - 86400000 || ms > lundi + 8 * 86400000) continue;
      ajouter(ms, m.minutesMonde, { titre, detail: resultat || heureSeule(m), fait: !!resultat, ecurie: !!s.pilote });
    }
  }
  const date = (j) => new Date(lundi + j * 86400000).getUTCDate();
  return [[2, "Mer."], [5, "Sam."], [6, "Dim."]].map(([j, nom]) => ({ nom, date: date(j), evenements: jours[j].sort((a, b) => a.tri - b.tri) }));
}
function carteSemaine(t, maintenant) {
  const b = bandeSemaine(t, maintenant);
  if (!b.some((x) => x.evenements.length)) return "";
  return carte(`<div class="cf-semaine" id="cf-semaine">${b.map((x) => `<div class="cf-jourc"><div class="cf-nomj"><b>${x.nom}</b> ${x.date}</div>
      ${x.evenements.slice(0, 3).map((e) => `<div class="cf-evt${e.fait ? " cf-fait" : ""}${e.ecurie ? " cf-ecurie" : ""}">${esc(e.titre)}<small class="chiffres">${esc(e.detail)}</small></div>`).join("")}
      ${x.evenements.length > 3 ? `<div class="cf-evt"><small>+${x.evenements.length - 3}</small></div>` : ""}</div>`).join("")}</div>`);
}

/** Tes championnats : la place en pastille, les points et l'écart (ou qui court pour toi), vers le championnat. */
function carteChampionnats(t) {
  const l = (t.series ?? []).filter((s) => s.inscrit);
  if (!l.length) return "";
  return carte(`<div class="cf-lignes" id="cf-championnats">${l.map((s) => {
    const p = placeSerie(s), moi = (s.classement ?? []).find((x) => x.moi), tete = (s.classement ?? [])[0];
    const aide = s.finale ?? (s.pilote ? `${s.pilote} court pour toi`
      : moi ? (tete && !tete.moi ? `${moi.points} pts, à ${tete.points - moi.points} du premier` : `${moi.points} pts, tu mènes`) : s.resume);
    return `<button class="cf-ligne" data-action="ouvrir" data-page="courseChampionnat" data-p='${esc(JSON.stringify({ serie: s.id, edition: s.edition }))}'>
      <span class="co-pos co-pos-grand chiffres">${p ? `P${p}` : "—"}</span><span class="cf-pile"><span class="cf-lib">${esc(s.nom)}</span><span class="cf-aide chiffres">${esc(aide ?? "")}</span></span>${svgChev}</button>`;
  }).join("")}</div>`);
}

/** Course fidèle (Arthur : la proposition B) : la navigation de l'accueil en une liste compacte, une ligne par entrée. */
function navigationCourse(t) {
  const g = t.garage ?? [], e = t.ecurie, n = (t.series ?? []).filter((x) => x.inscrit).length, r = (t.resultats ?? []).length;
  return carte(`<div class="cf-lignes" id="cf-navigation">
    ${entreeCourse("rouler", "Rouler", "Session libre", "courseOnglet", { onglet: "piste" })}
    ${entreeCourse("series", "Séries", n ? `${n} inscrite${n > 1 ? "s" : ""}` : "S'inscrire", "courseOnglet", { onglet: "series" })}
    ${entreeCourse("garage", "Garage", g.length ? `${g.length} voiture${g.length > 1 ? "s" : ""}` : "Aucune voiture", "courseGarage")}
    ${e ? entreeCourse("ecurie", "Écurie", e.fondee ? `${e.pilotes.length} pilote${e.pilotes.length > 1 ? "s" : ""}, ${e.sponsors.length} sponsor${e.sponsors.length > 1 ? "s" : ""}` : "À fonder", "courseEcurie") : ""}
    ${entreeCourse("resultats", "Résultats", r ? `${r} manche${r > 1 ? "s" : ""}` : "Aucune encore", "courseOnglet", { onglet: "resultats" })}
    ${entreeCourse("records", "Records", (t.mesRecords ?? []).length ? `${t.mesRecords.length} à toi` : "Les circuits", "courseOnglet", { onglet: "circuits" })}
  </div>`);
}

/** L'accueil de Course (piste-1-1). */
export function accueilCourse(t, maintenant = maintenantMs()) {
  return `${herosCourse(t, maintenant)}${carteSemaine(t, maintenant)}${carteChampionnats(t)}${navigationCourse(t)}`;
}

// ══ Le direct d'une manche (piste-1-2), façon télé F1 épurée : la page courseDirect ═══════════════════════════════════════
/** « Rasmus Ekholt » → « R. Ekholt » ; toi : « Toi ». */
const nomCourt = (c) => (c.moi ? "Toi" : (() => { const p = String(c.nom).split(" "); return p.length > 1 ? `${p[0][0]}. ${p.slice(1).join(" ")}` : c.nom; })());
/** D485 : l'écart au premier en secondes (null : des tours de retard, un abandon, le drift) : MancheDirect.ecartAuPremier. */
export function ecartPremierSec(m, k, t, ordre) {
  if (m.drift || !ordre.length) return null;
  const premier = ordre[0];
  if (k === premier) return 0;
  const p = progression(m, k, t), q = progression(m, premier, t);
  if (p.abandon) return null;
  const tot = (i) => somme(m.concurrents[i].tours);
  if (p.arrive && q.arrive) return tot(k) - tot(premier);
  if (Math.floor(q.tours - p.tours) >= 1 && m.discipline !== "rallye") return null;
  return Math.max(0, tempsCourse(m, k, t) - ecouleA(m, premier, p.tours));
}
/** Autour de toi (piste-1-2) : devant, toi, derrière, puis le premier s'il n'y est pas. */
export function autourDeToi(ordre, moi) {
  const i = ordre.indexOf(moi);
  const l = [ordre[i - 1], moi, ordre[i + 1]].filter((k) => k != null && k >= 0);
  if (ordre.length && !l.includes(ordre[0])) l.push(ordre[0]);
  return l;
}
/** « +0,8 » (devant toi), « −1,3 » (derrière) ; « 1 tour » ; drift : sa note. */
function ecartRelatif(m, k, moi, t, ordre) {
  if (k === moi) return "";
  if (m.drift) { const n = noteDrift(m, k, t); return n == null ? "à venir" : note1(n); }
  const p = progression(m, k, t);
  if (p.abandon) return "Ab.";
  const a = ecartPremierSec(m, k, t, ordre), b = ecartPremierSec(m, moi, t, ordre);
  if (a == null || b == null) { const x = texteEcartPremier(m, k, t, ordre); return x && !x.startsWith("+") ? x : "—"; }
  const d = b - a;
  return `${d >= 0 ? "+" : "−"}${Math.abs(d).toFixed(1).replace(".", ",")}`;
}
/** Les trois cases des secteurs : la barre de couleur (mauve, vert, jaune ; gris en cours), le nom, le temps. */
function casesFideles(tour, finis, enCours, rallye) {
  const n = tour?.secteurs?.length ?? 3;
  return Array.from({ length: n }, (_, k) => {
    const fini = tour && k < finis, encours = tour && !fini && k === finis && enCours != null;
    const cls = fini ? ` cf-s-${tour.couleurs[k]}` : encours ? " cf-s-en" : "";
    const val = fini ? esc(tour.textesSecteurs[k]) : encours ? "en cours" : "—";
    return `<div class="cf-sect${cls}"${encours ? ` style="--p:${Math.round(enCours * 100)}%"` : ""} title="${fini ? NOM_COULEUR[tour.couleurs[k]] : ""}"><i></i><span>${rallye ? "Inter." : "Secteur"} ${k + 1}</span><b class="chiffres${fini ? "" : " cf-t2"}">${val}</b></div>`;
  }).join("");
}

/** Le direct d'une manche (piste-1-2) : `#co-manche` ; tout ce qui bouge est redessiné par imageManche. */
// Course fidèle (Arthur : « comme l'Apple TV ») : le grand cadre du direct montre UNE vue, choisie par des pilules (ou un
// balayage), gardée par appareil. docs/recherches/course-direct-vues-1.19.57.md. iPhone : DirectMancheVue.vues.
const lireVue = (cle) => { try { return localStorage.getItem(cle) || "chrono"; } catch { return "chrono"; } };
const ecrireVue = (cle, v) => { try { localStorage.setItem(cle, v); } catch { /* navigation privée : la vue du moment seulement */ } };
export function vuesDirect(m) {
  if (m.drift) return [["chrono", "Passage"], ["classement", "Classement"], ["carte", "Carte"]];
  const l = [["chrono", "Chrono"], ["leader", "Écart au leader"], ["voisins", "Devant, derrière"], ["courbe", "Courbe"], ["pneus", "Pneus"],
    ["secteurs", m.discipline === "rallye" ? "Spéciales" : "Secteurs"], ["carte", "Carte"], ["classement", "Classement"]];
  return m.discipline === "rallye" ? l.filter(([v]) => v !== "pneus" && v !== "courbe") : l;
}
export const VUES_SESSION = [["chrono", "Chrono"], ["courbe", "Courbe"], ["secteurs", "Secteurs"], ["carte", "Carte"]];
// Un balayage sur le cadre du direct passe à la vue voisine (le toucher seulement ; la souris garde les pilules).
if (typeof document !== "undefined" && !globalThis.__balayageCourse) {
  globalThis.__balayageCourse = true;
  let x0 = null, y0 = 0;
  document.addEventListener("touchstart", (e) => { const z = e.target.closest?.("#co-manche, #co-direct"); x0 = z && !e.target.closest(".filtres") ? e.touches[0].clientX : null; y0 = e.touches[0]?.clientY ?? 0; }, { passive: true });
  document.addEventListener("touchend", (e) => {
    if (x0 == null) return;
    const dx = e.changedTouches[0].clientX - x0, dy = e.changedTouches[0].clientY - y0;
    x0 = null;
    if (Math.abs(dx) < 60 || Math.abs(dx) < Math.abs(dy)) return;
    const l = [...document.querySelectorAll(".cf-vues [data-action=vueDirect]")], i = l.findIndex((b) => b.getAttribute("aria-pressed") === "true");
    l[(i + (dx < 0 ? 1 : l.length - 1)) % l.length]?.click();
  }, { passive: true });
}
/** Arthur : chaque nouvelle manche rouvre « Chrono » ; dans la même manche, la vue choisie reste (« id|vue », par appareil). */
const vueManche = (id) => { const [m, v] = lireVue("course.vueDirect").split("|"); return m === id && v ? v : "chrono"; };
const pilulesVues = (l, choisie, cle, prefixe = "") => `<div class="filtres cf-vues" role="group" aria-label="Ce que montre le cadre" data-balayage="${cle}">${l.map(([v, n]) => `<button class="filtre" data-action="vueDirect" data-cle="${cle}" data-valeur="${esc(prefixe + v)}" aria-pressed="${v === choisie}">${n}</button>`).join("")}</div>`;

function blocMancheFidele(m, v) {
  direct.manche = m;
  const moi = m.concurrents.findIndex((c) => c.moi);
  const rallye = m.discipline === "rallye";
  // D498 : la grande carte (la vue « Carte ») avec les virages, le DRS et le speed trap en F1 et F2 ; le petit cadre en mini.
  const traceM = traceDe(m.trace, rallye), pionsM = m.drift ? [{ moi: true }] : m.concurrents.map((c) => ({ moi: c.moi }));
  const carteSvg = (taille) => svgCarte(traceM, pionsM, { taille, zones: zonesDe(m.serie), legende: taille === "grand" });
  const vues = vuesDirect(m), lue = vueManche(m.id), vu = vues.some(([x]) => x === lue) ? lue : "chrono";
  const cadre = {
    chrono: carte(`<div class="cf-chronog"><div class="cf-tour chiffres" data-tour>—</div><div class="cf-gros chiffres" data-chrono>${m.drift ? "—" : "0,0"}</div><div class="cf-delta chiffres" data-ecart></div></div>
      <div class="cf-secteurs${m.drift ? " cf-zones" : ""}" data-secteurs>${m.drift ? "" : casesFideles(null, 0, null, rallye)}</div><div class="cf-penalites" data-penalites></div>`),
    leader: carte(`<div class="cf-chronog" data-vue-leader></div>`),
    voisins: carte(`<div class="cf-voisins" data-vue-voisins></div>`),
    courbe: carte(`<div class="cf-vue-pad"><div class="cf-aide" data-courbe-titre>—</div><div class="co-courbe-ecart cf-courbe-grande" data-courbe aria-hidden="true"></div><div class="cf-aide cf-2l">Sous la ligne : tu gagnes du temps · au-dessus : tu en perds</div></div>`),
    pneus: carte(`<div class="cf-lignes" data-vue-pneus></div>`),
    secteurs: carte(`<div class="cf-vue-pad" data-vue-secteurs></div>`),
    carte: carte(carteSvg("grand"), { classe: "cf-mini cf-carte-grande" }),
    classement: carte(`<div class="cf-lignes" data-classement></div>`),
  }[vu];
  return `<div class="cf-direct" id="co-manche" data-moi="${moi}">
    <div class="cf-directh"><span class="cf-tag"><span class="cf-vivant cf-rouge" data-vivant></span><span data-etat>En direct</span></span><span class="cf-aide">${esc(m.meteo ?? "")}</span></div>
    ${cadre}
    ${pilulesVues(vues, vu, "course.vueDirect", `${m.id}|`)}
    <div class="cf-duo">${carte(carteSvg("mini"), { classe: "cf-mini" })}${carte(`<div data-relative></div>`, { classe: "cf-relat" })}</div>
    ${m.etapes ? carte(`<div data-etapes></div>`, { classe: "cf-etapes" }) : ""}
    ${carte(`<div class="cf-ligne-bas" data-pneus></div><div class="cf-ligne-bas" data-stand></div>`)}
    <div data-stand-choix>${v.standOuvert ? blocStand(m, maintenantMs(), v) : ""}</div>
    ${m.actions && !m.finie ? carte(blocActionsDirect(m.actions)) : ""}
    <div class="aide cf-resultat" data-resultat></div>
  </div>`;
}

const NOMS_GOMMES = { tendres: "Tendres", medium: "Medium", durs: "Durs", slicks: "Slicks", inter: "Inter", pluie: "Pluie" };
const majHtml = (el, html) => { if (el && el.dataset.h !== html) { el.innerHTML = html; el.dataset.h = html; } };

/** Une image du direct fidèle (dix par seconde au plus). */
function imageMancheFidele(el, m, t) {
  const finie = t >= enMs(m.fin);
  const moi = Number(el.dataset.moi);
  const rallye = m.discipline === "rallye";
  const ordre = classementDirect(m, t);
  el.querySelector("[data-etat]").textContent = finie ? "Arrivée" : "En direct";
  el.querySelector("[data-vivant]")?.classList.toggle("cf-rouge", !finie);
  // La vue « Chrono » n'est pas forcément à l'écran : ses éléments manquants reçoivent leur texte dans le vide.
  const rien = () => document.createElement("span");
  const tourEl = el.querySelector("[data-tour]") ?? rien(), chronoEl = el.querySelector("[data-chrono]") ?? rien(), ec = el.querySelector("[data-ecart]") ?? rien();
  let meilleur = null;
  if (m.drift) {
    const d = m.drift;
    let passage = null;
    for (let p = 0; p < d.passages; p += 1) if (t >= enMs(m.debut) + (p * d.pilotes + moi) * d.passageSec * 1000) passage = p;
    if (passage != null && passage < d.zones.length) {
      const e = Math.min(d.passageSec, (t - (enMs(m.debut) + (passage * d.pilotes + moi) * d.passageSec * 1000)) / 1000);
      const z = d.zones[passage], n = Math.max(1, z.length), faites = Math.min(n, Math.floor(e / (d.passageSec / n)));
      tourEl.textContent = `Passage ${passage + 1} sur ${d.passages}`;
      chronoEl.textContent = note1(z.slice(0, faites).reduce((a, b) => a + b, 0));
      ec.textContent = "sur 100";
      ec.className = "cf-delta chiffres cf-t2";
      const toupie = d.toupie[passage];
      majHtml(el.querySelector("[data-secteurs]"), z.map((v, k) => {
        const cls = k < faites ? (toupie === k ? " cf-s-perte" : " cf-s-vert") : k === faites ? " cf-s-en" : "";
        return `<div class="cf-sect${cls}"${k === faites ? ` style="--p:${Math.round(((e / (d.passageSec / n)) % 1) * 100)}%"` : ""}><i></i><span>${esc(d.nomsZones[k] ?? `Zone ${k + 1}`)}</span><b class="chiffres${k < faites ? "" : " cf-t2"}">${k < faites ? (toupie === k ? "Tête-à-queue" : `+${note1(v)}`) : k === faites ? "en cours" : "—"}</b></div>`;
      }).join(""));
      const pen = faites >= n ? (m.concurrents[moi]?.penalites?.[passage] ?? []) : [];
      majHtml(el.querySelector("[data-penalites]"), pen.map((x) => `<span class="co-puce co-puce-alerte">⚠ ${esc(x)}</span>`).join(""));
      placerPions(el, traceDe(m.trace), [{ fraction: e / d.passageSec }]);
    } else {
      const depart = new Date(enMs(m.debut) + moi * d.passageSec * 1000).toLocaleTimeString("fr-BE", { hour: "2-digit", minute: "2-digit" });
      tourEl.textContent = `Ton premier passage à ${depart}`;
      chronoEl.textContent = "—";
      ec.textContent = "";
      placerPions(el, traceDe(m.trace), [{ cache: true }]);
    }
    const n = noteDrift(m, moi, t);
    majHtml(el.querySelector("[data-pneus]"), `<span class="cf-pile"><span class="cf-lib">Ton meilleur passage</span><span class="cf-aide">Les juges : ligne, angle et style, zone par zone</span></span><span class="cf-droite cf-pile"><span class="cf-lib chiffres">${n == null ? "—" : note1(n)}</span><span class="cf-aide">sur 100</span></span>`);
    majHtml(el.querySelector("[data-stand]"), `<span class="cf-aide cf-flex">Tu passes ${moi + 1}e sur ${d.pilotes}, ${d.passages} passages chacun</span>`);
  } else {
    const tombes = m.mesTours.filter((y) => enMs(y.fin) <= t);
    const courant = m.mesTours.find((y) => enMs(y.debut) <= t && t < enMs(y.fin));
    const i = courant ? instantTour(courant, t) : null;
    const dernier = tombes[tombes.length - 1];
    const attente = etapeA(m, t);
    const prochaine = attente?.attente ? m.etapes?.[attente.indice] : null;
    meilleur = tombes.length ? Math.min(...tombes.map((y) => y.temps)) : null;
    tourEl.textContent = courant ? (courant.nom ?? `Tour ${courant.numero} sur ${m.tours}`)
      : prochaine ? `Prochaine étape : ${prochaine.nom}, ${prochaine.heure}` : (tombes.length >= m.mesTours.length && m.mesTours.length ? "Arrivée" : "Abandon");
    chronoEl.textContent = chronoDixieme(i?.ecoule ?? dernier?.temps ?? 0);
    ec.textContent = i?.ecart != null ? texteEcart(i.ecart) : "";
    ec.className = `cf-delta chiffres${i?.ecart != null ? (i.ecart < 0 ? " cf-vert" : " cf-rouge-t") : ""}`;
    let dans = null;
    if (courant && i) { const s = courant.secteurs, k = i.secteur; dans = s[k] > 0 ? Math.min(1, Math.max(0, (i.ecoule - somme(s.slice(0, k))) / s[k])) : 0; }
    const tourS = courant ?? dernier, finis = courant ? secteursFinis(courant, t) : dernier?.secteurs.length ?? 0;
    majHtml(el.querySelector("[data-secteurs]"), casesFideles(tourS, finis, courant ? Math.round(dans * 20) / 20 : null, rallye));
    const segment = courant ? courant.numero - 1 : Math.max(0, tombes.length - 1);
    const traceId = rallye ? (courant?.trace ?? dernier?.trace ?? m.trace) : m.trace;
    const trace = traceDe(traceId, rallye);
    // Le rallye : la spéciale en cours remplace la précédente (le tracé seul, en cache ; les pions restent).
    if (rallye) for (const g of el.querySelectorAll(".tc-trace")) if (g.dataset.id !== traceId) {
      g.innerHTML = svgTrace(trace, { taille: g.dataset.taille });
      g.dataset.id = traceId;
    }
    placerPions(el, trace, m.concurrents.map((c, k) => {
      const p = progression(m, k, t), tour = Math.floor(p.tours);
      return { fraction: p.tours - tour, cache: p.abandon || p.arrive || (rallye && tour !== segment) };
    }));
    // Les étapes du rallye du week-end.
    const ze = el.querySelector("[data-etapes]");
    if (ze && m.etapes) {
      const mes = m.concurrents[moi]?.tours ?? [];
      majHtml(ze, `<div class="cf-ligne cf-ligne-t"><span class="cf-lib">Les étapes</span><span class="cf-droite cf-lib chiffres">Cumul ${esc(chronoLong(tempsCourse(m, moi, t)))}</span></div>`
        + m.etapes.map((e, j) => {
          const faite = j < mes.length && t >= enMs(e.depart) + mes[j] * 1000, enCours = attente?.indice === j && !attente.attente;
          return `<div class="cf-ligne${enCours ? " cf-moi" : ""}"><span class="cf-etape-i${faite ? " cf-fait" : ""}">${faite ? "✓" : enCours ? "●" : e.powerStage ? "⚡" : "○"}</span><span class="cf-pile"><span class="cf-lib">${esc(e.nom)}</span></span><span class="cf-ecart chiffres">${esc(faite ? chronoLong(mes[j]) : enCours ? "en cours" : e.heure)}</span></div>`;
        }).join(""));
    }
    // Les pneus et ton meilleur ; la pluie prévue et le stand.
    const a = m.arret, ou = Math.floor(progression(m, moi, t).tours);
    const dernierArret = Math.max(0, ...(a?.faits ?? (a?.fait ? [a.fait] : [])));
    const surPneus = dernierArret ? tombes.length - dernierArret : (m.pneusAvant ?? 0) + tombes.length;
    const nomPneus = (a?.montes?.length ? a.montes[a.montes.length - 1] : a?.monte) ?? a?.depart ?? (rallye ? "Spéciales" : "Pneus");
    const gomme = (a?.montesIds?.length ? a.montesIds[a.montesIds.length - 1] : "") || a?.departId || "";
    const reste = m.pneusMax ? Math.max(0, 1 - surPneus / m.pneusMax) : null;
    majHtml(el.querySelector("[data-pneus]"), `<span class="cf-pile"><span class="cf-lib">${gomme && !rallye ? `<i class="co-gomme co-g-${esc(gomme)}" aria-hidden="true"></i>` : ""}${esc(rallye ? `${tombes.length} spéciale${tombes.length > 1 ? "s" : ""} sur ${m.mesTours.length}` : `${nomPneus}, ${surPneus} tour${surPneus > 1 ? "s" : ""}`)}</span>${reste != null ? jaugeFine(reste) : ""}</span>
      <span class="cf-droite cf-pile"><span class="cf-lib chiffres">${meilleur ? esc(rallye ? chronoLong(meilleur) : chrono3(meilleur)) : "—"}</span><span class="cf-aide">ton meilleur</span></span>`);
    const ch = m.changement;
    const pluie = a?.regle ? a.regle : ch ? (ou + 1 < ch.tour ? `${ch.meteo} prévue au tour ${ch.tour}` : `${ch.meteo} depuis le tour ${ch.tour}, ${minuscule(ch.pneus)} conseillés`) : rallye ? "Sois au parc d'assistance à chaque étape" : "Piste stable jusqu'à l'arrivée";
    const peutArreter = a && !finie && ou + 1 <= a.dernierTour && !m.concurrents[moi]?.abandon && !(a.faits ?? []).includes(ou + 1);
    majHtml(el.querySelector("[data-stand]"), `<span class="cf-aide cf-flex">${esc(pluie)}</span>${peutArreter ? boutonCf("S'arrêter au stand", { action: "ouvrirStand", petit: true }) : ""}`);
    const at = el.querySelector("[data-arret-tour]");
    if (at) at.textContent = String(Math.min(m.tours, ou + 1));
    // Les vues « Courbe » et « Secteurs » (l'ancien tableau des tours).
    const zc = el.querySelector("[data-courbe]");
    if (zc) { dessinerCourbe(zc, courant, t); el.querySelector("[data-courbe-titre]").textContent = courant ? `Ton écart au meilleur, tour ${courant.numero}` : "La courbe repart au prochain tour"; }
    majHtml(el.querySelector("[data-vue-secteurs]"), tombes.length ? `${[...tombes].reverse().slice(0, 12).map(ligneTour).join("")}<div class="aide">Mauve : le meilleur de tous · vert : ton meilleur ou dans le rythme · jaune : un secteur lent · stand : ton arrêt au stand.</div>`
      : `<div class="aide">Les secteurs s'affichent à la fin de ton premier tour.</div>`);
  }
  // Autour de toi (toi surligné), tout le classement replié.
  const ligneRel = (k) => `<div class="cf-r${k === moi ? " cf-moi" : ""}"><span class="cf-p chiffres">${ordre.indexOf(k) + 1}</span><span class="cf-n">${esc(nomCourt(m.concurrents[k]))}</span><span class="cf-e chiffres">${esc(ecartRelatif(m, k, moi, t, ordre))}</span></div>`;
  majHtml(el.querySelector("[data-relative]"), autourDeToi(ordre, moi).map(ligneRel).join(""));
  const ici = ordre.indexOf(moi);
  majHtml(el.querySelector("[data-vue-leader]"), `<div class="cf-tour">Écart au leader</div><div class="cf-gros chiffres">${ici === 0 ? "P1" : esc(texteEcartPremier(m, moi, t, ordre) ?? "—")}</div>
    <div class="cf-delta cf-t2">${ici === 0 ? "Tu mènes la course" : `P${ici + 1} sur ${ordre.length} · ${esc(nomCourt(m.concurrents[ordre[0]]))} en tête`}</div>`);
  const moitie = (j, titre) => { const k = ordre[j]; return `<div class="cf-moitie"><div class="cf-tour">${titre}</div><div class="cf-moyen chiffres">${k == null ? "—" : esc(ecartRelatif(m, k, moi, t, ordre))}</div><div class="cf-aide">${k == null ? "Personne" : esc(nomCourt(m.concurrents[k]))}</div></div>`; };
  majHtml(el.querySelector("[data-vue-voisins]"), `${moitie(ici - 1, "Devant")}${moitie(ici + 1, "Derrière")}`);
  majHtml(el.querySelector("[data-vue-pneus]"), ordre.map((k) => {
    const c = m.concurrents[k], faits = Math.floor(progression(m, k, t).tours), arrets = (c.arrets ?? []).filter((a) => a < faits);
    const g = c.gommes ? (c.gommes[arrets.length] ?? c.gommes[c.gommes.length - 1]) : "";
    const age = faits - (arrets.length ? arrets[arrets.length - 1] + 1 : 0);
    const usure = g ? Math.min(1, (Math.max(0, age) / (m.pneusMax || 30)) * (g === "tendres" ? 1.6 : g === "durs" ? 0.65 : 1)) : 0;
    return `<div class="cf-ligne cf-ligne-pneu${k === moi ? " cf-moi" : ""}"><span class="cf-p chiffres">${ordre.indexOf(k) + 1}</span><span class="cf-pile"><span class="cf-lib">${esc(nomCourt(c))}</span></span>
      <span class="cf-gomme-nom"><i class="co-gomme co-g-${esc(g || "aucune")}" aria-hidden="true"></i>${esc(NOMS_GOMMES[g] ?? "—")}</span><span class="cf-ecart chiffres">${Math.max(0, age)} t.</span>${g ? jaugeFine(1 - usure) : ""}</div>`;
  }).join(""));
  const etatTout = (k) => {
    if (m.drift) { const n = noteDrift(m, k, t); return n == null ? "à venir" : note1(n); }
    const p = progression(m, k, t);
    if (p.abandon) return "Abandon";
    const x = texteEcartPremier(m, k, t, ordre);
    if (x) return x;
    if (p.arrive) { const tot = somme(m.concurrents[k].tours); return rallye ? chronoLong(tot) : chrono3(tot); }
    if (m.departs) return chronoLong(tempsCourse(m, k, t));
    return `${rallye ? "ES" : "Tour"} ${Math.min(m.tours, Math.floor(p.tours) + 1)}`;
  };
  const cl = el.querySelector("[data-classement]");
  if (cl) {
    majHtml(cl, ordre.map((k) => `<div class="cf-ligne${k === moi ? " cf-moi" : ""}">${pastille(ordre.indexOf(k) + 1)}<span class="cf-pile"><span class="cf-lib">${esc(m.concurrents[k].moi ? "Toi" : m.concurrents[k].nom)}</span></span><span class="cf-ecart chiffres">${esc(etatTout(k))}</span></div>`).join(""));
  }
  const place = ordre.indexOf(moi) + 1;
  const res = el.querySelector("[data-resultat]");
  const html = finie && m.resultat ? `<div class="cf-fin"><span class="cf-lib">Résultat : ${esc(m.resultat)}</span>${m.bonusPowerStage ? `<span class="cf-aide">Power Stage : +${m.bonusPowerStage} point${m.bonusPowerStage > 1 ? "s" : ""}</span>` : ""}</div>${boutonCf("Le détail de la manche", { plein: true, page: "courseManche", p: { id: m.id } })}`
    : `P${place} en ce moment · le résultat tombe à l'arrivée (${m.departs ? heure(enMs(m.fin)) : new Date(enMs(m.fin)).toLocaleTimeString("fr-BE", { hour: "2-digit", minute: "2-digit" })}), même l'app fermée.`;
  majHtml(res, html);
}

// ══ Le résultat (piste-1-3) et le championnat (piste-1-4) ════════════════════════════════════════════════════════════
/** « Mer. 25 » : le jour d'une manche, à l'heure du monde. */
const jourCourt = (ms, minutes) => { const d = murMonde(ms, minutes); return `${["Dim.", "Lun.", "Mar.", "Mer.", "Jeu.", "Ven.", "Sam."][d.getUTCDay()]} ${d.getUTCDate()}`; };
export const sous = (x) => `<span class="cf-sous">${esc(x)}</span>`;
/** La place en grand (« 4e ») et ce qu'elle dit, à côté (piste-1-3, piste-1-4). */
export const placeGrande = (n, sup, titre, detail, cls = "") => `<div class="cf-place"><span class="cf-n chiffres ${cls}">${n}${sup ? `<sup>${sup}</sup>` : ""}</span><span class="cf-pts chiffres">${titre}${detail ? `<small>${detail}</small>` : ""}</span></div>`;
const ligneLien = (texte, page, p, valeur = "") => `<button class="cf-ligne cf-ligne-lien" data-action="ouvrir" data-page="${esc(page)}" data-p='${esc(JSON.stringify(p))}'><span class="cf-aide cf-flex">${texte}</span>${valeur ? `<span class="cf-aide chiffres">${valeur}</span>` : ""}${svgChev}</button>`;

/** Les places au fil des tours ou des manches (une ligne par pilote, P1 en haut ; toi par-dessus, le premier en or). */
export function svgPlacesFidele(lignes, { h = 96 } = {}) {
  const n = Math.max(0, ...lignes.map((l) => l.places.length));
  if (n < 2) return "";
  const maxP = Math.max(2, ...lignes.flatMap((l) => l.places.filter((q) => q != null)));
  const W = 300, g = 8, X = (j) => g + (j * (W - 2 * g)) / (n - 1), Y = (q) => g + ((q - 1) * (h - 2 * g)) / (maxP - 1);
  const grille = Array.from({ length: Math.min(maxP, 12) }, (_, i) => { const y = Y(1 + (i * (maxP - 1)) / Math.max(1, Math.min(maxP, 12) - 1)).toFixed(1); return `<line class="cf-pl-grille" x1="0" x2="${W}" y1="${y}" y2="${y}"/>`; }).join("");
  const traits = [...lignes].sort((a, b) => (a.cls === "moi") - (b.cls === "moi") || (a.cls === "tete") - (b.cls === "tete")).map((l) => {
    const morceaux = [];
    let cur = [];
    l.places.forEach((q, j) => { if (q == null) { if (cur.length) morceaux.push(cur); cur = []; } else cur.push([X(j), Y(q)]); });
    if (cur.length) morceaux.push(cur);
    const fin = morceaux.length ? morceaux[morceaux.length - 1].slice(-1)[0] : null;
    return morceaux.map((m) => `<polyline class="cf-pl ${l.cls ?? ""}" points="${m.map((q) => q.map((v) => v.toFixed(1)).join(",")).join(" ")}"/>`).join("")
      + (fin ? `<circle class="cf-pl-fin ${l.cls ?? ""}" cx="${fin[0].toFixed(1)}" cy="${fin[1].toFixed(1)}" r="3"/>` : "");
  }).join("");
  return `<svg class="cf-places" viewBox="0 0 ${W} ${h}" preserveAspectRatio="none" aria-hidden="true">${grille}${traits}</svg>`;
}

/** D477 : une manche arrivée, fidèle à piste-1-3 : la place en grand, les puces, les cinq premiers et toi, les places au fil
 *  des tours, deux boutons ; puis les étapes d'un rallye et les événements. */
function blocDetailManche(d) {
  const lib = d.libelleTour, libm = lib.toLowerCase();
  const tete = d.classement.slice(0, 5), moi = d.classement.find((x) => x.moi);
  const lignes = moi && !tete.includes(moi) ? [...tete, moi] : tete;
  const pts = d.mesPoints ?? 0;
  const chips = [
    d.meilleurTour ? puce(`Meilleur tour ${esc(d.meilleurTour.split(" · ")[0])}`, "co-puce-mauve") : "",
    puce(esc(d.meteo)),
    d.discipline !== "drift" && d.discipline !== "rallye" ? puce(d.mesArrets ? `${d.mesArrets} arrêt${d.mesArrets > 1 ? "s" : ""}` : "Aucun arrêt") : "",
    d.bonusPowerStage ? puce(`Power Stage +${d.bonusPowerStage}`) : "",
    d.mesPenalites ? puce(`⚠ ${esc(d.mesPenalites)}`, "co-puce-alerte") : "",
    d.mesPneus ? puce(esc(d.mesPneus)) : "", // les gommes, relais par relais
  ].join("");
  const h = d.disqualifie ? placeGrande("DSQ", "", "Disqualifié", esc(d.disqualifie), "cf-perte cf-n-moyen") // la règle des deux gommes
    : d.position ? placeGrande(d.position, d.position === 1 ? "re" : "e", `+${pts} point${pts > 1 ? "s" : ""}`, `sur ${d.partants} partants`, d.position <= 3 ? `co-h${d.position}` : "")
    : placeGrande("Ab.", "", "0 point", `sur ${d.partants} partants`);
  // Les places : les cinq premiers et toi (piste-1-3 : six lignes) ; le vainqueur en or, toi par-dessus.
  const ids = new Set(lignes.map((x) => x.id));
  const courbes = d.positions.filter((c) => ids.has(c.id) || c.moi).map((c) => ({ places: c.positions, cls: c.moi ? "moi" : c.positions[c.positions.length - 1] === 1 ? "tete" : "" }));
  const traceD = d.trace ? carte(`<div class="tc-fiche">${svgCarte(traceDe(d.trace, d.discipline === "rallye"), [], { zones: zonesDe(d.serie), legende: true })}</div>`, { pad: true }) : ""; // D498
  return `${carte(`${h}<div class="cf-chips">${chips}</div>`)}${traceD}
    ${carte(`<div class="cf-lignes" id="co-detail-classement">${lignes.map(ligneClasseManche).join("")}${ligneLien("Tout le classement", "courseManche", { id: d.id, vue: "classement" })}</div>`)}
    ${courbes.length ? carte(`<button class="cf-ligne cf-ligne-lien cf-sans-filet" data-action="ouvrir" data-page="courseManche" data-p='${esc(JSON.stringify({ id: d.id, vue: "places" }))}'><span class="cf-lib cf-flex">Les places au fil des ${esc(libm)}s</span>${svgChev}</button>
      <div class="cf-graphe co-places">${svgPlacesFidele(courbes)}</div>`) : ""}
    ${d.etapes ? carte(`<div class="cf-lignes"><div class="cf-ligne cf-ligne-t"><span class="cf-lib">Les étapes</span></div>${d.etapes.map((x) => { const m = x.split(" · "); return `<div class="cf-ligne"><span class="cf-pile"><span class="cf-lib">${esc(m.slice(0, 2).join(" · "))}</span></span><span class="cf-ecart chiffres">${esc(m[2] ?? "")}</span></div>`; }).join("")}</div>`) : ""}
    <div class="co-boutons">${boutonCf(`${esc(lib)} par ${esc(libm)}`, { page: "courseManche", p: { id: d.id, vue: "tours" } })}${boutonCf("Championnat", { page: "courseChampionnat", p: { serie: d.serie, edition: d.edition } })}</div>
    ${d.evenements.length ? carte(`<div class="cf-lignes" id="co-detail-evenements">${ligneLien("Les événements", "courseManche", { id: d.id, vue: "evenements" }, String(d.evenements.length))}</div>`) : ""}`;
}

/** D477 : un championnat, fidèle à piste-1-4 : ta place en grand, la jauge des manches et les points encore en jeu ; la
 *  grille des points (les trois dernières manches) ; la prochaine ; puis les places au fil des manches et les manches. */
function blocChampionnat(c) {
  const tete = c.lignes.slice(0, 6), moi = c.lignes.find((x) => x.moi);
  const lignes = moi && !tete.includes(moi) ? [...tete, moi] : tete;
  const restent = c.manches.length - c.arrivees;
  const ecart = c.ecartPremier ?? 0;
  const detail = c.finale ?? `${ecart === 0 ? "Tu mènes" : `à ${ecart} du premier`}${restent > 0 ? `, ${restent} manche${restent > 1 ? "s" : ""} à courir` : ""}`;
  const h = moi ? placeGrande(moi.position, moi.position === 1 ? "er" : "e", `${moi.points} point${moi.points > 1 ? "s" : ""}`, esc(detail), moi.position <= 3 ? `co-h${moi.position}` : "")
    : c.lignes[0] ? placeGrande(c.lignes[0].points, "", esc(c.lignes[0].nom), "en tête · tu n'es pas inscrit") : "";
  const cols = c.manches.filter((m) => m.arrivee).map((m) => m.numero - 1).slice(-3);
  const tops = cols.map((i) => Math.max(0, ...c.lignes.map((x) => Number(x.parManche[i]) || 0)));
  const grille = (x) => `<div class="cf-ligne cf-pts-grille${x.moi ? " cf-moi" : ""}">${pastille(x.position)}<span class="cf-lib">${x.moi ? "Toi" : lienPilote(x.pilote, esc(x.nom), { pseudo: x.nom })}</span>${cols.map((i, j) => { const v = x.parManche[i] ?? "—"; return `<span class="chiffres cf-mpt${Number(v) === tops[j] && tops[j] > 0 ? " cf-top" : ""}">${esc(v)}</span>`; }).join("")}<span class="chiffres cf-tot">${x.points}</span></div>`;
  const entete = `<div class="cf-ligne cf-pts-grille cf-pts-tete"><span></span><span class="cf-t">Pilote</span>${cols.map((i) => `<span class="cf-t">M${i + 1}</span>`).join("")}<span class="cf-t cf-tot">Total</span></div>`;
  const ligneM = (m) => { const v = esc(m.resultat ?? (m.arrivee ? "Courue" : heure(enMs(m.date)))); return m.detail ? ligneLien(`${m.numero}. ${esc(m.circuit)}`, "courseManche", { id: m.detail }, v) : `<div class="cf-ligne"><span class="cf-aide cf-flex">${m.numero}. ${esc(m.circuit)}</span><span class="cf-aide chiffres">${v}</span></div>`; };
  const montres = c.lignes.filter((x) => x.position <= 3 || x.moi);
  const part = Math.round((100 * c.arrivees) / Math.max(1, c.manches.length));
  const prochaine = c.prochaine ? c.prochaine.replace(/, (Lun|Mar|Mer|Jeu|Ven|Sam|Dim)\. /, (_, j) => `, ${{ Lun: "lundi", Mar: "mardi", Mer: "mercredi", Jeu: "jeudi", Ven: "vendredi", Sam: "samedi", Dim: "dimanche" }[j]} `) : null;
  return `${carte(`${h}<div class="cf-jauge-ch">${jaugeFine(part / 100)}<div class="cf-bouts"><span>Manche ${c.arrivees} sur ${c.manches.length}</span><span class="chiffres">${c.pointsEnJeu ?? 0} pts encore en jeu</span></div></div>`)}
    ${carte(`<div class="cf-lignes" id="co-championnat" style="--cols:${cols.length}">${entete}${lignes.map(grille).join("")}${ligneLien(`Les ${c.lignes.length} pilotes`, "courseChampionnat", { serie: c.serie, edition: c.edition, vue: "points" })}</div>`)}
    ${prochaine ? carte(`<div class="cf-ligne cf-sans-filet"><span class="cf-pile"><span class="cf-lib">Prochaine : ${esc(lieuCourt(prochaine.split(",")[0]))},${esc(prochaine.split(",").slice(1).join(","))}</span><span class="cf-aide">Manche ${c.arrivees + 1} sur ${c.manches.length}${restent > 0 ? `, ${c.pointsEnJeu ?? 0} points à prendre` : ""}</span></span></div>`) : ""}
    ${c.arrivees >= 2 ? carte(`<div class="cf-ligne cf-sans-filet"><span class="cf-lib">Les places au fil des manches</span></div><div class="cf-graphe">${svgPlacesFidele(montres.map((l) => ({ places: l.rangs, cls: l.moi ? "moi" : l.position === 1 ? "tete" : "" })), { h: 88 })}</div>`) : ""}
    ${carte(`<div class="cf-lignes"><div class="cf-ligne cf-ligne-t"><span class="cf-lib">Les manches</span></div>${c.manches.map(ligneM).join("")}</div>`)}`;
}

// ══ D477 : le détail d'une manche et d'un championnat (EcranDetailCourse.swift) ═══
/** D485 E (piste 1) : la place en pastille (or, argent, bronze), le nom, l'écart ; toi en blanc, surligné. */
const pastille = (pos, vide = "Ab.") => `<span class="co-pos chiffres ${pos && pos <= 3 ? PODIUM[pos] : ""}">${pos ?? vide}</span>`;
/** Course fidèle (piste-1-3) : une ligne du classement d'une manche, la même partout : la place en pastille, le nom, l'écart
 *  (le vainqueur : ses points) ; toi surligné. */
// D499 : un pilote simulé ouvre sa fiche de pilote (lienPilote).
const ligneClasseManche = (x) => `<div class="cf-ligne${x.moi ? " cf-moi" : ""}">${pastille(x.position)}<span class="cf-pile"><span class="cf-lib">${x.moi ? "Toi" : lienPilote(x.pilote, esc(x.nom), { pseudo: x.nom })}</span></span><span class="cf-ecart chiffres">${esc(x.position === 1 ? `${x.points} pts` : x.ecart)}</span></div>`;
/** D507 : les choix du direct (rythme, notes, mode moteur, drift, consigne) en segments ; le parc d'assistance ; « Repartir ». */
function blocActionsDirect(a) {
  const groupes = a.groupes.map((x) => `<div class="pile cf-choix"><span class="libelle">${esc(x.titre)}</span>
    <div data-groupe="${esc(x.id)}">${segment(x.valeurs.map((v) => [v.id, v.nom]), x.choisi ?? "", "choixDirect")}</div>
    <p class="aide">${esc(x.aide)}</p></div>`).join("");
  const assistance = a.assistance ? `<div class="pile cf-choix"><span class="libelle">Parc d'assistance</span><p class="aide">${esc(a.assistance)}</p>
    <div class="rangee">${[15, 30, 45].map((m) => petit(`${m} min`, "assistanceDirect", { donnees: { minutes: m } })).join("")}</div></div>` : "";
  const repartir = a.repartir ? `<div class="rangee entre"><p class="aide">${esc(a.repartir)}</p>${petit("Repartir", "repartirDirect", { plein: true })}</div>` : "";
  return `<div class="pile">${groupes}${assistance}${repartir}</div>`;
}

const ligneTourDetail = (x, libelle) => `<div class="co-ligne-detail"><div class="co-manche"><span class="aide">${esc(x.nom ?? `${libelle} ${x.numero}`)}${x.arret ? " · stand" : ""}</span><span class="chiffres${x.meilleur ? " co-meilleur" : ""}">${esc(x.temps)}${x.position ? ` <span class="aide">P${x.position}</span>` : ""}</span></div>${x.secteurs.length ? `<div class="aide chiffres">${x.secteurs.map((s, k) => `S${k + 1} ${esc(s)}`).join(" · ")}</div>` : ""}${(x.penalites ?? []).map((y) => `<div class="co-penalite">⚠ ${esc(y)}</div>`).join("")}</div>`;
const ICONE_EV = { arret: "🔧", abandon: "✖", meteo: "☂", meilleur: "⏱", toupie: "↻", penalite: "⚠" };
const ligneEvenement = (x, libelle) => `<div class="aide${x.moi ? " co-fort" : ""}">${ICONE_EV[x.genre] ?? "•"} ${x.tour ? `${esc(libelle)} ${x.tour} · ` : ""}${esc(x.texte)}</div>`;

export const puce = (texte, cls = "") => `<span class="co-puce ${cls}">${texte}</span>`;

/** Une sous-page du détail : tout le classement, les places, les tours de chacun, les événements. */
function blocDetailMancheVue(d, vue, choisi) {
  const lib = d.libelleTour;
  const choix = (sel) => `<select class="champ" data-saisie="choisirPiloteDetail" aria-label="Pilote">${d.classement.map((x) => `<option value="${x.id}" ${x.id === sel ? "selected" : ""}>${x.position ? `P${x.position}` : "Ab."} · ${esc(x.nom)}</option>`).join("")}</select>`;
  if (vue === "classement") {
    return `<div class="aide">${esc(d.circuitNom)} · ${d.partants} partants</div>${carte(`<div class="cf-lignes">${d.classement.map(ligneClasseManche).join("")}</div>`)}
      <div class="aide">L'écart : au premier, à l'arrivée. Les points aux dix premiers.</div>`;
  }
  if (vue === "evenements") return carte(`<div class="co-section">${d.evenements.map((x) => ligneEvenement(x, lib)).join("")}</div>`, { pad: true });
  if (vue === "places") {
    const sel = choisi ?? d.classement[0]?.id;
    return carte(`<div class="co-section">${choix(sel)}<div class="cf-graphe co-places">${svgPlacesFidele(d.positions.filter((c) => c.moi || c.id === sel).map((c) => ({ places: c.positions, cls: c.moi ? "moi" : "tete" })), { h: 140 })}</div>
      <div class="aide">En blanc : toi ; en or : le pilote choisi. P1 en haut.</div></div>`, { pad: true });
  }
  const sel = choisi ?? d.pilotes.find((x) => x.moi)?.id ?? d.pilotes[0]?.id;
  const p = d.pilotes.find((x) => x.id === sel);
  return carte(`<div class="co-section">${choix(sel)}<div id="co-detail-tours">${(p?.tours ?? []).map((x) => ligneTourDetail(x, lib)).join("") || `<div class="aide">Aucun ${esc(lib.toLowerCase())} bouclé.</div>`}</div>
    <div class="aide">En accent : le meilleur de ce pilote · stand : un arrêt au stand · P : la place à la fin du ${esc(lib.toLowerCase())}.</div></div>`, { pad: true });
}

function blocPointsChampionnat(c) {
  const tete = `<tr><th></th>${c.manches.map((m) => `<th>M${m.numero}</th>`).join("")}<th>Total</th></tr>`;
  const corps = c.lignes.map((x) => `<tr class="${x.moi ? "co-moi" : ""}"><th>${x.position}. ${x.moi ? esc(x.nom) : lienPilote(x.pilote, esc(x.nom), { pseudo: x.nom })}</th>${x.parManche.map((v) => `<td class="${v === "—" ? "aide" : ""}">${esc(v)}</td>`).join("")}<td class="co-fort">${x.points}</td></tr>`).join("");
  return carte(`<div class="co-section"><div class="titre">Points par manche</div>
      <div class="co-grille-points"><table class="chiffres" id="co-points">${tete}${corps}</table></div>
      <div class="aide">— : pas encore courue · F : forfait. Points ${esc(c.bareme)} aux dix premiers.</div>
      <div class="aide">${c.manches.map((m) => `M${m.numero} ${esc(m.circuit)}`).join(" · ")}</div></div>`, { pad: true });
}

export const pages = {
  // D458 : la fiche d'un circuit (ses records par catégorie, tes tours).
  courseCircuit: {
    titre: "Circuit",
    css: "course",
    async donnees(ctx, p) { return { t: await ctx.tableau("circuits") }; },
    rendu(d, ctx, p) {
      const c = d.t ? [...d.t.ici, ...d.t.ailleurs].find((x) => x.id === p?.id) : null;
      if (!c) return `${entetePousse("Circuit")}${vide("Ce circuit n'existe plus.")}`;
      return `${entetePousse(esc(c.nom))}<div class="pile co-page" id="zone-course">${blocFiche(c, d.t)}</div>`;
    },
    actions: {},
  },
  // D461 : les réglages d'une voiture pour un circuit (EcranReglagesCourse sur l'iPhone).
  courseReglages: {
    titre: "Réglages",
    css: "course",
    async donnees(ctx, p) { return { t: await ctx.tableau("circuits") }; },
    rendu(d, ctx, p) {
      const c = d.t?.ici.find((x) => x.id === p?.circuit);
      const w = c?.vehicules.find((x) => x.id === Number(p?.vehicule));
      if (!c || !w?.reglages) return `${entetePousse("Réglages")}${vide("Va au circuit avec ta voiture pour la régler.")}`;
      return `${entetePousse(`Réglages · ${esc(w.nom)}`)}<div class="pile co-page" id="zone-course">${blocReglages(d.t, c, w, vue(p))}</div>`;
    },
    actions: {
      // Le curseur bouge : la valeur s'affiche tout de suite (sans redessiner, le doigt garde le curseur) ; « Enregistrer » s'allume.
      reglerCurseur(ctx, el, d, p) {
        const c = d?.t?.ici.find((x) => x.id === p?.circuit);
        const w = c?.vehicules.find((x) => x.id === Number(p?.vehicule));
        if (!w?.reglages) return;
        const cle = `${c.id}|${w.id}`;
        const x = vue(p);
        const v = [...(x.reglages[cle] ?? w.reglages.valeurs)];
        const i = Number(el.dataset.i);
        v[i] = Number(el.value);
        x.reglages[cle] = v;
        const z = document.querySelector(`#zone-course [data-valeur-curseur="${i}"]`);
        if (z) z.textContent = `${v[i]} / ${w.reglages.crans}`;
        const b = document.querySelector("#zone-course [data-action=enregistrerReglages]");
        if (b) b.disabled = w.reglages.enPiste || v.every((y, k) => y === w.reglages.valeurs[k]);
      },
      reglageDeBase(ctx, b, d, p) { vue(p).reglages[b.dataset.cle] = b.dataset.base.split(",").map(Number); ctx.redessiner(); },
      async enregistrerReglages(ctx, b, d, p) {
        const cle = `${b.dataset.circuit}|${b.dataset.vehicule}`;
        const c = d.t.ici.find((x) => x.id === b.dataset.circuit);
        const w = c?.vehicules.find((x) => x.id === Number(b.dataset.vehicule));
        const v = vue(p).reglages[cle] ?? w?.reglages?.valeurs;
        if (!v || v.length !== 5) return;
        // Course fidèle : les cinq réglages seulement ; sans « pneus », le moteur garde ceux montés (choisis sur la page du circuit).
        const op = { reglages: { circuit: b.dataset.circuit, vehicule: Number(b.dataset.vehicule), valeurs: v } };
        if (await ctx.decider("circuits", op, { succes: `Réglages enregistrés pour ${c?.nom ?? "ce circuit"}` })) {
          delete vue(p).reglages[cle];
          await ctx.rafraichir();
        }
      },
    },
  },
  // D477 : le détail d'une manche arrivée (p.id « série:édition:manche » ; p.vue : « classement », « places », « tours », « evenements »).
  courseManche: {
    titre: "Manche",
    css: "course",
    async donnees(ctx, p) { return { d: await ctx.tableau("courseManche", { id: p?.id ?? "" }) }; },
    rendu(d, ctx, p) {
      const x = d.d;
      if (!x) return `${entetePousse("Manche")}${vide("Le détail s'ouvre à l'arrivée de la manche.")}`;
      const titres = { classement: "Classement", places: "Places", evenements: "Événements", tours: `${x.libelleTour} par ${x.libelleTour.toLowerCase()}` };
      const titre = p?.vue ? titres[p.vue] ?? titres.tours : `Manche ${x.manche}, ${lieuCourt(x.circuitNom)}`; // piste-1-3
      const corps = p?.vue ? blocDetailMancheVue(x, p.vue, vue(p).piloteDetail) : blocDetailManche(x);
      return `${entetePousse(titre, p?.vue ? "" : sous(jourCourt(enMs(x.date), x.minutesMonde)))}<div class="pile co-page cf-page" id="zone-course">${corps}</div>`;
    },
    actions: {
      choisirPiloteDetail(ctx, el, d, p) { vue(p).piloteDetail = Number(el.value); ctx.redessiner(); },
    },
  },
  // D477 : le détail d'un championnat (p.serie, p.edition ; p.vue « points » : tout le classement, manche par manche).
  courseChampionnat: {
    titre: "Championnat",
    css: "course",
    async donnees(ctx, p) { return { c: await ctx.tableau("courseChampionnat", { serie: p?.serie ?? "", ...(p?.edition != null ? { edition: Number(p.edition) } : {}) }) }; },
    rendu(d, ctx, p) {
      const c = d.c;
      if (!c) return `${entetePousse("Championnat")}${vide("Ce championnat n'existe plus.")}`;
      // D487 (ecran-13) : Pilotes / Constructeurs, quand la série a ses écuries.
      const onglets = (c.constructeurs ?? []).length && p?.vue !== "points"
        ? `<div class="segment" role="group">${[["pilotes", "Pilotes"], ["constructeurs", "Constructeurs"]].map(([k, nom]) => `<button data-action="ouvrir" data-page="courseChampionnat" data-p='${esc(JSON.stringify({ serie: c.serie, edition: c.edition, ...(k === "constructeurs" ? { vue: k } : {}) }))}' aria-pressed="${(p?.vue === "constructeurs") === (k === "constructeurs")}">${nom}</button>`).join("")}</div>` : "";
      const corps = p?.vue === "points" ? blocPointsChampionnat(c) : p?.vue === "constructeurs" ? blocConstructeurs(c) : blocChampionnat(c);
      return `${entetePousse(c.serieNom, sous(`Édition ${c.edition}`))}<div class="pile co-page cf-page" id="zone-course">${onglets}${corps}</div>`;
    },
    actions: {},
  },
  // D485 E : le garage de course, une voiture, l'écurie (p.vue : « pilotes », « sponsors »).
  courseGarage: {
    titre: "Garage",
    css: "course",
    async donnees(ctx) { return { t: await ctx.tableau("circuits") }; },
    rendu(d) {
      if (!d.t) return `${entetePousse("Garage")}${vide("Les circuits arrivent avec une saison en cours.")}`;
      const n = d.t.garage?.length ?? 0;
      return `${entetePousse("Garage", sous(`${n} voiture${n > 1 ? "s" : ""}`))}<div class="pile co-page cf-page" id="zone-course">${blocGarage(d.t)}</div>`;
    },
    actions: { categorieGarage(ctx, b) { categorieGarage = b.dataset.valeur; ctx.redessiner(); } },
  },
  courseVoiture: {
    titre: "Voiture",
    css: "course",
    async donnees(ctx) { return { t: await ctx.tableau("circuits") }; },
    rendu(d, ctx, p) {
      const v = d.t?.garage?.find((x) => x.id === Number(p?.id));
      if (!v) return `${entetePousse("Voiture")}${vide("Cette voiture n'est plus dans ton garage.")}`;
      return `${entetePousse(v.nom)}<div class="pile co-page cf-page" id="zone-course">${blocVoitureGarage(v)}</div>`;
    },
    actions: {},
  },
  courseEcurie: {
    titre: "Écurie",
    css: "course",
    async donnees(ctx, p) {
      const [t, f] = await Promise.all([ctx.tableau("circuits"), p?.vue === "fiche" && p?.id ? ctx.tableau("ecurieFiche", { id: p.id }) : null]);
      return { t, f };
    },
    rendu(d, ctx, p) {
      if (!d.t) return `${entetePousse("Écurie")}${vide("Les circuits arrivent avec une saison en cours.")}`;
      const e = d.t.ecurie, x = e?.d487;
      const o = p?.vue === "offre" ? x?.offres.find((y) => y.id === p.id) : null;
      const w = p?.vue === "pieces" ? x?.voitures.find((y) => y.id === Number(p.id)) : null;
      const sec = p?.vue === "seconde" ? x?.secondes.find((y) => y.serie === p.serie) : null;
      const titres = { pilotes: "Pilotes", sponsors: "Sponsors", marche: "Marché des pilotes", fiche: "Pilote", offre: o?.marque ?? "Offre", livree: "Livrée",
        bureau: "Bureau d'études", stock: "Stock de pièces", concevoir: x?.bureau?.pieces.find((y) => y.famille === p?.famille && y.gamme === p?.gamme)?.nom ?? "Bureau d'études", pieces: "Pièces", seconde: sec?.serieNom ?? "Seconde voiture",
        sponsoring: "Sponsoring", nom: "Le nom" };
      const titre = titres[p?.vue] ?? e?.nom ?? "Écurie"; // entetePousse l'échappe
      const droites = { marche: x ? `${x.marche.length} libres` : "", sponsors: x ? `${x.livree.filter((y) => y.marque).length} sur ${x.livree.length}` : "", offre: o?.emplacementNom ?? "",
        livree: "selon la série", bureau: x?.voitures.map((y) => y.gamme.toUpperCase()).join(" · ") ?? "", pieces: w ? `${w.nom} · ${w.regime}` : "",
        seconde: sec ? `Édition ${sec.edition}` : "", fiche: d.f?.serieNom ? `N° ${d.f.code}` : "" };
      const droite = e?.fondee && !p?.vue ? sous(x ? `Notoriété ${x.notoriete}` : `Visibilité ${e.visibilite}`) : droites[p?.vue] ? sous(droites[p.vue]) : "";
      return `${entetePousse(titre, droite)}<div class="pile co-page cf-page" id="zone-course">${blocEcurie(d.t, vue(p), p?.vue, p ?? {}, d.f)}</div>`;
    },
    actions: {},
  },
  // D465 : une discipline sur sa page (sa règle, son échelle, ses séries).
  courseDiscipline: {
    titre: "Discipline",
    css: "course",
    async donnees(ctx, p) { return { t: await ctx.tableau("circuits") }; },
    rendu(d, ctx, p) {
      const x = d.t?.disciplines?.find((y) => y.id === p?.id);
      if (!x) return `${entetePousse("Discipline")}${vide("Cette discipline n'existe plus.")}`;
      return `${entetePousse(esc(x.nom))}<div class="pile co-page" id="zone-course">${blocDiscipline(x, d.t)}</div>`;
    },
    actions: {},
  },
  // D452 (des pages courtes) : une série sur sa page (s'inscrire, calendrier, classement).
  courseSerie: {
    titre: "Série",
    css: "course",
    async donnees(ctx, p) { return { t: await ctx.tableau("circuits") }; },
    rendu(d, ctx, p) {
      const s = d.t?.series.find((x) => x.id === p?.id);
      if (!s) return `${entetePousse("Série")}${vide("Cette série n'existe plus.")}`;
      return `${entetePousse(esc(s.nom))}<div class="pile co-page" id="zone-course">${carteSerie(s, vue(p))}</div>`;
    },
    actions: {},
  },
  // Course fidèle (piste-1-2) : le direct d'une manche sur sa page.
  courseDirect: {
    titre: "Direct",
    css: "course",
    async donnees(ctx) { return { t: await ctx.tableau("circuits") }; },
    rendu(d, ctx, p) {
      const m = d.t?.manche;
      if (!m) return `${entetePousse("Direct")}${vide("Pas de manche en direct : la prochaine est sur l'accueil de Course.")}`;
      setTimeout(directAVue, 0);
      return `${entetePousse(`${m.serieNom}, ${lieuCourt(m.circuitNom)}`, sous(`Manche ${m.manche}`))}<div class="pile co-page cf-page" id="zone-course">${blocMancheFidele(m, vue(p))}</div>`;
    },
    actions: {},
  },
  // Course fidèle : Rouler, Séries, Résultats, Records, chacun sur sa page (les tuiles de l'accueil).
  courseOnglet: {
    titre: "Course",
    css: "course",
    async donnees(ctx) { return { t: await ctx.tableau("circuits") }; },
    rendu(d, ctx, p) {
      const t = d.t, o = p?.onglet ?? "piste";
      const titre = { piste: "Rouler", series: "Séries", resultats: "Résultats", circuits: "Records" }[o] ?? "Rouler";
      if (!t) return `${entetePousse(titre)}${vide("Les circuits arrivent avec une saison en cours.")}`;
      const v = vue(p);
      v.onglet = o;
      const enPiste = t.session && !t.session.finie;
      if (enPiste) setTimeout(directAVue, 0);
      const corps = o === "series" ? blocDisciplines(t) : o === "resultats" ? blocResultats(t) : o === "circuits" ? blocRecords(t)
        : `${enPiste ? blocDirect(t.session) : ""}${blocPilote(t, v)}${blocPiste(t, v)}`;
      return `${entetePousse(titre)}<div class="pile co-page" id="zone-course">${corps}</div>`;
    },
    actions: {},
  },
  course: {
    titre: "Course",
    css: "course",
    async donnees(ctx, p) { return { t: await ctx.tableau("circuits") }; },
    rendu(d, ctx, p) {
      const t = d.t;
      if (!t) return `${entetePousse("Course")}${vide("Les circuits arrivent avec une saison en cours.")}`;
      if (!t.permis) return `${entetePousse("Course")}${vide("Les circuits sont coupés dans ce monde.")}`;
      // Piste-1-1 : la prochaine manche en grand, la bande de la semaine, tes championnats, les tuiles (chacune sa page).
      return `${entetePousse("Course")}<div class="pile co-page cf-page" id="zone-course">${accueilCourse(t)}</div>`;
    },
    actions: {
      ongletCourse(ctx, b, d, p) { vue(p).onglet = b.dataset.valeur; ctx.redessiner(); },
      choisirCircuit(ctx, b, d, p) { vue(p).circuit = b.dataset.id; ctx.redessiner(); },
      choisirVehicule(ctx, b, d, p) { vue(p).vehicule = Number(b.dataset.id); ctx.redessiner(); },
      choisirKart(ctx, b, d, p) { vue(p).monKart = b.dataset.id ? Number(b.dataset.id) : null; ctx.redessiner(); }, // D465
      async monterPneus(ctx, b, d) { // D468 : les pneus de la voiture choisie, montés tout de suite (les réglages ne changent pas)
        const c = d.t.ici.find((x) => x.id === b.dataset.circuit);
        const w = c?.vehicules.find((x) => x.id === Number(b.dataset.vehicule));
        const x = w?.pneus?.find((y) => y.id === b.dataset.id);
        if (!w?.reglages || !x || x.monte) return;
        const op = { reglages: { circuit: c.id, vehicule: w.id, valeurs: w.reglages.valeurs, pneus: x.id } };
        if (await ctx.decider("circuits", op, { succes: `${x.nom} montés` })) await ctx.rafraichir();
      },
      async reconnaissance(ctx, b) { // D465 : une passe de reconnaissance, le copilote prend les notes
        if (await ctx.decider("circuits", { reconnaissances: { rallye: b.dataset.id } }, { succes: "Reconnaissances : ton copilote prend les notes" })) await ctx.rafraichir();
      },
      choisirFormule(ctx, b, d, p) { vue(p).formule = b.dataset.valeur; ctx.redessiner(); },
      allerRouler(ctx, b, d, p) { const x = vue(p); x.onglet = "piste"; if (b.dataset.id) x.circuit = b.dataset.id; ctx.redessiner(); },
      instructeur(ctx, b, d, p) { const x = vue(p); x.instructeur = !x.instructeur; ctx.redessiner(); },
      async atelier(ctx, b) { if (await ctx.decider("circuits", { atelier: { vehicule: Number(b.dataset.id) } }, { succes: "Pneus et freins neufs" })) await ctx.rafraichir(); },
      async examen(ctx, b) {
        const op = { examenLicence: { licence: b.dataset.licence, circuit: b.dataset.circuit, vehicule: Number(b.dataset.vehicule) } };
        if (await ctx.decider("circuits", op, { succes: "Examen : un tour sous le temps cible" })) await ctx.rafraichir();
      },
      tousVehicules(ctx, b, d, p) { vue(p).tousVehicules = true; ctx.redessiner(); },
      choisirVoiture(ctx, b, d, p) { vue(p).voiture[b.dataset.serie] = Number(b.dataset.id); ctx.redessiner(); },
      choisirPiloteSerie(ctx, b, d, p) { vue(p).pilote[b.dataset.serie] = b.dataset.id || null; ctx.redessiner(); },
      async fonderEcurie(ctx, b, d, p) {
        const nom = document.getElementById("co-nom-ecurie")?.value ?? "";
        vue(p).nomEcurie = nom;
        if (await ctx.decider("circuits", { fonderEcurie: { nom } }, { succes: "Écurie fondée" })) await ctx.rafraichir();
      },
      async engagerPilote(ctx, b) { if (await ctx.decider("circuits", { engagerPilote: { _0: b.dataset.id } }, { succes: "Pilote engagé" })) await ctx.rafraichir(); },
      async renvoyerPilote(ctx, b) { if (await ctx.decider("circuits", { renvoyerPilote: { _0: b.dataset.id } }, { succes: "Pilote renvoyé" })) await ctx.rafraichir(); },
      async mecanos(ctx, b) { if (await ctx.decider("circuits", { mecanos: { _0: Number(b.dataset.n) } }, { succes: "Mécanos réglés" })) await ctx.rafraichir(); },
      async signerSponsor(ctx, b) { if (await ctx.decider("circuits", { signerSponsor: { _0: b.dataset.id } }, { succes: "Sponsor signé" })) await ctx.rafraichir(); },
      async enPiste(ctx, b, d, p) {
        const vehicule = b.dataset.kart || !b.dataset.vehicule ? null : Number(b.dataset.vehicule);
        const corps = { circuit: b.dataset.circuit, session: b.dataset.formule, ...(vehicule != null ? { vehicule } : {}) };
        const op = vue(p).instructeur ? { enPisteInstructeur: corps } : { enPiste: corps }; // D452 suite
        if (await ctx.decider("circuits", op, { succes: "En piste : les tours tombent en direct" })) await ctx.rafraichir();
      },
      async stand(ctx) { if (await ctx.decider("circuits", { rentrerAuStand: {} }, { succes: "Retour au stand" })) await ctx.rafraichir(); },
      choisirPneusArret(ctx, b, d, p) { vue(p).pneusArret = b.dataset.id; ctx.redessiner(); }, // D472
      // D507 : un choix du direct ; l'encodage de Swift : {"directChoix":{"_0":{"rythme":{"_0":"attaque"}}}}.
      async choixDirect(ctx, b) {
        const g = b.closest("[data-groupe]")?.dataset.groupe, v = b.dataset.valeur;
        if (!g || !v || b.getAttribute("aria-pressed") === "true") return;
        if (await ctx.decider("circuits", { directChoix: { _0: { [g]: { _0: v } } } }, { succes: "Choix noté" })) await ctx.rafraichir();
      },
      async assistanceDirect(ctx, b) {
        const minutes = Number(b.dataset.minutes);
        if (await ctx.decider("circuits", { directChoix: { _0: { assistance: { minutes } } } }, { succes: `Parc d'assistance : ${minutes} min` })) await ctx.rafraichir();
      },
      async repartirDirect(ctx) {
        if (await ctx.decider("circuits", { directChoix: { _0: { repartir: {} } } }, { succes: "Reparti" })) await ctx.rafraichir();
      },
      vueDirect(ctx, b) { ecrireVue(b.dataset.cle, b.dataset.valeur); ctx.redessiner(); }, // Course fidèle : la vue du grand cadre
      ouvrirStand(ctx, b, d, p) { vue(p).standOuvert = true; ctx.redessiner(); }, // piste-1-2 : « S'arrêter au stand » ouvre le choix des pneus
      fermerStand(ctx, b, d, p) { vue(p).standOuvert = false; ctx.redessiner(); },
      async arretStand(ctx, b, d, p) { // D472 : s'arrêter au stand à la fin du tour, changer de pneus
        const pneus = b.dataset.pneus;
        if (!pneus) return;
        if (await ctx.decider("circuits", { arretAuStand: { pneus } }, { succes: "Arrêt au stand à la fin du tour" })) { vue(p).pneusArret = null; vue(p).standOuvert = false; await ctx.rafraichir(); }
      },
      async allerCircuit(ctx, b, d) {
        const c = d.t.ici.find((x) => x.id === b.dataset.id);
        const q = c?.allerY?.params;
        if (!q) return ctx.toast("Aucun moyen d'y aller pour l'instant.", "refus");
        if (await ctx.decider("monde", { allerA: { lieu: q.lieu, moyen: q.moyen, ...(q.vehicule != null ? { vehicule: Number(q.vehicule) } : {}) } }, { succes: `En route pour ${c.nom}` })) await ctx.rafraichir();
      },
      async conduire(ctx, b, d, p) {
        const c = d.t.ici.find((x) => x.id === vue(p).circuit) ?? d.t.ici[0];
        const q = c?.vehicules.find((w) => w.id === Number(b.dataset.id))?.conduire?.params;
        if (!q) return;
        if (await ctx.decider("monde", { allerA: { lieu: q.lieu, moyen: q.moyen, vehicule: Number(q.vehicule) } }, { succes: `Au volant, vers ${c.nom}` })) await ctx.rafraichir();
      },
      async porter(ctx, b, d, p) {
        const c = d.t.ici.find((x) => x.id === vue(p).circuit) ?? d.t.ici[0];
        const w = c?.vehicules.find((x) => x.id === Number(b.dataset.id));
        if (!w?.porterMode) return;
        const op = { expedier: { vehicules: [w.id], vers: c.ville, mode: w.porterMode, lieu: c.lieu } };
        if (await ctx.decider("mer", op, { succes: `${w.nom} part vers ${c.nom}` })) await ctx.rafraichir();
      },
      async inscrire(ctx, b, d, p) {
        const s = d.t.series.find((x) => x.id === b.dataset.serie);
        const vehicule = s && !s.fournie ? (vue(p).voiture[s.id] ?? s.vehicules[0]?.id) : null;
        const pilote = vue(p).pilote[b.dataset.serie] ?? (b.dataset.pilote || null); // D477 : le pilote libre proposé
        const op = pilote ? { inscrirePilote: { serie: b.dataset.serie, pilote, ...(vehicule != null ? { vehicule } : {}) } }
          : { inscrire: { serie: b.dataset.serie, ...(vehicule != null ? { vehicule } : {}) } };
        if (await ctx.decider("circuits", op, { succes: `Inscrit : ${s?.nom ?? ""}` })) await ctx.rafraichir();
      },
      async licence(ctx, b) {
        if (await ctx.decider("circuits", { licence: { _0: b.dataset.id } }, { succes: "Licence obtenue" })) await ctx.rafraichir();
      },
    },
  },
};
pages.courseSerie.actions = pages.course.actions; // les mêmes gestes (s'inscrire, choisir la voiture, le pilote)
pages.courseCircuit.actions = pages.course.actions;
pages.courseDiscipline.actions = pages.course.actions;
pages.courseGarage.actions = pages.course.actions; // D485 E
pages.courseVoiture.actions = pages.course.actions;
Object.assign(pages.course.actions, actionsEcurie(vue)); // D487 : les gestes de l'écurie (course-ecurie.js)
pages.courseEcurie.actions = pages.course.actions;
pages.courseDirect.actions = pages.course.actions; // Course fidèle
pages.courseOnglet.actions = pages.course.actions;
