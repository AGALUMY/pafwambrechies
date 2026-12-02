import { useEffect, useState } from 'react';

import { adressesDeTousLesAdherents, type MessageEmail } from '../../envoi-par-email';
import { loadMembers, sendMail, toast } from '../../lib';

type Adresse = { email: string; user_id: string | null };

/** Les adresses de tous les adhérents (avec ou sans l'app), chargées seulement quand la case s'affiche. */
export function useAdressesDesAdherents(estUtile = true): Adresse[] | null {
  const [adresses, setAdresses] = useState<Adresse[] | null>(null);
  useEffect(() => {
    if (!estUtile) return;
    loadMembers().then((membres) => setAdresses(adressesDeTousLesAdherents(membres))).catch(() => setAdresses([]));
  }, [estUtile]);
  return adresses;
}

/**
 * Envoie le message à tous les adhérents par la fonction send-mail, puis dit en clair ce qui est
 * parti. Appelée seulement après l'enregistrement de l'actu ou de l'événement.
 */
export async function envoyerAussiParEmail(message: MessageEmail, adresses: Adresse[]) {
  if (!adresses.length) return;
  try {
    const resultat = await sendMail(adresses, message.sujet, message.corps);
    if (resultat === 'not_configured') return toast('E-mail non envoyé : l’envoi d’e-mails n’est pas encore branché.', 'error');
    toast(resultat.failed ? `E-mail envoyé à ${resultat.sent} adhérents, ${resultat.failed} en échec.` : `E-mail envoyé à ${resultat.sent} adhérents.`, resultat.failed ? 'error' : 'ok');
  } catch (erreur) {
    toast(`E-mail non envoyé : ${(erreur as Error).message}`, 'error');
  }
}

/** « Envoyer aussi par e-mail aux 61 adhérents » : décochée par défaut, l'e-mail ne part qu'à l'enregistrement. */
export function CaseEnvoiParEmail({ coche, onChanger, adresses }: { coche: boolean; onChanger: (coche: boolean) => void; adresses: Adresse[] | null }) {
  const nombre = adresses?.length ?? 0;
  return (
    <label className="case-envoi-email">
      <input type="checkbox" checked={coche} disabled={!nombre} onChange={(e) => onChanger(e.target.checked)} />
      <span>
        Envoyer aussi par e-mail {adresses === null ? 'aux adhérents' : `aux ${nombre} adhérent${nombre > 1 ? 's' : ''}`}
        <small className="muted">Pour ceux qui n’ont pas l’app ou pas les notifications. L’e-mail part à l’enregistrement.</small>
      </span>
    </label>
  );
}
