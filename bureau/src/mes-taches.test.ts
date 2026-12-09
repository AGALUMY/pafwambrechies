import { describe, expect, it } from 'vitest';

import type { Tache } from './lib';
import { groupeDeLaTache, phraseDeMesTaches, rangerMesTaches } from './mes-taches';

const AUJOURDHUI = '2026-12-09';
const tache = (id: number, echeance: string | null, autres: Partial<Tache> = {}): Tache => ({
  id, action_id: 1, libelle: `T${id}`, responsable: 'moi', echeance, statut: 'À faire', priorite: 'Moyenne', ...autres,
});

describe('groupeDeLaTache', () => {
  it('range par date', () => {
    expect(groupeDeLaTache(tache(1, '2026-12-08'), AUJOURDHUI)).toBe('en_retard');
    expect(groupeDeLaTache(tache(1, AUJOURDHUI), AUJOURDHUI)).toBe('cette_semaine');
    expect(groupeDeLaTache(tache(1, '2026-12-15'), AUJOURDHUI)).toBe('cette_semaine');
    expect(groupeDeLaTache(tache(1, '2026-12-16'), AUJOURDHUI)).toBe('plus_tard');
    expect(groupeDeLaTache(tache(1, null), AUJOURDHUI)).toBe('plus_tard');
  });
});

describe('rangerMesTaches', () => {
  it('garde seulement mes tâches à faire, triées par date, sans date en dernier', () => {
    const groupes = rangerMesTaches([
      tache(1, null), tache(2, '2027-01-10'), tache(3, '2026-12-01'),
      tache(4, '2026-12-10', { responsable: 'autre' }), tache(5, '2026-12-10', { statut: 'Terminé' }), tache(6, '2026-12-11'),
    ], 'moi', AUJOURDHUI);
    expect(groupes.en_retard.map((t) => t.id)).toEqual([3]);
    expect(groupes.cette_semaine.map((t) => t.id)).toEqual([6]);
    expect(groupes.plus_tard.map((t) => t.id)).toEqual([2, 1]);
  });
});

describe('phraseDeMesTaches', () => {
  const vide = { en_retard: [], cette_semaine: [], plus_tard: [] };
  it('dit ce qui presse', () => {
    expect(phraseDeMesTaches({ ...vide, en_retard: [tache(1, null), tache(2, null)], cette_semaine: [tache(3, null)] })).toBe('2 tâches en retard, 1 cette semaine.');
    expect(phraseDeMesTaches({ ...vide, plus_tard: [tache(1, null)] })).toBe('Rien d’urgent. 1 tâche pour plus tard.');
    expect(phraseDeMesTaches(vide)).toBe('Rien à faire pour vous. Profitez-en !');
  });
});
