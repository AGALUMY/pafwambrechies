import { router } from 'expo-router';
import type { ReactNode } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { BandPill, BrandBand } from '@/components/brand-band';
import { AssociationBanner, associationName } from '@/components/association';
import { CotisationRow } from '@/components/cotisation-banner';
import { Avatar } from '@/components/ui/avatar';
import { Icon, type IconName } from '@/components/ui/icon';
import { ListRow, ListSection } from '@/components/ui/list';
import { Text } from '@/components/ui/text';
import { useBureauUnread } from '@/lib/bureau-chat';
import { fullName } from '@/lib/format';
import { openTour } from '@/lib/tour';
import { useMember } from '@/lib/session';
import { useTenantConfig } from '@/lib/tenant-config';
import { useBandListStyle, useTheme } from '@/theme';
import { useMargeDeLecture } from '@/components/zone-de-lecture';
import { useEspaceSousOnglets } from '@/hooks/use-espace-sous-onglets';
import { useMesTaches } from '@/hooks/use-mes-taches';
import { phraseDeMesTaches } from '@/lib/mes-taches';
import { useMesActionsDEquipe } from '@/lib/actions-d-equipe';

// Three kinds of things, kept apart: what the association offers beyond the tabs ("Communauté",
// in its color), the member's own settings ("Mon espace", in grey, opened by their name), and the
// bureau's tools, on a dark block of their own that only the bureau and the admins see.
export default function PlusScreen() {
  const espaceSousOnglets = useEspaceSousOnglets();
  const marges = useMargeDeLecture();
  const { profile, isBureau, isPlatformAdmin, branding } = useMember();
  const bandStyle = useBandListStyle();
  const name = fullName(profile.prenom, profile.nom) || profile.email || 'Mon compte';
  const unread = useBureauUnread();
  return (
    <ScrollView style={bandStyle} contentInsetAdjustmentBehavior="never" contentContainerStyle={{ paddingBottom: espaceSousOnglets - 40, paddingLeft: marges.gauche, paddingRight: marges.droite }}>
      <BrandBand dansLaListe title="Plus" subtitle="Mon espace">
        <BandPill label={associationName(branding)} />
      </BrandBand>
      <View style={styles.content}>
        <AssociationBanner />

        <CarteProfil name={name} onPress={() => router.push('/plus/compte')} />

        <SectionCommunaute />

        <SectionMonEspace />

        {(isBureau || isPlatformAdmin) && (
          <BureauBlock>
            {isBureau && (
              <>
                <BureauRow
                  icon="comment"
                  title="Discussion du bureau"
                  subtitle={unread.total ? `${unread.total} message${unread.total > 1 ? 's' : ''} non lu${unread.total > 1 ? 's' : ''}` : 'Échanger entre membres du bureau'}
                  badge={unread.total}
                  onPress={() => router.push('/plus/bureau/discussion')}
                />
                <LigneDuPilotage />
                <BureauRow
                  icon="shield"
                  title="Administration"
                  subtitle="Actus, offres, agenda, annuaire, sondages"
                  onPress={() => router.push('/plus/admin')}
                />
              </>
            )}
            {isPlatformAdmin && (
              <BureauRow
                icon="people"
                title="Changer d’association"
                subtitle={associationName(branding)}
                onPress={() => router.push('/plus/associations')}
              />
            )}
          </BureauBlock>
        )}
      </View>
    </ScrollView>
  );
}

/** Les réglages et contributions de l'adhérent ; « Mes actions » en tête dès qu'on lui a confié une tâche. */
function SectionMonEspace() {
  const { isBureau } = useMember();
  const { modules } = useTenantConfig();
  const { colors } = useTheme();
  return (
    <ListSection title="Mon espace" fond={colors.fondEspace}>
      {!isBureau && <LigneDeMesActions />}
      {modules.annuaire && (
        <ListRow
          neutral
          icon="people"
          title="Ma fiche annuaire"
          subtitle="Photo, coordonnées, description"
          onPress={() => router.push('/plus/ma-fiche')}
        />
      )}
      <ListRow
        neutral
        icon="newspaper"
        title="Mes actus"
        subtitle="Proposer une actu aux adhérents"
        onPress={() => router.push('/plus/mes-actus')}
      />
      {modules.offres && (
        <ListRow
          neutral
          icon="tag"
          title="Mes offres"
          subtitle="Proposer une offre aux adhérents"
          onPress={() => router.push('/plus/mes-offres')}
        />
      )}
      <CotisationRow />
      <ListRow neutral icon="info" title="Visite guidée" subtitle="Revoir la présentation de l’application" onPress={openTour} />
      <ListRow
        neutral
        icon="lightbulb"
        title="Un bug ? Une idée ?"
        subtitle="Écrire à l’équipe d’Allianceo"
        onPress={() => router.push('/plus/retour')}
      />
    </ListSection>
  );
}

/**
 * « Mes actions », pour un adhérent à qui le bureau a confié une tâche : il y voit l'action entière.
 * Rien tant qu'on ne lui a rien confié. (Le bureau, lui, a le Pilotage.)
 */
function LigneDeMesActions() {
  const actions = useMesActionsDEquipe();
  if (!actions.data?.length) return null;
  const aFaire = actions.data.reduce((somme, a) => somme + a.a_faire, 0);
  const enRetard = actions.data.reduce((somme, a) => somme + a.en_retard, 0);
  return (
    <ListRow
      icon="clipboard"
      title="Mes actions"
      subtitle={phraseDeMesTaches({ aFaire, enRetard }) ?? 'Les actions auxquelles vous participez'}
      onPress={() => router.push('/plus/mes-actions')}
    />
  );
}

/** Ce que l'association propose au-delà des onglets : idées, documents, liens. */
function SectionCommunaute() {
  const { modules } = useTenantConfig();
  const { colors } = useTheme();
  if (!modules.idees && !modules.liens && !modules.documents) return null;
  return (
    <ListSection title="Communauté" fond={colors.fondCommunaute}>
      {modules.idees && (
        <ListRow
          icon="lightbulb"
          title="Boîte à idées"
          subtitle="Proposer, soutenir et commenter des idées"
          onPress={() => router.push('/plus/idees')}
        />
      )}
      {modules.documents && (
        <ListRow
          icon="document"
          title="Documents"
          subtitle="Statuts, comptes rendus, règlements…"
          onPress={() => router.push('/plus/documents')}
        />
      )}
      {modules.liens && (
        <ListRow
          icon="link"
          title="Liens utiles"
          subtitle="Les sites de l’association"
          onPress={() => router.push('/plus/liens')}
        />
      )}
    </ListSection>
  );
}

/** Le profil de l'adhérent, encadré à part en haut : son compte et ses notifications, l'essentiel. */
function CarteProfil({ name, onPress }: { name: string; onPress: () => void }) {
  const { colors } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Mon compte, ${name}`}
      onPress={onPress}
      style={({ pressed }) => [
        styles.profile,
        { backgroundColor: pressed ? colors.fill : colors.card, borderColor: colors.primary },
      ]}>
      <Avatar name={name} size={46} round />
      <View style={styles.flex}>
        <Text variant="headline">{name}</Text>
        <Text variant="footnote" tone="secondary" numberOfLines={1}>
          Mon compte et notifications
        </Text>
      </View>
      <Icon name="chevron" size={14} color={colors.textSecondary} />
    </Pressable>
  );
}

/** The bureau's tools, on the association's dark color, so nobody takes them for a member's settings. */
function BureauBlock({ children }: { children: ReactNode }) {
  const { colors } = useTheme();
  return (
    <View style={[styles.bureau, { backgroundColor: colors.banner }]}>
      <View style={styles.bureauHead}>
        <View style={styles.bureauBadge}>
          <Icon name="shield" size={15} color="#FFFFFF" />
        </View>
        <View style={styles.flex}>
          <Text variant="headline" style={styles.white}>
            Espace bureau
          </Text>
          <Text variant="footnote" style={styles.whiteSoft}>
            Visible uniquement par le bureau et les administrateurs
          </Text>
        </View>
      </View>
      <View style={styles.bureauRows}>{children}</View>
    </View>
  );
}

/** « Pilotage bureau », avec une pastille quand des tâches attendent : rouge s'il y en a en retard. */
function LigneDuPilotage() {
  const mesTaches = useMesTaches();
  return (
    <BureauRow
      icon="clipboard"
      title="Pilotage bureau"
      subtitle={phraseDeMesTaches(mesTaches) ?? 'Actions et tâches du bureau'}
      badge={mesTaches.aFaire}
      estUrgent={mesTaches.enRetard > 0}
      onPress={() => router.push('/plus/bureau')}
    />
  );
}

function BureauRow({
  icon,
  title,
  subtitle,
  badge,
  estUrgent,
  onPress,
}: {
  icon: IconName;
  title: string;
  subtitle?: string;
  badge?: number;
  estUrgent?: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => [styles.bureauRow, pressed && { backgroundColor: 'rgba(255,255,255,0.22)' }]}>
      <View style={styles.bureauIcon}>
        <Icon name={icon} size={17} color="#FFFFFF" />
      </View>
      <View style={styles.flex}>
        <Text style={styles.white}>{title}</Text>
        {!!subtitle && (
          <Text variant="footnote" style={styles.whiteSoft} numberOfLines={1}>
            {subtitle}
          </Text>
        )}
      </View>
      {!!badge && (
        <View style={[styles.badge, estUrgent && styles.badgeUrgent]}>
          <Text variant="caption" style={[styles.badgeText, estUrgent && styles.badgeTextUrgent]}>
            {badge > 99 ? '99+' : badge}
          </Text>
        </View>
      )}
      <Icon name="chevron" size={14} color="rgba(255,255,255,0.7)" />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  content: { padding: 16, paddingTop: 20, gap: 24, paddingBottom: 40 },
  flex: { flex: 1, gap: 2 },
  profile: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingVertical: 14, borderRadius: 16, borderWidth: 1.5 },
  bureau: { borderRadius: 20, padding: 14, gap: 12 },
  bureauHead: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 4, paddingTop: 2 },
  bureauBadge: {
    width: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: 'rgba(251,191,36,0.9)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  bureauRows: { gap: 8 },
  bureauRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 12,
    paddingVertical: 12,
    borderRadius: 14,
    backgroundColor: 'rgba(255,255,255,0.12)',
  },
  bureauIcon: {
    width: 30,
    height: 30,
    borderRadius: 8,
    backgroundColor: 'rgba(255,255,255,0.18)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  badge: {
    minWidth: 22,
    height: 22,
    borderRadius: 11,
    paddingHorizontal: 6,
    backgroundColor: '#FBBF24',
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeText: { color: '#1F2937', fontWeight: '800' },
  badgeUrgent: { backgroundColor: '#DC2626' },
  badgeTextUrgent: { color: '#FFFFFF' },
  white: { color: '#FFFFFF' },
  whiteSoft: { color: 'rgba(255,255,255,0.75)' },
});
