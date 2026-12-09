import { useEffect, useRef, useState } from 'react';
import { AppState, Linking, Modal, StyleSheet, View } from 'react-native';

import { associationName } from '@/components/association';
import { Button } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';
import { Text } from '@/components/ui/text';
import { INTRO_HOLD_MS, INTRO_OPEN_MS, introPending } from '@/lib/launch-state';
import { enablePush, getPushStatus, type PushStatus } from '@/lib/notifications';
import { useParticipationQueue } from '@/lib/participation';
import { usePollQueue } from '@/lib/poll-queue';
import { doitRappeler, lireDernierRappel, noterLeRappel, reponseSelonLeStatut, type ReponseAuRappel } from '@/lib/rappel-notifications';
import { useMember } from '@/lib/session';
import { supabase } from '@/lib/supabase';
import { useTourOpen } from '@/lib/tour';
import { useTheme } from '@/theme';

/** Pour le suivi du bureau ; un échec (hors connexion) n'empêche rien. */
function noterLaReponse(reponse: ReponseAuRappel) {
  supabase.rpc('noter_rappel_notifications', { p_reponse: reponse }).then(() => undefined, () => undefined);
}

/**
 * L'état du rappel : relu à l'ouverture et à chaque retour dans l'appli (par exemple au retour
 * des Réglages du téléphone, où la personne vient peut-être d'autoriser les notifications).
 */
function useRappelNotifications() {
  const [statut, setStatut] = useState<PushStatus | null>(null);
  const [estDemande, setEstDemande] = useState(false);
  // La personne est partie dans les Réglages depuis la fenêtre : à son retour, on l'enregistre.
  const partieDansLesReglages = useRef(false);
  // Lu au premier affichage, avant que l'animation d'ouverture ne se marque comme jouée.
  const [attendLOuverture] = useState(introPending);

  useEffect(() => {
    async function verifier() {
      let actuel = await getPushStatus();
      const revientDesReglages = partieDansLesReglages.current;
      partieDansLesReglages.current = false;
      if (revientDesReglages) {
        if (actuel !== 'enabled') actuel = await enablePush().catch(() => actuel);
        noterLaReponse(reponseSelonLeStatut(actuel));
      }
      setStatut(actuel);
      // De retour des Réglages, activé ou non, la fenêtre a eu sa réponse : elle se ferme.
      if (actuel === 'enabled' || revientDesReglages) setEstDemande(false);
      else if (doitRappeler(actuel, lireDernierRappel(), Date.now())) setEstDemande(true);
    }
    // La fenêtre passe par-dessus tout : elle attend que l'écran d'ouverture se soit écarté.
    const minuteur = setTimeout(verifier, attendLOuverture ? INTRO_HOLD_MS + INTRO_OPEN_MS + 300 : 0);
    const abonnement = AppState.addEventListener('change', (etat) => etat === 'active' && verifier());
    return () => {
      clearTimeout(minuteur);
      abonnement.remove();
    };
  }, [attendLOuverture]);

  return {
    statut, estDemande,
    fermer: () => {
      noterLaReponse('plus_tard');
      setEstDemande(false);
    },
    /** Jamais refusé : la question du téléphone. Déjà refusé : il ne la repose plus, on ouvre les Réglages. */
    async activer() {
      if (statut === 'denied') {
        partieDansLesReglages.current = true;
        return Linking.openSettings();
      }
      const resultat = await enablePush().catch(() => statut ?? 'disabled');
      noterLaReponse(reponseSelonLeStatut(resultat));
      setStatut(resultat);
      setEstDemande(false);
    },
  };
}

/**
 * « Tes notifications sont coupées » : au plus une fois par semaine, après la visite guidée,
 * les sondages et les « Tu viens ? », pour ne jamais empiler deux fenêtres.
 */
export function RappelNotifications() {
  const rappel = useRappelNotifications();
  const { branding } = useMember();
  const { colors } = useTheme();
  const visiteOuverte = useTourOpen();
  const sondages = usePollQueue();
  const participations = useParticipationQueue();
  const autreFenetre = visiteOuverte || sondages.gated.length > 0 || !!sondages.requested || participations.gated.length > 0;
  const estVisible = rappel.estDemande && !autreFenetre;

  // Le délai d'une semaine part du moment où la fenêtre a vraiment été vue.
  useEffect(() => {
    if (estVisible) noterLeRappel(Date.now());
  }, [estVisible]);

  const nom = associationName(branding) || 'ton association';
  const estRefuse = rappel.statut === 'denied';
  return (
    <Modal visible={estVisible} transparent animationType="fade" onRequestClose={rappel.fermer}>
      <View style={[styles.fond, { backgroundColor: 'rgba(15, 23, 42, 0.45)' }]}>
        <View style={[styles.carte, { backgroundColor: colors.card }]} accessibilityViewIsModal>
          <View style={[styles.pastille, { backgroundColor: colors.primarySoft }]}>
            <Icon name="bell" size={30} color={colors.primary} />
          </View>
          <Text variant="title" style={styles.centre}>Tes notifications sont coupées</Text>
          <Text tone="secondary" style={styles.centre}>
            Tu vas rater les informations de {nom}. On ne va pas te harceler, mais ce serait dommage de passer à côté de quelque chose d’important.
          </Text>
          {estRefuse && (
            <Text variant="footnote" tone="secondary" style={styles.centre}>
              Dans les Réglages, touche « Notifications » puis active « Autoriser les notifications ».
            </Text>
          )}
          <View style={styles.boutons}>
            <Button title={estRefuse ? 'Ouvrir les Réglages' : 'Activer les notifications'} onPress={rappel.activer} />
            <Button title="Plus tard" variant="plain" onPress={rappel.fermer} />
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  fond: { flex: 1, justifyContent: 'center', padding: 24 },
  carte: { borderRadius: 24, padding: 24, gap: 14, alignItems: 'stretch', maxWidth: 440, width: '100%', alignSelf: 'center' },
  pastille: { width: 64, height: 64, borderRadius: 32, alignItems: 'center', justifyContent: 'center', alignSelf: 'center' },
  centre: { textAlign: 'center' },
  boutons: { gap: 8, marginTop: 6 },
});
