import { describe, expect, it } from 'vitest';

import { adressesDeTousLesAdherents, emailDeLActu, emailDeLEvenement } from './envoi-par-email';

describe('envoyer aussi par e-mail', () => {
  it('met une actu en forme : titre en sujet, date, chapeau, texte', () => {
    const { sujet, corps } = emailDeLActu({ titre: ' Marché de Noël ', excerpt: 'On compte sur vous', contenu: 'Trois jours de fête.', date_evenement: '2026-12-11' });
    expect(sujet).toBe('Marché de Noël');
    expect(corps).toBe('Le vendredi 11 décembre.\n\nOn compte sur vous\n\nTrois jours de fête.\n\nRetrouvez cette actualité dans l’application de l’association.');
  });
  it('met un événement en forme : période, heure, lieu, description', () => {
    const { corps } = emailDeLEvenement({ titre: 'Marché', date: '2026-12-11', date_fin: '2026-12-13', heure: '19:00', lieu: 'Château', description: null });
    expect(corps.split('\n\n')[0]).toBe('Du vendredi 11 décembre au dimanche 13 décembre, 19:00 · Château.');
  });
  it('garde une adresse par personne', () => {
    expect(adressesDeTousLesAdherents([{ email: 'A@x.fr', id: '1' }, { email: 'a@x.fr', id: null }, { email: null, id: '2' }]))
      .toEqual([{ email: 'a@x.fr', user_id: '1' }]);
  });
});
