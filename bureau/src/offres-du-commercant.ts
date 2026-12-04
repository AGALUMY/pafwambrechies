// Une offre nomme son commerçant en texte libre : elle appartient à une fiche de l'annuaire quand
// ce nom est celui de l'entreprise, sans tenir compte des majuscules, des accents ni de la
// ponctuation (« Boucherie - Origine » = « BOUCHERIE ORIGINE »). Même règle que dans l'appli
// (app/src/lib/offres-du-commercant.ts) : les deux projets ne partagent pas de code.

/** Le nom réduit à ses lettres et chiffres, sans accents ni majuscules. */
const nomCompare = (nom: string) => nom.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]/g, '');

/** Vrai si l'offre est celle de l'entreprise de la fiche. Une fiche sans nom d'entreprise n'a pas d'offre. */
export function estOffreDeLEntreprise(commercant: string, nomEntreprise: string | null | undefined): boolean {
  const nom = nomCompare(nomEntreprise ?? '');
  return !!nom && nomCompare(commercant) === nom;
}

/** Les offres en cours de l'entreprise de la fiche (les expirées n'ont plus rien à montrer). */
export function offresEnCoursDeLEntreprise<T extends { commercant: string; expiration: string | null }>(offres: T[], nomEntreprise: string | null | undefined, aujourdhui: string): T[] {
  return offres.filter((offre) => estOffreDeLEntreprise(offre.commercant, nomEntreprise) && (!offre.expiration || offre.expiration >= aujourdhui));
}
