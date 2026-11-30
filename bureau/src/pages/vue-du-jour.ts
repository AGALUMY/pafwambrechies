import type { Pole } from '../creneaux';
import { polesDuJour, type PoleDuJour } from '../jours';
import type { PlanningComplet } from './usePlanning';

/**
 * Le planning vu depuis un seul jour : ses pôles (chacun avec ses horaires) et ses inscrits. Les
 * écrans d'une journée (cartes des pôles, liste de ce qui manque, pointage, feuille de route) ne
 * connaissent que cette vue.
 */
export function vueDuJour(planning: PlanningComplet, jour: string) {
  // Les cases reçoivent un Pole ; c'est toujours un pôle de ce jour, avec ses horaires.
  const duJour = (pole: Pole) => pole as PoleDuJour;
  const inscrire = (pole: Pole, heure: string, qui: { membre: string } | { nom_libre: string }) => planning.inscrire(duJour(pole), heure, qui);
  return {
    action: planning.action && { ...planning.action, date: jour },
    jour,
    ouvert: planning.ouvert,
    poles: polesDuJour(planning.poles, jour),
    inscrits: planning.inscrits.filter((i) => i.jour === jour),
    estCharge: planning.estCharge,
    recharger: planning.recharger,
    jeViens: (pole: Pole, heure: string, moi: string) => inscrire(pole, heure, { membre: moi }),
    ajouterUnMembre: (pole: Pole, heure: string, membre: string) => inscrire(pole, heure, { membre }),
    ajouterUnNom: (pole: Pole, heure: string, nom: string) => inscrire(pole, heure, { nom_libre: nom.trim() }),
    changerBesoin: (pole: Pole, heure: string, besoin: number) => planning.changerBesoin(duJour(pole), heure, besoin),
    retirerInscrit: planning.retirerInscrit,
    jeMeRetire: planning.jeMeRetire,
    pointer: planning.pointer,
  };
}

export type PlanningEtat = ReturnType<typeof vueDuJour>;

/** La durée des créneaux d'un pôle, pour écrire « 10 h – 12 h ». */
export const dureeDuPole = (pole: Pole) => pole.horaires?.dureeMinutes ?? 60;
