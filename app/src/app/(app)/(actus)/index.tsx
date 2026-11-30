import { useState } from 'react';
import { ActivityIndicator, RefreshControl, StyleSheet, View } from 'react-native';
import Animated, { LinearTransition } from 'react-native-reanimated';

import { useMargeDeLecture } from '@/components/zone-de-lecture';
import { useEspaceSousOnglets } from '@/hooks/use-espace-sous-onglets';
import { PushOffer } from '@/components/association';
import { BesoinDeBras } from '@/components/besoin-de-bras';
import { CotisationBanner } from '@/components/cotisation-banner';
import { ParticipationBanner } from '@/components/participation-banner';
import { PendingPolls } from '@/components/pending-polls';
import { UpcomingEvents } from '@/components/upcoming-events';
import { BrandBand } from '@/components/brand-band';
import { ActuCard } from '@/components/cards';
import { ChipBar } from '@/components/ui/chip-bar';
import { EmptyState, ErrorState, LoadingState } from '@/components/ui/states';
import { Text } from '@/components/ui/text';
import { usePullToRefresh } from '@/hooks/use-pull-to-refresh';
import { ACTU_CATEGORIES } from '@/lib/categories';
import { useActus } from '@/lib/data';
import { useReadActus } from '@/lib/read-actus';
import { useMember } from '@/lib/session';
import { useTheme } from '@/theme';

/** "Bonjour Andy" in the morning and afternoon, "Bonsoir Andy" from 6 pm. */
function greeting(firstName: string | null): string {
  const hello = new Date().getHours() >= 18 ? 'Bonsoir' : 'Bonjour';
  return firstName?.trim() ? `${hello} ${firstName.trim()}` : hello;
}

type Category = (typeof ACTU_CATEGORIES)[number];

export default function ActusScreen() {
  const espaceSousOnglets = useEspaceSousOnglets();
  const marges = useMargeDeLecture();
  const [category, setCategory] = useState<Category>('Tous');
  const { branding, profile } = useMember();
  const { colors } = useTheme();
  const actus = useActus(category);
  const { refreshing, onRefresh } = usePullToRefresh(actus.refetch);
  const items = actus.data?.pages.flat() ?? [];
  const { isRead } = useReadActus();
  // Unread news first (newest first), then the ones already read, shrunk to one line.
  const unread = items.filter((a) => !isRead(a.id));
  const read = items.filter((a) => isRead(a.id));
  const sorted = [...unread, ...read];

  // The band (title, greeting, filters) and the dues reminder stay on screen: only the feed scrolls.
  return (
    <View style={[styles.screen, { backgroundColor: colors.background }]}>
      <View style={styles.fixed}>
        <BrandBand
          subtitle={greeting(profile.prenom)}
          title={(branding?.tenant_name ?? branding?.name ?? 'Actus').toUpperCase()}>
          <ChipBar onBand options={ACTU_CATEGORIES} value={category} onChange={setCategory} />
        </BrandBand>
        <View style={{ paddingLeft: marges.gauche, paddingRight: marges.droite }}>
          <CotisationBanner />
          <BesoinDeBras />
        </View>
      </View>
      <Animated.FlatList
        style={styles.list}
        data={sorted}
        keyExtractor={(item) => String(item.id)}
        itemLayoutAnimation={LinearTransition.duration(250)}
        renderItem={({ item, index }) => (
          <View>
            {index === unread.length && (
              <Text variant="footnote" tone="secondary" style={styles.readHeader}>
                DÉJÀ LUES
              </Text>
            )}
            <ActuCard actu={item} index={index} />
          </View>
        )}
        contentInsetAdjustmentBehavior="never"
        contentContainerStyle={[styles.content, { paddingBottom: espaceSousOnglets, paddingLeft: marges.gauche, paddingRight: marges.droite }]}
        ItemSeparatorComponent={Gap}
        ListHeaderComponent={
          <View style={styles.header}>
            <ParticipationBanner />
            <PendingPolls />
            <PushOffer />
            {(category === 'Tous' || category === 'Événement') && <UpcomingEvents />}
          </View>
        }
        ListEmptyComponent={
          actus.isPending ? (
            <LoadingState />
          ) : actus.isError ? (
            <ErrorState onRetry={actus.refetch} />
          ) : (
            <EmptyState icon="newspaper" title="Aucune actualité" message="Les publications de votre association apparaîtront ici." />
          )
        }
        ListFooterComponent={actus.isFetchingNextPage ? <ActivityIndicator style={styles.more} /> : undefined}
        onEndReached={() => {
          if (actus.hasNextPage && !actus.isFetchingNextPage) actus.fetchNextPage();
        }}
        onEndReachedThreshold={0.5}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.textSecondary} />}
      />
    </View>
  );
}

function Gap() {
  return <View style={styles.gap} />;
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  fixed: { gap: 16 },
  list: { flex: 1 },
  content: { paddingTop: 16, paddingBottom: 32 },
  header: { gap: 16, marginBottom: 16 },
  gap: { height: 12 },
  more: { marginTop: 16 },
  readHeader: { marginHorizontal: 20, marginTop: 8, marginBottom: 8, fontWeight: '600', letterSpacing: 0.5 },
});
