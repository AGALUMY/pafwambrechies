import { searchable } from './format';

// Une offre nomme son commerçant en texte libre : elle appartient à une fiche de l'annuaire quand
// ce nom est celui de l'entreprise, sans tenir compte des majuscules, des accents ni de la
// ponctuation (« Boucherie - Origine » = « BOUCHERIE ORIGINE »). Une seule
// règle, pour que « Voir la fiche du commerçant » et « Ses offres » se répondent toujours.

/** Le nom réduit à ses lettres et chiffres, sans accents ni majuscules. */
const nomCompare = (nom: string) => searchable(nom).replace(/[^a-z0-9]/g, '');

/** Vrai si l'offre est celle de l'entreprise de la fiche. Une fiche sans nom d'entreprise n'a pas d'offre. */
export function estOffreDeLEntreprise(commercant: string, nomEntreprise: string | null | undefined): boolean {
  const nom = nomCompare(nomEntreprise ?? '');
  return !!nom && nomCompare(commercant) === nom;
}

/** Les offres de l'entreprise de la fiche, dans l'ordre reçu. */
export function offresDeLEntreprise<T extends { commercant: string }>(offres: T[], nomEntreprise: string | null | undefined): T[] {
  return offres.filter((offre) => estOffreDeLEntreprise(offre.commercant, nomEntreprise));
}
