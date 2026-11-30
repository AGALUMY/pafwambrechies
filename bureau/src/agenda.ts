import { besoinDuCreneau, heureDe, minutesDe } from './creneaux';
import { tranchesDuPole, type PoleDuJour } from './jours';

// La vue « Agenda » du planning : tous les jours de l'action côte à côte, les heures de haut en bas,
// chaque pôle dans sa couleur. Ici, seulement les calculs (échelle, couleurs, blocs), testés à part.

/** Huit teintes bien distinctes (agenda-0 à agenda-7 dans planning.css). */
export const NOMBRE_DE_COULEURS = 8;

const cleDuNom = (nom: string) => nom.trim().toLowerCase();

/**
 * Une couleur par nom de pôle, donnée dans l'ordre de la journée (le premier qui commence a la
 * première) : deux pôles différents n'ont la même couleur qu'au-delà de huit. Un même nom garde
 * sa couleur d'un jour à l'autre.
 */
export function couleursDesPoles(poles: PoleDuJour[]): (nom: string) => number {
  const ordre = [...poles].sort((a, b) => minutesDe(a.horaires.debut) - minutesDe(b.horaires.debut) || a.jour.localeCompare(b.jour));
  const couleurs = new Map<string, number>();
  for (const pole of ordre) if (!couleurs.has(cleDuNom(pole.nom))) couleurs.set(cleDuNom(pole.nom), couleurs.size % NOMBRE_DE_COULEURS);
  return (nom) => couleurs.get(cleDuNom(nom)) ?? 0;
}

/** L'échelle commune à tous les jours : de l'heure pleine avant le premier début à l'heure pleine après la dernière fin. */
export function echelleDesHeures(poles: PoleDuJour[]): { debut: number; fin: number; heures: string[] } {
  if (!poles.length) return { debut: 0, fin: 0, heures: [] };
  const debut = Math.floor(Math.min(...poles.map((p) => minutesDe(p.horaires.debut))) / 60) * 60;
  const fin = Math.ceil(Math.max(...poles.map((p) => minutesDe(p.horaires.fin))) / 60) * 60;
  const heures: string[] = [];
  for (let m = debut; m <= fin; m += 60) heures.push(heureDe(m));
  return { debut, fin, heures };
}

type InscritDuBloc = { pole_id: number; jour: string; debut: string; membre: string | null; nom: string };

/** Un créneau dessiné : sa place en pourcentage de la hauteur, ce qui est pris, et si l'on y est soi-même. */
export type BlocDAgenda = { pole: PoleDuJour; heure: string; fin: string; minutes: number; haut: number; hauteur: number; pris: number; besoin: number; noms: string[]; estAMoi: boolean };

/**
 * Les blocs d'un pôle sur l'échelle commune ; les tranches sans besoin (0 personne) ne sont pas
 * dessinées. Des créneaux qui se suivent avec les mêmes personnes et le même nombre de places
 * forment un seul bloc (« Inauguration · 18 h 30 – 19 h 30 · 2/4 ») : sinon, des créneaux de
 * 30 minutes deviennent illisibles.
 */
export function blocsDuPole<T extends InscritDuBloc>(pole: PoleDuJour, inscrits: T[], echelle: { debut: number; fin: number }, moi: string): BlocDAgenda[] {
  const total = Math.max(1, echelle.fin - echelle.debut);
  return tranchesDuPole(pole)
    .filter((heure) => besoinDuCreneau(pole, heure) > 0)
    .map((heure) => {
      const ici = inscrits.filter((i) => i.pole_id === pole.id && i.jour === pole.jour && i.debut === heure);
      return {
        pole, heure, fin: heureDe(minutesDe(heure) + pole.horaires.dureeMinutes), minutes: pole.horaires.dureeMinutes,
        haut: ((minutesDe(heure) - echelle.debut) / total) * 100,
        hauteur: (pole.horaires.dureeMinutes / total) * 100,
        pris: ici.length, besoin: besoinDuCreneau(pole, heure),
        noms: ici.map((i) => (i.membre === moi ? 'Vous' : i.nom.split(' ')[0])),
        estAMoi: ici.some((i) => i.membre === moi),
      };
    })
    .reduce<BlocDAgenda[]>(reunirSiIdentique, []);
}

function reunirSiIdentique(blocs: BlocDAgenda[], bloc: BlocDAgenda): BlocDAgenda[] {
  const dernier = blocs.at(-1);
  const seSuivent = dernier && dernier.fin === bloc.heure;
  const sontIdentiques = dernier && dernier.pris === bloc.pris && dernier.besoin === bloc.besoin && dernier.noms.join() === bloc.noms.join();
  if (!seSuivent || !sontIdentiques) return [...blocs, bloc];
  return [...blocs.slice(0, -1), { ...dernier, fin: bloc.fin, minutes: dernier.minutes + bloc.minutes, hauteur: dernier.hauteur + bloc.hauteur }];
}

/**
 * Les colonnes d'un jour : deux pôles qui ne se chevauchent pas dans le temps partagent la même
 * colonne (les blocs restent alignés, sur toute la largeur) ; il n'y a plusieurs colonnes que
 * quand des pôles ont lieu en même temps. Rend la colonne de chaque pôle et leur nombre.
 */
export function colonnesDuJour(poles: PoleDuJour[]): { colonneDe: Map<number, number>; nombre: number } {
  const finDesColonnes: number[] = [];
  const colonneDe = new Map<number, number>();
  const tries = [...poles].sort((a, b) => minutesDe(a.horaires.debut) - minutesDe(b.horaires.debut) || a.ordre - b.ordre);
  for (const pole of tries) {
    const debut = minutesDe(pole.horaires.debut);
    let colonne = finDesColonnes.findIndex((fin) => fin <= debut);
    if (colonne === -1) colonne = finDesColonnes.length;
    finDesColonnes[colonne] = minutesDe(pole.horaires.fin);
    colonneDe.set(pole.id, colonne);
  }
  return { colonneDe, nombre: Math.max(1, finDesColonnes.length) };
}
