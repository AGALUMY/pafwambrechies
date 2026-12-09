import { supabase } from './lib';

// Le suivi du rappel « Tes notifications sont coupées » de l'app (supabase/rappels_notifications.sql) :
// pour chaque membre qui l'a vu, combien de fois il a répondu « Plus tard » et ce qu'il a fait ensuite.

export type ReponseAuRappel = 'activees' | 'plus_tard' | 'pas_activees';
export type SuiviDuRappel = {
  id: string;
  /** Sur les MOIS_DU_SUIVI derniers mois. */
  plus_tard: number;
  derniere_reponse: ReponseAuRappel;
  derniere_le: string;
  historique: { le: string; reponse: ReponseAuRappel }[];
};

export const MOIS_DU_SUIVI = 3;
/** À partir de combien de « Plus tard » le bureau a intérêt à en parler de vive voix. */
export const SEUIL_D_ALERTE = 3;

export const LIBELLES_DES_REPONSES: Record<ReponseAuRappel, string> = {
  activees: 'Activées',
  plus_tard: 'Plus tard',
  pas_activees: 'Pas activées',
};

/** Par membre ; vide tant que le script n'est pas appliqué, pour ne pas casser la page Engagement. */
export async function chargerSuiviDesRappels(): Promise<Map<string, SuiviDuRappel>> {
  const { data, error } = await supabase.rpc('rappels_notifications_bureau', { p_mois: MOIS_DU_SUIVI });
  if (error) return new Map();
  return new Map((data as SuiviDuRappel[]).map((suivi) => [suivi.id, suivi]));
}

/** « 8 × Plus tard en 3 mois », ou la dernière réponse quand il n'a jamais repoussé. */
export function resumeDuSuivi(suivi: SuiviDuRappel | null | undefined): string {
  if (!suivi) return '—';
  if (suivi.plus_tard) return `${suivi.plus_tard} × Plus tard en ${MOIS_DU_SUIVI} mois`;
  return LIBELLES_DES_REPONSES[suivi.derniere_reponse];
}

export const tonDuSuivi = (suivi: SuiviDuRappel | null | undefined) =>
  !suivi ? '' : suivi.derniere_reponse === 'activees' ? 'ok' : suivi.plus_tard >= SEUIL_D_ALERTE ? 'bad' : 'warn';
