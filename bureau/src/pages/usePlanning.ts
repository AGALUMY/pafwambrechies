import { useCallback, useEffect, useState } from 'react';

import { changerLeBesoin, type Horaires } from '../creneaux';
import { polesARecopier, type PoleDuJour } from '../jours';
import { supabase, toast } from '../lib';
import type { Presence } from '../pointage';

// Le planning des présences d'une action, côté bureau (supabase/creneaux_poles_par_jour.sql) : ses
// jours, les pôles de chaque jour avec leurs propres horaires, et qui est inscrit où. Chaque geste
// s'enregistre aussitôt ; la base refuse elle-même un créneau complet. Les écrans d'un jour lisent
// ce planning à travers vueDuJour (vue-du-jour.ts).

export type Inscrit = {
  id: number; pole_id: number; jour: string; debut: string; membre: string | null; nom: string; a_compte: boolean; a_reprendre?: boolean;
  /** Le pointage du jour J (supabase/presences_benevoles.sql) ; absent tant que personne n'a pointé. */
  presence?: Presence | null;
};

export type ActionDuPlanning = { titre: string; emoji: string | null; date: string; dateFin: string | null };

/** Ce qu'on règle en créant ou en modifiant un pôle. */
export type ReglageDePole = { nom: string; horaires: Horaires; personnes: number };

type LigneAction = { titre: string; emoji: string | null; date_action: string; date_fin: string | null; ouvert_aux_membres: boolean };
type LignePole = { id: number; nom: string; personnes: number; ordre: number; besoins_par_creneau: Record<string, number>; jour: string; debut: string; fin: string; duree_minutes: number };
type Requete = PromiseLike<{ error: { message: string } | null }>;

const versPole = (l: LignePole): PoleDuJour => ({
  id: l.id, nom: l.nom, personnes: l.personnes, ordre: l.ordre, besoins_par_creneau: l.besoins_par_creneau, jour: l.jour,
  horaires: { debut: l.debut.slice(0, 5), fin: l.fin.slice(0, 5), dureeMinutes: l.duree_minutes },
});
const versLignePole = (r: ReglageDePole) => ({ nom: r.nom.trim(), personnes: r.personnes, debut: r.horaires.debut, fin: r.horaires.fin, duree_minutes: r.horaires.dureeMinutes });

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
  const [jours, setJours] = useState<string[]>([]);
  const [poles, setPoles] = useState<PoleDuJour[]>([]);
  const [inscrits, setInscrits] = useState<Inscrit[]>([]);
  const [estCharge, setEstCharge] = useState(false);

  const charger = useCallback(async () => {
    const [ligne, lesJours, lesPoles, lesInscrits] = await Promise.all([
      supabase.from('actions').select('titre, emoji, date_action, date_fin, ouvert_aux_membres').eq('id', actionId).single(),
      supabase.from('jours_action').select('jour').eq('action_id', actionId).order('jour'),
      supabase.from('poles').select('id, nom, personnes, ordre, besoins_par_creneau, jour, debut, fin, duree_minutes')
        .eq('action_id', actionId).not('debut', 'is', null).order('ordre').order('id'),
      supabase.rpc('inscrits_de_l_action', { p_action: actionId }),
    ]);
    const erreur = ligne.error ?? lesJours.error ?? lesPoles.error ?? lesInscrits.error;
    if (erreur) toast(erreur.message, 'error');
    if (ligne.data) {
      const donnees = ligne.data as LigneAction;
      setOuvert(donnees.ouvert_aux_membres);
      setAction({ titre: donnees.titre, emoji: donnees.emoji, date: donnees.date_action, dateFin: donnees.date_fin });
    }
    setJours(((lesJours.data as { jour: string }[] | null) ?? []).map((j) => j.jour));
    setPoles(((lesPoles.data as LignePole[] | null) ?? []).map(versPole));
    setInscrits((lesInscrits.data as Inscrit[] | null) ?? []);
    setEstCharge(true);
  }, [actionId]);

  useEffect(() => { charger(); }, [charger]);
  return { action, ouvert, jours, poles, inscrits, estCharge, charger };
}

export function usePlanning(actionId: number) {
  const etat = useChargementDuPlanning(actionId);
  const { poles, charger } = etat;
  /** Écrit, puis relit tout : les places affichées restent celles de la base. */
  const ecrireEtRecharger = async (...requetes: Requete[]) => {
    const estReussi = await ecrire(...requetes);
    await charger();
    return estReussi;
  };
  const surLesJours = () => supabase.from('jours_action');
  const surLesPoles = () => supabase.from('poles');
  const surLesInscriptions = () => supabase.from('inscriptions_creneaux');

  return {
    ...etat, recharger: charger, estSurPlusieursJours: etat.jours.length > 1,
    basculerOuverture: (valeur: boolean) => ecrireEtRecharger(supabase.from('actions').update({ ouvert_aux_membres: valeur }).eq('id', actionId)),

    // Les jours
    /** Un nouveau jour, vide ou avec les pôles d'un autre jour (« Reprendre la journée du samedi »). */
    ajouterJour: async (jour: string, reprendreDe: string | null) => {
      if (!(await ecrire(surLesJours().insert({ action_id: actionId, jour })))) return false;
      const copies = reprendreDe ? polesARecopier(poles, reprendreDe, jour).map((p) => ({ ...p, action_id: actionId })) : [];
      return copies.length ? ecrireEtRecharger(surLesPoles().insert(copies)) : (await charger(), true);
    },
    /** Retire un jour, ses pôles et leurs inscriptions (l'écran demande confirmation avant). */
    supprimerJour: async (jour: string) => {
      if (!(await ecrire(surLesPoles().delete().eq('action_id', actionId).eq('jour', jour)))) return false;
      return ecrireEtRecharger(surLesJours().delete().eq('action_id', actionId).eq('jour', jour));
    },

    // Les pôles d'un jour
    ajouterPole: (jour: string, reglage: ReglageDePole) => ecrireEtRecharger(surLesPoles().insert({
      action_id: actionId, jour, ordre: poles.filter((p) => p.jour === jour).length, ...versLignePole(reglage),
    })),
    modifierPole: (pole: PoleDuJour, reglage: ReglageDePole) => ecrireEtRecharger(surLesPoles().update(versLignePole(reglage)).eq('id', pole.id)),
    supprimerPole: (pole: PoleDuJour) => ecrireEtRecharger(surLesPoles().delete().eq('id', pole.id)),
    /** « Places sur ce créneau » : une exception pour une heure du pôle ; revenir au nombre du pôle l'efface. */
    changerBesoin: (pole: PoleDuJour, heure: string, besoin: number) =>
      ecrireEtRecharger(surLesPoles().update({ besoins_par_creneau: changerLeBesoin(pole, heure, besoin) }).eq('id', pole.id)),

    // Les inscriptions
    /** Le membre du bureau connecté, un adhérent choisi dans la liste, ou un nom écrit à la main. */
    inscrire: (pole: PoleDuJour, heure: string, qui: { membre: string } | { nom_libre: string }) =>
      ecrireEtRecharger(surLesInscriptions().insert({ pole_id: pole.id, jour: pole.jour, debut: heure, ...qui })),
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
