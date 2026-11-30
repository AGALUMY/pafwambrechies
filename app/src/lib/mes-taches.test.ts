import { describe, expect, it } from 'vitest';

import { phraseDeMesTaches, resumerMesTaches } from './mes-taches';

const moi = 'andy';
const aujourdhui = '2026-11-30';

describe('resumerMesTaches', () => {
  it('compte mes tâches non terminées et celles en retard', () => {
    const taches = [
      { responsable: moi, echeance: '2026-11-20', statut: 'À faire' as const },
      { responsable: moi, echeance: '2026-12-05', statut: 'En cours' as const },
      { responsable: moi, echeance: null, statut: 'À faire' as const },
      { responsable: moi, echeance: '2026-11-01', statut: 'Terminé' as const },
      { responsable: 'autre', echeance: '2026-11-01', statut: 'À faire' as const },
    ];
    expect(resumerMesTaches(taches, moi, aujourdhui)).toEqual({ aFaire: 3, enRetard: 1 });
  });
  it('une tâche due aujourd’hui n’est pas encore en retard', () => {
    expect(resumerMesTaches([{ responsable: moi, echeance: aujourdhui, statut: 'À faire' }], moi, aujourdhui)).toEqual({ aFaire: 1, enRetard: 0 });
  });
});

describe('phraseDeMesTaches', () => {
  it('dit ce qui attend, retard compris', () => {
    expect(phraseDeMesTaches({ aFaire: 2, enRetard: 1 })).toBe('2 tâches pour vous, dont 1 en retard');
    expect(phraseDeMesTaches({ aFaire: 1, enRetard: 0 })).toBe('1 tâche pour vous');
    expect(phraseDeMesTaches({ aFaire: 0, enRetard: 0 })).toBeNull();
  });
});
