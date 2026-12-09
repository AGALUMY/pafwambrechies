import { useState } from 'react';

import type { Etape } from '../etapes';
import { loadBureau, supabase, toast, today, useAsync } from '../lib';
import { rangerMesTaches } from '../mes-taches';

/** Le temps de voir la case se cocher et la ligne s'effacer, avant de relire la liste. */
const DUREE_DE_SORTIE_MS = 650;

async function chargerMesTaches() {
  const [bureau, etapes] = await Promise.all([
    loadBureau(),
    supabase.from('etapes_action').select('id, action_id, nom, ordre, echeance'),
  ]);
  if (etapes.error) throw etapes.error;
  return { ...bureau, etapes: (etapes.data ?? []) as Etape[] };
}

/** Mes tâches de toutes les actions, rangées par urgence, et le geste « cocher » (avec sa sortie animée). */
export function useMesTaches(moi: string) {
  const charge = useAsync(chargerMesTaches, []);
  const [cochees, setCochees] = useState<Set<number>>(new Set());
  const donnees = charge.data;

  async function terminer(tacheId: number) {
    setCochees((avant) => new Set(avant).add(tacheId));
    const { error } = await supabase.from('taches').update({ statut: 'Terminé' }).eq('id', tacheId);
    const retirer = () => setCochees((avant) => { const suite = new Set(avant); suite.delete(tacheId); return suite; });
    if (error) {
      retirer();
      return toast(error.message, 'error');
    }
    toast('Tâche terminée ✓');
    setTimeout(() => { charge.reload(); retirer(); }, DUREE_DE_SORTIE_MS);
  }

  return {
    estCharge: !!donnees, erreur: charge.error, cochees, terminer,
    groupes: donnees ? rangerMesTaches(donnees.taches, moi, today()) : null,
    actionDe: (actionId: number) => donnees?.actions.find((a) => a.id === actionId),
    etapeDe: (etapeId: number | null | undefined) => donnees?.etapes.find((e) => e.id === etapeId),
  };
}

export type MesTachesEtat = ReturnType<typeof useMesTaches>;
