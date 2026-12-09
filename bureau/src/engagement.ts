import { supabase } from './lib';
import { chargerSuiviDesRappels, type SuiviDuRappel } from './rappels-notifications';

// L'engagement des adhérents (supabase/engagement.sql) : qui ouvre l'app, lit, réagit, répond et
// propose, sur les 30 derniers jours. Le statut sert à repérer avec qui reprendre contact.

export const PERIODE_JOURS = 30;
/** À partir de ce nombre de jours de visite sur la période, un adhérent est « Actif ». */
export const SEUIL_ACTIF = 6;

export type MembreEngagement = {
  id: string;
  prenom: string | null;
  nom: string | null;
  role: string;
  inscrit_le: string;
  jours_visite: number;
  derniere_visite: string | null;
  /** Date de publication de la mise à jour qui tourne sur son téléphone ; absente tant que l'app ne l'a pas dite. */
  version_app_du?: string | null;
  actus_lues: number;
  likes: number;
  commentaires: number;
  sondages: number;
  evenements: number;
  idees: number;
  offres: number;
  fiche_annuaire: boolean;
  notifications: boolean;
  /** Ses réponses au rappel « notifications coupées » de l'app, s'il l'a vu. */
  rappel_notifications?: SuiviDuRappel | null;
};

export type Engagement = {
  debut: string | null;
  /** La mise à jour la plus récente vue sur un téléphone : la référence pour dire « à jour ». */
  derniere_version_app?: string | null;
  actus_publiees: number;
  semaines: { semaine: string; actifs: number }[];
  membres: MembreEngagement[];
};

export type Statut = 'actif' | 'occasionnel' | 'decroche' | 'jamais_vu';

export const STATUTS: { cle: Statut; libelle: string; ton: string; aide: string }[] = [
  { cle: 'actif', libelle: 'Actif', ton: 'ok', aide: `${SEUIL_ACTIF} jours de visite ou plus sur ${PERIODE_JOURS}` },
  { cle: 'occasionnel', libelle: 'Occasionnel', ton: 'info', aide: `De 1 à ${SEUIL_ACTIF - 1} jours de visite sur ${PERIODE_JOURS}` },
  { cle: 'decroche', libelle: 'Décroché', ton: 'warn', aide: `Déjà venu, mais pas depuis ${PERIODE_JOURS} jours` },
  { cle: 'jamais_vu', libelle: 'Jamais vu', ton: 'neutral', aide: 'Aucune visite depuis le début du suivi' },
];

/** Les catégories de la page Engagement : tous, un statut, ou ceux qu'aucune notification n'atteint. */
export type FiltreEngagement = Statut | 'tous' | 'sans_notifications';

/**
 * Vrai quand le membre entre dans la catégorie choisie. « Sans notifications » : aucun téléphone
 * enregistré, que la personne ait refusé, jamais répondu ou désinstallé l'app.
 */
export function estDansLeFiltre(membre: Pick<MembreEngagement, 'notifications'>, statut: Statut, filtre: FiltreEngagement): boolean {
  if (filtre === 'tous') return true;
  if (filtre === 'sans_notifications') return !membre.notifications;
  return statut === filtre;
}

export function classerEngagement(membre: Pick<MembreEngagement, 'jours_visite' | 'derniere_visite'>): Statut {
  if (!membre.derniere_visite) return 'jamais_vu';
  if (membre.jours_visite >= SEUIL_ACTIF) return 'actif';
  if (membre.jours_visite >= 1) return 'occasionnel';
  return 'decroche';
}

export type EtatDeLApp = 'a_jour' | 'ancienne' | 'inconnue';

export const ETATS_DE_L_APP: Record<EtatDeLApp, { libelle: string; ton: string; aide: string }> = {
  a_jour: { libelle: 'À jour', ton: 'ok', aide: 'Son téléphone a la dernière mise à jour de l’app' },
  ancienne: { libelle: 'Ancienne version', ton: 'warn', aide: 'La dernière mise à jour arrivera à sa prochaine ouverture de l’app' },
  inconnue: { libelle: '—', ton: 'neutral', aide: 'N’a pas ouvert l’app depuis le début de ce suivi : sa version est ancienne ou inconnue' },
};

/** Compare la version du téléphone d'un adhérent à la plus récente vue chez qui que ce soit. */
export function classerVersionDeLApp(versionDu: string | null | undefined, derniereVersion: string | null | undefined): EtatDeLApp {
  if (!versionDu || !derniereVersion) return 'inconnue';
  return new Date(versionDu).getTime() >= new Date(derniereVersion).getTime() ? 'a_jour' : 'ancienne';
}

/** Tout ce que l'adhérent a fait de lui-même, hors visites et lectures. */
export function compterInteractions(membre: MembreEngagement): number {
  return membre.likes + membre.commentaires + membre.sondages + membre.evenements + membre.idees + membre.offres;
}

// ── Note d'engagement sur 100 ────────────────────────────────────────────────
// Venir compte le plus (on ne participe pas sans ouvrir l'app), puis participer, lire, et un profil complet.

export const BAREME = { venir: 40, lire: 20, participer: 30, profil: 10 } as const;
/** Environ trois visites par semaine sur la période : le maximum de « Venir ». */
export const JOURS_POUR_LE_MAXIMUM = 12;
/** Ce que rapporte chaque action : écrire compte plus qu'un simple like. */
export const POINTS_PAR_ACTION = { likes: 1, sondages: 2, evenements: 2, commentaires: 3, idees: 3, offres: 3 } as const;

export type DetailNote = {
  venir: number;
  /** Null quand aucune actu n'a été publiée sur la période : la lecture ne compte alors pas. */
  lire: number | null;
  participer: number;
  profil: number;
  note: number;
};

const borner = (valeur: number, maximum: number) => Math.min(maximum, Math.max(0, valeur));

export function calculerNote(membre: MembreEngagement, actusPubliees: number): DetailNote {
  const venir = Math.round(borner(membre.jours_visite / JOURS_POUR_LE_MAXIMUM, 1) * BAREME.venir);
  const lire = actusPubliees > 0 ? Math.round(borner(membre.actus_lues / actusPubliees, 1) * BAREME.lire) : null;
  const pointsDActions = (Object.keys(POINTS_PAR_ACTION) as (keyof typeof POINTS_PAR_ACTION)[])
    .reduce((total, action) => total + membre[action] * POINTS_PAR_ACTION[action], 0);
  const participer = borner(pointsDActions, BAREME.participer);
  const profil = (membre.fiche_annuaire ? BAREME.profil / 2 : 0) + (membre.notifications ? BAREME.profil / 2 : 0);
  // Sans actu à lire, la note se ramène sur 100 avec les trois autres parties.
  const surCombien = lire === null ? 100 - BAREME.lire : 100;
  const note = Math.round(((venir + (lire ?? 0) + participer + profil) / surCombien) * 100);
  return { venir, lire, participer, profil, note };
}

/** La couleur d'une note : vert, bleu ou orange. */
export const tonDeLaNote = (note: number) => (note >= 60 ? 'ok' : note >= 30 ? 'info' : 'warn');

export function compterParStatut(membres: Pick<MembreEngagement, 'jours_visite' | 'derniere_visite'>[]): Record<Statut, number> {
  const comptes: Record<Statut, number> = { actif: 0, occasionnel: 0, decroche: 0, jamais_vu: 0 };
  for (const membre of membres) comptes[classerEngagement(membre)] += 1;
  return comptes;
}

export async function chargerEngagement(): Promise<Engagement> {
  const [{ data, error }, suivis] = await Promise.all([
    supabase.rpc('engagement_bureau', { p_jours: PERIODE_JOURS }),
    chargerSuiviDesRappels(),
  ]);
  if (error) throw error;
  const engagement = data as Engagement;
  return { ...engagement, membres: engagement.membres.map((m) => ({ ...m, rappel_notifications: suivis.get(m.id) ?? null })) };
}

const jourIso = (date: Date) =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;

/** Les `nombre` dernières semaines (du lundi, comme le serveur), y compris celles sans aucun actif. */
export function completerSemaines(semaines: Engagement['semaines'], nombre: number, aujourdHui = new Date()) {
  const actifsParLundi = new Map(semaines.map((s) => [s.semaine, s.actifs]));
  const lundi = new Date(aujourdHui.getFullYear(), aujourdHui.getMonth(), aujourdHui.getDate() - ((aujourdHui.getDay() + 6) % 7));
  return Array.from({ length: nombre }, (_, rang) => {
    const debut = new Date(lundi.getFullYear(), lundi.getMonth(), lundi.getDate() - 7 * (nombre - 1 - rang));
    const semaine = jourIso(debut);
    return { semaine, actifs: actifsParLundi.get(semaine) ?? 0 };
  });
}
