import { describe, expect, it } from 'vitest';

import { estOffreDeLEntreprise, offresDeLEntreprise } from './offres-du-commercant';

describe('offres du commerçant', () => {
  it('relie une offre à la fiche sans tenir compte des majuscules, des accents des espaces ni de la ponctuation', () => {
    expect(estOffreDeLEntreprise(' Café des Arts ', 'cafe des arts')).toBe(true);
    expect(estOffreDeLEntreprise('BOUCHERIE ORIGINE ET QUALITÉ', 'BOUCHERIE - ORIGINE ET QUALITE')).toBe(true);
    expect(estOffreDeLEntreprise('Boulangerie Martin', 'Martin')).toBe(false);
  });
  it('ne relie rien à une fiche sans nom d’entreprise', () => {
    expect(estOffreDeLEntreprise('', '')).toBe(false);
    expect(estOffreDeLEntreprise('Martin', null)).toBe(false);
  });
  it('garde seulement les offres de l’entreprise', () => {
    const offres = [{ id: 1, commercant: 'Volfoni' }, { id: 2, commercant: 'Lalea' }, { id: 3, commercant: 'VOLFONI' }];
    expect(offresDeLEntreprise(offres, 'Volfoni').map((o) => o.id)).toEqual([1, 3]);
  });
});
