import { router } from 'expo-router';
import { RefreshControl, ScrollView, StyleSheet } from 'react-native';

import { ListRow, ListSection } from '@/components/ui/list';
import { EmptyState, ErrorState, LoadingState } from '@/components/ui/states';
import { usePullToRefresh } from '@/hooks/use-pull-to-refresh';
import { useMesActionsDEquipe, type MonActionDEquipe } from '@/lib/actions-d-equipe';
import { formatPeriode } from '@/lib/periode';

/** « 2 à faire, dont 1 en retard » ; « Tout est fait » ; avec la date de l'action devant. */
function resumeDeLAction(action: MonActionDEquipe): string {
  const quand = action.date_action ? formatPeriode({ date: action.date_action, date_fin: action.date_fin }) : null;
  const taches = !action.a_faire ? 'Tout est fait'
    : `${action.a_faire} à faire${action.en_retard ? `, dont ${action.en_retard} en retard` : ''}`;
  return [quand, taches].filter(Boolean).join(' · ');
}

/** Les actions où le bureau m'a confié une tâche : un toucher ouvre l'action entière. */
export default function MesActionsScreen() {
  const actions = useMesActionsDEquipe();
  const { refreshing, onRefresh } = usePullToRefresh(actions.refetch);
  return (
    <ScrollView contentInsetAdjustmentBehavior="automatic" contentContainerStyle={styles.content}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}>
      {actions.isPending ? <LoadingState />
        : actions.isError ? <ErrorState onRetry={actions.refetch} />
        : !actions.data.length ? <EmptyState icon="clipboard" title="Aucune action pour vous" message="Quand le bureau vous confiera une tâche, l’action apparaîtra ici." />
        : (
          <ListSection>
            {actions.data.map((action) => (
              <ListRow key={action.id} icon={action.emoji ? undefined : 'clipboard'} title={`${action.emoji ? `${action.emoji} ` : ''}${action.titre}`}
                subtitle={resumeDeLAction(action)}
                onPress={() => router.push({ pathname: '/plus/mes-actions/[id]', params: { id: String(action.id) } })} />
            ))}
          </ListSection>
        )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({ content: { padding: 16, gap: 16 } });
