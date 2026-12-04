import { describe, expect, it } from 'vitest';

import { estOffreDeLEntreprise, offresEnCoursDeLEntreprise } from './offres-du-commercant';

describe('offres du commerçant', () => {
  it('relie une offre à la fiche sans tenir compte des majuscules, des accents ni de la ponctuation', () => {
    expect(estOffreDeLEntreprise(' Café des Arts ', 'cafe des arts')).toBe(true);
    expect(estOffreDeLEntreprise('BOUCHERIE ORIGINE ET QUALITÉ', 'BOUCHERIE - ORIGINE ET QUALITE')).toBe(true);
    expect(estOffreDeLEntreprise('Boulangerie Martin', 'Martin')).toBe(false);
    expect(estOffreDeLEntreprise('Martin', null)).toBe(false);
  });
  it('garde les offres en cours de l’entreprise', () => {
    const offres = [
      { id: 1, commercant: 'Volfoni', expiration: null },
      { id: 2, commercant: 'Volfoni', expiration: '2026-01-01' },
      { id: 3, commercant: 'VOLFONI', expiration: '2026-12-31' },
      { id: 4, commercant: 'Lalea', expiration: null },
    ];
    expect(offresEnCoursDeLEntreprise(offres, 'Volfoni', '2026-12-04').map((o) => o.id)).toEqual([1, 3]);
  });
});
