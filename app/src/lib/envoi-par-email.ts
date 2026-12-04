// « Envoyer aussi par e-mail aux adhérents » : en publiant une actu ou un événement, le bureau
// double la notification de l'app d'un e-mail, pour ceux qui n'ont pas l'app ou pas les
// notifications. Ici, seulement le texte de l'e-mail et la liste des adresses, testés à part ;
// l'envoi passe par la fonction send-mail (hooks/use-envoi-par-email.ts). Même texte que dans
// l'espace bureau (bureau/src/envoi-par-email.ts) : les deux projets ne partagent pas de code.

export type MessageEmail = { sujet: string; corps: string };

const jourEnClair = (iso: string) =>
  new Intl.DateTimeFormat('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' }).format(new Date(`${iso}T12:00:00Z`));

const sansVide = (lignes: (string | null | undefined | false)[]) => lignes.filter((l): l is string => !!l && !!l.trim()).join('\n\n');

/** L'e-mail d'une actu : son titre en sujet, le chapeau puis le texte. */
export function emailDeLActu(actu: { titre: string; excerpt?: string | null; contenu?: string | null; date_evenement?: string | null }): MessageEmail {
  return {
    sujet: actu.titre.trim(),
    corps: sansVide([
      actu.date_evenement && `Le ${jourEnClair(actu.date_evenement)}.`,
      actu.excerpt?.trim(),
      actu.contenu?.trim(),
      'Retrouvez cette actualité dans l’application de l’association.',
    ]),
  };
}

/** L'e-mail d'un événement : quand, où, puis la description et l'invitation à répondre dans l'app. */
export function emailDeLEvenement(evenement: { titre: string; date: string; date_fin?: string | null; heure?: string | null; lieu?: string | null; description?: string | null }): MessageEmail {
  const quand = evenement.date_fin ? `Du ${jourEnClair(evenement.date)} au ${jourEnClair(evenement.date_fin)}` : `Le ${jourEnClair(evenement.date)}`;
  return {
    sujet: evenement.titre.trim(),
    corps: sansVide([
      `${quand}${evenement.heure ? `, ${evenement.heure}` : ''}${evenement.lieu?.trim() ? ` · ${evenement.lieu.trim()}` : ''}.`,
      evenement.description?.trim(),
      'Dites-nous si vous venez depuis l’agenda de l’application de l’association.',
    ]),
  };
}

/** Une adresse par personne (adhérents inscrits et adhérents importés sans compte), sans doublon. */
export function adressesDeTousLesAdherents(membres: { email: string | null; id: string | null }[]): { email: string; user_id: string | null }[] {
  const vues = new Set<string>();
  const adresses: { email: string; user_id: string | null }[] = [];
  for (const m of membres) {
    const email = m.email?.trim().toLowerCase();
    if (!email || vues.has(email)) continue;
    vues.add(email);
    adresses.push({ email, user_id: m.id });
  }
  return adresses;
}
