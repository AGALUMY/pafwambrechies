import { describe, expect, it } from 'vitest';

import { blocsDuPole, colonnesDuJour, couleursDesPoles, echelleDesHeures } from './agenda';
import type { PoleDuJour } from './jours';

const accueil: PoleDuJour = { id: 1, nom: 'Accueil', personnes: 2, ordre: 0, besoins_par_creneau: { '11:00': 0 }, jour: '2026-12-13', horaires: { debut: '09:00', fin: '13:00', dureeMinutes: 120 } };
const tombola: PoleDuJour = { id: 2, nom: 'Tombola', personnes: 3, ordre: 1, besoins_par_creneau: {}, jour: '2026-12-13', horaires: { debut: '15:00', fin: '18:30', dureeMinutes: 90 } };

describe('agenda', () => {
  it('donne une couleur différente à chaque pôle, dans l’ordre de la journée, la même d’un jour à l’autre', () => {
    const couleurDe = couleursDesPoles([tombola, accueil, { ...accueil, id: 3, jour: '2026-12-14' }]);
    expect([couleurDe('Accueil'), couleurDe(' accueil '), couleurDe('Tombola')]).toEqual([0, 0, 1]);
  });
  it('cale l’échelle sur les heures pleines autour de tous les pôles', () => {
    expect(echelleDesHeures([accueil, tombola])).toMatchObject({ debut: 540, fin: 1140 });
    expect(echelleDesHeures([accueil, tombola]).heures.at(-1)).toBe('19:00');
  });
  it('place chaque créneau sur l’échelle, sans les tranches fermées', () => {
    const echelle = { debut: 540, fin: 1140 };
    const blocs = blocsDuPole(accueil, [{ pole_id: 1, jour: '2026-12-13', debut: '09:00', membre: 'moi', nom: 'Andy A' }], echelle, 'moi');
    expect(blocs).toHaveLength(1);
    expect(blocs[0]).toMatchObject({ haut: 0, hauteur: 20, pris: 1, besoin: 2, noms: ['Vous'], estAMoi: true });
  });
  it('met dans la même colonne les pôles qui ne se chevauchent pas', () => {
    const midi: PoleDuJour = { ...accueil, id: 3, nom: 'Midi', horaires: { debut: '12:00', fin: '14:00', dureeMinutes: 60 } };
    const { colonneDe, nombre } = colonnesDuJour([accueil, midi, tombola]);
    expect(nombre).toBe(2);
    expect([colonneDe.get(1), colonneDe.get(3), colonneDe.get(2)]).toEqual([0, 1, 0]);
  });
  it('réunit les créneaux qui se suivent avec les mêmes personnes', () => {
    const inauguration: PoleDuJour = { ...accueil, id: 4, nom: 'Inauguration', personnes: 4, besoins_par_creneau: {}, horaires: { debut: '18:30', fin: '21:00', dureeMinutes: 30 } };
    const inscrits = ['18:30', '19:00'].flatMap((debut) => [
      { pole_id: 4, jour: '2026-12-13', debut, membre: 'moi', nom: 'Andy' }, { pole_id: 4, jour: '2026-12-13', debut, membre: 'fred', nom: 'Frederic P' },
    ]).concat(['19:30', '20:00', '20:30'].map((debut) => ({ pole_id: 4, jour: '2026-12-13', debut, membre: 'moi', nom: 'Andy' })));
    const blocs = blocsDuPole(inauguration, inscrits, { debut: 1080, fin: 1260 }, 'moi');
    expect(blocs.map((b) => `${b.heure}-${b.fin} ${b.pris}/${b.besoin}`)).toEqual(['18:30-19:30 2/4', '19:30-21:00 1/4']);
  });
});
