import { describe, expect, it } from 'vitest';

import { chercherDesAdherents } from './recherche-adherents';

const adherents = [{ id: '1', nom: 'Hélène Durand' }, { id: '2', nom: 'Paul Hébert' }, { id: '3', nom: 'Léa Martin' }];

describe('chercherDesAdherents', () => {
  it('trouve sans tenir compte des accents ni des majuscules', () => {
    expect(chercherDesAdherents(adherents, 'helene').map((a) => a.id)).toEqual(['1']);
    expect(chercherDesAdherents(adherents, 'HÉ').map((a) => a.id)).toEqual(['1', '2']);
  });
  it('attend au moins deux lettres', () => {
    expect(chercherDesAdherents(adherents, 'l')).toEqual([]);
  });
});
