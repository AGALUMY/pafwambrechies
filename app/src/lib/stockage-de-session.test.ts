import { describe, expect, it } from 'vitest';

import { creerStockageAvecMemoire, type Stockage } from './stockage-de-session';

/** Un faux stockage d'appareil qu'on peut rendre muet, comme au retour de l'arrière-plan. */
function appareilDeTest() {
  const valeurs = new Map<string, string>();
  let estMuet = false;
  const appareil: Stockage = {
    getItem: (cle) => (estMuet ? null : valeurs.get(cle) ?? null),
    setItem: (cle, valeur) => { valeurs.set(cle, valeur); },
    removeItem: (cle) => { valeurs.delete(cle); },
  };
  return { appareil, valeurs, rendreMuet: () => { estMuet = true; } };
}

describe('creerStockageAvecMemoire', () => {
  it('garde la connexion quand l’appareil ne renvoie plus rien', () => {
    const { appareil, rendreMuet } = appareilDeTest();
    const stockage = creerStockageAvecMemoire(appareil);
    stockage.setItem('session', 'jeton');
    rendreMuet();
    expect(stockage.getItem('session')).toBe('jeton');
  });

  it('reprend la connexion déjà enregistrée sur l’appareil au démarrage', () => {
    const { appareil, valeurs, rendreMuet } = appareilDeTest();
    valeurs.set('session', 'jeton-d-hier');
    const stockage = creerStockageAvecMemoire(appareil);
    expect(stockage.getItem('session')).toBe('jeton-d-hier');
    rendreMuet();
    expect(stockage.getItem('session')).toBe('jeton-d-hier');
  });

  it('oublie bien la connexion à la déconnexion', () => {
    const { appareil, valeurs } = appareilDeTest();
    const stockage = creerStockageAvecMemoire(appareil);
    stockage.setItem('session', 'jeton');
    stockage.removeItem('session');
    expect(stockage.getItem('session')).toBeNull();
    expect(valeurs.has('session')).toBe(false);
  });

  it('survit à un appareil qui lève une erreur', () => {
    const casse: Stockage = {
      getItem: () => { throw new Error('base fermée'); },
      setItem: () => { throw new Error('base fermée'); },
      removeItem: () => { throw new Error('base fermée'); },
    };
    const stockage = creerStockageAvecMemoire(casse);
    expect(stockage.getItem('session')).toBeNull();
    stockage.setItem('session', 'jeton');
    expect(stockage.getItem('session')).toBe('jeton');
  });
});
