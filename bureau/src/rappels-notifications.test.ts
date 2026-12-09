import { describe, expect, it } from 'vitest';

import { resumeDuSuivi, tonDuSuivi, type SuiviDuRappel } from './rappels-notifications';

const suivi = (autres: Partial<SuiviDuRappel>): SuiviDuRappel => ({
  id: 'a', plus_tard: 0, derniere_reponse: 'plus_tard', derniere_le: '2026-12-01T10:00:00Z', historique: [], ...autres,
});

describe('resumeDuSuivi', () => {
  it('jamais vu', () => expect(resumeDuSuivi(undefined)).toBe('—'));
  it('compte les « Plus tard » des 3 derniers mois', () => expect(resumeDuSuivi(suivi({ plus_tard: 8 }))).toBe('8 × Plus tard en 3 mois'));
  it('sinon, la dernière réponse', () => expect(resumeDuSuivi(suivi({ derniere_reponse: 'activees' }))).toBe('Activées'));
});

describe('tonDuSuivi', () => {
  it('vert une fois activées, rouge à partir de 3 « Plus tard »', () => {
    expect(tonDuSuivi(suivi({ derniere_reponse: 'activees', plus_tard: 5 }))).toBe('ok');
    expect(tonDuSuivi(suivi({ plus_tard: 3 }))).toBe('bad');
    expect(tonDuSuivi(suivi({ plus_tard: 1 }))).toBe('warn');
  });
});
