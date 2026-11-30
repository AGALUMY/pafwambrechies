import { describe, expect, it } from 'vitest';

import {
  changerLesBesoinsDuJour, copierLePoleVers, estAbsentCeJour, joursEntre, manqueParJour, periodeDeLAction, poleDuJour,
  decalerLaDate, ecartEnJours, jourAOuvrir, joursAAligner, messageDeRelanceDesJours, resumeDeTousLesJours, type JourDuPlanning, type PoleBrut,
} from './jours';

const stand: PoleBrut = { id: 1, nom: 'Stand', personnes: 2, ordre: 0, jours_exclus: [], besoins_par_creneau: { '10:00': 1, '2026-12-13 10:00': 4, '2026-12-13 12:00': 0 } };
const cafe: PoleBrut = { id: 2, nom: 'Café', personnes: 1, ordre: 1, jours_exclus: ['2026-12-14'], besoins_par_creneau: {} };
const samedi: JourDuPlanning = { jour: '2026-12-13', horaires: { debut: '10:00', fin: '14:00', dureeMinutes: 120 } };
const dimanche: JourDuPlanning = { jour: '2026-12-14', horaires: { debut: '10:00', fin: '12:00', dureeMinutes: 120 } };

describe('poleDuJour', () => {
  it('lit l’exception du jour avant celle de l’heure', () => {
    expect(poleDuJour(stand, '2026-12-13').besoins_par_creneau).toEqual({ '10:00': 4, '12:00': 0 });
    expect(poleDuJour(stand, '2026-12-14').besoins_par_creneau).toEqual({ '10:00': 1 });
  });
});

describe('changerLesBesoinsDuJour', () => {
  it('écrit une clé par jour quand l’action dure plusieurs jours', () => {
    expect(changerLesBesoinsDuJour(stand, '2026-12-14', ['12:00'], 3, true)).toMatchObject({ '2026-12-14 12:00': 3 });
  });
  it('efface l’exception du jour quand on revient au nombre habituel', () => {
    expect(changerLesBesoinsDuJour(stand, '2026-12-13', ['10:00'], 1, true)).not.toHaveProperty('2026-12-13 10:00');
  });
  it('garde des clés par heure pour une action d’un seul jour', () => {
    const seul: PoleBrut = { ...stand, besoins_par_creneau: {} };
    expect(changerLesBesoinsDuJour(seul, '2026-12-13', ['10:00', '12:00'], 3, false)).toEqual({ '10:00': 3, '12:00': 3 });
  });
});

describe('copierLePoleVers', () => {
  it('recopie les exceptions et l’absence du jour source', () => {
    expect(copierLePoleVers(stand, '2026-12-13', '2026-12-14').besoins_par_creneau).toMatchObject({ '2026-12-14 10:00': 4, '2026-12-14 12:00': 0 });
    expect(copierLePoleVers(cafe, '2026-12-14', '2026-12-15').jours_exclus).toEqual(['2026-12-14', '2026-12-15']);
    expect(copierLePoleVers(cafe, '2026-12-13', '2026-12-14').jours_exclus).toEqual([]);
  });
});

describe('les jours', () => {
  it('liste les dates d’une période, fin comprise', () => {
    expect(joursEntre('2026-11-30', '2026-12-02')).toEqual(['2026-11-30', '2026-12-01', '2026-12-02']);
  });
  it('dit si un pôle est absent', () => {
    expect(estAbsentCeJour(cafe, '2026-12-14')).toBe(true);
  });
  it('écrit la période en clair', () => {
    expect(periodeDeLAction('2026-12-12', null)).toBe('12 déc.');
    expect(periodeDeLAction('2026-12-12', '2026-12-14')).toBe('du 12 au 14 déc.');
    expect(periodeDeLAction('2026-11-30', '2026-12-02')).toBe('du 30 nov. au 2 déc.');
  });
});

describe('ce qui manque, jour par jour', () => {
  const inscrits = [{ id: 1, pole_id: 1, jour: '2026-12-13', debut: '10:00', membre: null, nom: 'Paul' }];
  it('compte chaque jour à part, sans les pôles absents', () => {
    // Samedi : stand 4 + 0 places (1 prise), café 1 + 1 → 5. Dimanche : stand 1, café absent → 1.
    const parJour = manqueParJour([stand, cafe], [samedi, dimanche], inscrits);
    expect(parJour.get('2026-12-13')).toBe(5);
    expect(parJour.get('2026-12-14')).toBe(1);
  });
  it('désigne le jour qui manque le plus de monde', () => {
    expect(resumeDeTousLesJours([stand, cafe], [samedi, dimanche], inscrits)).toEqual({ manque: 6, jourLePlusEnManque: '2026-12-13' });
  });
});

describe('relance et jour à ouvrir', () => {
  it('propose un message qui nomme le jour le plus en manque', () => {
    expect(messageDeRelanceDesJours('Marché', 'du 13 au 14 déc.', { manque: 6, jourLePlusEnManque: '2026-12-13' }))
      .toBe('Marché du 13 au 14 déc. : il manque 6 personnes, surtout dimanche. Un créneau vous tente ?');
  });
  it('ouvre le prochain jour à venir, sinon le dernier', () => {
    expect(jourAOuvrir([samedi, dimanche], '2026-12-14')?.jour).toBe('2026-12-14');
    expect(jourAOuvrir([samedi, dimanche], '2026-12-20')?.jour).toBe('2026-12-14');
  });
});

describe('la période de la fiche et le planning', () => {
  it('ajoute les jours manquants après le dernier', () => {
    expect(joursAAligner(['2026-12-12', '2026-12-13'], '2026-12-15')).toEqual({ aAjouter: ['2026-12-14', '2026-12-15'], aRetirer: [] });
  });
  it('retire les jours après la nouvelle fin, sans toucher ceux du milieu', () => {
    expect(joursAAligner(['2026-12-12', '2026-12-14', '2026-12-16'], '2026-12-14')).toEqual({ aAjouter: [], aRetirer: ['2026-12-16'] });
  });
  it('décale une date et mesure un écart', () => {
    expect(decalerLaDate('2026-12-30', 3)).toBe('2027-01-02');
    expect(ecartEnJours('2026-12-12', '2026-12-14')).toBe(2);
  });
});
