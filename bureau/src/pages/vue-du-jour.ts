import type { Horaires, Pole } from '../creneaux';
import { estAbsentCeJour, poleDuJour, type JourDuPlanning } from '../jours';
import type { PlanningComplet } from './usePlanning';

/**
 * Le planning vu depuis un seul jour : ses horaires, les pôles présents ce jour-là (avec leurs
 * nombres de personnes du jour) et ses inscrits. Les écrans d'une journée (grille, liste de ce qui
 * manque, pointage, feuille de route) ne connaissent que cette vue : chaque geste y porte le jour.
 */
export function vueDuJour(planning: PlanningComplet, jour: JourDuPlanning) {
  const brut = (pole: Pole) => planning.poles.find((p) => p.id === pole.id)!;
  const inscrire = (pole: Pole, heure: string, qui: { membre: string } | { nom_libre: string }) => planning.inscrire(pole.id, jour.jour, heure, qui);
  return {
    action: planning.action && { ...planning.action, date: jour.jour },
    jour: jour.jour,
    horaires: jour.horaires,
    ouvert: planning.ouvert,
    poles: planning.poles.filter((p) => !estAbsentCeJour(p, jour.jour)).map((p) => poleDuJour(p, jour.jour)),
    inscrits: planning.inscrits.filter((i) => i.jour === jour.jour),
    estCharge: planning.estCharge,
    recharger: planning.recharger,
    basculerOuverture: planning.basculerOuverture,
    enregistrerHoraires: (horaires: Horaires) => planning.enregistrerHorairesDuJour(jour.jour, horaires),
    jeViens: (pole: Pole, heure: string, moi: string) => inscrire(pole, heure, { membre: moi }),
    ajouterUnMembre: (pole: Pole, heure: string, membre: string) => inscrire(pole, heure, { membre }),
    ajouterUnNom: (pole: Pole, heure: string, nom: string) => inscrire(pole, heure, { nom_libre: nom.trim() }),
    changerBesoin: (pole: Pole, heure: string, besoin: number) => planning.changerLesBesoins([brut(pole)], jour.jour, [heure], besoin),
    changerPlusieursBesoins: (poles: Pole[], heures: string[], besoin: number) => planning.changerLesBesoins(poles.map(brut), jour.jour, heures, besoin),
    retirerInscrit: planning.retirerInscrit,
    jeMeRetire: planning.jeMeRetire,
    pointer: planning.pointer,
  };
}

export type PlanningEtat = ReturnType<typeof vueDuJour>;
