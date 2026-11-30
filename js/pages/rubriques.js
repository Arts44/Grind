// ══════════════════════════════════════════════════════════════════════
//  Rubriques — le sélecteur de rubrique des véhicules, seul et léger.
//
//  1.19.57 (zone-chargement) : series.js (lu par profil.js dès l'accueil)
//  prenait `choixRubrique` dans vehicules.js, qui tire immobilier.js : les
//  deux pages étaient lues au premier écran. Le sélecteur vit ici, sans
//  autre dépendance que ui.js ; vehicules.js le réexporte.
// ══════════════════════════════════════════════════════════════════════
import { pilules } from "../ui.js?v=2c32ab4c";

/** D485 (Arthur, 27/11) : les cinq rubriques des véhicules (Voitures, Motos, Course, Aérien, Bateaux). */
export const RUBRIQUES = [["voitures", "Voitures"], ["motos", "Motos"], ["course", "Course"], ["aerien", "Aérien"], ["bateaux", "Bateaux"]];
export const lireRubrique = () => { try { const v = localStorage.getItem("vehicules.rubrique"); return RUBRIQUES.some(([id]) => id === v) ? v : "voitures"; } catch { return "voitures"; } };
/** Le sélecteur de rubrique, le seul du site (Véhicules, concession, salle des ventes, favoris, collection ;
 *  RubriquesVehicules.Choix sur l'iPhone) : des pilules compactes qui passent à la ligne. `avant`, `apres` : d'autres choix
 *  autour des cinq rubriques (Tout, Immobilier, Montres…) ; `action` : le geste. */
export const choixRubrique = (r, comptes = {}, { avant = [], apres = [], action = "rubriqueVehicules" } = {}) =>
  pilules([...avant, ...RUBRIQUES, ...apres].map(([id, nom]) => [id, comptes[id] ? `${nom} ${comptes[id]}` : nom]), r, action, { rangees: true });
