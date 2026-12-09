import type { Tache } from './lib';
import type { Priorite } from './modeles-actions';
import { regrouperLesTaches, type TacheAffichee } from './taches-groupees';

// Les tâches d'une action, rangées par étapes (supabase/etapes_action.sql), et dans chaque étape en
// colonnes : « À ranger » (tâche ajoutée sans colonne), puis Urgent / Ensuite / Plus tard, qui sont
// la priorité Haute / Moyenne / Basse que l'appli téléphone connaît déjà.

export type Etape = { id: number; action_id: number; nom: string; ordre: number; echeance: string | null };
export type Colonne = 'a_ranger' | Priorite;

export const COLONNES: { cle: Priorite; nom: string }[] = [
  { cle: 'Haute', nom: 'Urgent' },
  { cle: 'Moyenne', nom: 'Ensuite' },
  { cle: 'Basse', nom: 'Plus tard' },
];

export const colonneDe = (tache: Tache): Colonne => (tache.a_ranger ? 'a_ranger' : tache.priorite);

/** Ce qu'il faut enregistrer pour qu'une tâche passe dans une colonne. */
export const changementPourColonne = (colonne: Colonne): Partial<Tache> =>
  colonne === 'a_ranger' ? { a_ranger: true } : { a_ranger: false, priorite: colonne };

/**
 * L'étape d'une tâche. Une tâche créée ailleurs (appli téléphone, modèle d'action) n'en a pas :
 * elle rejoint la première étape dont la date n'est pas passée à son échéance, sinon la dernière
 * étape datée ; sans échéance, la première étape.
 */
export function etapeDeLaTache(tache: Tache, etapes: Etape[]): number | null {
  if (tache.etape_id && etapes.some((e) => e.id === tache.etape_id)) return tache.etape_id;
  const datees = etapes.filter((e) => e.echeance);
  if (!tache.echeance || !datees.length) return etapes[0]?.id ?? null;
  return (datees.find((e) => tache.echeance! <= e.echeance!) ?? datees.at(-1)!).id;
}

export type EtapeRangee = { etape: Etape; colonnes: Record<Colonne, TacheAffichee[]>; faites: number; total: number };

const parEcheance = (a: Tache, b: Tache) => (a.echeance ?? '9999').localeCompare(b.echeance ?? '9999');

/** Les étapes dans l'ordre, chacune avec ses tâches par colonne (par échéance) et son avancement. */
export function rangerLesTaches(taches: Tache[], etapes: Etape[]): EtapeRangee[] {
  const triees = [...etapes].sort((a, b) => a.ordre - b.ordre || a.id - b.id);
  const rangees = new Map(triees.map((etape) => [etape.id, {
    etape, faites: 0, total: 0, colonnes: { a_ranger: [], Haute: [], Moyenne: [], Basse: [] } as Record<Colonne, TacheAffichee[]>,
  }]));
  for (const tache of regrouperLesTaches([...taches].sort(parEcheance))) {
    const rangee = rangees.get(etapeDeLaTache(tache.modele, triees) ?? -1);
    if (!rangee) continue;
    rangee.colonnes[colonneDe(tache.modele)].push(tache);
    rangee.total += 1;
    if (tache.estTerminee) rangee.faites += 1;
  }
  return [...rangees.values()];
}

export type ChangementDePersonnes = {
  supprimer: number[];
  /** La tâche garde toujours une ligne : quand on retire tout le monde, elle passe à la suivante, ou à personne. */
  reaffecter: { id: number; responsable: string | null } | null;
  ajouter: string[];
  /** Le groupe des lignes restantes : seulement quand la tâche reste à plusieurs. */
  groupe: string | null;
  lignesGardees: number[];
};

/** Ce qu'il faut changer pour qu'une tâche (une ligne par personne) soit confiée aux personnes voulues. */
export function changementDesPersonnes(lignes: Tache[], voulues: string[], nouveauGroupe: string): ChangementDePersonnes {
  const gardees = lignes.filter((l) => l.responsable !== null && voulues.includes(l.responsable));
  let ajouter = voulues.filter((p) => !lignes.some((l) => l.responsable === p));
  let retirees = lignes.filter((l) => !gardees.includes(l));
  let reaffecter: ChangementDePersonnes['reaffecter'] = null;
  if (!gardees.length) {
    const [premiere, ...autres] = retirees;
    reaffecter = { id: premiere.id, responsable: ajouter[0] ?? null };
    ajouter = ajouter.slice(1);
    retirees = autres;
  }
  const restantes = lignes.filter((l) => !retirees.includes(l));
  return {
    supprimer: retirees.map((l) => l.id), reaffecter, ajouter,
    groupe: restantes.length + ajouter.length > 1 ? (lignes[0].groupe ?? nouveauGroupe) : null,
    lignesGardees: restantes.map((l) => l.id),
  };
}

/**
 * Monter (-1) ou descendre (+1) une étape d'un cran : les étapes sont renumérotées 0, 1, 2…
 * dans le nouvel ordre, pour ne jamais garder deux étapes au même rang.
 * Renvoie seulement les étapes dont le rang change ; rien si l'étape est déjà au bout.
 */
export function ordreApresDeplacement(etapes: Etape[], etapeId: number, sens: -1 | 1): { id: number; ordre: number }[] {
  const triees = [...etapes].sort((a, b) => a.ordre - b.ordre || a.id - b.id);
  const position = triees.findIndex((e) => e.id === etapeId);
  const cible = position + sens;
  if (position < 0 || cible < 0 || cible >= triees.length) return [];
  [triees[position], triees[cible]] = [triees[cible], triees[position]];
  return triees.map((e, rang) => ({ id: e.id, ordre: rang, avant: e.ordre }))
    .filter((e) => e.ordre !== e.avant)
    .map(({ id, ordre }) => ({ id, ordre }));
}
