import { useEffect, useState } from 'react';

import { loadMembers } from '../lib';
import type { AdherentTrouve } from '../recherche-adherents';

let enMemoire: Promise<AdherentTrouve[]> | null = null;

/**
 * Les adhérents qui ont un compte dans l'app, chargés une seule fois par visite : la recherche
 * d'une place libre s'ouvre souvent, la liste change rarement.
 */
export function useAdherentsInscrits(): AdherentTrouve[] {
  const [adherents, setAdherents] = useState<AdherentTrouve[]>([]);
  useEffect(() => {
    enMemoire ??= loadMembers()
      .then((membres) => membres
        .filter((m) => m.inscrit && m.id)
        .map((m) => ({ id: m.id!, nom: [m.prenom, m.nom].filter(Boolean).join(' ') || m.email || 'Adhérent' })))
      .catch(() => { enMemoire = null; return []; });
    enMemoire.then(setAdherents);
  }, []);
  return adherents;
}
