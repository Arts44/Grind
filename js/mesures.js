// ══════════════════════════════════════════════════════════════════════
//  mesures.js — 1.19.56 (Arthur, 27/11) : on mesure les lenteurs, on les
//  corrige en 1.19.57 selon les chiffres. Rien ne change au comportement.
//
//  `performance.now()` pour la durée ; `performance.measure` pour la voir
//  dans l'onglet Performance du navigateur (« Ascyrn · … ») ; le résumé
//  dans `globalThis.__grindMesures` (dernière, min, max, nombre) et
//  `grindMesures()` dans la console du navigateur (un tableau).
//  Le moteur dans un worker garde ses propres mesures (sa console).
// ══════════════════════════════════════════════════════════════════════
const releves = (globalThis.__grindMesures ??= {});
const jalons = new Set();

/** Note une durée (ms). */
export function noter(nom, ms, detail) {
  const l = releves[nom];
  if (l) Object.assign(l, { derniere: ms, min: Math.min(l.min, ms), max: Math.max(l.max, ms), total: l.total + ms, nombre: l.nombre + 1, ...(detail ? { detail } : {}) });
  else releves[nom] = { derniere: ms, min: ms, max: ms, total: ms, nombre: 1, detail };
  try { console.debug(`[mesure] ${nom} : ${ms.toFixed(1)} ms${detail ? ` (${detail})` : ""}`); } catch {}
}

/** Chronomètre une promesse ou une fonction (synchrone ou non) ; rend son résultat. */
export async function chrono(nom, f, detail) {
  const debut = performance.now();
  try { return await f(); } finally { fin(nom, debut, detail); }
}

/** Le même, synchrone. */
export function chronoSync(nom, f, detail) {
  const debut = performance.now();
  try { return f(); } finally { fin(nom, debut, detail); }
}

function fin(nom, debut, detail) {
  const ms = performance.now() - debut;
  try { performance.measure(`Ascyrn · ${nom}`, { start: debut, duration: ms }); } catch {}
  noter(nom, ms, detail);
}

/** Une fois par chargement de la page : le temps depuis le début de la navigation (performance.now part de là). */
export function jalon(nom) {
  if (jalons.has(nom)) return false;
  jalons.add(nom);
  try { performance.mark(`Ascyrn · ${nom}`); } catch {}
  noter(nom, performance.now());
  return true;
}

/** Le résumé (les plus lentes d'abord). */
export function resume() {
  return Object.entries(releves).map(([nom, l]) => ({ nom, ...l, moyenne: l.total / l.nombre })).sort((a, b) => b.max - a.max);
}

globalThis.grindMesures = () => {
  const r = resume().map((l) => ({ mesure: l.nom, derniere: Math.round(l.derniere), min: Math.round(l.min), max: Math.round(l.max), moyenne: Math.round(l.moyenne), nombre: l.nombre, detail: l.detail ?? "" }));
  try { console.table(r); } catch {}
  return r;
};
