import { normaliserPourComparer } from './categories-libres';

export type AdherentTrouve = { id: string; nom: string };

/**
 * Les adhérents dont le nom contient ce qui est tapé (sans tenir compte des accents ni des
 * majuscules), cinq au plus : pour inscrire quelqu'un de l'app sur un créneau.
 */
export function chercherDesAdherents(adherents: AdherentTrouve[], saisie: string, limite = 5): AdherentTrouve[] {
  const cherche = normaliserPourComparer(saisie);
  if (cherche.length < 2) return [];
  return adherents.filter((a) => normaliserPourComparer(a.nom).includes(cherche)).slice(0, limite);
}
