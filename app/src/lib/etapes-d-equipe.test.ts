import { describe, expect, it } from 'vitest';

import { etapeDeLaTache, phraseDeMesTachesDansLAction, rangerParEtapes, type EtapeDEquipe, type TacheDEquipe } from './etapes-d-equipe';

const etapes: EtapeDEquipe[] = [
  { id: 2, nom: 'Organisation', ordre: 1, echeance: '2026-12-04' },
  { id: 1, nom: 'Préparation', ordre: 0, echeance: '2026-11-20' },
  { id: 3, nom: 'Réseaux sociaux', ordre: 2, echeance: null },
];
const tache = (id: number, autres: Partial<TacheDEquipe> = {}): TacheDEquipe => ({
  id, libelle: `T${id}`, responsable: 'moi', personne: 'Moi', echeance: null, statut: 'À faire', priorite: 'Moyenne', etape_id: null, ...autres,
});

describe('etapeDeLaTache', () => {
  it('garde l’étape choisie, sinon range par date', () => {
    expect(etapeDeLaTache(tache(1, { etape_id: 3 }), etapes)).toBe(3);
    expect(etapeDeLaTache(tache(1, { echeance: '2026-11-25' }), etapes)).toBe(2);
    expect(etapeDeLaTache(tache(1, { echeance: '2027-01-01' }), etapes)).toBe(2);
    expect(etapeDeLaTache(tache(1), etapes)).toBe(1);
  });
});

describe('rangerParEtapes', () => {
  it('suit l’ordre des étapes, met les faites en bas et cache les étapes vides', () => {
    const rangees = rangerParEtapes(etapes, [
      tache(1, { etape_id: 1, statut: 'Terminé' }), tache(2, { etape_id: 1, echeance: '2026-11-18' }), tache(3, { etape_id: 2 }),
    ]);
    expect(rangees.map((r) => r.etape.nom)).toEqual(['Préparation', 'Organisation']);
    expect(rangees[0].taches.map((t) => t.id)).toEqual([2, 1]);
    expect(rangees[0].faites).toBe(1);
  });
});

describe('phraseDeMesTachesDansLAction', () => {
  it('compte seulement mes tâches à faire', () => {
    const taches = [tache(1, { echeance: '2026-12-01' }), tache(2), tache(3, { responsable: 'autre' }), tache(4, { statut: 'Terminé' })];
    expect(phraseDeMesTachesDansLAction(taches, 'moi', '2026-12-09')).toBe('Vous avez 2 tâches à faire, dont 1 en retard.');
    expect(phraseDeMesTachesDansLAction([tache(4, { statut: 'Terminé' })], 'moi', '2026-12-09')).toBe('Vos tâches sont toutes faites. Merci !');
  });
});
