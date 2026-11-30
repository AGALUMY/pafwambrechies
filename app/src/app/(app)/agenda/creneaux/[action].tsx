import * as Haptics from 'expo-haptics';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Platform, ScrollView, StyleSheet, View } from 'react-native';

import { BilletDeCreneau } from '@/components/billet-de-creneau';
import { EchangesDuPlanning } from '@/components/echanges-du-planning';
import { PastilleDeCreneau } from '@/components/pastille-de-creneau';
import { PlacesAReprendre, useGestesDuBillet } from '@/components/places-a-reprendre';
import { Button } from '@/components/ui/button';
import { EmptyState, ErrorState, LoadingState } from '@/components/ui/states';
import { Text } from '@/components/ui/text';
import { useEspaceSousOnglets } from '@/hooks/use-espace-sous-onglets';
import { libelleDeTranche } from '@/lib/creneaux';
import { formatDayLong, todayISO } from '@/lib/format';
import { JoursDuPlanningMembre } from '@/components/jours-du-planning-membre';
import { billetsDuPlanning, casesDuPole, horairesDuPole, jourAOuvrir, joursDuPlanning, polesDuJour, useMonCreneau, usePlanningsOuverts, type PlanningOuvert } from '@/lib/mes-creneaux';
import { messageDuPlanning } from '@/lib/planning';
import { useTheme } from '@/theme';

type Choix = { pole: number; nomDuPole: string; heure: string; dureeMinutes: number };

/** Le planning d'une action ouverte aux membres : toucher un créneau libre, puis « Je prends ce créneau ». */
export default function CreneauxDeLActionScreen() {
  const { action } = useLocalSearchParams<{ action: string }>();
  const plannings = usePlanningsOuverts();
  const planning = plannings.data?.find((p) => p.id === Number(action));
  // Ouvert depuis une notification ou un lien : la liste gardée en mémoire peut dater d'avant
  // l'ouverture du planning. On la relit une fois avant de dire qu'il n'est plus ouvert.
  const dejaRelu = useRef(false);
  useEffect(() => {
    if (!plannings.data || planning || dejaRelu.current) return;
    dejaRelu.current = true;
    plannings.refetch();
  }, [plannings, planning]);

  let contenu;
  if (planning?.poles.length) contenu = <ChoixDuCreneau planning={planning} />;
  else if (plannings.isPending || (!planning && plannings.isFetching)) contenu = <LoadingState />;
  else if (plannings.isError) contenu = <ErrorState onRetry={plannings.refetch} />;
  else if (planning) contenu = <EmptyState icon="calendar" title="Le planning n’est pas encore prêt" message="Le bureau prépare les créneaux : revenez un peu plus tard." />;
  else contenu = <EmptyState icon="calendar" title="Ce planning n’est plus ouvert" message="L’action est peut-être passée, ou le bureau l’a refermé." />;
  return (
    <>
      <Stack.Screen options={{ headerShown: true, title: planning?.titre ?? 'Planning' }} />
      {contenu}
    </>
  );
}

function ChoixDuCreneau({ planning }: { planning: PlanningOuvert }) {
  const { colors } = useTheme();
  const espaceSousOnglets = useEspaceSousOnglets();
  // Plusieurs créneaux d'un coup : on les touche un par un, puis « Je prends ces 3 créneaux ».
  const [choix, setChoix] = useState<Choix[]>([]);
  const [nouvelle, setNouvelle] = useState<number | null>(null);
  const jours = joursDuPlanning(planning);
  const [jour, setJour] = useState(() => jourAOuvrir(jours, todayISO()));
  const { prendre, liberer } = useMonCreneau();
  const gestes = useGestesDuBillet(planning, (billet) => liberer.mutate(billet.inscription));
  const erreur = prendre.error ?? liberer.error ?? gestes.erreur;

  const estChoisi = (pole: number, heure: string) => choix.some((c) => c.pole === pole && c.heure === heure);
  // Toucher un créneau l'ajoute au choix, le retoucher l'enlève ; le message d'avant s'efface.
  function basculer(c: Choix) {
    prendre.reset();
    liberer.reset();
    setChoix((avant) => (estChoisi(c.pole, c.heure) ? avant.filter((x) => !(x.pole === c.pole && x.heure === c.heure)) : [...avant, c]));
  }
  /** Prend les créneaux un par un : ceux qui passent sont gardés, un refus (complet, déjà pris) s'affiche. */
  async function prendreLesCreneaux(lesChoix: Choix[]) {
    const restants: Choix[] = [];
    for (const c of lesChoix) {
      try {
        setNouvelle(await prendre.mutateAsync({ pole: c.pole, heure: c.heure }));
      } catch {
        restants.push(c);
      }
    }
    if (restants.length < lesChoix.length && Platform.OS !== 'web') Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    setChoix(restants);
  }
  function reprendreLaPlace(inscription: number) {
    gestes.reprendre.mutate(inscription, {
      onSuccess: () => { if (Platform.OS !== 'web') Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success); },
    });
  }

  const billets = billetsDuPlanning(planning).filter((b) => b.jour === jour);
  return (
    <View style={[styles.ecran, { backgroundColor: colors.background }]}>
      <ScrollView contentContainerStyle={styles.contenu}>
        <JoursDuPlanningMembre planning={planning} jours={jours} jourChoisi={jour} onChoisir={setJour} />
        <Text variant="subhead" tone="secondary">{formatDayLong(jour)}</Text>
        {billets.map((billet) => (
          <BilletDeCreneau key={billet.inscription} nomDuPole={billet.nomDuPole} heure={billet.heure} dureeMinutes={billet.dureeMinutes}
            autres={billet.autres} estNouveau={billet.inscription === nouvelle} enCours={liberer.isPending || gestes.enCours}
            onLiberer={() => gestes.nePlusVenir(billet)} remplacantRecherche={billet.remplacantRecherche}
            onPartager={() => gestes.partager(billet)} onRevenir={() => gestes.revenir(billet)}
            onEchanger={() => router.push({ pathname: '/agenda/creneaux/echange', params: { action: String(planning.id), inscription: String(billet.inscription) } })} />
        ))}
        <EchangesDuPlanning planning={planning} />
        <PlacesAReprendre planning={planning} enCours={gestes.enCours} onReprendre={reprendreLaPlace} />
        <Text variant="headline">{billets.length ? 'Donner encore un coup de main' : 'Choisissez votre créneau'}</Text>
        {polesDuJour(planning, jour).map((pole) => {
          const cases = casesDuPole(planning, pole).filter((c) => c.etat !== 'vous');
          if (!cases.length) return null;
          const horaires = horairesDuPole(pole, planning);
          return (
            <View key={pole.id} style={styles.pole}>
              <Text variant="footnote" tone="secondary" style={styles.nomDuPole}>{pole.nom.toUpperCase()}</Text>
              <View style={styles.pastilles}>
                {cases.map((c) => (
                  <PastilleDeCreneau key={c.heure} creneau={c} dureeMinutes={horaires.dureeMinutes}
                    estChoisi={estChoisi(pole.id, c.heure)}
                    onChoisir={() => basculer({ pole: pole.id, nomDuPole: pole.nom, heure: c.heure, dureeMinutes: horaires.dureeMinutes })} />
                ))}
              </View>
            </View>
          );
        })}
      </ScrollView>
      <View style={[styles.pied, { backgroundColor: colors.card, borderTopColor: colors.separator, paddingBottom: espaceSousOnglets }]}>
        {erreur && <Text tone="danger" accessibilityLiveRegion="polite">{messageDuPlanning(erreur)}</Text>}
        <ActionDuChoix choix={choix} enCours={prendre.isPending} onPrendre={() => prendreLesCreneaux(choix)} />
      </View>
    </View>
  );
}

type PropsDAction = { choix: Choix[]; enCours: boolean; onPrendre: () => void };

/** Le bouton du bas suit les créneaux touchés ; ses propres créneaux se libèrent depuis leur billet. */
function ActionDuChoix({ choix, enCours, onPrendre }: PropsDAction) {
  if (!choix.length) return <Text tone="secondary" style={styles.aide}>Touchez un ou plusieurs créneaux libres pour vous inscrire.</Text>;
  const resume = choix.length === 1
    ? `${choix[0].nomDuPole}, ${libelleDeTranche(choix[0].heure, choix[0].dureeMinutes)}`
    : `${choix.length} créneaux choisis · touchez-en un pour le retirer`;
  return (
    <>
      <Text variant="subhead" style={styles.aide}>{resume}</Text>
      <Button title={choix.length === 1 ? 'Je prends ce créneau' : `Je prends ces ${choix.length} créneaux`} loading={enCours} onPress={onPrendre} />
    </>
  );
}

const styles = StyleSheet.create({
  ecran: { flex: 1 },
  contenu: { padding: 16, gap: 16, paddingBottom: 32 },
  pole: { gap: 8 },
  nomDuPole: { fontWeight: '600', letterSpacing: 0.5 },
  pastilles: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  pied: { paddingHorizontal: 16, paddingTop: 12, gap: 8, borderTopWidth: StyleSheet.hairlineWidth },
  aide: { textAlign: 'center' },
});
