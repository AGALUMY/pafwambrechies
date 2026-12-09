import { describe, expect, it } from 'vitest';

import { changementDesPersonnes, changementPourColonne, etapeDeLaTache, ordreApresDeplacement, rangerLesTaches, type Etape } from './etapes';
import type { Tache } from './lib';

const etape = (id: number, ordre: number, echeance: string | null): Etape => ({ id, action_id: 1, nom: `É${id}`, ordre, echeance });
const ETAPES = [etape(10, 0, '2026-11-05'), etape(11, 1, '2026-11-19'), etape(12, 2, '2026-11-26'), etape(13, 3, null)];
const tache = (id: number, autres: Partial<Tache> = {}): Tache => ({
  id, action_id: 1, libelle: `T${id}`, responsable: 'a', echeance: null, statut: 'À faire', priorite: 'Moyenne', ...autres,
});

describe('etapeDeLaTache', () => {
  it('garde l’étape enregistrée', () => expect(etapeDeLaTache(tache(1, { etape_id: 12 }), ETAPES)).toBe(12));
  it('sans étape et sans échéance : la première', () => expect(etapeDeLaTache(tache(1), ETAPES)).toBe(10));
  it('sans étape : la première étape dont la date n’est pas passée', () => {
    expect(etapeDeLaTache(tache(1, { echeance: '2026-11-10' }), ETAPES)).toBe(11);
    expect(etapeDeLaTache(tache(1, { echeance: '2026-11-05' }), ETAPES)).toBe(10);
  });
  it('après toutes les dates : la dernière étape datée', () => expect(etapeDeLaTache(tache(1, { echeance: '2027-01-01' }), ETAPES)).toBe(12));
  it('une étape supprimée compte comme aucune', () => expect(etapeDeLaTache(tache(1, { etape_id: 99 }), ETAPES)).toBe(10));
});

describe('rangerLesTaches', () => {
  it('range par étape et par colonne, et compte les faites', () => {
    const rangees = rangerLesTaches([
      tache(1, { etape_id: 11, priorite: 'Haute' }),
      tache(2, { etape_id: 11, a_ranger: true }),
      tache(3, { etape_id: 11, priorite: 'Basse', statut: 'Terminé' }),
    ], ETAPES);
    expect(rangees.map((r) => r.etape.id)).toEqual([10, 11, 12, 13]);
    const deux = rangees[1];
    expect(deux.colonnes.Haute.map((t) => t.modele.id)).toEqual([1]);
    expect(deux.colonnes.a_ranger.map((t) => t.modele.id)).toEqual([2]);
    expect([deux.faites, deux.total]).toEqual([1, 3]);
  });
  it('une tâche à plusieurs compte une fois', () => {
    const rangees = rangerLesTaches([tache(1, { groupe: 'g', etape_id: 10 }), tache(2, { groupe: 'g', etape_id: 10, responsable: 'b' })], ETAPES);
    expect(rangees[0].total).toBe(1);
    expect(rangees[0].colonnes.Moyenne[0].lignes).toHaveLength(2);
  });
});

describe('changementPourColonne', () => {
  it('à ranger ou une priorité', () => {
    expect(changementPourColonne('a_ranger')).toEqual({ a_ranger: true });
    expect(changementPourColonne('Haute')).toEqual({ a_ranger: false, priorite: 'Haute' });
  });
});

describe('changementDesPersonnes', () => {
  it('ajoute une personne : la tâche devient à plusieurs', () => {
    expect(changementDesPersonnes([tache(1)], ['a', 'b'], 'neuf')).toEqual({ supprimer: [], reaffecter: null, ajouter: ['b'], groupe: 'neuf', lignesGardees: [1] });
  });
  it('retire une personne : il reste une ligne, sans groupe', () => {
    const lignes = [tache(1, { groupe: 'g' }), tache(2, { groupe: 'g', responsable: 'b' })];
    expect(changementDesPersonnes(lignes, ['b'], 'neuf')).toEqual({ supprimer: [1], reaffecter: null, ajouter: [], groupe: null, lignesGardees: [2] });
  });
  it('remplace la personne : la ligne est réaffectée plutôt que supprimée', () => {
    expect(changementDesPersonnes([tache(1)], ['c'], 'neuf')).toEqual({ supprimer: [], reaffecter: { id: 1, responsable: 'c' }, ajouter: [], groupe: null, lignesGardees: [1] });
  });
  it('retire tout le monde : la tâche reste, sans personne', () => {
    expect(changementDesPersonnes([tache(1)], [], 'neuf').reaffecter).toEqual({ id: 1, responsable: null });
  });
});

describe('ordreApresDeplacement', () => {
  const etape = (id: number, ordre: number): Etape => ({ id, action_id: 1, nom: `E${id}`, ordre, echeance: null });
  const etapes = [etape(1, 0), etape(2, 1), etape(3, 2), etape(9, 5)];

  it('fait monter une étape d’un cran et renumérote', () => {
    expect(ordreApresDeplacement(etapes, 9, -1)).toEqual([{ id: 9, ordre: 2 }, { id: 3, ordre: 3 }]);
  });
  it('fait descendre la première étape après la deuxième', () => {
    expect(ordreApresDeplacement(etapes, 1, 1)).toEqual([{ id: 2, ordre: 0 }, { id: 1, ordre: 1 }, { id: 9, ordre: 3 }]);
  });
  it('ne fait rien au bout de la liste', () => {
    expect(ordreApresDeplacement(etapes, 1, -1)).toEqual([]);
    expect(ordreApresDeplacement(etapes, 9, 1)).toEqual([]);
  });
  it('départage deux étapes au même rang par leur ordre de création', () => {
    expect(ordreApresDeplacement([etape(4, 0), etape(3, 0)], 4, -1)).toEqual([{ id: 3, ordre: 1 }]);
  });
});
