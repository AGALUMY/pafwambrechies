// L'action vue par son équipe (adhérents qui y ont une tâche) : les étapes dans l'ordre, chacune
// avec ses tâches. Même rangement que la console du bureau (bureau/src/etapes.ts) : une tâche sans
// étape rejoint la première étape dont la date n'est pas passée à son échéance, sinon la dernière
// étape datée ; sans échéance, la première étape.

export type EtapeDEquipe = { id: number; nom: string; ordre: number; echeance: string | null };
export type TacheDEquipe = {
  id: number; libelle: string; responsable: string | null; personne: string; echeance: string | null;
  statut: string; priorite: string; etape_id: number | null;
};
export type EtapeAvecTaches = { etape: EtapeDEquipe; taches: TacheDEquipe[]; faites: number };

const FAITE = 'Terminé';

const dansLOrdre = (etapes: EtapeDEquipe[]) => [...etapes].sort((a, b) => a.ordre - b.ordre || a.id - b.id);

export function etapeDeLaTache(tache: TacheDEquipe, etapes: EtapeDEquipe[]): number | null {
  if (tache.etape_id && etapes.some((e) => e.id === tache.etape_id)) return tache.etape_id;
  const triees = dansLOrdre(etapes);
  const datees = triees.filter((e) => e.echeance);
  if (!tache.echeance || !datees.length) return triees[0]?.id ?? null;
  return (datees.find((e) => tache.echeance! <= e.echeance!) ?? datees.at(-1)!).id;
}

/** Les étapes dans l'ordre ; dans chacune, les tâches à faire d'abord (par date), puis les faites. Les étapes vides disparaissent. */
export function rangerParEtapes(etapes: EtapeDEquipe[], taches: TacheDEquipe[]): EtapeAvecTaches[] {
  const triees = dansLOrdre(etapes);
  const ordre = (t: TacheDEquipe) => `${t.statut === FAITE ? 1 : 0}${t.echeance ?? '9999'}`;
  return triees
    .map((etape) => {
      const siennes = taches.filter((t) => etapeDeLaTache(t, triees) === etape.id).sort((a, b) => ordre(a).localeCompare(ordre(b)) || a.id - b.id);
      return { etape, taches: siennes, faites: siennes.filter((t) => t.statut === FAITE).length };
    })
    .filter((rangee) => rangee.taches.length);
}

/** « Vous avez 2 tâches à faire, dont 1 en retard. » ; « Vos tâches sont toutes faites. Merci ! » */
export function phraseDeMesTachesDansLAction(taches: TacheDEquipe[], moi: string, aujourdhui: string): string {
  const miennes = taches.filter((t) => t.responsable === moi && t.statut !== FAITE);
  if (!miennes.length) return 'Vos tâches sont toutes faites. Merci !';
  const retard = miennes.filter((t) => t.echeance && t.echeance < aujourdhui).length;
  const debut = `Vous avez ${miennes.length} tâche${miennes.length > 1 ? 's' : ''} à faire`;
  return retard ? `${debut}, dont ${retard} en retard.` : `${debut}.`;
}
