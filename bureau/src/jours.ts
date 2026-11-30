import { creneauxDuPlanning, libelleDeTranche, minutesDe, resumeDesTrous, tranchesDeLaJournee, type Horaires, type Pole, type Trou } from './creneaux';

// Le planning se construit jour par jour (supabase/creneaux_poles_par_jour.sql) : chaque jour a
// ses pôles, et chaque pôle ses horaires (« Stand : 10 h – 18 h, créneaux de 2 h, 2 personnes »).
// Le jour suivant reprend les pôles de la veille. Les dates s'écrivent « AAAA-MM-JJ ».

/** Un pôle d'un jour, avec ses propres horaires. */
export type PoleDuJour = Pole & { jour: string; horaires: Horaires };

type InscritDatee = { id: number; pole_id: number; jour: string; debut: string; membre: string | null; nom: string; a_reprendre?: boolean };

export const tranchesDuPole = (pole: PoleDuJour) => tranchesDeLaJournee(pole.horaires);
/** Les pôles d'un jour dans l'ordre de la journée : le premier qui commence d'abord (à égalité, l'ordre de création). */
export const polesDuJour = <P extends PoleDuJour>(poles: P[], jour: string) => poles
  .filter((p) => p.jour === jour)
  .sort((a, b) => minutesDe(a.horaires.debut) - minutesDe(b.horaires.debut) || a.ordre - b.ordre || a.id - b.id);

/** Tous les créneaux d'un jour, pôle par pôle, avec ce qui manque (0 si complet). */
export function creneauxDuJour<T extends InscritDatee>(poles: PoleDuJour[], jour: string, inscrits: T[], moi?: string): Trou[] {
  const duJour = inscrits.filter((i) => i.jour === jour);
  return polesDuJour(poles, jour).flatMap((pole) => creneauxDuPlanning([pole], tranchesDuPole(pole), duJour, moi));
}

/** Les créneaux d'un jour où il manque du monde, du plus urgent au moins urgent, puis par heure. */
export function trousDuJour<T extends InscritDatee>(poles: PoleDuJour[], jour: string, inscrits: T[], moi?: string): Trou[] {
  return creneauxDuJour(poles, jour, inscrits, moi)
    .filter((c) => c.manque > 0)
    .sort((a, b) => b.manque - a.manque || minutesDe(a.heure) - minutesDe(b.heure));
}

/** Combien il manque de personnes chaque jour : pour les pastilles des jours. */
export function manqueParJour<T extends InscritDatee>(poles: PoleDuJour[], jours: string[], inscrits: T[]): Map<string, number> {
  return new Map(jours.map((jour) => [jour, resumeDesTrous(trousDuJour(poles, jour, inscrits)).manque]));
}

/** « Il manque 7 personnes, surtout samedi » : le total sur tous les jours, et le jour qui se détache. */
export function resumeDeTousLesJours<T extends InscritDatee>(poles: PoleDuJour[], jours: string[], inscrits: T[]): { manque: number; jourLePlusEnManque: string | null } {
  const parJour = [...manqueParJour(poles, jours, inscrits).entries()].sort((a, b) => b[1] - a[1]);
  const seDetache = parJour.length > 1 && parJour[0][1] > parJour[1][1];
  return { manque: parJour.reduce((total, [, n]) => total + n, 0), jourLePlusEnManque: seDetache ? parJour[0][0] : null };
}

/** « Reprendre la journée du samedi » : les pôles de la veille, recopiés tels quels sur le nouveau jour. */
export function polesARecopier(poles: PoleDuJour[], source: string, cible: string) {
  return polesDuJour(poles, source).map((pole) => ({
    nom: pole.nom, personnes: pole.personnes, ordre: pole.ordre, besoins_par_creneau: pole.besoins_par_creneau,
    jour: cible, debut: pole.horaires.debut, fin: pole.horaires.fin, duree_minutes: pole.horaires.dureeMinutes,
  }));
}

/** « 10 h – 18 h · créneaux de 2 h · 2 pers. en même temps » : le réglage d'un pôle en une ligne. */
export function resumeDuPole(pole: PoleDuJour): string {
  const [debut] = libelleDeTranche(pole.horaires.debut, 0).split(' – ');
  const [fin] = libelleDeTranche(pole.horaires.fin, 0).split(' – ');
  const d = pole.horaires.dureeMinutes;
  const duree = d < 60 ? `${d} min` : `${Math.floor(d / 60)} h${d % 60 ? ' 30' : ''}`;
  return `${debut} – ${fin} · créneaux de ${duree} · ${pole.personnes} pers. en même temps`;
}

/** Tous les jours du premier au dernier inclus (« du 12 au 14 » → trois dates). */
export function joursEntre(debut: string, fin: string): string[] {
  const jours: string[] = [];
  const courant = new Date(`${debut}T12:00:00Z`);
  const dernier = new Date(`${fin}T12:00:00Z`);
  while (courant <= dernier && jours.length < 60) {
    jours.push(courant.toISOString().slice(0, 10));
    courant.setUTCDate(courant.getUTCDate() + 1);
  }
  return jours;
}

/** Le jour à montrer en ouvrant le planning : le prochain à venir, sinon le dernier. */
export function jourAOuvrir(jours: string[], aujourdhui: string): string | undefined {
  return jours.find((j) => j >= aujourdhui) ?? jours.at(-1);
}

/**
 * Quand on change le dernier jour d'une action dans sa fiche (« Du … au … ») et qu'elle a déjà un
 * planning : les jours à ajouter après le dernier, et ceux à retirer après la nouvelle fin. Les
 * jours du milieu (qui ne se suivent pas forcément) ne bougent pas.
 */
export function joursAAligner(jours: string[], fin: string): { aAjouter: string[]; aRetirer: string[] } {
  const dernier = [...jours].sort().at(-1);
  if (!dernier) return { aAjouter: [], aRetirer: [] };
  return { aAjouter: joursEntre(dernier, fin).slice(1), aRetirer: jours.filter((j) => j > fin) };
}

/** Décale une date de plusieurs jours (« 2026-12-12 » + 2 → « 2026-12-14 »). */
export function decalerLaDate(jour: string, nombreDeJours: number): string {
  const date = new Date(`${jour}T12:00:00Z`);
  date.setUTCDate(date.getUTCDate() + nombreDeJours);
  return date.toISOString().slice(0, 10);
}

/** Le nombre de jours entre deux dates. */
export const ecartEnJours = (de: string, a: string) =>
  Math.round((new Date(`${a}T12:00:00Z`).getTime() - new Date(`${de}T12:00:00Z`).getTime()) / 86400000);

const enDate = (jour: string) => new Date(`${jour}T12:00:00Z`);
const formater = (options: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat('fr-FR', { ...options, timeZone: 'UTC' });

/** « sam. 13 » : l'étiquette d'une pastille de jour. */
export const jourCourt = (jour: string) => formater({ weekday: 'short', day: 'numeric' }).format(enDate(jour));

/** « samedi » : pour « surtout samedi ». */
export const nomDuJour = (jour: string) => formater({ weekday: 'long' }).format(enDate(jour));

/** « 12 déc. », « du 12 au 14 déc. », « du 30 nov. au 2 déc. » : la période d'une action. */
export function periodeDeLAction(debut: string, fin: string | null): string {
  const jourEtMois = formater({ day: 'numeric', month: 'short' });
  if (!fin || fin === debut) return jourEtMois.format(enDate(debut));
  const memeMois = debut.slice(0, 7) === fin.slice(0, 7);
  const depart = memeMois ? formater({ day: 'numeric' }).format(enDate(debut)) : jourEtMois.format(enDate(debut));
  return `du ${depart} au ${jourEtMois.format(enDate(fin))}`;
}

/**
 * Le message proposé pour relancer les membres quand l'action dure plusieurs jours : « Marché de
 * Noël du 12 au 14 déc. : il manque 7 personnes, surtout samedi. Un créneau vous tente ? »
 */
export function messageDeRelanceDesJours(titre: string, periode: string, resume: { manque: number; jourLePlusEnManque: string | null }): string {
  if (!resume.manque) return `${titre} ${periode} : tous les créneaux sont pris, merci à tous !`;
  const surtout = resume.jourLePlusEnManque ? `, surtout ${nomDuJour(resume.jourLePlusEnManque)}` : '';
  return `${titre} ${periode} : il manque ${resume.manque} personne${resume.manque > 1 ? 's' : ''}${surtout}. Un créneau vous tente ?`;
}
