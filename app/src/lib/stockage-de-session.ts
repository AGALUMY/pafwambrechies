/** Ce dont Supabase a besoin pour garder la connexion : lire, écrire, effacer une valeur. */
export type Stockage = {
  getItem: (cle: string) => string | null;
  setItem: (cle: string, valeur: string) => void;
  removeItem: (cle: string) => void;
};

/**
 * Enveloppe le stockage de l'appareil d'une copie en mémoire.
 * Au retour de l'arrière-plan, la lecture sur l'appareil a déjà renvoyé « rien » alors que le membre
 * était connecté : l'app envoyait alors ses demandes en anonyme et les écrans restaient vides jusqu'à
 * ce qu'on ferme l'app. La copie en mémoire, elle, survit tant que l'app n'est pas fermée.
 */
export function creerStockageAvecMemoire(appareil: Stockage): Stockage {
  const memoire = new Map<string, string>();
  const lire = (cle: string) => {
    const enMemoire = memoire.get(cle);
    if (enMemoire !== undefined) return enMemoire;
    const surLAppareil = lireSansErreur(appareil, cle);
    if (surLAppareil !== null) memoire.set(cle, surLAppareil);
    return surLAppareil;
  };
  const ecrire = (cle: string, valeur: string) => {
    memoire.set(cle, valeur);
    // Une écriture ratée sur l'appareil ne doit pas faire perdre la connexion en cours.
    try { appareil.setItem(cle, valeur); } catch { /* la copie en mémoire suffit jusqu'à la prochaine écriture */ }
  };
  const effacer = (cle: string) => {
    memoire.delete(cle);
    try { appareil.removeItem(cle); } catch { /* déjà effacée en mémoire : la déconnexion est effective */ }
  };
  // Supabase impose ces trois noms anglais.
  return { getItem: lire, setItem: ecrire, removeItem: effacer };
}

function lireSansErreur(appareil: Stockage, cle: string): string | null {
  try {
    return appareil.getItem(cle);
  } catch {
    return null;
  }
}
