import { useCallback, useEffect, useState } from 'react';

import { cancelSending, finishSending, startSending } from '../Compose';
import { texteDeLEssai, type Relance } from '../creneaux';
import { supabase, toast } from '../lib';

export { estRecente, quandEstCe, type Relance } from '../creneaux';

// La relance d'un planning (supabase/relances_planning.sql, fonction relancer-planning) : la
// dernière relance pour l'afficher, combien de personnes seraient prévenues, et l'envoi lui-même.

export type Apercu = { nb_notifications: number; nb_emails: number };

/** L'erreur de la fonction en ligne, dite simplement. */
async function messageDErreur(erreur: unknown): Promise<string> {
  const corps = await (erreur as { context?: Response }).context?.json?.().catch(() => null);
  if (corps?.error === 'forbidden') return 'Seul le bureau peut prévenir les membres.';
  if (corps?.error === 'no_planning') return 'Préparez d’abord le planning (horaires et pôles).';
  return 'La relance n’a pas pu partir. Réessayez dans un instant.';
}

export function useRelance(actionId: number) {
  const [derniere, setDerniere] = useState<Relance | null>(null);
  const [enCours, setEnCours] = useState(false);

  const charger = useCallback(async () => {
    const { data } = await supabase.from('relances_planning').select('created_at, nb_notifications, nb_emails')
      .eq('action_id', actionId).order('created_at', { ascending: false }).limit(1);
    setDerniere((data?.[0] as Relance | undefined) ?? null);
  }, [actionId]);

  useEffect(() => { charger(); }, [charger]);

  /** Combien de personnes seraient prévenues, sans rien envoyer. */
  async function apercu(): Promise<Apercu | null> {
    const { data, error } = await supabase.functions.invoke('relancer-planning', { body: { action_id: actionId, apercu: true } });
    if (error) { toast(await messageDErreur(error), 'error'); return null; }
    return data as Apercu;
  }

  /** Appelle la fonction d'envoi ; rend ce qui est parti, ou null après avoir dit l'erreur. */
  async function expedier(message: string, essai: boolean): Promise<Apercu | null> {
    setEnCours(true);
    const { data, error } = await supabase.functions.invoke('relancer-planning', { body: { action_id: actionId, message, essai } });
    setEnCours(false);
    if (error) { toast(await messageDErreur(error), 'error'); return null; }
    return data as Apercu;
  }

  /** Envoie la relance ; rend vrai si elle est partie. */
  /**
   * Envoie la relance, avec la même animation d'enveloppe qu'« Envoyer un message » quand des
   * e-mails partent (prevus : le nombre annoncé par l'aperçu, pour l'enveloppe qui attend).
   */
  async function envoyer(message: string, emailsPrevus = 0): Promise<boolean> {
    if (emailsPrevus) startSending(emailsPrevus);
    const parti = await expedier(message, false);
    if (!parti) { cancelSending(); return false; }
    if (emailsPrevus) { if (parti.nb_emails) finishSending(parti.nb_emails); else cancelSending(); }
    const total = parti.nb_notifications + parti.nb_emails;
    toast(`${total} personne${total > 1 ? 's' : ''} prévenue${total > 1 ? 's' : ''}`);
    await charger();
    return true;
  }

  /** M'envoie le message à moi seul, pour le voir tel que les membres le recevront. */
  async function essayer(message: string): Promise<void> {
    const parti = await expedier(message, true);
    if (parti) toast(texteDeLEssai(parti));
  }

  return { derniere, enCours, apercu, envoyer, essayer };
}

export type RelanceEtat = ReturnType<typeof useRelance>;
