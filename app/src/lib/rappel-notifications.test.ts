import { describe, expect, it } from 'vitest';

import { DELAI_ENTRE_DEUX_RAPPELS_MS, doitRappeler, reponseSelonLeStatut } from './rappel-notifications';

const MAINTENANT = Date.UTC(2026, 11, 9, 10);

describe('doitRappeler', () => {
  it('notifications coupées, jamais rappelé : oui', () => {
    expect(doitRappeler('disabled', null, MAINTENANT)).toBe(true);
    expect(doitRappeler('denied', null, MAINTENANT)).toBe(true);
  });
  it('notifications activées ou impossibles (web, simulateur) : jamais', () => {
    expect(doitRappeler('enabled', null, MAINTENANT)).toBe(false);
    expect(doitRappeler('unavailable', null, MAINTENANT)).toBe(false);
  });
  it('au plus une fois par semaine', () => {
    expect(doitRappeler('denied', MAINTENANT - DELAI_ENTRE_DEUX_RAPPELS_MS + 60_000, MAINTENANT)).toBe(false);
    expect(doitRappeler('denied', MAINTENANT - DELAI_ENTRE_DEUX_RAPPELS_MS, MAINTENANT)).toBe(true);
  });
});

describe('reponseSelonLeStatut', () => {
  it('activées seulement quand le téléphone est enregistré', () => {
    expect(reponseSelonLeStatut('enabled')).toBe('activees');
    expect(reponseSelonLeStatut('denied')).toBe('pas_activees');
    expect(reponseSelonLeStatut('disabled')).toBe('pas_activees');
  });
});
