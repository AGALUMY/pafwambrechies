import * as Haptics from 'expo-haptics';
import { StatusBar } from 'expo-status-bar';
import { NativeTabs } from 'expo-router/native-tabs';
import { Platform, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { GuidedTour } from '@/components/guided-tour';
import { LaunchReveal } from '@/components/launch-reveal';
import { NotificationObserver } from '@/components/notification-observer';
import { ParticipationGate } from '@/components/participation-gate';
import { PollGate } from '@/components/poll-gate';
import { RappelNotifications } from '@/components/rappel-notifications';
import { Button } from '@/components/ui/button';
import { ErrorState, LoadingState } from '@/components/ui/states';
import { Text } from '@/components/ui/text';
import { NoteurDeVisite } from '@/lib/engagement';
import { useSession } from '@/lib/session';
import { tenantConfig } from '@/lib/tenant-config';
import { useTheme } from '@/theme';

// Five tabs at most (Apple's guideline, and Android's limit): the less used
// sections (ideas, links, account, management) live in "Plus".
// Sur Android, la barre d'onglets vibre d'elle-même ; sur iPhone, on ajoute ce petit clic pour
// que changer d'onglet se sente pareil sur les deux téléphones.
const VIBRER_AU_CHANGEMENT_D_ONGLET = {
  tabPress: () => {
    if (Platform.OS === 'ios') Haptics.selectionAsync();
  },
};

export default function AppLayout() {
  const { membership, membershipError, reloadMembership } = useSession();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();

  if (!membership) {
    return (
      <View style={[styles.screen, { backgroundColor: colors.background }]}>
        {membershipError ? <ErrorState onRetry={reloadMembership} /> : <LoadingState />}
      </View>
    );
  }
  if (!membership.profile) return <NoMembership />;
  const { modules, labels } = tenantConfig(membership.branding);

  return (
    <>
      <NotificationObserver />
      <NoteurDeVisite />
      <StatusBar style="light" />
      <LaunchReveal />
      <GuidedTour />
      <PollGate />
      <ParticipationGate />
      <RappelNotifications />
      <NativeTabs tintColor={colors.primary} screenListeners={VIBRER_AU_CHANGEMENT_D_ONGLET}>
        <NativeTabs.Trigger name="(actus)">
          <NativeTabs.Trigger.Label>Actus</NativeTabs.Trigger.Label>
          <NativeTabs.Trigger.Icon sf={{ default: 'newspaper', selected: 'newspaper.fill' }} md="newspaper" />
        </NativeTabs.Trigger>
        <NativeTabs.Trigger name="annuaire" hidden={!modules.annuaire}>
          <NativeTabs.Trigger.Label>{labels.annuaire}</NativeTabs.Trigger.Label>
          <NativeTabs.Trigger.Icon sf={{ default: 'person.2', selected: 'person.2.fill' }} md="groups" />
        </NativeTabs.Trigger>
        <NativeTabs.Trigger name="offres" hidden={!modules.offres}>
          <NativeTabs.Trigger.Label>{labels.offres}</NativeTabs.Trigger.Label>
          <NativeTabs.Trigger.Icon sf={{ default: 'tag', selected: 'tag.fill' }} md="sell" />
        </NativeTabs.Trigger>
        <NativeTabs.Trigger name="agenda" hidden={!modules.agenda}>
          <NativeTabs.Trigger.Label>Agenda</NativeTabs.Trigger.Label>
          <NativeTabs.Trigger.Icon sf="calendar" md="calendar_month" />
        </NativeTabs.Trigger>
        <NativeTabs.Trigger name="plus">
          <NativeTabs.Trigger.Label>Plus</NativeTabs.Trigger.Label>
          <NativeTabs.Trigger.Icon sf={{ default: 'ellipsis.circle', selected: 'ellipsis.circle.fill' }} md="more_horiz" />
        </NativeTabs.Trigger>
      </NativeTabs>
      {/* Keeps the white clock and battery readable whatever scrolls under the status bar. */}
      <View pointerEvents="none" style={[styles.statusCover, { height: insets.top, backgroundColor: colors.banner }]} />
    </>
  );
}

// Signed in with a login that belongs to another app of the project (e.g. Immopilot).
function NoMembership() {
  const { signOut } = useSession();
  const { colors } = useTheme();
  return (
    <View style={[styles.screen, styles.centered, { backgroundColor: colors.background }]}>
      <Text variant="title" style={styles.center}>
        Aucune association
      </Text>
      <Text tone="secondary" style={styles.center}>
        Ce compte n’est rattaché à aucune association. Pour rejoindre la vôtre, créez un compte avec le code
        d’accès qu’elle vous a communiqué.
      </Text>
      <Button title="Se déconnecter" variant="secondary" onPress={signOut} />
    </View>
  );
}

const styles = StyleSheet.create({
  statusCover: { position: 'absolute', top: 0, left: 0, right: 0 },
  screen: { flex: 1 },
  centered: { justifyContent: 'center', padding: 32, gap: 16 },
  center: { textAlign: 'center' },
});
