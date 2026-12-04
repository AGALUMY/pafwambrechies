import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';

import { showMessage } from '@/lib/confirm';
import { adressesDeTousLesAdherents, emailDeLActu, emailDeLEvenement, type MessageEmail } from '@/lib/envoi-par-email';
import { useMember } from '@/lib/session';
import { supabase } from '@/lib/supabase';

type Adresse = { email: string; user_id: string | null };

/** Seules les actus et les événements se doublent d'un e-mail. */
const COLLECTIONS_PAR_EMAIL = ['actus', 'evenements'];

/** Les adresses des adhérents inscrits et de ceux importés sans compte, comme dans l'espace bureau. */
async function chargerLesAdresses(): Promise<Adresse[]> {
  const [inscrits, invites] = await Promise.all([
    supabase.rpc('list_cotisations'),
    supabase.from('adherents_invites').select('email, user_id'),
  ]);
  if (inscrits.error) throw inscrits.error;
  if (invites.error) throw invites.error;
  const sansCompte = (invites.data as { email: string | null; user_id: string | null }[])
    .filter((i) => !i.user_id)
    .map((i) => ({ email: i.email, id: null }));
  return adressesDeTousLesAdherents([...(inscrits.data as { email: string | null; id: string }[]), ...sansCompte]);
}

function messageDeLElement(collection: string, payload: Record<string, unknown>): MessageEmail {
  // Le payload vient de toPayload : les colonnes de la table, déjà nettoyées.
  return collection === 'actus' ? emailDeLActu(payload as Parameters<typeof emailDeLActu>[0]) : emailDeLEvenement(payload as Parameters<typeof emailDeLEvenement>[0]);
}

/**
 * La case « Envoyer aussi par e-mail » du formulaire de création : les adresses ne se chargent
 * que si la case peut s'afficher, et l'e-mail ne part qu'après l'enregistrement réussi.
 */
export function useEnvoiParEmail(collection: string, estUneCreation: boolean) {
  const { profile } = useMember();
  const estPossible = estUneCreation && COLLECTIONS_PAR_EMAIL.includes(collection);
  const [estCoche, setEstCoche] = useState(false);
  const adresses = useQuery({ queryKey: ['admin', 'adresses-email', profile.tenant_id], queryFn: chargerLesAdresses, enabled: estPossible });

  async function envoyerSiCoche(payload: Record<string, unknown>) {
    // Une actu proposée (en attente) n'est pas publiée : pas d'e-mail.
    if (!estPossible || !estCoche || !adresses.data?.length || payload.statut === 'en_attente') return;
    const message = messageDeLElement(collection, payload);
    const { data, error } = await supabase.functions.invoke('send-mail', {
      body: { destinataires: adresses.data, sujet: message.sujet, corps: message.corps },
    });
    if (error) return showMessage('E-mail non envoyé', 'L’enregistrement est fait, mais l’e-mail n’est pas parti.');
    const { sent, failed } = data as { sent: number; failed: number };
    showMessage(failed ? `E-mail envoyé à ${sent} adhérents, ${failed} en échec.` : `E-mail envoyé à ${sent} adhérents.`);
  }

  return { estPossible, estCoche, setEstCoche, nombre: adresses.data?.length ?? null, envoyerSiCoche };
}
