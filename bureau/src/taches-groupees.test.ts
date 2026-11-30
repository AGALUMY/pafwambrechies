import { describe, expect, it } from 'vitest';

import { lignesDeLaNouvelleTache, phraseDuChangement, regrouperLesTaches, type TacheGroupee } from './taches-groupees';

const tache = (id: number, groupe: string | null, statut: TacheGroupee['statut'] = 'À faire'): TacheGroupee =>
  ({ id, action_id: 1, libelle: 'Mettre dans son agenda', responsable: `m${id}`, echeance: null, statut, priorite: 'Moyenne', groupe });

describe('regrouperLesTaches', () => {
  it('montre les lignes d’un même groupe comme une seule tâche, avec ce qui est fait', () => {
    const affichees = regrouperLesTaches([tache(1, 'a', 'Terminé'), tache(2, null), tache(3, 'a')]);
    expect(affichees.map((t) => [t.lignes.length, t.faites, t.estTerminee])).toEqual([[2, 1, false], [1, 0, false]]);
  });
  it('considère la tâche terminée quand chacun a fini', () => {
    expect(regrouperLesTaches([tache(1, 'a', 'Terminé'), tache(2, 'a', 'Terminé')])[0].estTerminee).toBe(true);
  });
});

describe('lignesDeLaNouvelleTache', () => {
  it('crée une ligne par personne, reliées par le même groupe', () => {
    expect(lignesDeLaNouvelleTache({ libelle: 'X' }, ['a', 'b'], 'g')).toEqual([
      { libelle: 'X', responsable: 'a', groupe: 'g' }, { libelle: 'X', responsable: 'b', groupe: 'g' },
    ]);
  });
  it('garde une seule ligne sans groupe pour une personne ou personne', () => {
    expect(lignesDeLaNouvelleTache({ libelle: 'X' }, ['a'], 'g')).toEqual([{ libelle: 'X', responsable: 'a', groupe: null }]);
    expect(lignesDeLaNouvelleTache({ libelle: 'X' }, [], 'g')).toEqual([{ libelle: 'X', responsable: null, groupe: null }]);
  });
});

describe('phraseDuChangement', () => {
  it('dit qui a coché ou décoché, et quand', () => {
    expect(phraseDuChangement('Terminé', 'Adélaïde', '2026-11-30T16:56:00Z')).toBe('Cochée par Adélaïde le 30 nov. à 17 h 56');
    expect(phraseDuChangement('À faire', null, '2026-11-30T17:05:00Z')).toBe('Décochée par quelqu’un le 30 nov. à 18 h 05');
    expect(phraseDuChangement('Terminé', 'Andy', null)).toBeNull();
  });
});
