import { resumeDesTrous, tranchesDeLaJournee, trousDuPlanning, type Horaires, type Pole } from './creneaux';

// Une action sur plusieurs jours (supabase/creneaux_plusieurs_jours.sql) : chaque jour a ses
// horaires, les pôles sont communs à toute l'action et peuvent être absents un jour. Les dates
// s'écrivent « AAAA-MM-JJ », comme la base les renvoie.

export type JourDuPlanning = { jour: string; horaires: Horaires };

/** Un pôle tel que la base le garde : ses exceptions peuvent viser une heure (« 10:00 ») ou un jour précis (« 2026-12-13 10:00 »). */
export type PoleBrut = Pole & { jours_exclus: string[] };

type InscritDatee = { id: number; pole_id: number; jour: string; debut: string; membre: string | null; nom: string; a_reprendre?: boolean };

/** Vrai quand le pôle a été marqué « Pas ce jour-là ». */
export const estAbsentCeJour = (pole: Pick<PoleBrut, 'jours_exclus'>, jour: string) => pole.jours_exclus.includes(jour);

/**
 * Le pôle vu depuis un jour : ses exceptions se lisent alors par heure, comme avant les jours.
 * L'exception propre au jour l'emporte sur celle de l'heure, qui l'emporte sur le nombre du pôle.
 */
export function poleDuJour(pole: PoleBrut, jour: string): Pole {
  const besoins: Record<string, number> = {};
  for (const [cle, valeur] of Object.entries(pole.besoins_par_creneau)) {
    if (!cle.includes(' ')) besoins[cle] ??= valeur;
    else if (cle.startsWith(`${jour} `)) besoins[cle.slice(11)] = valeur;
  }
  return { id: pole.id, nom: pole.nom, personnes: pole.personnes, ordre: pole.ordre, besoins_par_creneau: besoins };
}

/**
 * Les exceptions du pôle après « de 10 h à 14 h : 3 personnes » sur un jour. Une action d'un seul
 * jour garde des clés par heure (lues aussi par les anciennes versions de l'app) ; sur plusieurs
 * jours, la clé porte le jour. Revenir au nombre habituel efface l'exception.
 */
export function changerLesBesoinsDuJour(pole: PoleBrut, jour: string, heures: string[], besoin: number, estSurPlusieursJours: boolean): Record<string, number> {
  const exceptions = { ...pole.besoins_par_creneau };
  for (const heure of heures) {
    const cle = estSurPlusieursJours ? `${jour} ${heure}` : heure;
    const habituel = estSurPlusieursJours ? (pole.besoins_par_creneau[heure] ?? pole.personnes) : pole.personnes;
    if (besoin === habituel) delete exceptions[cle];
    else exceptions[cle] = Math.max(0, besoin);
  }
  return exceptions;
}

/** « Copier ce jour vers… » pour un pôle : les exceptions du jour source remplacent celles du jour cible, présence comprise. */
export function copierLePoleVers(pole: PoleBrut, source: string, cible: string): Pick<PoleBrut, 'besoins_par_creneau' | 'jours_exclus'> {
  const besoins: Record<string, number> = {};
  for (const [cle, valeur] of Object.entries(pole.besoins_par_creneau)) {
    if (!cle.startsWith(`${cible} `)) besoins[cle] = valeur;
  }
  for (const [cle, valeur] of Object.entries(pole.besoins_par_creneau)) {
    if (cle.startsWith(`${source} `)) besoins[`${cible} ${cle.slice(11)}`] = valeur;
  }
  const autres = pole.jours_exclus.filter((j) => j !== cible);
  return { besoins_par_creneau: besoins, jours_exclus: estAbsentCeJour(pole, source) ? [...autres, cible] : autres };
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

/** Les créneaux d'un jour où il manque du monde, pôles absents ce jour-là mis de côté. */
export function trousDuJour<T extends InscritDatee>(poles: PoleBrut[], jour: JourDuPlanning, inscrits: T[], moi?: string) {
  const presents = poles.filter((p) => !estAbsentCeJour(p, jour.jour)).map((p) => poleDuJour(p, jour.jour));
  return trousDuPlanning(presents, tranchesDeLaJournee(jour.horaires), inscrits.filter((i) => i.jour === jour.jour), moi);
}

/** Combien il manque de personnes chaque jour : pour les pastilles des jours. */
export function manqueParJour<T extends InscritDatee>(poles: PoleBrut[], jours: JourDuPlanning[], inscrits: T[]): Map<string, number> {
  return new Map(jours.map((j) => [j.jour, resumeDesTrous(trousDuJour(poles, j, inscrits)).manque]));
}

/** « Il manque 7 personnes, surtout samedi » : le total sur tous les jours, et le jour qui se détache. */
export function resumeDeTousLesJours<T extends InscritDatee>(poles: PoleBrut[], jours: JourDuPlanning[], inscrits: T[]): { manque: number; jourLePlusEnManque: string | null } {
  const parJour = [...manqueParJour(poles, jours, inscrits).entries()].sort((a, b) => b[1] - a[1]);
  const seDetache = parJour.length > 1 && parJour[0][1] > parJour[1][1];
  return { manque: parJour.reduce((total, [, n]) => total + n, 0), jourLePlusEnManque: seDetache ? parJour[0][0] : null };
}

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

/** Le jour à montrer en ouvrant le planning : le prochain à venir, sinon le dernier. */
export function jourAOuvrir(jours: JourDuPlanning[], aujourdhui: string): JourDuPlanning | undefined {
  return jours.find((j) => j.jour >= aujourdhui) ?? jours.at(-1);
}

/**
 * Quand on change le dernier jour d'une action dans sa fiche (« Du … au … ») et qu'elle a déjà un
 * planning : les jours à ajouter après le dernier, et ceux à retirer après la nouvelle fin. Les
 * jours du milieu (qui ne se suivent pas forcément) ne bougent pas.
 */
export function joursAAligner(jours: string[], fin: string): { aAjouter: string[]; aRetirer: string[] } {
  const dernier = [...jours].sort().at(-1);
  if (!dernier) return { aAjouter: [], aRetirer: [] };
  const lendemain = joursEntre(dernier, fin).slice(1);
  return { aAjouter: lendemain, aRetirer: jours.filter((j) => j > fin) };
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
