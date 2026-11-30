import { useCallback, useEffect, useState } from 'react';

import type { Horaires } from '../creneaux';
import { changerLesBesoinsDuJour, copierLePoleVers, type JourDuPlanning, type PoleBrut } from '../jours';
import { supabase, toast } from '../lib';
import type { Presence } from '../pointage';

// Le planning des présences d'une action, côté bureau (supabase/creneaux.sql et
// creneaux_plusieurs_jours.sql) : ses jours et leurs horaires, les pôles communs à tous les jours,
// et qui est inscrit où et quel jour. Chaque geste s'enregistre aussitôt ; la base refuse elle-même
// un créneau complet. Les écrans d'un jour lisent ce planning à travers vueDuJour (vue-du-jour.ts).

export type Inscrit = {
  id: number; pole_id: number; jour: string; debut: string; membre: string | null; nom: string; a_compte: boolean; a_reprendre?: boolean;
  /** Le pointage du jour J (supabase/presences_benevoles.sql) ; absent tant que personne n'a pointé. */
  presence?: Presence | null;
};

export type ActionDuPlanning = { titre: string; emoji: string | null; date: string; dateFin: string | null };

type LigneAction = { titre: string; emoji: string | null; date_action: string; date_fin: string | null; ouvert_aux_membres: boolean };
type LigneJour = { jour: string; debut: string; fin: string; duree_minutes: number };
type Requete = PromiseLike<{ error: { message: string } | null }>;

const versJour = (l: LigneJour): JourDuPlanning => ({ jour: l.jour, horaires: { debut: l.debut.slice(0, 5), fin: l.fin.slice(0, 5), dureeMinutes: l.duree_minutes } });
const versLigneJour = (h: Horaires) => ({ debut: h.debut, fin: h.fin, duree_minutes: h.dureeMinutes });

/** Lance plusieurs écritures ; en cas de refus, affiche le premier message de la base (« Ce créneau est complet. »). */
async function ecrire(...requetes: Requete[]): Promise<boolean> {
  const reponses = await Promise.all(requetes);
  const erreur = reponses.find((r) => r.error)?.error;
  if (erreur) toast(erreur.message, 'error');
  return !erreur;
}

/** Lit l'action, ses jours, ses pôles et ses inscrits. */
function useChargementDuPlanning(actionId: number) {
  const [action, setAction] = useState<ActionDuPlanning | null>(null);
  const [ouvert, setOuvert] = useState(false);
  const [jours, setJours] = useState<JourDuPlanning[]>([]);
  const [poles, setPoles] = useState<PoleBrut[]>([]);
  const [inscrits, setInscrits] = useState<Inscrit[]>([]);
  const [estCharge, setEstCharge] = useState(false);

  const charger = useCallback(async () => {
    const [ligne, lesJours, lesPoles, lesInscrits] = await Promise.all([
      supabase.from('actions').select('titre, emoji, date_action, date_fin, ouvert_aux_membres').eq('id', actionId).single(),
      supabase.from('jours_action').select('jour, debut, fin, duree_minutes').eq('action_id', actionId).order('jour'),
      supabase.from('poles').select('id, nom, personnes, besoins_par_creneau, ordre, jours_exclus').eq('action_id', actionId).order('ordre').order('id'),
      supabase.rpc('inscrits_de_l_action', { p_action: actionId }),
    ]);
    const erreur = ligne.error ?? lesJours.error ?? lesPoles.error ?? lesInscrits.error;
    if (erreur) toast(erreur.message, 'error');
    if (ligne.data) {
      const donnees = ligne.data as LigneAction;
      setOuvert(donnees.ouvert_aux_membres);
      setAction({ titre: donnees.titre, emoji: donnees.emoji, date: donnees.date_action, dateFin: donnees.date_fin });
    }
    setJours(((lesJours.data as LigneJour[] | null) ?? []).map(versJour));
    setPoles((lesPoles.data as PoleBrut[] | null) ?? []);
    setInscrits((lesInscrits.data as Inscrit[] | null) ?? []);
    setEstCharge(true);
  }, [actionId]);

  useEffect(() => { charger(); }, [charger]);
  return { action, ouvert, jours, poles, inscrits, estCharge, charger };
}

export function usePlanning(actionId: number) {
  const etat = useChargementDuPlanning(actionId);
  const { jours, poles, charger } = etat;
  /** Écrit, puis relit tout : les places affichées restent celles de la base. */
  const ecrireEtRecharger = async (...requetes: Requete[]) => {
    const estReussi = await ecrire(...requetes);
    await charger();
    return estReussi;
  };
  const surLesJours = () => supabase.from('jours_action');
  const surLesPoles = () => supabase.from('poles');
  const surLesInscriptions = () => supabase.from('inscriptions_creneaux');
  const estSurPlusieursJours = jours.length > 1;

  return {
    ...etat, recharger: charger, estSurPlusieursJours,
    basculerOuverture: (valeur: boolean) => ecrireEtRecharger(supabase.from('actions').update({ ouvert_aux_membres: valeur }).eq('id', actionId)),

    // Les jours
    ajouterJours: (dates: string[], horaires: Horaires) =>
      ecrireEtRecharger(surLesJours().insert(dates.map((jour) => ({ action_id: actionId, jour, ...versLigneJour(horaires) })))),
    enregistrerHorairesDuJour: (jour: string, horaires: Horaires) =>
      ecrireEtRecharger(surLesJours().update(versLigneJour(horaires)).eq('action_id', actionId).eq('jour', jour)),
    /** Retire un jour et ses inscriptions (l'écran demande confirmation avant). */
    supprimerJour: async (jour: string) => {
      const ids = poles.map((p) => p.id);
      if (ids.length && !(await ecrire(surLesInscriptions().delete().in('pole_id', ids).eq('jour', jour)))) return false;
      return ecrireEtRecharger(surLesJours().delete().eq('action_id', actionId).eq('jour', jour));
    },
    /** « Copier ce jour vers… » : mêmes horaires, mêmes nombres de personnes, mêmes pôles absents. */
    copierLeJour: (source: JourDuPlanning, cibles: string[]) => ecrireEtRecharger(
      ...cibles.map((cible) => surLesJours().update(versLigneJour(source.horaires)).eq('action_id', actionId).eq('jour', cible)),
      ...poles.map((pole) => {
        const copie = cibles.reduce((p, cible) => ({ ...p, ...copierLePoleVers(p, source.jour, cible) }), pole);
        return surLesPoles().update({ besoins_par_creneau: copie.besoins_par_creneau, jours_exclus: copie.jours_exclus }).eq('id', pole.id);
      }),
    ),

    // Les pôles, communs à tous les jours
    ajouterPole: (nom: string, personnes: number) =>
      ecrireEtRecharger(surLesPoles().insert({ action_id: actionId, nom: nom.trim(), personnes, ordre: poles.length })),
    modifierPole: (pole: PoleBrut, changement: Partial<Pick<PoleBrut, 'nom' | 'personnes'>>) =>
      ecrireEtRecharger(surLesPoles().update(changement).eq('id', pole.id)),
    supprimerPole: (pole: PoleBrut) => ecrireEtRecharger(surLesPoles().delete().eq('id', pole.id)),
    /** « Pas ce jour-là » : le pôle disparaît du planning de ce jour, ou y revient. */
    basculerPoleCeJour: (pole: PoleBrut, jour: string, estPresent: boolean) => ecrireEtRecharger(surLesPoles().update({
      jours_exclus: estPresent ? pole.jours_exclus.filter((j) => j !== jour) : [...pole.jours_exclus, jour],
    }).eq('id', pole.id)),
    /** « De 10 h à 14 h : 3 personnes », un jour donné, sur un ou plusieurs pôles. */
    changerLesBesoins: (lesPoles: PoleBrut[], jour: string, heures: string[], besoin: number) => ecrireEtRecharger(
      ...lesPoles.map((pole) => surLesPoles().update({ besoins_par_creneau: changerLesBesoinsDuJour(pole, jour, heures, besoin, estSurPlusieursJours) }).eq('id', pole.id))),

    // Les inscriptions
    /** Le membre du bureau connecté, un adhérent choisi dans la liste, ou un nom écrit à la main. */
    inscrire: (poleId: number, jour: string, heure: string, qui: { membre: string } | { nom_libre: string }) =>
      ecrireEtRecharger(surLesInscriptions().insert({ pole_id: poleId, jour, debut: heure, ...qui })),
    retirerInscrit: (inscrit: Inscrit) => ecrireEtRecharger(surLesInscriptions().delete().eq('id', inscrit.id)),
    /** Comme « Je ne peux plus venir » dans l'app : la place se libère et le référent est prévenu. */
    jeMeRetire: (inscrit: Inscrit) => ecrireEtRecharger(surLesInscriptions()
      .update({ annulee_le: new Date().toISOString(), annulation_notifiee: false }).eq('id', inscrit.id)),
    /** Le pointage du jour J : « venu », « absent », ou rien (annulé). */
    pointer: (inscrit: Inscrit, presence: Presence | null) => ecrireEtRecharger(surLesInscriptions()
      .update({ presence, pointe_le: presence ? new Date().toISOString() : null }).eq('id', inscrit.id)),
  };
}

export type PlanningComplet = ReturnType<typeof usePlanning>;
