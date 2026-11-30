import { supabase } from './lib';

// L'abonnement de chaque association à Allianceo, suivi par le propriétaire de la plateforme
// (supabase/abonnements.sql). La date de fin se calcule ici, à partir du début et de la formule.

export type Formule = 'mensuel' | 'annuel';
export type EtatDAbonnement = 'valide' | 'bientot' | 'termine' | 'aucun';

export const LIBELLES_DES_FORMULES: Record<Formule, string> = { mensuel: 'Mensuel', annuel: 'Annuel' };
export const LIBELLES_DES_ETATS: Record<EtatDAbonnement, string> = {
  valide: 'Valide', bientot: 'À renouveler', termine: 'Terminé', aucun: 'Non renseigné',
};
/** L'alerte part ce nombre de jours avant la fin (même règle que notify-abonnements). */
export const JOURS_D_ALERTE: Record<Formule, number> = { mensuel: 7, annuel: 30 };

export type AbonnementDUneAssociation = {
  tenant_id: string; association: string; formule: Formule | null; debut: string | null; fin: string | null; note: string | null;
};

const versDate = (iso: string) => new Date(iso + 'T00:00:00Z');
const versIso = (date: Date) => date.toISOString().slice(0, 10);

/** Le même jour, un mois ou un an plus tard ; le 31 janvier + 1 mois donne le 28 (ou 29) février. */
function memeJourPlusTard(iso: string, formule: Formule) {
  const [annee, mois, jour] = iso.split('-').map(Number);
  const anneeCible = formule === 'annuel' ? annee + 1 : annee + Math.floor(mois / 12);
  const moisCible = formule === 'annuel' ? mois : (mois % 12) + 1;
  const dernierJour = new Date(Date.UTC(anneeCible, moisCible, 0)).getUTCDate();
  return versDate(`${anneeCible}-${String(moisCible).padStart(2, '0')}-${String(Math.min(jour, dernierJour)).padStart(2, '0')}`);
}

/** Dernier jour d'accès : la veille du même jour, un mois ou un an après le début. */
export function calculerLaFin(debut: string, formule: Formule): string {
  const lendemainDeLaFin = memeJourPlusTard(debut, formule);
  lendemainDeLaFin.setUTCDate(lendemainDeLaFin.getUTCDate() - 1);
  return versIso(lendemainDeLaFin);
}

/** Le renouvellement commence le lendemain de la fin précédente. */
export function periodeSuivante(fin: string, formule: Formule) {
  const debut = versDate(fin);
  debut.setUTCDate(debut.getUTCDate() + 1);
  const iso = versIso(debut);
  return { debut: iso, fin: calculerLaFin(iso, formule) };
}

export function etatDeLAbonnement(fin: string | null, formule: Formule | null, aujourdhui: string): EtatDAbonnement {
  if (!fin || !formule) return 'aucun';
  const joursRestants = Math.round((versDate(fin).getTime() - versDate(aujourdhui).getTime()) / 86400000);
  if (joursRestants < 0) return 'termine';
  return joursRestants <= JOURS_D_ALERTE[formule] ? 'bientot' : 'valide';
}

/** Toutes les associations, avec ou sans abonnement : vide pour qui n'est pas propriétaire de la plateforme. */
export async function chargerLesAbonnements(): Promise<AbonnementDUneAssociation[]> {
  const { data, error } = await supabase.rpc('abonnements_de_la_plateforme');
  if (error) throw error;
  return (data ?? []) as AbonnementDUneAssociation[];
}

export async function enregistrerLAbonnement(tenantId: string, formule: Formule, debut: string, note: string) {
  const { error } = await supabase.from('abonnements').upsert({
    tenant_id: tenantId, formule, debut, fin: calculerLaFin(debut, formule), note: note.trim() || null, updated_at: new Date().toISOString(),
  });
  if (error) throw error;
}
