import * as Haptics from 'expo-haptics';
import { Platform, Pressable, StyleSheet, View } from 'react-native';

import { Icon } from '@/components/ui/icon';
import { Text } from '@/components/ui/text';
import { useCocherMaTache } from '@/lib/actions-d-equipe';
import { showMessage } from '@/lib/confirm';
import type { TacheDEquipe } from '@/lib/etapes-d-equipe';
import { formatDayShort, todayISO } from '@/lib/format';
import { useTheme } from '@/theme';

const FAITE = 'Terminé';

/**
 * Une tâche de l'action vue par son équipe : qui s'en occupe et pour quand. Une case à cocher
 * seulement sur MES tâches ; celles des autres se lisent, sans case.
 */
export function TacheDEquipeLigne({ tache, moi }: { tache: TacheDEquipe; moi: string }) {
  const { colors } = useTheme();
  const cocher = useCocherMaTache();
  const estMienne = tache.responsable === moi;
  const estFaite = tache.statut === FAITE;
  const estEnRetard = !estFaite && !!tache.echeance && tache.echeance < todayISO();
  const details = [estMienne ? 'Vous' : tache.personne || 'Personne', tache.echeance && formatDayShort(tache.echeance)].filter(Boolean).join(' · ');

  function basculer() {
    if (Platform.OS !== 'web') {
      if (estFaite) Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      else Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    }
    cocher.mutate({ id: tache.id, faite: !estFaite }, { onError: () => showMessage('Modification impossible', 'Vérifiez votre connexion.') });
  }

  return (
    <View style={[styles.ligne, estMienne && { backgroundColor: colors.primarySoft }]}>
      {estMienne ? (
        <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: estFaite }} accessibilityLabel={tache.libelle} hitSlop={10} disabled={cocher.isPending} onPress={basculer}>
          <Icon name={estFaite ? 'checkCircle' : 'circle'} size={24} color={estFaite ? colors.success : colors.primary} />
        </Pressable>
      ) : (
        <Icon name={estFaite ? 'checkCircle' : 'circle'} size={24} color={estFaite ? colors.success : colors.fill} />
      )}
      <View style={styles.textes}>
        <Text style={estFaite && { textDecorationLine: 'line-through', color: colors.textSecondary }}>{tache.libelle}</Text>
        <Text variant="footnote" style={{ color: estEnRetard ? colors.danger : colors.textSecondary }}>
          {estEnRetard ? `En retard · ${details}` : details}
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  ligne: { flexDirection: 'row', alignItems: 'flex-start', gap: 10, paddingVertical: 10, paddingHorizontal: 12, borderRadius: 12 },
  textes: { flex: 1, gap: 2 },
});
