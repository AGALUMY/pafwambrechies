// Les notifications de l'échange d'un créneau contre un autre (supabase/creneaux.sql, section 10),
// sans accès à la base ni au réseau : testées à part (echanges.test.ts), appliquées par index.ts.
//  * un échange est proposé : les adhérents inscrits sur le créneau visé sont prévenus, sans savoir
//    qui propose ;
//  * il est accepté : la personne qui proposait apprend son nouveau créneau.

import { jourEnClair, libelleDeTranche } from "./creneaux.ts";

export type EchangeANotifier = {
  id: number;
  tenant_id: string;
  propose_par: string;
  pole_vise: number;
  jour_vise: string; // « AAAA-MM-JJ »
  debut_vise: string; // « HH:MM:SS »
  statut: "en_attente" | "accepte" | "annule";
  offerte: { jour: string; debut: string; poles: { nom: string; duree_minutes: number | null; actions: { id: number; titre: string; date_fin: string | null; creneau_duree_minutes: number | null } } };
  vise: { nom: string; duree_minutes: number | null };
};

/** « Gaufres, 10 h – 12 h », précédé du jour quand l'action dure plusieurs jours. */
function creneau(e: EchangeANotifier, pole: string, jour: string, debut: string, duree: number | null): string {
  const action = e.offerte.poles.actions;
  const tranche = `${pole}, ${libelleDeTranche(debut, duree ?? action.creneau_duree_minutes ?? 60)}`;
  return action.date_fin ? `${jourEnClair(jour)}, ${tranche}` : tranche;
}
const creneauOffert = (e: EchangeANotifier) => creneau(e, e.offerte.poles.nom, e.offerte.jour, e.offerte.debut, e.offerte.poles.duree_minutes);
const creneauVise = (e: EchangeANotifier) => creneau(e, e.vise.nom, e.jour_vise, e.debut_vise, e.vise.duree_minutes);

/** « Quelqu'un propose d'échanger son créneau (Gaufres, 10 h – 12 h) contre le vôtre (Café, 14 h – 16 h) à « Marché de Noël ». » */
export function texteDeLaPropositionDEchange(e: EchangeANotifier): string {
  return `Quelqu’un propose d’échanger son créneau (${creneauOffert(e)}) `
    + `contre le vôtre (${creneauVise(e)}) à « ${e.offerte.poles.actions.titre} ».`;
}

/** Après l'échange, l'inscription offerte porte le créneau visé : c'est le nouveau créneau de la personne. */
export function texteDeLEchangeAccepte(e: EchangeANotifier): string {
  return `Échange accepté : vous êtes maintenant au créneau ${creneauVise(e)} à « ${e.offerte.poles.actions.titre} ».`;
}
