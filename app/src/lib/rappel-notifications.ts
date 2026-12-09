import type { PushStatus } from './notifications';

// Le rappel « tes notifications sont coupées » : il revient au plus une fois par semaine, pour
// ne pas harceler, et plus jamais une fois les notifications activées.

export const DELAI_ENTRE_DEUX_RAPPELS_MS = 7 * 24 * 60 * 60 * 1000;
/** Ce que la personne a fait de la fenêtre, gardé pour le bureau (supabase/rappels_notifications.sql). */
export type ReponseAuRappel = 'activees' | 'plus_tard' | 'pas_activees';
export const reponseSelonLeStatut = (statut: PushStatus): ReponseAuRappel => (statut === 'enabled' ? 'activees' : 'pas_activees');

const CLE_DERNIER_RAPPEL = 'allianceo.dernierRappelNotifications';

/** Coupées (jamais acceptées, refusées, ou désactivées dans l'appli) et pas de rappel depuis 7 jours. */
export function doitRappeler(statut: PushStatus, dernierRappel: number | null, maintenant: number): boolean {
  if (statut !== 'disabled' && statut !== 'denied') return false;
  return dernierRappel === null || maintenant - dernierRappel >= DELAI_ENTRE_DEUX_RAPPELS_MS;
}

export function lireDernierRappel(): number | null {
  const valeur = Number(localStorage.getItem(CLE_DERNIER_RAPPEL));
  return valeur > 0 ? valeur : null;
}

export function noterLeRappel(maintenant: number): void {
  localStorage.setItem(CLE_DERNIER_RAPPEL, String(maintenant));
}
