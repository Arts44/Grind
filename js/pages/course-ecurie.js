// ══════════════════════════════════════════════════════════════════════
//  L'écurie D487 (1.19.58-59) dans la langue de course-fidele : les écrans
//  des maquettes docs/maquettes/ecurie-d487/ecran-1 à 15. Tout vient du
//  tableau « circuits » (TableauCircuits.Ecurie.d487, TableauEcurieD487.swift),
//  de « ecurieFiche » (la fiche d'un simulé) et de « courseChampionnat »
//  (ses constructeurs). iPhone : Rente/Ecrans/EcransEcurieD487.swift.
//
//  Les vues de la page courseEcurie (p.vue) : rien (l'accueil, ecran-4),
//  « pilotes », « marche » (ecran-3), « fiche » (p.id, ecran-2),
//  « sponsors » (ecran-5, ecran-15), « offre » (p.id, ecran-6), « livree »
//  (ecran-9), « bureau » (ecran-7), « concevoir » (ecran-11), « pieces »
//  (p.id, ecran-10), « seconde » (p.serie, ecran-12), « sponsoring »
//  (ecran-8, mes boîtes), « nom » (renommer l'écurie, comme F1 Clash).
// ══════════════════════════════════════════════════════════════════════
import { montant, esc } from "../format.js?v=2c32ab4c";
import { carte, segment, pilules, jaugeFine, vide } from "../ui.js?v=2c32ab4c";
import { SILHOUETTES } from "../silhouettes-ecurie.js?v=2c32ab4c";
import { ligneCf, carteLignes, initiales, boutonCf, placeGrande, svgChev, lieuCourt, placeSerie } from "./course.js?v=2c32ab4c";

/** « 412 k€ » au-delà de 10 000 € ; sinon le montant entier. */
export const kEuros = (c) => (Math.abs(c ?? 0) >= 1000000 ? `${Math.round((c ?? 0) / 100000).toLocaleString("fr-BE")} k€` : montant(c ?? 0));
/** Trois chiffres côte à côte sous un chiffre héros (« 412 k€ Recettes »). */
const stats = (l) => `<div class="ek-stats">${l.map(([v, t]) => `<div><b class="chiffres">${v}</b><span>${esc(t)}</span></div>`).join("")}</div>`;
/** Une jauge nommée, sa valeur à droite (Notoriété 46, Image 68). */
const jauge = (nom, v, max = 100, teinte = "") => `<div class="ek-jauge"><div class="cf-bouts"><span>${esc(nom)}</span><span class="chiffres">${v}</span></div>${jaugeFine(v / max, teinte)}</div>`;
const titreCarte = (t, droite = "") => `<div class="ek-titre"><span>${esc(t)}</span>${droite ? `<span class="chiffres ek-titre-d">${esc(droite)}</span>` : ""}</div>`;
/** L'emplacement d'un sponsor en étiquette, à gauche de sa ligne (ecran-5 : « Titre », « Princ. », « Assoc. »). */
const etiquetteEmp = (e) => `<span class="ek-emp ek-emp-${e}">${{ titre: "Titre", principal: "Princ.", associe: "Assoc." }[e] ?? esc(e)}</span>`;
/** « Électronique et hybride » → « Électronique » (la place d'une barre). */
const nomCourt = (n) => String(n).replace(/ et hybride$/, "");
const pluriel = (n, mot) => `${n} ${mot}${n > 1 ? "s" : ""}`;
const EMP = { titre: "Titre", principal: "Principal", associe: "Associé" };
const COUL = { titre: "#4F9BE8", p1: "#E3C46B", p2: "#C9CDD6", a1: "#5BE0A2", a2: "#5BE0A2", a3: "#5BE0A2" };

// ── La livrée (ecran-9, ecran-5, ecran-15) ─────────────────────────────────────────────────────────────────────────
/** Une place de sponsor sur la silhouette : remplie (la couleur de l'emplacement, la marque), sinon en pointillé. */
function placeSvg(g, marque, couleur) {
  const cx = g.x + g.l / 2, cy = g.y + g.h / 2;
  const rot = g.angle ? ` transform="rotate(${g.angle} ${cx.toFixed(1)} ${cy.toFixed(1)})"` : "";
  const cp = g.clip ? ` clip-path="url(#${g.clip})"` : "";
  const r = (Math.min(g.h, g.l) * 0.22).toFixed(1);
  const rect = `x="${g.x}" y="${g.y}" width="${g.l}" height="${g.h}" rx="${r}"`;
  if (!marque) return `<g${cp}><rect ${rect} fill="rgba(255,255,255,.02)" stroke="rgba(238,238,240,.42)" stroke-width="1" stroke-dasharray="3.5 2.6"${rot}/></g>`;
  const nom = esc(String(marque).toUpperCase().slice(0, 14));
  const fs = g.taille || Math.min(g.h * 0.62, g.l / (Math.max(3, nom.length) * 0.74));
  const tr = g.angle || g.vertical ? ` transform="rotate(${g.angle + (g.vertical ? -90 : 0)} ${cx.toFixed(1)} ${cy.toFixed(1)})"` : "";
  const txt = fs >= 4.2 ? `<text x="${cx.toFixed(1)}" y="${(cy + fs * 0.36).toFixed(1)}" font-size="${fs.toFixed(1)}" font-weight="800" text-anchor="middle" letter-spacing=".5" fill="#0b0b0e"${tr}>${nom}</text>` : "";
  return `<g${cp}><rect ${rect} fill="${couleur}"${rot}/><rect ${rect} fill="url(#brillance)" opacity=".55"${rot}/>${txt}</g>`;
}
/** La silhouette d'une famille (gt, monoplace, prototype, wrc, moto, kart) avec ses sponsors (`places` : la livrée du moteur). */
export function livreeSvg(famille, places = [], { serre = false } = {}) {
  const s = SILHOUETTES[famille] ?? SILHOUETTES.gt;
  const par = Object.fromEntries(places.map((x) => [x.id, x]));
  const svg = s.svg.replace(/@@(\w+)@@/g, (_, k) => (s.places[k] ? placeSvg(s.places[k], par[k]?.marque, par[k]?.couleur ?? COUL[k]) : ""));
  // Serré : la machine seule (un kart de 1,90 m au lieu d'une carte de 5,84 m).
  return serre && s.cadre ? svg.replace(/viewBox="0 0 [\d.]+ /, `viewBox="${s.cadre[0]} 0 ${s.cadre[1]} `) : svg;
}
const legende = () => `<div class="ek-legende"><span><i class="ek-sw" style="--c:${COUL.titre}"></i>Titre</span><span><i class="ek-sw" style="--c:${COUL.p1}"></i><i class="ek-sw" style="--c:${COUL.p2}"></i>Principaux</span><span><i class="ek-sw" style="--c:${COUL.a1}"></i><i class="ek-sw ek-sw-vide"></i><i class="ek-sw ek-sw-vide"></i>Associés</span></div>`;
/** Les places en pastilles (l'accueil, ecran-4) : la marque sur sa couleur, une place libre en pointillé. */
const pastillesLivree = (l) => `<div class="ek-pastilles">${l.map((x) => (x.marque ? `<span class="ek-pl" style="--c:${x.couleur}">${esc(x.marque.toUpperCase())}</span>` : `<span class="ek-pl ek-pl-vide"></span>`)).join("")}</div>`;

// ── L'accueil de l'écurie (ecran-4) ────────────────────────────────────────────────────────────────────────────────
/** Ce qui remplace la carte « Bientôt » de course-fidele : la notoriété et l'image, les sponsors (la livrée), le bureau,
 *  les secondes voitures, la livrée et le nom. `e.d487` absent (un monde sans D487) : rien. */
export function accueilD487(e) {
  const d = e.d487;
  if (!d) return { jauges: "", cartes: "", stats: null };
  const libres = d.livree.filter((x) => !x.marque).length;
  const meilleure = [...d.offres].sort((a, b) => b.valeur - a.valeur)[0];
  const b = d.bureau, p = b?.projets?.[0];
  const sponsors = carte(`<div class="ek-pad">${titreCarte("Sponsors", `${d.livree.length - libres} sur ${d.livree.length}`)}${pastillesLivree(d.livree)}</div>
    <div class="cf-lignes">${ligneCf({ titre: d.offres.length ? `${pluriel(d.offres.length, "offre")} t'attend${d.offres.length > 1 ? "ent" : ""}` : "Tes sponsors",
      aide: esc(meilleure ? `La meilleure : ${meilleure.marque}, ${montant(meilleure.valeur)}` : `${pluriel(d.contrats.length, "contrat")} en cours`), page: "courseEcurie", p: { vue: "sponsors" } })}</div>`);
  const lignes = [
    b ? `<button class="cf-ligne" data-action="ouvrir" data-page="courseEcurie" data-p='${esc(JSON.stringify({ vue: "bureau" }))}'><span class="cf-pile"><span class="cf-lib">Bureau d'études</span>
      <span class="cf-aide">${esc(p ? `${p.titre} · fin ${p.detail.split(" · fin ")[1] ?? ""}` : `${pluriel(b.ingenieurs, "ingénieur")} · rien en cours`)}</span>${p ? jaugeFine(avance(p)) : ""}</span>${svgChev}</button>` : "",
    ...d.secondes.map((s) => ligneCf({ pastille: s.seconde ? "2/2" : "1/2", titre: esc(s.serieNom), aide: esc(s.seconde ? `${s.premiere} et ${s.seconde}` : "Une seconde voiture possible"), page: "courseEcurie", p: { vue: "seconde", serie: s.serie } })),
    ...d.voitures.map((v) => ligneCf({ pastille: String(v.score), titre: `Pièces · ${esc(v.nom)}`, aide: esc(`${v.regime}${v.placeGrille ? ` · ${v.placeGrille}` : ""}`), page: "courseEcurie", p: { vue: "pieces", id: v.id } })),
    ligneCf({ titre: "Livrée", aide: esc(libres ? `${libres} place${libres > 1 ? "s" : ""} libre${libres > 1 ? "s" : ""}` : "Complète"), page: "courseEcurie", p: { vue: "livree" } }),
  ].filter(Boolean);
  return {
    stats: (t) => { const pl = (t.series ?? []).filter((x) => x.inscrit).map(placeSerie).filter((x) => x != null).sort((a, b) => a - b)[0];
      return stats([[kEuros(e.recettes ?? 0), "Recettes"], [kEuros(e.depenses ?? 0), "Dépenses"], [pl ? `${pl}${pl === 1 ? "er" : "e"}` : "—", "Au championnat"]]); },
    jauges: `<div class="ek-jauges">${jauge("Notoriété", d.notoriete)}${jauge("Image", d.image)}</div>`,
    cartes: `${sponsors}${carteLignes("", lignes)}`,
  };
}
/** La part faite d'un projet (sa barre), à l'heure du monde. */
const avance = (p) => { const a = Date.parse(p.debut), z = Date.parse(p.fin), n = window.__grind?.maintenant?.() ?? Date.now(); return z > a ? Math.max(0, Math.min(1, (n - a) / (z - a))) : 1; };

/** « F3 · Spa-Francorchamps, Sam. 11:00 » → « F3 · Spa, sam. 11:00 ». */
const prochaineCourte = (x) => { const m = String(x ?? "").match(/^(.*?) · (.*?), (.*)$/); return m ? `${m[1]} · ${lieuCourt(m[2])}, ${m[3].charAt(0).toLowerCase()}${m[3].slice(1)}` : String(x ?? ""); };
// ── Les pilotes : le marché (ecran-3), la fiche (ecran-2) ───────────────────────────────────────────────────────────
const FILTRES = [["tous", "Tous"], ["monoplace", "Monoplaces"], ["fermee", "Voitures fermées"], ["n60", "Niveau 60+"], ["jeunes", "−25 ans"], ["fin", "Fin de contrat"]];
export function blocMarche(e, v) {
  const d = e.d487;
  if (!d) return vide("Le marché arrive avec la population des pilotes.");
  const f = v.filtreMarche ?? "tous";
  const l = d.marche.filter((x) => f === "tous" || (f === "n60" ? x.niveau >= 60 : f === "jeunes" ? x.age < 25 : f === "fin" ? x.finContrat : x.famille === f));
  const plein = e.pilotes.length >= e.pilotesMax;
  return `${pilules(FILTRES, f, "filtreMarche")}
    ${l.length ? carteLignes("", l.slice(0, v.marcheTout ? 40 : 8).map((x) => ligneCf({ gauche: `<span class="ek-code chiffres">${esc(x.code)}</span>`, titre: `${esc(x.nom)} · ${x.age} ans`, aide: esc(x.finContrat ? x.detail : `${x.detail} · potentiel ${x.potentiel}`),
      droite: `<span class="ek-droite chiffres"><b>${x.niveau}</b><small>${montant(x.salaire)}</small></span>`, page: "courseEcurie", p: { vue: "fiche", id: x.id } }))
      .concat(!v.marcheTout && l.length > 8 ? [`<button class="cf-ligne" data-action="marcheTout"><span class="cf-pile"><span class="cf-lib">${l.length - 8 === 1 ? "Voir l'autre" : `Voir les ${l.length - 8} autres`}</span><span class="cf-aide">Salaire par manche, selon la série</span></span></button>`] : []))
      : `<p class="cf-note">Personne ne répond à ce filtre cette semaine.</p>`}
    ${plein ? `<p class="cf-note">Tes ${e.pilotesMax} places sont prises : renvoie un pilote pour en engager un autre.</p>` : ""}`;
}
export function blocFichePilote(f, e) {
  if (!f) return vide("Ce pilote n'est plus dans la population.");
  const plein = e?.pilotes ? e.pilotes.length >= e.pilotesMax : true;
  const tete = `<div class="ek-pad ek-tete"><span class="co-pos co-pos-grand chiffres">${esc(f.code.slice(0, 2))}</span><span class="cf-pile"><span class="cf-lib ek-nom">${esc(f.nom)}</span>
    <span class="cf-aide">${f.id === "moi" ? esc([f.serieNom, f.ecurie].filter(Boolean).join(" · ") || "Ton pilote") : `${f.age} ans${f.serieNom ? ` · ${esc(f.serieNom)}` : " · en réserve"}${f.ecurie ? ` · ${esc(f.ecurie)}` : ""} · ${esc(f.nation)}`}</span></span></div>`;
  if (f.id === "moi") { // ecran-1 : toi, ton niveau à la prochaine manche
    const fam = [...f.familles].sort((a, b) => b.valeur - a.valeur)[0];
    return `${carte(`${tete}${f.niveauProchaine != null ? `<div class="ek-pad ek-sans-bas"><div class="cf-aide">Niveau à la prochaine manche</div></div>${placeGrande(f.niveauProchaine, "", esc(prochaineCourte(f.prochaine)), "")}` : placeGrande(f.niveau, "", "Niveau", "Pas de manche à courir toi-même")}
      ${stats([[f.niveau, "Niveau général"], [fam?.valeur ?? "—", fam?.nom ?? ""], [f.toursCircuit ?? 0, `Tours à ${prochaineCourte(f.prochaine).split(" · ")[1]?.split(",")[0] ?? "ce circuit"}`]])}`)}
      ${carte(`<div class="ek-pad">${titreCarte("Traits", "50 : neutre")}<div class="ek-grille">${f.traits.map((x) => `<div class="ek-trait"><div class="cf-bouts"><span>${esc(x.nom)}</span><b class="chiffres">${x.valeur}${x.fort ? " ★" : ""}</b></div>${jaugeFine(x.valeur / 100)}</div>`).join("")}</div></div>`)}
      ${carte(`<div class="ek-pad">${titreCarte("Disciplines", "voitures, circuits")}${f.familles.map((x) => `<div class="ek-barre"><span>${esc(nomCourt(x.nom))}</span>${jaugeFine(x.valeur / 100)}<b class="chiffres">${x.valeur}</b></div>`).join("")}</div>`)}
      <p class="cf-note">Tes traits bougent à la fin de chaque édition, selon ce que tu as couru ; ton aptitude monte avec les tours.</p>`;
  }
  const heros = f.place ? placeGrande(f.place, f.place === 1 ? "er" : "e", `Au championnat de ${esc(f.serieNom ?? "")}`, "") : placeGrande(f.niveau, "", "Niveau", f.serieNom ? esc(f.serieNom) : "En réserve");
  return `${carte(`${tete}${heros}${stats([[f.niveau, "Niveau"], [esc(f.potentiel), "Potentiel"], [f.victoires, "Victoires"]])}`)}
    ${carte(`<div class="ek-pad">${titreCarte("Forces")}<div class="ek-tags">${f.forces.map((x) => `<span class="ek-tag${x.fort ? " ek-or" : ""}">${esc(x.nom)}${x.fort ? " ★" : ""} ${x.valeur}</span>`).join("")}</div></div>`)}
    ${carte(`<div class="ek-pad">${titreCarte("Traits", "50 : neutre")}<div class="ek-grille">${f.traits.map((x) => `<div class="ek-trait"><div class="cf-bouts"><span>${esc(x.nom)}</span><b class="chiffres">${x.valeur}${x.fort ? " ★" : ""}</b></div>${jaugeFine(x.valeur / 100)}</div>`).join("")}</div></div>`)}
    ${carte(`<div class="ek-pad">${titreCarte("Disciplines")}${f.familles.map((x) => `<div class="ek-barre"><span>${esc(nomCourt(x.nom))}</span>${jaugeFine(x.valeur / 100)}<b class="chiffres">${x.valeur}</b></div>`).join("")}</div>`)}
    ${f.palmares.length ? carteLignes("Palmarès", f.palmares.map((x) => ligneCf({ pastille: String(x.place), titre: esc(x.titre), aide: esc(x.detail), long: true, droite: x.monte ? `<span class="ek-badge ek-vert">Monté</span>` : "" }))) : ""}
    ${f.engage ? `<p class="cf-note">Il court pour ton écurie.</p>` : f.surLeMarche ? `<div class="co-boutons">${boutonCf(`Engager · ${kEuros(f.salaire)} par manche`, { plein: true, action: "engagerPilote", donnees: { id: f.id }, desactive: plein })}</div>
      ${plein ? `<p class="cf-note">Tes places de pilotes sont prises : renvoie un pilote d'abord.</p>` : ""}` : `<p class="cf-note">Sous contrat : il arrive au marché en fin de contrat.</p>`}`;
}

// ── Les sponsors (ecran-5, ecran-15), une offre et la contre-offre (ecran-6) ────────────────────────────────────────
export function blocSponsorsD487(e) {
  const d = e.d487;
  const libres = d.livree.filter((x) => !x.marque).length;
  const contrat = (c) => ligneCf({ gauche: etiquetteEmp(c.emplacement), titre: esc(c.marque), aide: esc(c.detail), droite: `<span class="ek-droite chiffres"><b>${kEuros(c.verse)}</b><small>sur ${kEuros(c.total)}</small></span>` });
  const offre = (o) => ligneCf({ gauche: etiquetteEmp(o.emplacement), titre: `${esc(o.marque)}${o.boite ? " ★" : ""}`, aide: esc(o.boite ?? `${o.editions} édition${o.editions > 1 ? "s" : ""} · ${o.expire.toLowerCase()}`),
    droite: `<span class="ek-droite chiffres"><b>${kEuros(o.valeur)}</b><small>${o.accord ? "accord" : o.proposition ? "contre-offre" : "par édition"}</small></span>`, page: "courseEcurie", p: { vue: "offre", id: o.id } });
  const kart = d.silhouette === "kart";
  return `${carte(`${kart ? `<div class="ek-pad ek-sans-bas">${titreCarte("Kart", `${SILHOUETTES.kart.series} · ${libres} libres sur ${d.livree.length}`)}</div>` : ""}<div class="ek-livree">${livreeSvg(d.silhouette, d.livree, { serre: kart })}</div>${legende()}`)}
    ${d.contrats.length ? carteLignes("Contrats", d.contrats.map(contrat)) : ""}
    ${d.offres.length ? carteLignes("Offres de la semaine", d.offres.map(offre)) : `<p class="cf-note">Pas d'offre cette semaine : la notoriété (courses, podiums) en attire de nouvelles.</p>`}
    ${libres ? "" : `<p class="cf-note">Toutes les places sont prises : une offre se signe quand un contrat finit.</p>`}`;
}
const CHANGEMENTS = [["edition", "Durée"], ["objectif", "Objectif"], ["condition", "Condition"]];
export function blocOffre(e, id, v) {
  const o = e.d487?.offres.find((x) => x.id === id);
  if (!o) return vide("Cette offre n'est plus là.");
  const f = v.facteur?.[id] ?? 1.15, ch = v.changement?.[id] ?? "";
  const proposee = o.proposition ?? null;
  const tete = carte(`${placeGrande(montant(o.valeur), "", "par édition", esc(`${o.editions} édition${o.editions > 1 ? "s" : ""} de ${o.serieNom} · profil ${o.profil}`), "cf-n-moyen")}
    ${stats([[kEuros(o.avance), "D'avance"], [kEuros(o.parManche), "Par manche"], [kEuros(o.objectifs.reduce((a, x) => a + x.prime, 0)), "Objectifs"]])}`);
  const objectifs = carteLignes(`${o.emplacementNom} · objectifs`, o.objectifs.map((x) => ligneCf({ titre: esc(x.texte), aide: esc(`Prime ${montant(x.prime)}`) }))
    .concat(o.conditions.map((x) => ligneCf({ titre: "Condition", aide: esc(x) }))));
  const signer = boutonCf(o.accord ? "Signer l'accord" : proposee ? `Signer à ${kEuros(proposee)}` : "Signer tel quel", { plein: true, action: "signerSponsor", donnees: { id: o.id } });
  if (!o.negociable) {
    return `${tete}${objectifs}${o.phrase ? `<p class="cf-note">« ${esc(o.phrase)} »</p>` : ""}<div class="co-boutons">${signer}</div>`;
  }
  const feuille = carte(`<div class="ek-pad ek-feuille">${titreCarte("Contre-offre")}
    <div class="cf-bouts ek-montant"><span>Montant</span><b class="chiffres" data-valeur-offre>${montant(Math.round(o.valeur * f / 10000) * 10000)} · +${Math.round((f - 1) * 100)} %</b></div>
    <input type="range" class="co-glissiere" min="100" max="150" step="1" value="${Math.round(f * 100)}" data-saisie="contreOffre" data-id="${esc(o.id)}" data-valeur="${o.valeur}" aria-label="Montant demandé">
    <div class="cf-bouts"><span class="chiffres">${montant(o.valeur)}</span><span class="chiffres">${montant(Math.round(o.valeur * 1.5))}</span></div>
    <div class="cf-aide ek-un">Un seul changement de plus</div>
    ${segment(CHANGEMENTS, ch, "changementOffre")}
    ${o.phrase ? `<div class="ek-phrase"><span class="co-pos chiffres">${esc(initiales(o.marque))}</span><span>« ${esc(o.phrase)} »</span></div>` : ""}
    <div class="co-boutons">${boutonCf("Signer", { action: "signerSponsor", donnees: { id: o.id } })}${boutonCf("Envoyer", { plein: true, action: "negocier", donnees: { id: o.id } })}</div></div>`);
  return `${tete}${objectifs}${o.accord ? `<div class="co-boutons">${signer}</div>` : feuille}`;
}

// ── La livrée en entier (ecran-9) ─────────────────────────────────────────────────────────────────────────────────
const FAMILLES = [["gt", "GT"], ["monoplace", "Monoplace"], ["prototype", "Prototype"], ["wrc", "Rallye"], ["moto", "Moto"], ["kart", "Kart"]];
export function blocLivree(e) {
  const d = e.d487;
  const libres = d.livree.filter((x) => !x.marque).length;
  const ordre = [...FAMILLES].sort((a, b) => (a[0] === d.silhouette ? -1 : b[0] === d.silhouette ? 1 : 0));
  return `${ordre.map(([k, nom]) => carte(`<div class="ek-pad">${titreCarte(nom, `${SILHOUETTES[k].series} · ${libres} libre${libres > 1 ? "s" : ""} sur ${d.livree.length}`)}</div><div class="ek-livree">${livreeSvg(k, d.livree)}</div>`, { classe: k === d.silhouette ? "ek-la-mienne" : "" })).join("")}
    ${legende()}`;
}

// ── Le bureau d'études (ecran-7), concevoir (ecran-11) ─────────────────────────────────────────────────────────────
// D500 (Arthur, 29/11 : « comme F1 Manager ») : la voiture face à la grille, quatre emplacements, l'atelier, les pièces.
const ligneStat = (x) => `<div class="ek-stat" title="${esc(`${x.poids} % du tour · la meilleure : ${x.meilleure}`)}"><span>${esc(x.nom)}</span>${jaugeFine(x.valeur / 100, x.rang === 1 ? "var(--gain)" : "")}<b class="chiffres">${x.valeur}</b><b class="chiffres ek-rang${x.rang === 1 ? " ek-premier" : ""}">${x.rang}e</b></div>`;
const ligneProjet = (p) => `<div class="cf-ligne ek-projet"><span class="cf-pile"><span class="cf-lib">${esc(p.titre)}</span><span class="cf-aide">${esc(p.detail)}</span>${jaugeFine(avance(p))}</span></div>`;
export function blocBureau(e, v = {}) {
  const b = e.d487?.bureau;
  if (!b) return vide("Pas de bureau d'études dans ce monde.");
  const v0 = e.d487.voitures[0];
  const heros = v0 ? placeGrande(v0.score, "", v0.placeGrille ?? "Note de la voiture", esc([v0.nom, v0.regime, v0.circuit].filter(Boolean).join(" · "))) : "";
  const grille = v0?.stats?.length ? `<div class="ek-pad">${titreCarte("Face à la grille", v0.circuit ? "de la plus utile ici" : "rang")}${[...v0.stats].sort((x, y) => y.poids - x.poids).map(ligneStat).join("")}</div>` : "";
  const libres = Math.max(0, b.emplacements - b.projets.length);
  // Arthur (30/11 : « séparer les pièces par catégorie », un sélecteur en haut) : une catégorie à la fois.
  const categories = [...new Set(b.pieces.map((x) => x.gamme))];
  const choisie = categories.includes(v.gamme) ? v.gamme : categories[0];
  const multi = false;
  // Arthur (29/11) : les pièces en grille compacte, deux colonnes (la page tient en deux écrans).
  const pieces = b.pieces.filter((x) => x.gamme === choisie).map((x) => `<button class="ek-tuile ek-piece" data-action="ouvrir" data-page="courseEcurie" data-p='${esc(JSON.stringify({ vue: "concevoir", type: x.monotype ? "fabrication" : "conception", famille: x.famille, gamme: x.gamme }))}'>
    <b>${esc(nomCourt(x.nom))} <span class="chiffres">niv. ${x.niveau}</span></b>
    <span>${esc(x.monotype ? "Monotype" : x.enProjet ? "Projet en cours" : x.enAtelier ? "À l'atelier" : `Expertise ${x.expertise}${x.elan > 0 ? ` · élan +${x.elan}` : ""}${multi ? ` · ${x.gamme.toUpperCase()}` : ""}`)}</span></button>`);
  return `${heros || grille ? carte(`${heros}${grille}`) : ""}
    ${carteLignes("", [ligneCf({ titre: "Projets", aide: `${b.projets.length} sur ${b.emplacements}, un par pièce`, droite: `<span class="ek-badge">${pluriel(b.ingenieursLibres, "ingénieur")} libre${b.ingenieursLibres > 1 ? "s" : ""}</span>` }),
      ...b.projets.map(ligneProjet), ...(libres ? [ligneCf({ titre: libres > 1 ? `${libres} emplacements libres` : "Un emplacement libre", aide: "Choisis une pièce plus bas" })] : []), ...b.atelier.map(ligneProjet),
      ligneCf({ titre: "Stock", aide: b.stock.length ? `${b.stock.reduce((t, x) => t + x.quantite, 0)} pièces prêtes à monter` : "Aucune pièce en attente", page: "courseEcurie", p: { vue: "stock" } })])}
    <div class="ek-pad-titre">${titreCarte("Pièces", "expertise · élan")}</div>${categories.length > 1 ? segment(categories.map((x) => [x, x.toUpperCase()]), choisie, "choisirCategoriePieces") : ""}${b.pieces.length ? "" : carte(`<div class="ek-pad"><p class="cf-note">Achète une voiture de course pour développer ses pièces. Un kart n'en a pas.</p>${boutonCf("Voir les voitures de course", { action: "concessionCourse", plein: true, petit: true })}</div>`)}<div class="ek-pieces">${pieces.join("")}</div>
    ${carteLignes("", [ligneCf({ titre: `${pluriel(b.ingenieurs, "ingénieur")} sur ${b.ingenieursMax}`, aide: `${montant(b.coutIngenieurJour)} par jour, +${b.vitesseIngenieur} % de vitesse sur un projet, chacun`, long: true,
        droite: `<span class="cf-pm">${boutonCf("−", { action: "ingenieurs", petit: true, donnees: { n: String(b.ingenieurs - 1) }, desactive: b.ingenieursLibres <= 0 || b.ingenieurs <= 1 })}${boutonCf("+", { action: "ingenieurs", plein: true, petit: true, donnees: { n: String(b.ingenieurs + 1) }, desactive: b.ingenieurs >= b.ingenieursMax })}</span>` }),
      ligneCf({ titre: "Soufflerie", aide: `${b.heures} h sur ${b.heuresMax} cette semaine`, droite: `<span class="ek-badge">${b.heuresMax ? Math.round((b.heures / b.heuresMax) * 100) : 0} %</span>` })])}`;
}

/** Arthur (30/11 : « un vrai écran de stock », un sélecteur de catégorie en haut) : les pièces qui attendent, en trois groupes. */
export function blocStock(e, v = {}) {
  const b = e.d487?.bureau;
  if (!b) return vide("Pas de bureau d'études dans ce monde.");
  const total = b.stock.reduce((t, x) => t + x.quantite, 0);
  const haut = carte(placeGrande(total, "", "pièces en stock", "Prêtes à monter sur une voiture de la même catégorie"));
  if (!b.stock.length) return `${haut}${vide("Rien en stock. L'atelier fabrique une pièce depuis le bureau d'études.")}`;
  const categories = [...new Set(b.stock.map((x) => x.gamme))];
  const choisie = categories.includes(v.gamme) ? v.gamme : categories[0];
  const groupes = GROUPES_PIECES.map(([nom, ids]) => {
    const l = b.stock.filter((x) => x.gamme === choisie && ids.includes(x.famille));
    return l.length ? carteLignes(nom, l.map((x) => ligneCf({ titre: `${esc(nomCourt(x.nom))} niv. ${x.niveau}`, aide: `Note ${x.perf}`, valeur: `× ${x.quantite}`,
      page: "courseEcurie", p: { vue: "concevoir", type: "fabrication", famille: x.famille, gamme: x.gamme } }))) : "";
  }).join("");
  return `${haut}${categories.length > 1 ? segment(categories.map((x) => [x, x.toUpperCase()]), choisie, "choisirCategoriePieces") : ""}${groupes}`;
}

/** D500 : un projet sur une pièce (`p` : { type, famille, gamme }) : recherche, conception ou atelier ; l'avant et l'après, le coût,
 *  la durée, ce qui empêche de lancer. Le même calcul que l'iPhone (VuesEcurieD487.concevoir). */
export function blocConcevoir(e, p, v) {
  const b = e.d487?.bureau;
  if (!b) return vide("Pas de bureau d'études dans ce monde.");
  const fam = v.famille ?? p?.famille ?? b.pieces[0]?.famille, gam = v.gamme ?? p?.gamme ?? b.pieces[0]?.gamme;
  const piece = b.pieces.find((x) => x.famille === fam && x.gamme === gam);
  if (!piece) return vide("Choisis une pièce au bureau d'études.");
  const type = piece.monotype ? "fabrication" : (v.type ?? p?.type ?? "conception");
  const k = (v.curseur ?? 50) / 100;
  const maxIng = Math.max(1, Math.min(b.ingenieursLibres, b.ingenieursProjet));
  const n = Math.max(1, Math.min(v.ingenieurs ?? 1, maxIng));
  const app = type === "recherche" ? "normale" : (v.approche ?? "normale");
  const coutApp = (b.approches.find((x) => x.id === app)?.valeur ?? 100) / 100;
  const dureeApp = (b.dureesApproches.find((x) => x.id === app)?.valeur ?? 100) / 100;
  const q = Math.max(1, Math.min(20, v.quantite ?? 1));
  const vitesse = 1 + (b.vitesseIngenieur / 100) * (n - 1);
  const jours = type === "recherche" ? piece.joursRecherche / vitesse
    : type === "fabrication" ? (app === "urgence" ? 1 / 24 : (piece.heuresExemplaire * q) / 24 * dureeApp)
    : ((piece.joursConception[0] + (piece.joursConception[1] - piece.joursConception[0]) * k) * dureeApp) / vitesse;
  const prix = type === "recherche" ? piece.prixRecherche
    : type === "fabrication" ? Math.round((piece.prixExemplaire * q * coutApp) / 100) * 100 : Math.round((piece.prixConception * coutApp) / 100) * 100;
  const vise = (v.focus ?? []).filter((s) => piece.stats.some((x) => x.id === s));
  const refus = type === "fabrication" ? (piece.enAtelier ? "L'atelier fabrique déjà cette pièce." : null)
    : piece.enProjet ? "Un projet est déjà en cours sur cette pièce."
    : b.projets.length >= b.emplacements ? `Les ${b.emplacements} projets sont pris : attends qu'un finisse.`
    : b.ingenieursLibres <= 0 ? "Tous tes ingénieurs sont pris."
    : type === "recherche" && piece.elan >= b.elanMax ? "La recherche est au plus haut : lance une conception."
    : type === "conception" && b.heures <= 0 ? "Plus d'heures de soufflerie : la conception attend lundi." : null;
  let haut;
  if (type === "recherche") {
    haut = placeGrande(`+${Math.min(b.elanMax, piece.elan + b.elanParRecherche)}`, "", "élan de la prochaine conception", esc(`Aujourd'hui +${piece.elan}, au plus +${b.elanMax} : chaque statistique visée gagnera d'autant`));
  } else if (type === "fabrication") {
    haut = `${placeGrande(q, "", q > 1 ? "exemplaires" : "exemplaire", esc(`${nomCourt(piece.nom)} niv. ${piece.niveau}, au stock à la livraison`))}
      <div class="ek-pad"><div class="cf-bouts"><span>Quantité</span><span class="cf-pm">${boutonCf("−", { action: "quantiteAtelier", petit: true, donnees: { n: String(q - 1) }, desactive: q <= 1 })}${boutonCf("+", { action: "quantiteAtelier", plein: true, petit: true, donnees: { n: String(q + 1) }, desactive: q >= 20 })}</span></div></div>`;
  } else {
    const g = piece.gain * k;
    const lignes = piece.stats.map((st) => {
      const part = vise.length === 0 ? 0.5 : vise.includes(st.id) ? 1 : b.diffusion / 100;
      const apres = Math.min(100, st.valeur + Math.round(g * part));
      return `<button class="ek-vise" data-action="viserStat" data-valeur="${esc(st.id)}" aria-pressed="${vise.includes(st.id)}"><span class="ek-coche">${vise.includes(st.id) ? "●" : "○"}</span><span>${esc(st.nom)}</span><b class="chiffres">${st.valeur} → ${apres}</b></button>`;
    }).join("");
    haut = `<div class="ek-pad">${titreCarte("Vise une ou deux statistiques", "avant → après")}${lignes}
      <div class="cf-bouts"><span>Durée de vie</span><span>Performance</span></div>
      <input type="range" class="co-glissiere" min="0" max="100" step="5" value="${Math.round(k * 100)}" data-saisie="curseurConception" aria-label="Durée de vie ou performance">
      <p class="ek-texte">${esc(`Expertise ${piece.expertise}${piece.elan > 0 ? `, élan +${piece.elan} de tes recherches` : ""}. Plus de performance, une pièce qui s'use plus vite.`)}</p></div>`;
  }
  const ing = type === "fabrication" ? "" : `<div class="cf-bouts"><span class="cf-pile"><span class="cf-lib">${pluriel(n, "ingénieur")}</span><span class="cf-aide">${b.ingenieursLibres} libre${b.ingenieursLibres > 1 ? "s" : ""}, +${b.vitesseIngenieur} % de vitesse chacun</span></span>
    <span class="cf-pm">${boutonCf("−", { action: "ingenieursProjet", petit: true, donnees: { n: String(n - 1) }, desactive: n <= 1 })}${boutonCf("+", { action: "ingenieursProjet", plein: true, petit: true, donnees: { n: String(n + 1) }, desactive: n >= maxIng })}</span></div>`;
  const approches = type === "recherche" ? "" : `${titreCarte("Approche", "coût · durée")}${segment((type === "fabrication" ? ["normale", "pressee", "urgence"] : ["normale", "pressee", "intense"]).map((x) => [x, { normale: "Normale", pressee: "Pressée", intense: "Intense", urgence: "Urgence" }[x]]), app, "choisirApproche")}
    <p class="ek-texte">${{ pressee: "Plus vite, plus cher.", intense: "Plus cher, et la conception fait plus d'expertise.", urgence: "Livrée dans l'heure, trois fois le prix." }[app] ?? "Le prix et le temps de base."}</p>`;
  const duree = jours < 1 ? `${Math.max(1, Math.round(jours * 24))} h` : `${Math.ceil(jours)} j`;
  const donnees = { type, famille: fam, gamme: gam, approche: app, curseur: String(k), spec: piece.spec, quantite: String(q), ingenieurs: String(n), focus: vise.join(",") };
  return `${piece.monotype ? "" : segment([["recherche", "Recherche"], ["conception", "Conception"], ["fabrication", "Atelier"]], type, "typeProjet")}
    ${carte(haut)}
    ${ing || approches ? carte(`<div class="ek-pad">${ing}${approches}</div>`) : ""}
    ${carte(stats([[kEuros(prix), "Coût"], [duree, "Durée"], [kEuros(e.solde ?? 0), "Reste au solde"]]))}
    ${refus ? `<p class="cf-note">${esc(refus)}</p>` : ""}
    <div class="co-boutons">${boutonCf("Annuler", { page: "courseEcurie", p: { vue: "bureau" } })}${boutonCf(type === "recherche" ? "Rechercher" : type === "fabrication" ? "Fabriquer" : "Concevoir", { plein: true, action: "lancerProjet", donnees, desactive: !!refus })}</div>`;
}

// ── Les pièces d'une voiture (ecran-10) ────────────────────────────────────────────────────────────────────────────
// Arthur (30/11 : « juste une liste, pas évident de s'y retrouver ») : les pièces d'une voiture rangées en trois groupes.
const GROUPES_PIECES = [["Moteur et transmission", ["moteur", "boite", "electronique"]], ["Aéro et châssis", ["aero", "chassis", "suspension"]], ["Freins", ["freins"]]];
export function blocPieces(e, id) {
  const w = e.d487?.voitures.find((x) => x.id === Number(id));
  if (!w) return vide("Ce n'est pas une voiture de course de ton écurie.");
  const usee = w.pieces.filter((x) => x.aChanger).sort((a, b) => a.etat - b.etat)[0];
  return `${carte(`${placeGrande(w.score, "", w.placeGrille ?? "Score des pièces", esc(`${w.nom} · ${w.regime}`))}${stats(w.allocation ? [[esc(w.allocation.split(", ")[0].split(" ")[0]), "Moteurs"], [esc(w.allocation.split(", ")[1]?.split(" ")[0] ?? "—"), "Boîtes"], [w.recul, "Recul"]]
    : [[`niv. ${w.pieces.find((x) => x.id === "moteur")?.niveau ?? 1}`, "Moteur"], [`niv. ${w.pieces.find((x) => x.id === "aero")?.niveau ?? 1}`, "Aéro"], [w.recul, "Recul"]])}`)}
    ${carte(`<div class="ek-pad">${titreCarte(`Les ${w.pieces.length} familles`, "état")}${GROUPES_PIECES.map(([nom, ids]) => {
      const l = w.pieces.filter((x) => ids.includes(x.id));
      return l.length ? `<p class="ek-groupe">${nom}</p>${l.map((x) => `<div class="ek-barre"><span>${esc(nomCourt(x.nom))}${x.niveau > 1 ? ` niv. ${x.niveau}` : ""}</span>${jaugeFine(x.etat / 100, x.aChanger ? "var(--perte)" : "")}<b class="chiffres">${x.etat}</b></div>`).join("")}` : "";
    }).join("")}</div>
      ${usee ? `<div class="cf-ligne ek-remplacer"><span class="cf-pile"><span class="cf-lib">${esc(usee.nom)} à ${usee.etat} %</span><span class="cf-aide">${usee.stock.length ? "Un exemplaire en stock" : "Fabrique un exemplaire au bureau"}</span></span>
        ${usee.stock.length ? boutonCf("Remplacer", { action: "monterPiece", petit: true, plein: true, donnees: { vehicule: String(w.id), spec: usee.stock[0] } }) : boutonCf("Bureau", { page: "courseEcurie", p: { vue: "bureau" } })}</div>` : ""}`)}
    ${carte(`<div class="ek-pad">${titreCarte("En course", "pour la prochaine manche")}
      ${segment([["economie", "Économie"], ["normal", "Normal"], ["attaque", "Attaque"]], w.mode, "modeMoteur")}
      <div class="ek-espace"></div>${segment([["leger", "Léger"], ["juste", "Juste"], ["marge", "Marge"]], w.carburant, "carburant")}</div>`)}
    ${w.regime === "Monotype" ? `<p class="cf-note">Monotype : les pièces ne font pas gagner, mais une pièce usée ralentit un peu.</p>` : ""}`;
}

// ── Une seconde voiture dans une série (ecran-12) ─────────────────────────────────────────────────────────────────
export function blocSeconde(e, serie, v) {
  const s = e.d487?.secondes.find((x) => x.serie === serie);
  if (!s) return vide("Ton écurie ne court pas cette série cette édition.");
  const n = s.seconde ? 2 : 1;
  const choisi = v.secondePilote ?? s.pilotes[0]?.id;
  const auto = v.secondeVoiture ?? s.voitures?.[0]?.id;
  return `${carte(placeGrande(n, "", `voiture${n > 1 ? "s" : ""} sur 2 possibles`, esc(`${s.serieNom} · édition ${s.edition}`)))}
    ${carteLignes("", [ligneCf({ pastille: "1", titre: esc(s.premiere), aide: "Voiture 1" }), ...(s.seconde ? [ligneCf({ pastille: "2", titre: esc(s.seconde), aide: "Voiture 2" })] : [])])}
    ${s.seconde ? "" : s.refus ? `<p class="cf-note">${esc(s.refus)}</p>`
      : `${carteLignes("Inscrire une seconde voiture", s.pilotes.map((p) => `<button class="cf-ligne${p.id === choisi ? " cf-moi" : ""}" data-action="choisirSeconde" data-id="${esc(p.id)}"><span class="co-pos co-pos-grand chiffres">${p.valeur}</span><span class="cf-pile"><span class="cf-lib">${esc(p.nom)}</span><span class="cf-aide">Pilote de l'écurie</span></span></button>`))}
        ${(s.voitures ?? []).length ? carteLignes("La voiture", s.voitures.map((x) => `<button class="cf-ligne${x.id === auto ? " cf-moi" : ""}" data-action="choisirSecondeVoiture" data-id="${esc(x.id)}"><span class="cf-pile"><span class="cf-lib">${esc(x.nom)}</span><span class="cf-aide">Ton garage</span></span></button>`)) : ""}
        <div class="co-boutons">${boutonCf(`Inscrire · ${montant(s.prix)}`, { plein: true, action: "inscrireSeconde", donnees: { serie: s.serie, pilote: choisi ?? "", vehicule: auto ?? "" } })}</div>`}`;
}

// ── Le sponsoring de mes boîtes (ecran-8) ─────────────────────────────────────────────────────────────────────────
export function blocSponsoring(t, v) {
  const l = t.sponsoring ?? [];
  if (!l.length) return vide("Une boîte à 4 étoiles ou plus peut sponsoriser des écuries.");
  const b = l.find((x) => x.id === Number(v.boite)) ?? l[0];
  const serie = v.serieSponsoring ?? b.series[0]?.id, emp = v.empSponsoring ?? "associe", ed = v.editionsSponsoring ?? 1;
  const s = b.series.find((x) => x.id === serie);
  const budget = Math.round((s?.valeur ?? 0) * 100 * (b.parts[emp] ?? 0)) * ed;
  const statut = { ouverte: "Ouverte", signee: "Signée", retiree: "Retirée", finie: "Finie" };
  return `${l.length > 1 ? pilules(l.map((x) => [String(x.id), x.nom]), String(b.id), "choisirBoiteSponsoring") : ""}
    ${carte(`${placeGrande(b.offres.reduce((a, x) => a + x.imageJour, 0).toFixed(1).replace(".", ","), "", "d'image par jour", esc(`${b.nom} · ★ ${b.etoiles.toFixed(1).replace(".", ",")}`), "cf-n-moyen")}
      ${stats([[kEuros(b.offres.reduce((a, x) => a + x.verse, 0)), "Versés"], [kEuros(b.offres.filter((x) => x.statut === "ouverte" || x.statut === "signee").reduce((a, x) => a + x.sequestre - x.verse, 0)), "Mis de côté"], [kEuros(b.tresorerie), "Trésorerie"]])}`)}
    ${b.offres.length ? carteLignes("Tes offres", b.offres.map((x) => ligneCf({ titre: x.ecurie ? esc(x.ecurie) : "En attente d'une écurie", aide: `Séquestre ${montant(x.sequestre)} · versé ${montant(x.verse)}`, droite: `<span class="ek-badge">${statut[x.statut] ?? x.statut}</span>` }))) : ""}
    ${carte(`<div class="ek-pad">${titreCarte("Nouvelle offre")}
      ${pilules(b.series.map((x) => [x.id, x.nom]), serie, "choisirSerieSponsoring", { rangees: true })}
      <div class="ek-espace"></div>${segment([["titre", "Titre"], ["principal", "Principal"], ["associe", "Associé"]], emp, "choisirEmpSponsoring")}
      <div class="ek-espace"></div>${segment([["1", "1 édition"], ["2", "2 éditions"], ["3", "3 éditions"]], String(ed), "choisirEditionsSponsoring")}
      <div class="cf-ligne cf-sans-filet ek-publier"><span class="cf-pile"><span class="cf-lib">${EMP[emp]} · profil équilibré</span><span class="cf-aide">Budget ${montant(budget)} · au prix du marché</span></span>
      ${boutonCf("Publier", { plein: true, petit: true, action: "publierSponsoring", donnees: { boite: String(b.id), serie: serie ?? "", emplacement: emp, editions: String(ed) }, desactive: !!b.refus })}</div>
      ${b.refus ? `<p class="cf-note">${esc(b.refus)}</p>` : ""}</div>`)}`;
}

// ── Le nom (comme F1 Clash) ───────────────────────────────────────────────────────────────────────────────────────
export function blocNom(e, v) {
  const d = e.d487;
  const attente = d?.renommageDans ?? 0;
  return carte(`<div class="cf-heros"><div class="cf-serie">Le nom de ton écurie</div><h2 class="cf-h2">${esc(e.nom ?? "")}</h2>
    <div class="cf-ou cf-2l">De 2 à 30 lettres, unique dans le monde, jamais celui d'une vraie écurie.${d?.renommagePrix ? ` ${montant(d.renommagePrix)} le renommage.` : " Le renommage est gratuit."}</div>
    <input class="champ" id="co-renom-ecurie" maxlength="30" placeholder="Le nouveau nom" value="${esc(v.renomEcurie ?? "")}">
    <div class="co-boutons">${boutonCf(attente ? `Dans ${pluriel(attente, "jour")}` : "Renommer", { plein: true, action: "renommerEcurie", desactive: attente > 0 })}</div></div>`);
}

// ── Le championnat : Pilotes / Constructeurs (ecran-13) ────────────────────────────────────────────────────────────
export function blocConstructeurs(c) {
  const l = c.constructeurs ?? [];
  if (!l.length) return vide("Le classement des constructeurs arrive avec la population des pilotes.");
  const moi = l.find((x) => x.moi);
  return `${moi ? carte(`${placeGrande(moi.position, moi.position === 1 ? "er" : "e", `${moi.points} points`, esc(`${moi.nom} · deux voitures`))}${stats([[moi.points, "Points"], [l[0].moi ? (l[1] ? `+${moi.points - l[1].points}` : "—") : `−${l[0].points - moi.points}`, l[0].moi ? "D'avance" : "Du premier"], [kEuros(l[moi.position - 1]?.prime ?? 0), "Prime en fin"]])}`) : ""}
    ${carte(`<div class="cf-lignes">${l.map((x) => `<div class="cf-ligne${x.moi ? " cf-moi" : ""}"><span class="co-pos co-pos-grand chiffres${x.position <= 3 ? ` co-p${x.position}` : ""}">${x.position}</span><i class="ek-coul" style="--c:${esc(x.couleur ?? "#fff")}"></i><span class="cf-pile"><span class="cf-lib">${esc(x.nom)}</span><span class="cf-aide">${esc(x.pilotes)}</span></span><span class="cf-valeur chiffres">${x.points}</span></div>`).join("")}</div>`)}
    <p class="cf-note">Les trois premiers touchent 50, 25 et 10 % de la prime du vainqueur de la série.</p>`;
}

// ── Les gestes ────────────────────────────────────────────────────────────────────────────────────────────────────
export const actionsEcurie = (vue) => ({
  filtreMarche(ctx, b, d, p) { vue(p).filtreMarche = b.dataset.valeur; vue(p).marcheTout = false; ctx.redessiner(); },
  marcheTout(ctx, b, d, p) { vue(p).marcheTout = true; ctx.redessiner(); },
  contreOffre(ctx, el, d, p) { // le doigt garde le curseur : la valeur s'écrit sans redessiner
    const v = vue(p), f = Number(el.value) / 100;
    v.facteur = { ...(v.facteur ?? {}), [el.dataset.id]: f };
    const z = document.querySelector("[data-valeur-offre]");
    if (z) z.textContent = `${montant(Math.round((Number(el.dataset.valeur) * f) / 10000) * 10000)} · +${Math.round((f - 1) * 100)} %`;
  },
  changementOffre(ctx, b, d, p) { const v = vue(p), id = p?.id; v.changement = { ...(v.changement ?? {}), [id]: v.changement?.[id] === b.dataset.valeur ? "" : b.dataset.valeur }; ctx.redessiner(); },
  async negocier(ctx, b, d, p) {
    const v = vue(p), id = b.dataset.id;
    const op = { negocierSponsor: { id, facteur: v.facteur?.[id] ?? 1.15, ...(v.changement?.[id] ? { changement: v.changement[id] } : {}) } };
    if (await ctx.decider("circuits", op, { succes: "Contre-offre envoyée" })) await ctx.rafraichir();
  },
  curseurConception(ctx, el, d, p) { vue(p).curseur = Number(el.value); ctx.redessiner(); },
  choisirApproche(ctx, b, d, p) { vue(p).approche = b.dataset.valeur; ctx.redessiner(); },
  // D500 : le type du projet, les statistiques visées (deux au plus), ses ingénieurs, la quantité de l'atelier.
  typeProjet(ctx, b, d, p) { vue(p).type = b.dataset.valeur; ctx.redessiner(); },
  choisirCategoriePieces(ctx, b, d, p) { vue(p).gamme = b.dataset.valeur; ctx.redessiner(); },
  // 1.19.62 (lot 5) : le Bureau sans voiture de course ouvre la concession sur la rubrique Course.
  concessionCourse(ctx) { try { localStorage.setItem("vehicules.rubrique", "course"); } catch {} return ctx.ouvrir("concession"); },
  viserStat(ctx, b, d, p) {
    const v = vue(p), s = b.dataset.valeur, f = v.focus ?? [];
    v.focus = f.includes(s) ? f.filter((x) => x !== s) : [...f, s].slice(-2);
    ctx.redessiner();
  },
  ingenieursProjet(ctx, b, d, p) { vue(p).ingenieurs = Number(b.dataset.n); ctx.redessiner(); },
  quantiteAtelier(ctx, b, d, p) { vue(p).quantite = Number(b.dataset.n); ctx.redessiner(); },
  async lancerProjet(ctx, b, d, p) {
    const x = b.dataset;
    const plus = x.type === "conception" ? { curseur: Number(x.curseur), ingenieurs: Number(x.ingenieurs), focus: x.focus ? x.focus.split(",") : [] }
      : x.type === "fabrication" ? { spec: x.spec, quantite: Number(x.quantite) } : { ingenieurs: Number(x.ingenieurs) };
    const op = { lancerProjet: { type: x.type, famille: x.famille, gamme: x.gamme, approche: x.approche, ...plus } };
    if (await ctx.decider("circuits", op, { succes: x.type === "fabrication" ? "Atelier lancé" : "Projet lancé" })) { const v = vue(p); v.focus = []; await ctx.rafraichir(); }
  },
  async ingenieurs(ctx, b) { if (await ctx.decider("circuits", { ingenieurs: { _0: Number(b.dataset.n) } }, { succes: "Ingénieurs réglés" })) await ctx.rafraichir(); },
  async monterPiece(ctx, b) { if (await ctx.decider("circuits", { monterPiece: { vehicule: Number(b.dataset.vehicule), spec: b.dataset.spec } }, { succes: "Pièce montée" })) await ctx.rafraichir(); },
  async modeMoteur(ctx, b, d, p) { if (await ctx.decider("circuits", { modeCourse: { vehicule: Number(p?.id), mode: b.dataset.valeur } }, { succes: "Mode moteur réglé" })) await ctx.rafraichir(); },
  async carburant(ctx, b, d, p) { if (await ctx.decider("circuits", { modeCourse: { vehicule: Number(p?.id), carburant: b.dataset.valeur } }, { succes: "Carburant réglé" })) await ctx.rafraichir(); },
  choisirSeconde(ctx, b, d, p) { vue(p).secondePilote = b.dataset.id; ctx.redessiner(); },
  choisirSecondeVoiture(ctx, b, d, p) { vue(p).secondeVoiture = b.dataset.id; ctx.redessiner(); },
  async inscrireSeconde(ctx, b) {
    const op = { inscrireSeconde: { serie: b.dataset.serie, pilote: b.dataset.pilote, ...(b.dataset.vehicule ? { vehicule: Number(b.dataset.vehicule) } : {}) } };
    if (await ctx.decider("circuits", op, { succes: "Seconde voiture inscrite" })) await ctx.rafraichir();
  },
  choisirBoiteSponsoring(ctx, b, d, p) { vue(p).boite = b.dataset.valeur; ctx.redessiner(); },
  choisirSerieSponsoring(ctx, b, d, p) { vue(p).serieSponsoring = b.dataset.valeur; ctx.redessiner(); },
  choisirEmpSponsoring(ctx, b, d, p) { vue(p).empSponsoring = b.dataset.valeur; ctx.redessiner(); },
  choisirEditionsSponsoring(ctx, b, d, p) { vue(p).editionsSponsoring = Number(b.dataset.valeur); ctx.redessiner(); },
  async publierSponsoring(ctx, b) {
    const x = b.dataset;
    const op = { sponsoriserBoite: { boite: Number(x.boite), serie: x.serie, emplacement: x.emplacement, editions: Number(x.editions), profil: "equilibre", facteur: 1 } };
    if (await ctx.decider("circuits", op, { succes: "Offre publiée : le séquestre est mis de côté" })) await ctx.rafraichir();
  },
  async renommerEcurie(ctx, b, d, p) {
    const nom = document.getElementById("co-renom-ecurie")?.value ?? "";
    vue(p).renomEcurie = nom;
    if (await ctx.decider("circuits", { renommerEcurie: { nom } }, { succes: "Écurie renommée" })) { vue(p).renomEcurie = ""; await ctx.rafraichir(); }
  },
});
