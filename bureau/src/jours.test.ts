import { describe, expect, it } from 'vitest';

import {
  creneauxDuJour, decalerLaDate, polesDuJour, ecartEnJours, jourAOuvrir, joursAAligner, joursEntre, manqueParJour, messageDeRelanceDesJours,
  periodeDeLAction, polesARecopier, resumeDeTousLesJours, resumeDuPole, type PoleDuJour,
} from './jours';

// Samedi 12 : un stand de 10 h à 14 h par 2 h (2 personnes), une buvette de 14 h à 16 h par 1 h (1 personne).
// Dimanche 13 : le stand seul, de 10 h à 12 h.
const stand12: PoleDuJour = { id: 1, nom: 'Stand', personnes: 2, ordre: 0, besoins_par_creneau: {}, jour: '2026-12-12', horaires: { debut: '10:00', fin: '14:00', dureeMinutes: 120 } };
const buvette12: PoleDuJour = { id: 2, nom: 'Buvette', personnes: 1, ordre: 1, besoins_par_creneau: { '15:00': 0 }, jour: '2026-12-12', horaires: { debut: '14:00', fin: '16:00', dureeMinutes: 60 } };
const stand13: PoleDuJour = { ...stand12, id: 3, jour: '2026-12-13', horaires: { debut: '10:00', fin: '12:00', dureeMinutes: 120 } };
const poles = [stand12, buvette12, stand13];
const inscrits = [{ id: 1, pole_id: 1, jour: '2026-12-12', debut: '10:00', membre: null, nom: 'Paul' }];

describe('les créneaux d’un jour', () => {
  it('découpe chaque pôle selon ses propres horaires', () => {
    expect(creneauxDuJour(poles, '2026-12-12', inscrits).map((c) => `${c.pole.nom} ${c.heure} ${c.manque}`))
      .toEqual(['Stand 10:00 1', 'Stand 12:00 2', 'Buvette 14:00 1']);
  });
  it('compte ce qui manque jour par jour', () => {
    const parJour = manqueParJour(poles, ['2026-12-12', '2026-12-13'], inscrits);
    expect(parJour.get('2026-12-12')).toBe(4);
    expect(parJour.get('2026-12-13')).toBe(2);
  });
  it('désigne le jour qui manque le plus de monde', () => {
    expect(resumeDeTousLesJours(poles, ['2026-12-12', '2026-12-13'], inscrits)).toEqual({ manque: 6, jourLePlusEnManque: '2026-12-12' });
  });
});

describe('reprendre la journée d’avant', () => {
  it('recopie les pôles et leurs réglages sur le nouveau jour', () => {
    expect(polesARecopier(poles, '2026-12-12', '2026-12-14')).toEqual([
      { nom: 'Stand', personnes: 2, ordre: 0, besoins_par_creneau: {}, jour: '2026-12-14', debut: '10:00', fin: '14:00', duree_minutes: 120 },
      { nom: 'Buvette', personnes: 1, ordre: 1, besoins_par_creneau: { '15:00': 0 }, jour: '2026-12-14', debut: '14:00', fin: '16:00', duree_minutes: 60 },
    ]);
  });
  it('résume le réglage d’un pôle en une ligne', () => {
    expect(resumeDuPole(buvette12)).toBe('14 h – 16 h · créneaux de 1 h · 1 pers. en même temps');
  });
});

describe('les dates', () => {
  it('liste les jours d’une période, fin comprise', () => {
    expect(joursEntre('2026-11-30', '2026-12-02')).toEqual(['2026-11-30', '2026-12-01', '2026-12-02']);
  });
  it('écrit la période en clair', () => {
    expect(periodeDeLAction('2026-12-12', null)).toBe('12 déc.');
    expect(periodeDeLAction('2026-12-12', '2026-12-14')).toBe('du 12 au 14 déc.');
    expect(periodeDeLAction('2026-11-30', '2026-12-02')).toBe('du 30 nov. au 2 déc.');
  });
  it('ouvre le prochain jour à venir, sinon le dernier', () => {
    expect(jourAOuvrir(['2026-12-12', '2026-12-13'], '2026-12-13')).toBe('2026-12-13');
    expect(jourAOuvrir(['2026-12-12', '2026-12-13'], '2026-12-20')).toBe('2026-12-13');
  });
  it('aligne les jours sur la fin de la fiche', () => {
    expect(joursAAligner(['2026-12-12', '2026-12-13'], '2026-12-15')).toEqual({ aAjouter: ['2026-12-14', '2026-12-15'], aRetirer: [] });
    expect(joursAAligner(['2026-12-12', '2026-12-14', '2026-12-16'], '2026-12-14')).toEqual({ aAjouter: [], aRetirer: ['2026-12-16'] });
  });
  it('décale une date et mesure un écart', () => {
    expect(decalerLaDate('2026-12-30', 3)).toBe('2027-01-02');
    expect(ecartEnJours('2026-12-12', '2026-12-14')).toBe(2);
  });
});

describe('relancer', () => {
  it('nomme le jour le plus en manque', () => {
    expect(messageDeRelanceDesJours('Marché', 'du 12 au 13 déc.', { manque: 6, jourLePlusEnManque: '2026-12-12' }))
      .toBe('Marché du 12 au 13 déc. : il manque 6 personnes, surtout samedi. Un créneau vous tente ?');
  });
});

describe('l’ordre des pôles', () => {
  it('range les pôles d’un jour par heure de début', () => {
    const tardif: PoleDuJour = { ...stand12, id: 9, nom: 'Inauguration', ordre: 0, horaires: { debut: '18:30', fin: '21:00', dureeMinutes: 30 } };
    const matinal: PoleDuJour = { ...stand12, id: 10, nom: 'Accueil', ordre: 1, horaires: { debut: '09:00', fin: '12:00', dureeMinutes: 60 } };
    expect(polesDuJour([tardif, matinal, buvette12], '2026-12-12').map((p) => p.nom)).toEqual(['Accueil', 'Buvette', 'Inauguration']);
  });
});
