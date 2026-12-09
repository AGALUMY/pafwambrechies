import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import type { EtapeDEquipe, TacheDEquipe } from '@/lib/etapes-d-equipe';
import { supabase } from '@/lib/supabase';

// Les actions qu'un adhérent voit parce qu'on lui a confié une tâche dedans. Tout passe par des
// fonctions serveur (supabase/actions_ouvertes_aux_adherents.sql) : pas de budget, pas d'e-mails,
// et l'on ne coche que ses propres tâches.

export type MonActionDEquipe = {
  id: number; titre: string; emoji: string | null; date_action: string | null; date_fin: string | null;
  statut: string; a_faire: number; en_retard: number;
};

export type ActionDEquipe = {
  action: { id: number; titre: string; emoji: string | null; date_action: string | null; date_fin: string | null; statut: string; referent: string | null };
  etapes: EtapeDEquipe[];
  taches: TacheDEquipe[];
};

const CLE_MES_ACTIONS = ['actions-d-equipe'] as const;

export function useMesActionsDEquipe() {
  return useQuery({
    queryKey: CLE_MES_ACTIONS,
    queryFn: async (): Promise<MonActionDEquipe[]> => {
      const { data, error } = await supabase.rpc('mes_actions_d_equipe');
      if (error) throw error;
      return (data ?? []) as MonActionDEquipe[];
    },
  });
}

/** Une action vue par son équipe ; null si l'on n'y a (plus) aucune tâche. */
export function useActionDEquipe(actionId: number) {
  return useQuery({
    queryKey: [...CLE_MES_ACTIONS, actionId],
    queryFn: async (): Promise<ActionDEquipe | null> => {
      const { data, error } = await supabase.rpc('action_de_l_equipe', { p_action: actionId });
      if (error) throw error;
      return (data ?? null) as ActionDEquipe | null;
    },
  });
}

/** Cocher ou décocher MA tâche, puis relire la liste et l'action (compteurs et pastille à jour). */
export function useCocherMaTache() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, faite }: { id: number; faite: boolean }) => {
      const { error } = await supabase.rpc('cocher_ma_tache', { p_tache: id, p_faite: faite });
      if (error) throw error;
    },
    onSettled: () => client.invalidateQueries({ queryKey: CLE_MES_ACTIONS }),
  });
}
