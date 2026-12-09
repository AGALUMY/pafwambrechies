import { Stack, useLocalSearchParams } from 'expo-router';
import { RefreshControl, ScrollView, StyleSheet, View } from 'react-native';

import { TacheDEquipeLigne } from '@/components/tache-d-equipe';
import { EmptyState, ErrorState, LoadingState } from '@/components/ui/states';
import { Text } from '@/components/ui/text';
import { usePullToRefresh } from '@/hooks/use-pull-to-refresh';
import { useActionDEquipe, type ActionDEquipe } from '@/lib/actions-d-equipe';
import { phraseDeMesTachesDansLAction, rangerParEtapes } from '@/lib/etapes-d-equipe';
import { formatDayShort, todayISO } from '@/lib/format';
import { formatPeriode } from '@/lib/periode';
import { useMember } from '@/lib/session';

/** Une action vue par son équipe : ses étapes dans l'ordre, qui fait quoi, et mes tâches à cocher. */
export default function ActionDEquipeScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const action = useActionDEquipe(Number(id));
  const { refreshing, onRefresh } = usePullToRefresh(action.refetch);
  if (action.isPending) return <LoadingState />;
  if (action.isError) return <ErrorState onRetry={action.refetch} />;
  if (!action.data) return <EmptyState icon="clipboard" title="Action indisponible" message="Vous n’avez plus de tâche dans cette action." />;
  return (
    <ScrollView contentInsetAdjustmentBehavior="automatic" contentContainerStyle={styles.content}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}>
      <Stack.Screen options={{ title: action.data.action.titre }} />
      <EnTeteDeLAction donnees={action.data} />
      <EtapesDeLAction donnees={action.data} />
    </ScrollView>
  );
}

function EnTeteDeLAction({ donnees }: { donnees: ActionDEquipe }) {
  const { profile } = useMember();
  const { action } = donnees;
  const quand = action.date_action ? formatPeriode({ date: action.date_action, date_fin: action.date_fin }) : null;
  return (
    <View style={styles.entete}>
      <Text variant="title">{action.emoji ? `${action.emoji} ` : ''}{action.titre}</Text>
      {!!quand && <Text tone="secondary">{quand}</Text>}
      {!!action.referent && <Text variant="footnote" tone="secondary">Référent : {action.referent}</Text>}
      <Text variant="headline">{phraseDeMesTachesDansLAction(donnees.taches, profile.id, todayISO())}</Text>
    </View>
  );
}

function EtapesDeLAction({ donnees }: { donnees: ActionDEquipe }) {
  const { profile } = useMember();
  return rangerParEtapes(donnees.etapes, donnees.taches).map(({ etape, taches, faites }) => (
    <View key={etape.id} style={styles.etape}>
      <View style={styles.etapeTete}>
        <Text variant="headline">{etape.nom}</Text>
        <Text variant="footnote" tone="secondary">
          {[etape.echeance && `à finir pour le ${formatDayShort(etape.echeance)}`, `${faites}/${taches.length} faite${faites > 1 ? 's' : ''}`].filter(Boolean).join(' · ')}
        </Text>
      </View>
      {taches.map((tache) => <TacheDEquipeLigne key={tache.id} tache={tache} moi={profile.id} />)}
    </View>
  ));
}

const styles = StyleSheet.create({
  content: { padding: 16, gap: 20, paddingBottom: 40 },
  entete: { gap: 4 },
  etape: { gap: 4 },
  etapeTete: { gap: 2, marginBottom: 4 },
});
