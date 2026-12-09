import { useEffect, useState } from 'react';

import { hashParam, today } from '../lib';
import { brouillonPourEvenement, type BrouillonAction } from '../modeles-actions';
import { adresseDeLAction } from './FicheAction';
import type { CalEvent } from './PilotageViews';

// La création d'une action dans le Pilotage, et avec quoi elle démarre. Une action existante
// s'ouvre en pleine page (PageAction) :
//   #pilotage?action=12   ancienne adresse d'une action : renvoie vers sa page ;
//   #pilotage?preparer=7  ouvre une nouvelle action préremplie pour l'événement 7 de l'agenda
//                         (bouton « Préparer cet événement » de la page Événements).

export function useOuvertureDeFiche(evenements: CalEvent[] | undefined) {
  const [ouverte, setOuverte] = useState<'new' | null>(null);
  const [depart, setDepart] = useState<BrouillonAction | null>(null);
  const [evenementAPreparer, setEvenementAPreparer] = useState<number | null>(() => Number(hashParam('preparer')) || null);

  useEffect(() => {
    const surChangementDAdresse = () => {
      const action = Number(hashParam('action'));
      if (action) return location.replace(adresseDeLAction(action));
      setEvenementAPreparer(Number(hashParam('preparer')) || null);
    };
    surChangementDAdresse();
    addEventListener('hashchange', surChangementDAdresse);
    return () => removeEventListener('hashchange', surChangementDAdresse);
  }, []);

  // L'événement demandé dans l'adresse : dès que l'agenda est chargé, sa fiche s'ouvre préremplie.
  useEffect(() => {
    if (!evenementAPreparer || !evenements) return;
    const evenement = evenements.find((e) => e.id === evenementAPreparer);
    setEvenementAPreparer(null);
    if (!evenement) return;
    setDepart({ ...brouillonPourEvenement(evenement, today()), evenementId: evenement.id });
    setOuverte('new');
  }, [evenementAPreparer, evenements]);

  return {
    ouverte,
    depart,
    /** Une action existante : sa page entière. */
    ouvrir: (actionId: number) => { location.hash = adresseDeLAction(actionId); },
    ouvrirNouvelle(brouillon: BrouillonAction | null = null) {
      setDepart(brouillon);
      setOuverte('new');
    },
    fermer() {
      setOuverte(null);
      setDepart(null);
      // L'adresse redevient celle de la page : recharger ne rouvre pas la fiche.
      if (location.hash.includes('?')) history.replaceState(null, '', '#pilotage');
    },
  };
}
