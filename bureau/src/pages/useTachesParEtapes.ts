import { changementDesPersonnes, changementPourColonne, ordreApresDeplacement, rangerLesTaches, type Colonne, type Etape } from '../etapes';
import { loadBureau, supabase, toast, useAsync, type BureauMember, type Tache } from '../lib';
import { lignesDeLaNouvelleTache, type TacheAffichee } from '../taches-groupees';

export type NouvelleTacheDEtape = { libelle: string; responsables: string[]; echeance: string; colonne: Colonne };

async function chargerLesTachesParEtapes(actionId: number) {
  const [bureau, etapes, adherents] = await Promise.all([
    loadBureau(),
    supabase.from('etapes_action').select('id, action_id, nom, ordre, echeance').eq('action_id', actionId),
    supabase.rpc('adherents_a_qui_confier'),
  ]);
  if (etapes.error) throw etapes.error;
  // Les adhérents s'ajoutent à la liste (hors bureau) : on peut leur confier une tâche, ils la
  // verront alors avec toute l'action dans l'appli (supabase/actions_ouvertes_aux_adherents.sql).
  const dejaListes = new Set(bureau.members.map((m) => m.id));
  const enPlus: BureauMember[] = ((adherents.data ?? []) as { id: string; prenom: string | null; nom: string | null }[])
    .filter((a) => !dejaListes.has(a.id)).map((a) => ({ ...a, is_bureau: false }));
  return {
    action: bureau.actions.find((a) => a.id === actionId) ?? null,
    taches: bureau.taches.filter((t) => t.action_id === actionId),
    etapes: etapes.data as Etape[],
    members: [...bureau.members, ...enPlus],
  };
}

type Requete = PromiseLike<{ error: { message: string } | null }>;

/**
 * Les tâches d'une action par étapes, et chaque geste de la page (ajouter, glisser, cocher, confier,
 * renommer une étape…) : il s'enregistre aussitôt, puis la page se recharge.
 */
export function useTachesParEtapes(actionId: number, tenant: string) {
  const charge = useAsync(() => chargerLesTachesParEtapes(actionId), [actionId]);
  const donnees = charge.data;

  async function enregistrer(...requetes: Requete[]) {
    for (const requete of requetes) {
      const { error } = await requete;
      if (error) {
        toast(error.message, 'error');
        break;
      }
    }
    charge.reload();
  }
  const lesLignes = (tache: TacheAffichee) => tache.lignes.map((l) => l.id);
  const modifierLesLignes = (tache: TacheAffichee, changement: Partial<Tache>) =>
    enregistrer(supabase.from('taches').update(changement).in('id', lesLignes(tache)));

  return {
    ...donnees, estCharge: !!donnees, erreur: charge.error, recharger: charge.reload,
    rangees: donnees ? rangerLesTaches(donnees.taches, donnees.etapes) : [],

    /** Sans date choisie, la tâche prend celle de son étape : les rappels partent quand même. */
    ajouterTache: (etape: Etape, t: NouvelleTacheDEtape) => enregistrer(supabase.from('taches').insert(lignesDeLaNouvelleTache({
      action_id: actionId, tenant_id: tenant, libelle: t.libelle.trim(), echeance: t.echeance || etape.echeance,
      etape_id: etape.id, priorite: t.colonne === 'a_ranger' ? 'Moyenne' : t.colonne, a_ranger: t.colonne === 'a_ranger',
    }, t.responsables, crypto.randomUUID()))),
    deplacerTache: (tache: TacheAffichee, etapeId: number, colonne: Colonne) =>
      modifierLesLignes(tache, { etape_id: etapeId, ...changementPourColonne(colonne) }),
    modifierLesLignes,
    cocherUneLigne: (ligne: Tache) =>
      enregistrer(supabase.from('taches').update({ statut: ligne.statut === 'Terminé' ? 'À faire' : 'Terminé' }).eq('id', ligne.id)),
    confierA: (tache: TacheAffichee, responsables: string[]) => enregistrer(...requetesDuChangementDePersonnes(tache, responsables, tenant)),
    supprimerTache: (tache: TacheAffichee) => {
      const question = tache.lignes.length > 1 ? `Supprimer « ${tache.modele.libelle} » pour les ${tache.lignes.length} personnes ?` : `Supprimer « ${tache.modele.libelle} » ?`;
      if (confirm(question)) enregistrer(supabase.from('taches').delete().in('id', lesLignes(tache)));
    },

    modifierEtape: (etape: Etape, changement: Partial<Etape>) => enregistrer(supabase.from('etapes_action').update(changement).eq('id', etape.id)),
    ajouterEtape: (nom: string) => enregistrer(supabase.from('etapes_action').insert({
      tenant_id: tenant, action_id: actionId, nom, ordre: Math.max(-1, ...(donnees?.etapes ?? []).map((e) => e.ordre)) + 1,
    })),
    /** Monter (-1) ou descendre (+1) une étape d'un cran parmi les autres. */
    deplacerEtape: (etape: Etape, sens: -1 | 1) => enregistrer(...ordreApresDeplacement(donnees?.etapes ?? [], etape.id, sens)
      .map(({ id, ordre }) => supabase.from('etapes_action').update({ ordre }).eq('id', id))),
    /** Les tâches de l'étape ne sont pas supprimées : elles rejoignent l'étape qui colle à leur date. */
    supprimerEtape: (etape: Etape) => {
      if (confirm(`Supprimer l’étape « ${etape.nom} » ? Ses tâches sont gardées et rejoignent une autre étape.`)) {
        enregistrer(supabase.from('etapes_action').delete().eq('id', etape.id));
      }
    },
  };
}

export type TachesParEtapes = ReturnType<typeof useTachesParEtapes>;

/** Retirer, ajouter ou remplacer des personnes : une ligne de tâche par personne. */
function requetesDuChangementDePersonnes(tache: TacheAffichee, responsables: string[], tenant: string): Requete[] {
  const plan = changementDesPersonnes(tache.lignes, responsables, crypto.randomUUID());
  const { id: _id, responsable: _r, statut_change_par: _p, statut_change_le: _l, ...modele } = tache.modele;
  const requetes: Requete[] = [];
  if (plan.supprimer.length) requetes.push(supabase.from('taches').delete().in('id', plan.supprimer));
  const reaffectee = tache.lignes.find((l) => l.id === plan.reaffecter?.id);
  // Une autre personne reprend la tâche : elle repart « à faire » pour elle.
  if (plan.reaffecter && reaffectee?.responsable !== plan.reaffecter.responsable) {
    requetes.push(supabase.from('taches').update({ responsable: plan.reaffecter.responsable, statut: 'À faire' }).eq('id', plan.reaffecter.id));
  }
  requetes.push(supabase.from('taches').update({ groupe: plan.groupe }).in('id', plan.lignesGardees));
  if (plan.ajouter.length) {
    requetes.push(supabase.from('taches').insert(plan.ajouter.map((responsable) => ({ ...modele, tenant_id: tenant, responsable, groupe: plan.groupe, statut: 'À faire' }))));
  }
  return requetes;
}
