import { useEffect, useRef, useState } from 'react';

import { decalerLaDate, ecartEnJours, joursAAligner } from '../jours';
import { lignesDeLaNouvelleTache } from '../taches-groupees';
import { supabase, today, toast, type Action, type Tache } from '../lib';
import {
  decalerLesTaches, type BrouillonAction, type Priorite, type TacheBrouillon,
} from '../modeles-actions';

// L'état de la fiche d'une action du Pilotage.
//   * Une nouvelle action se prépare en entier (champs et tâches) avant d'exister : « Créer
//     l'action » enregistre tout d'un coup, et fermer avant demande confirmation.
//   * Une action existante s'enregistre toute seule peu après chaque modification : plus de
//     bouton « Enregistrer » à oublier.

const DELAI_ENREGISTREMENT_MS = 700;

/** date_fin vide : l'action tient en un jour. */
/** evenement_id : l'événement de l'agenda relié à l'action (supabase/action_evenement.sql), ou null. */
export type ChampsAction = { emoji: string; titre: string; date_action: string; date_fin: string; referent: string; statut: Action['statut']; budget: string; evenement_id: number | null };
/** responsables : une ou plusieurs personnes (une tâche que chacun doit faire), ou aucune. */
export type NouvelleTache = { libelle: string; responsables: string[]; echeance: string; priorite: Priorite };

const valeursAEnregistrer = (f: ChampsAction) => ({
  emoji: f.emoji.trim() || null, titre: f.titre.trim(), date_action: f.date_action,
  date_fin: f.date_fin && f.date_fin > f.date_action ? f.date_fin : null,
  referent: f.referent || null, statut: f.statut, budget: f.budget ? Number(f.budget) : null, evenement_id: f.evenement_id,
});

/** Le message de la base quand l'événement choisi est déjà relié à une autre action, dit en clair. */
const messageDErreur = (erreur: { code?: string; message: string }) =>
  erreur.code === '23505' && erreur.message.includes('evenement') ? 'Cet événement est déjà relié à une autre action.' : erreur.message;

/**
 * Une action qui a déjà un planning suit son dernier jour : les jours manquants s'ajoutent en
 * reprenant les pôles du dernier jour, ceux d'après se retirent. Un jour qui a des inscrits ne se
 * retire pas d'ici : le bureau le retire depuis le planning, en connaissance de cause.
 * Rend le dernier jour réellement gardé quand il diffère de celui demandé.
 */
async function alignerLePlanningSurLaPeriode(actionId: number, fin: string): Promise<string | null> {
  const [{ data: jours }, { data: inscrits }] = await Promise.all([
    supabase.from('jours_action').select('jour').eq('action_id', actionId).order('jour'),
    supabase.rpc('inscrits_de_l_action', { p_action: actionId }),
  ]);
  const dates = ((jours as { jour: string }[] | null) ?? []).map((j) => j.jour);
  if (!dates.length) return null;
  const { aAjouter, aRetirer } = joursAAligner(dates, fin);
  if (aAjouter.length) await ajouterDesJoursEnReprenant(actionId, dates.at(-1)!, aAjouter);
  const occupes = new Set(((inscrits as { jour: string }[] | null) ?? []).map((i) => i.jour));
  const retirables = aRetirer.filter((j) => !occupes.has(j));
  if (retirables.length) {
    await supabase.from('poles').delete().eq('action_id', actionId).in('jour', retirables);
    await supabase.from('jours_action').delete().eq('action_id', actionId).in('jour', retirables);
  }
  if (retirables.length === aRetirer.length) return null;
  toast('Des bénévoles sont inscrits après cette date : retirez ces jours depuis le planning.', 'error');
  return aRetirer.filter((j) => occupes.has(j)).sort().at(-1)!;
}

/** Les nouveaux jours, avec les pôles du jour modèle recopiés (« Reprendre la journée »). */
async function ajouterDesJoursEnReprenant(actionId: number, modele: string, jours: string[]) {
  const { data } = await supabase.from('poles').select('nom, personnes, ordre, besoins_par_creneau, debut, fin, duree_minutes')
    .eq('action_id', actionId).eq('jour', modele).not('debut', 'is', null);
  await supabase.from('jours_action').insert(jours.map((jour) => ({ action_id: actionId, jour })));
  const poles = (data as Record<string, unknown>[] | null) ?? [];
  if (poles.length) await supabase.from('poles').insert(jours.flatMap((jour) => poles.map((p) => ({ ...p, action_id: actionId, jour }))));
}

/** Enregistre l'action, puis ses tâches prévues (confiées au référent). Rend son identifiant, ou null. */
async function creerActionAvecTaches(champs: ChampsAction, tachesPrevues: TacheBrouillon[], tenant: string): Promise<number | null> {
  const creation = await supabase.from('actions').insert({ ...valeursAEnregistrer(champs), tenant_id: tenant }).select('id').single();
  if (creation.error) {
    toast(creation.error.message, 'error');
    return null;
  }
  const id = (creation.data as { id: number }).id;
  const taches = tachesPrevues.filter((t) => t.libelle.trim()).map((t) => ({
    action_id: id, tenant_id: tenant, libelle: t.libelle.trim(), responsable: champs.referent || null,
    echeance: t.echeance || null, priorite: t.priorite,
  }));
  const ajout = taches.length ? await supabase.from('taches').insert(taches) : { error: null };
  if (ajout.error) toast(`Action créée, mais les tâches n’ont pas pu être ajoutées : ${ajout.error.message}`, 'error');
  else toast(taches.length ? `Action créée avec ${taches.length} tâche${taches.length > 1 ? 's' : ''}` : 'Action créée');
  return id;
}

/** Ajouter, modifier, supprimer une tâche d'une action déjà créée : chaque geste s'enregistre aussitôt. */
function useTachesDeLAction(id: number | null, tenant: string, onChanged: () => void) {
  async function surLesTaches(requete: PromiseLike<{ error: { message: string } | null }>) {
    const { error } = await requete;
    if (error) return toast(error.message, 'error');
    onChanged();
  }
  return {
    ajouterTache: (t: NouvelleTache) => surLesTaches(supabase.from('taches').insert(lignesDeLaNouvelleTache(
      { action_id: id, tenant_id: tenant, libelle: t.libelle.trim(), echeance: t.echeance || null, priorite: t.priorite },
      t.responsables, crypto.randomUUID()))),
    modifierTache: (t: Tache, changement: Partial<Tache>) => surLesTaches(supabase.from('taches').update(changement).eq('id', t.id)),
    /** Une tâche à plusieurs : l'échéance ou la priorité changent pour tout le monde. */
    modifierLesTaches: (lignes: Tache[], changement: Partial<Tache>) => surLesTaches(supabase.from('taches').update(changement).in('id', lignes.map((t) => t.id))),
    supprimerTache: (t: Tache) => surLesTaches(supabase.from('taches').delete().eq('id', t.id)),
    supprimerLesTaches: (lignes: Tache[]) => {
      if (confirm(`Supprimer « ${lignes[0].libelle} » pour les ${lignes.length} personnes ?`)) surLesTaches(supabase.from('taches').delete().in('id', lignes.map((t) => t.id)));
    },
  };
}

type Options = {
  action: Action | null; depart: BrouillonAction | null; moi: string; tenant: string;
  onChanged: () => void; onClose: () => void;
  /** L'action vient d'être créée : la page affiche désormais ses vraies tâches. */
  onCreee: (id: number) => void;
};

export function useFicheAction({ action, depart, moi, tenant, onChanged, onClose, onCreee }: Options) {
  const [id, setId] = useState<number | null>(action?.id ?? null);
  const [champs, setChamps] = useState<ChampsAction>({
    emoji: action?.emoji ?? depart?.emoji ?? '', titre: action?.titre ?? depart?.titre ?? '',
    date_action: action?.date_action ?? depart?.date_action ?? today(), date_fin: action?.date_fin ?? '',
    evenement_id: action?.evenement_id ?? depart?.evenementId ?? null,
    referent: action?.referent ?? moi, statut: action?.statut ?? 'À faire', budget: action?.budget?.toString() ?? '',
  });
  const [tachesPrevues, setTachesPrevues] = useState<TacheBrouillon[]>(depart?.taches ?? []);
  const [enCours, setEnCours] = useState(false);
  const [etat, setEtat] = useState<'a_enregistrer' | 'enregistre' | null>(null);
  // La dernière version des champs, pour l'enregistrement différé et celui de la fermeture.
  const derniersChamps = useRef(champs);
  derniersChamps.current = champs;

  async function enregistrer() {
    if (!id || !derniersChamps.current.titre.trim()) return;
    const valeurs = valeursAEnregistrer(derniersChamps.current);
    const { error } = await supabase.from('actions').update(valeurs).eq('id', id);
    if (error) {
      if (error.code === '23505') setChamps((avant) => ({ ...avant, evenement_id: action?.evenement_id ?? null }));
      return toast(messageDErreur(error), 'error');
    }
    const finGardee = await alignerLePlanningSurLaPeriode(id, valeurs.date_fin ?? valeurs.date_action);
    if (finGardee) setChamps((avant) => ({ ...avant, date_fin: finGardee }));
    setEtat('enregistre');
    onChanged();
  }

  // Enregistrement automatique : un court délai après la dernière frappe.
  useEffect(() => {
    if (etat !== 'a_enregistrer' || !id) return;
    const minuteur = setTimeout(enregistrer, DELAI_ENREGISTREMENT_MS);
    return () => clearTimeout(minuteur);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [champs, etat, id]);

  function modifier<C extends keyof ChampsAction>(champ: C, valeur: ChampsAction[C]) {
    // La date d'une action pas encore créée emmène ses tâches avec elle.
    if (champ === 'date_action' && !id) setTachesPrevues((t) => decalerLesTaches(t, champs.date_action, valeur as string, today()));
    setChamps((avant) => {
      // Changer le premier jour garde la durée : le dernier jour glisse d'autant (comme le planning, côté base).
      const glissement = champ === 'date_action' && avant.date_fin && valeur
        ? { date_fin: decalerLaDate(avant.date_fin, ecartEnJours(avant.date_action, valeur as string)) } : {};
      return { ...avant, [champ]: valeur, ...glissement };
    });
    if (id) setEtat('a_enregistrer');
  }


  async function creer() {
    setEnCours(true);
    const nouvelId = await creerActionAvecTaches(champs, tachesPrevues, tenant);
    setEnCours(false);
    if (nouvelId === null) return;
    setId(nouvelId);
    setTachesPrevues([]);
    onChanged();
    onCreee(nouvelId);
  }

  async function supprimer() {
    if (!id || !confirm(`Supprimer « ${champs.titre} » et toutes ses tâches ?`)) return;
    const { error } = await supabase.from('actions').delete().eq('id', id);
    if (error) return toast(error.message, 'error');
    toast('Action supprimée');
    onChanged();
    onClose();
  }

  const taches = useTachesDeLAction(id, tenant, onChanged);

  async function fermer() {
    const brouillonEntame = !id && (champs.titre.trim() !== '' || tachesPrevues.length > 0);
    if (brouillonEntame && !confirm('Fermer sans créer cette action ? Ce que vous avez préparé sera perdu.')) return;
    // Une modification encore en attente part tout de suite, avant de fermer.
    if (etat === 'a_enregistrer') await enregistrer();
    onClose();
  }

  return {
    id, champs, modifier, tachesPrevues, creer, supprimer,
    ...taches, fermer, enCours, etat,
  };
}

export type FicheActionEtat = ReturnType<typeof useFicheAction>;
