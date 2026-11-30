import { describe, expect, it, vi } from 'vitest';

import { billetsDuPlanning, casesDuPole, jourAOuvrir, joursDuPlanning, placesLibresDuJour, polesDuJour, resumeDuPlanning, type PlanningOuvert } from './mes-creneaux';

// vi.mock est remonté avant les imports : le vrai client Supabase n'est jamais créé.
vi.mock('./supabase', () => ({ supabase: {} }));

const marche: PlanningOuvert = {
  id: 1, emoji: '🎄', titre: 'Marché de Noël', date: '2026-12-12', debut: '10:00', fin: '16:00', duree_minutes: 120,
  poles: [
    { id: 1, nom: 'Gaufres', jour: '2026-12-12', debut: '10:00', fin: '16:00', duree_minutes: 120, personnes: 2, besoins_par_creneau: {}, pris: { '10:00': 2, '12:00': 1 }, presents: { '12:00': ['Léa'] }, mes_inscriptions: [{ id: 9, debut: '10:00' }] },
    { id: 2, nom: 'Café', jour: '2026-12-12', debut: '10:00', fin: '16:00', duree_minutes: 120, personnes: 1, besoins_par_creneau: { '10:00': 0 }, pris: { '14:00': 1 }, mes_inscriptions: [] },
  ],
};

describe('mes créneaux', () => {
  it('montre « Vous », la dernière place et les places libres d’un pôle', () => {
    expect(casesDuPole(marche, marche.poles[0])).toEqual([
      { heure: '10:00', etat: 'vous', libres: 0, inscription: 9, presents: [] },
      { heure: '12:00', etat: 'derniere', libres: 1, inscription: null, presents: ['Léa'] },
      { heure: '14:00', etat: 'libre', libres: 2, inscription: null, presents: [] },
    ]);
  });

  it('cache les tranches où le pôle n’a besoin de personne', () => {
    expect(casesDuPole(marche, marche.poles[1]).map((c) => `${c.heure} ${c.etat}`)).toEqual(['12:00 derniere', '14:00 complet']);
  });

  it('résume les places libres et les créneaux de la personne', () => {
    expect(resumeDuPlanning(marche)).toEqual({ libres: 4, mesCreneaux: 1 });
  });

  it('fait un billet par créneau de la personne, avec les autres bénévoles', () => {
    expect(billetsDuPlanning(marche)).toEqual([{ inscription: 9, pole: 1, nomDuPole: 'Gaufres', jour: '2026-12-12', heure: '10:00', dureeMinutes: 120, autres: 1, remplacantRecherche: false }]);
  });

  it('découpe chaque pôle selon ses propres horaires, jour par jour', () => {
    const inauguration = { id: 3, nom: 'Inauguration', jour: '2026-12-13', debut: '18:30:00', fin: '19:30:00', duree_minutes: 30, personnes: 4, besoins_par_creneau: {}, pris: {}, mes_inscriptions: [] };
    const deuxJours: PlanningOuvert = { ...marche, jours: ['2026-12-12', '2026-12-13'], poles: [...marche.poles, inauguration] };
    expect(joursDuPlanning(deuxJours)).toEqual(['2026-12-12', '2026-12-13']);
    expect(polesDuJour(deuxJours, '2026-12-13').map((p) => p.nom)).toEqual(['Inauguration']);
    expect(casesDuPole(deuxJours, inauguration).map((c) => c.heure)).toEqual(['18:30', '19:00']);
  });

  it('ouvre le prochain jour et compte ses places libres', () => {
    expect(jourAOuvrir(['2026-12-12', '2026-12-13'], '2026-12-13')).toBe('2026-12-13');
    expect(jourAOuvrir(['2026-12-12', '2026-12-13'], '2026-12-20')).toBe('2026-12-13');
    expect(placesLibresDuJour(marche, '2026-12-12')).toBe(4);
  });
});
