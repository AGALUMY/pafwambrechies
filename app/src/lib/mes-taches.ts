import type { Tache } from '@/lib/bureau';

export type ResumeDeMesTaches = { aFaire: number; enRetard: number };

/**
 * Les tâches du bureau qui attendent la personne connectée, et combien sont en retard.
 * Sert à la pastille de « Pilotage bureau » dans l'onglet Plus : on voit d'un coup d'œil s'il y a
 * quelque chose à faire, sans entrer dans l'écran.
 */
export function resumerMesTaches(taches: Pick<Tache, 'responsable' | 'echeance' | 'statut'>[], moi: string, aujourdhui: string): ResumeDeMesTaches {
  const miennes = taches.filter((tache) => tache.responsable === moi && tache.statut !== 'Terminé');
  const enRetard = miennes.filter((tache) => !!tache.echeance && tache.echeance < aujourdhui).length;
  return { aFaire: miennes.length, enRetard };
}

/** « 2 tâches pour vous, dont 1 en retard » ; rien quand il n'y a rien à faire. */
export function phraseDeMesTaches({ aFaire, enRetard }: ResumeDeMesTaches): string | null {
  if (!aFaire) return null;
  const debut = `${aFaire} tâche${aFaire > 1 ? 's' : ''} pour vous`;
  return enRetard ? `${debut}, dont ${enRetard} en retard` : debut;
}
