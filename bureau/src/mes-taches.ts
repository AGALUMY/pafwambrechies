import { decalerLaDate } from './jours';
import type { Tache } from './lib';

/** Les trois groupes de la page « Mes tâches », du plus pressé au moins pressé. */
export type GroupeDeMesTaches = 'en_retard' | 'cette_semaine' | 'plus_tard';

export const GROUPES_DE_MES_TACHES: { cle: GroupeDeMesTaches; nom: string }[] = [
  { cle: 'en_retard', nom: 'En retard' },
  { cle: 'cette_semaine', nom: 'Cette semaine' },
  { cle: 'plus_tard', nom: 'Plus tard' },
];

/** « Cette semaine » = aujourd'hui et les 6 jours suivants : une semaine glissante, pas lundi-dimanche. */
const JOURS_DE_LA_SEMAINE = 7;

export function groupeDeLaTache(tache: Tache, aujourdhui: string): GroupeDeMesTaches {
  if (!tache.echeance) return 'plus_tard';
  if (tache.echeance < aujourdhui) return 'en_retard';
  return tache.echeance < decalerLaDate(aujourdhui, JOURS_DE_LA_SEMAINE) ? 'cette_semaine' : 'plus_tard';
}

/**
 * Mes tâches pas encore faites, rangées par groupe et par date (les tâches sans date à la fin).
 * Une tâche à plusieurs personnes a une ligne par personne : seule la mienne compte.
 */
export function rangerMesTaches(taches: Tache[], moi: string, aujourdhui: string): Record<GroupeDeMesTaches, Tache[]> {
  const groupes: Record<GroupeDeMesTaches, Tache[]> = { en_retard: [], cette_semaine: [], plus_tard: [] };
  const miennes = taches
    .filter((t) => t.responsable === moi && t.statut !== 'Terminé')
    .sort((a, b) => (a.echeance ?? '9999').localeCompare(b.echeance ?? '9999') || a.id - b.id);
  for (const tache of miennes) groupes[groupeDeLaTache(tache, aujourdhui)].push(tache);
  return groupes;
}

/** La phrase d'accueil de la page : ce qui presse, en une ligne. */
export function phraseDeMesTaches(groupes: Record<GroupeDeMesTaches, Tache[]>): string {
  const retard = groupes.en_retard.length;
  const semaine = groupes.cette_semaine.length;
  const total = retard + semaine + groupes.plus_tard.length;
  if (!total) return 'Rien à faire pour vous. Profitez-en !';
  const morceaux = [
    retard ? `${retard} tâche${retard > 1 ? 's' : ''} en retard` : '',
    semaine ? `${semaine} cette semaine` : '',
  ].filter(Boolean);
  if (!morceaux.length) return `Rien d’urgent. ${total} tâche${total > 1 ? 's' : ''} pour plus tard.`;
  return morceaux.join(', ') + '.';
}
