// Quelles associations signaler, et le texte de l'e-mail d'alerte envoyé au propriétaire de la
// plateforme avant la fin d'un abonnement. Sans accès à la base ni au réseau : testé à part
// (message.test.ts), utilisé par index.ts. Mêmes délais que bureau/src/abonnements.ts.

export type AbonnementASignaler = {
  tenant_id: string;
  association: string;
  formule: "mensuel" | "annuel";
  fin: string;                         // AAAA-MM-JJ, dernier jour d'accès
  alerte_envoyee_pour: string | null;  // la fin déjà signalée
};

export const JOURS_D_ALERTE = { mensuel: 7, annuel: 30 } as const;

const joursEntre = (de: string, a: string) =>
  Math.round((new Date(a + "T00:00:00Z").getTime() - new Date(de + "T00:00:00Z").getTime()) / 86400000);

/** Celles dont la fin approche (ou est passée) et qui n'ont pas encore eu d'alerte pour cette fin. */
export function abonnementsASignaler(liste: AbonnementASignaler[], aujourdhui: string): AbonnementASignaler[] {
  return liste.filter((a) => a.alerte_envoyee_pour !== a.fin && joursEntre(aujourdhui, a.fin) <= JOURS_D_ALERTE[a.formule]);
}

const dateFr = (iso: string) => new Date(iso + "T00:00:00Z").toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });

function ligne(a: AbonnementASignaler, aujourdhui: string) {
  const reste = joursEntre(aujourdhui, a.fin);
  const quand = reste < 0 ? `terminé depuis le ${dateFr(a.fin)}` : reste === 0 ? "se termine aujourd'hui" : `se termine le ${dateFr(a.fin)} (dans ${reste} jour${reste > 1 ? "s" : ""})`;
  return `${a.association} (${a.formule}) : ${quand}`;
}

export function sujetDeLAlerte(liste: AbonnementASignaler[]): string {
  return liste.length === 1
    ? `À facturer : renouvellement de ${liste[0].association}`
    : `À facturer : ${liste.length} renouvellements d'abonnement`;
}

export function corpsDeLAlerte(liste: AbonnementASignaler[], aujourdhui: string): string {
  return [
    "Abonnements Allianceo à renouveler :",
    "",
    ...liste.map((a) => `• ${ligne(a, aujourdhui)}`),
    "",
    "Après le paiement, enregistre le renouvellement dans l'espace bureau, page « Associations ».",
  ].join("\n");
}
