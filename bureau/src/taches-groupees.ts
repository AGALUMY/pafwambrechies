import type { Tache } from './lib';

// Une tâche confiée à plusieurs membres (supabase/taches_a_plusieurs.sql) : une ligne par personne,
// toutes avec le même groupe. Ici, on les rassemble pour les montrer comme une seule tâche.

export type TacheGroupee = Tache;

/** Une tâche à afficher : seule, ou à plusieurs (une ligne par personne, dans l'ordre des noms donné). */
export type TacheAffichee = { cle: string; modele: TacheGroupee; lignes: TacheGroupee[]; faites: number; estTerminee: boolean };

/** Rassemble les lignes d'un même groupe ; une tâche sans groupe reste seule. L'ordre de la liste est gardé. */
export function regrouperLesTaches(taches: TacheGroupee[]): TacheAffichee[] {
  const parCle = new Map<string, TacheGroupee[]>();
  for (const tache of taches) {
    const cle = tache.groupe ? `g:${tache.groupe}` : `t:${tache.id}`;
    parCle.set(cle, [...(parCle.get(cle) ?? []), tache]);
  }
  return [...parCle.entries()].map(([cle, lignes]) => {
    const faites = lignes.filter((t) => t.statut === 'Terminé').length;
    return { cle, modele: lignes[0], lignes, faites, estTerminee: faites === lignes.length };
  });
}

/** Les lignes à créer pour une tâche confiée à une ou plusieurs personnes (aucune : non assignée). */
export function lignesDeLaNouvelleTache<T extends object>(base: T, responsables: string[], groupe: string): (T & { responsable: string | null; groupe: string | null })[] {
  if (responsables.length <= 1) return [{ ...base, responsable: responsables[0] ?? null, groupe: null }];
  return responsables.map((responsable) => ({ ...base, responsable, groupe }));
}

/**
 * « Cochée par Adélaïde le 30 nov. à 17 h 56 » : la trace laissée par la base (supabase/taches_qui_coche.sql).
 * Rien quand personne n'a encore changé le statut depuis que la trace existe.
 */
export function phraseDuChangement(statut: Tache['statut'], qui: string | null, le: string | null | undefined): string | null {
  if (!le) return null;
  const date = new Date(le);
  const jour = date.toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', timeZone: 'Europe/Paris' });
  const heure = date.toLocaleTimeString('fr-FR', { hour: 'numeric', minute: '2-digit', timeZone: 'Europe/Paris' }).replace(':', ' h ');
  const geste = statut === 'Terminé' ? 'Cochée' : statut === 'En cours' ? 'Passée en cours' : 'Décochée';
  return `${geste} par ${qui ?? 'quelqu’un'} le ${jour} à ${heure}`;
}
