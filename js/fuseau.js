// D485 (B) : l'heure des courses. Le moteur (WebAssembly) n'a pas de base de fuseaux : le navigateur, lui, en a une (Intl).
// `tableFuseau` calcule les changements d'heure d'un fuseau (le même format que `ReglesFuseau` côté Swift : l'identifiant
// IANA et, dans l'ordre, l'instant en ms et le décalage en minutes) ; `chezToi` dit l'heure d'un départ chez le joueur quand
// elle diffère de l'heure du monde (« · 9:00 chez toi »).

/** Le fuseau du navigateur (« Europe/Brussels »). */
export const fuseauIci = () => {
  try { return Intl.DateTimeFormat().resolvedOptions().timeZone || "Europe/Brussels"; } catch { return "Europe/Brussels"; }
};

/** Le décalage (minutes, positif à l'est) d'un fuseau à un instant (ms). */
export function decalage(id, ms) {
  try {
    const f = new Intl.DateTimeFormat("en-US", { timeZone: id, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" });
    const p = Object.fromEntries(f.formatToParts(new Date(ms)).map((x) => [x.type, x.value]));
    const mur = Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour % 24, +p.minute);
    return Math.round((mur - Math.floor(ms / 60000) * 60000) / 60000);
  } catch { return 60; }
}

/** La table des changements d'heure d'un fuseau, de `depuis` sur `jours` jours (un pas d'une heure suffit : les changements
 * tombent sur des heures pleines ou des demi-heures, retrouvées à la minute près par dichotomie). */
export function tableFuseau(id = fuseauIci(), depuis = Date.now(), jours = 1100) {
  const heure = 3600000, fin = depuis + jours * 86400000;
  const decalages = [{ depuisMs: depuis, minutes: decalage(id, depuis) }];
  let avant = decalages[0].minutes;
  for (let t = depuis + heure; t < fin && decalages.length < 64; t += heure) {
    const m = decalage(id, t);
    if (m === avant) continue;
    let a = t - heure, b = t; // le changement est entre a et b
    while (b - a > 60000) { const c = Math.floor((a + b) / 2); if (decalage(id, c) === avant) a = c; else b = c; }
    decalages.push({ depuisMs: b, minutes: m });
    avant = m;
  }
  return { id, decalages };
}

/** « 9:00 chez toi » quand l'heure du joueur diffère de celle du monde (`minutesMonde` : le décalage du monde à cet instant,
 * donné par le moteur ; nil : l'heure du jeu, Bruxelles). Vide sinon. */
export function chezToi(ms, minutesMonde) {
  const ici = -new Date(ms).getTimezoneOffset();
  const monde = minutesMonde ?? decalage("Europe/Brussels", ms);
  if (ici === monde) return "";
  const d = new Date(ms);
  return `${d.getHours()}:${String(d.getMinutes()).padStart(2, "0")} chez toi`;
}
