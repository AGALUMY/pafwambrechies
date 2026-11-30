import { describe, expect, it } from 'vitest';

import { calculerLaFin, etatDeLAbonnement, periodeSuivante } from './abonnements';

describe('calculerLaFin', () => {
  it('annuel : la veille du même jour, un an après', () => {
    expect(calculerLaFin('2026-01-15', 'annuel')).toBe('2027-01-14');
  });
  it('mensuel : la veille du même jour, un mois après', () => {
    expect(calculerLaFin('2026-01-15', 'mensuel')).toBe('2026-02-14');
  });
  it('mensuel en décembre : passe à l’année suivante', () => {
    expect(calculerLaFin('2026-12-10', 'mensuel')).toBe('2027-01-09');
  });
  it('fin de mois : le 31 janvier dure jusqu’au 27 février', () => {
    expect(calculerLaFin('2026-01-31', 'mensuel')).toBe('2026-02-27');
  });
  it('29 février en annuel', () => {
    expect(calculerLaFin('2028-02-29', 'annuel')).toBe('2029-02-27');
  });
});

describe('periodeSuivante', () => {
  it('repart le lendemain de la fin', () => {
    expect(periodeSuivante('2027-01-14', 'annuel')).toEqual({ debut: '2027-01-15', fin: '2028-01-14' });
  });
});

describe('etatDeLAbonnement', () => {
  it('rien de saisi', () => expect(etatDeLAbonnement(null, null, '2026-11-30')).toBe('aucun'));
  it('annuel à plus de 30 jours : valide', () => expect(etatDeLAbonnement('2027-01-14', 'annuel', '2026-11-30')).toBe('valide'));
  it('annuel à 30 jours : à renouveler', () => expect(etatDeLAbonnement('2026-12-30', 'annuel', '2026-11-30')).toBe('bientot'));
  it('mensuel à 8 jours : valide', () => expect(etatDeLAbonnement('2026-12-08', 'mensuel', '2026-11-30')).toBe('valide'));
  it('mensuel à 7 jours : à renouveler', () => expect(etatDeLAbonnement('2026-12-07', 'mensuel', '2026-11-30')).toBe('bientot'));
  it('le jour de fin est encore valide pour l’accès', () => expect(etatDeLAbonnement('2026-11-30', 'mensuel', '2026-11-30')).toBe('bientot'));
  it('le lendemain : terminé', () => expect(etatDeLAbonnement('2026-11-29', 'annuel', '2026-11-30')).toBe('termine'));
});
