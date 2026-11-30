import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { AlertStrip } from '@/components/alert-strip';
import { plural } from '@/lib/format';
import { resumeDuPlanning, usePlanningsOuverts, type PlanningOuvert } from '@/lib/mes-creneaux';
import { useMesEchanges } from '@/lib/echanges-creneaux';
import { placesAReprendre } from '@/lib/remplacement-creneau';
import { useTheme } from '@/theme';

/**
 * Le bandeau des actions où le bureau cherche des bénévoles, en haut des Actus et de l'Agenda :
 * comme celui de la cotisation, il se distingue des événements et reste tant que le planning est
 * ouvert. Rien quand aucun planning n'est ouvert.
 */
export function BesoinDeBras() {
  const plannings = usePlanningsOuverts();
  const avecDesPoles = (plannings.data ?? []).filter((p) => p.poles.length > 0);
  if (!avecDesPoles.length) return null;
  return (
    <View style={styles.bloc}>
      {avecDesPoles.map((planning) => <BandeauDuPlanning key={planning.id} planning={planning} />)}
    </View>
  );
}

/** « 🎄 Marché de Noël · 25 places libres », ou ce qui attend une réponse de la personne. */
function BandeauDuPlanning({ planning }: { planning: PlanningOuvert }) {
  const { colors } = useTheme();
  const { libres, mesCreneaux } = resumeDuPlanning(planning);
  const aReprendre = placesAReprendre(planning).length;
  const echangesRecus = (useMesEchanges().data ?? []).filter((e) => e.action === planning.id && e.sens === 'recu').length;
  // Ce qui attend une réponse passe avant le reste : un échange proposé, puis une place à reprendre.
  const resume = echangesRecus ? plural(echangesRecus, 'échange proposé', 'échanges proposés')
    : aReprendre ? plural(aReprendre, 'place à reprendre', 'places à reprendre')
    : mesCreneaux ? `vous êtes inscrit (${plural(mesCreneaux, 'créneau', 'créneaux')})`
    : libres ? `on a besoin de vous · ${plural(libres, 'place libre', 'places libres')}` : 'complet, merci à tous !';
  return (
    <AlertStrip
      icon="people"
      fond={colors.primary}
      title={`${planning.emoji ? `${planning.emoji} ` : ''}${planning.titre} : ${resume}`}
      hint="Ouvre le planning des bénévoles"
      onPress={() => router.push({ pathname: '/agenda/creneaux/[action]', params: { action: String(planning.id) } })}
    />
  );
}

const styles = StyleSheet.create({
  bloc: { gap: 8, marginTop: 12 },
});
