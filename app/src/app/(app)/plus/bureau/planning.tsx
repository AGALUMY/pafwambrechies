import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Linking } from 'react-native';

import { BilletDeCreneau } from '@/components/billet-de-creneau';
import { FormScreen } from '@/components/form-screen';
import { EnteteDuPlanning, ListeDesTrous } from '@/components/planning-trous';
import { BilanDeLaJournee, EntreeDuPointage } from '@/components/pointage';
import { ChipBar } from '@/components/ui/chip-bar';
import { ListRow, ListSection } from '@/components/ui/list';
import { EmptyState, ErrorState, LoadingState } from '@/components/ui/states';
import { Text } from '@/components/ui/text';
import { confirmAction } from '@/lib/confirm';
import { billetsDeLaPersonne, creneauxDesPoles, messageDeRelance, trousDesPoles } from '@/lib/creneaux';
import { formatDayLong } from '@/lib/format';
import { jourAOuvrir, jourCourt } from '@/lib/mes-creneaux';
import { useDerniereRelance } from '@/lib/relance';
import { messageDuPlanning, planningDuJour, useModifierLePlanning, usePlanning, type Inscrit, type Planning } from '@/lib/planning';
import { estActionPassee, jourLocal, peutPointer } from '@/lib/pointage';
import { useMember } from '@/lib/session';

/** Les jours et les pôles se préparent dans l'espace bureau : chaque pôle a son formulaire, plus à l'aise sur un ordinateur. */
const ouvrirDansLEspaceBureau = (actionId: number) => Linking.openURL(`https://admin.monallianceo.fr/#planning?action=${actionId}`);

/**
 * Le planning des présences d'une action, sur le téléphone d'un membre du bureau : une pastille
 * par jour, ce qui manque ce jour-là (avec « Je viens »), ses créneaux, et le pointage le jour J.
 * Préparer les jours et les pôles se fait dans l'espace bureau.
 */
export default function PlanningScreen() {
  const { action, titre } = useLocalSearchParams<{ action: string; titre?: string }>();
  const actionId = Number(action);
  const planning = usePlanning(actionId);
  const modification = useModifierLePlanning(actionId);
  const [jourChoisi, setJourChoisi] = useState<string | null>(null);

  if (planning.isPending) return <LoadingState />;
  if (planning.isError) return <ErrorState onRetry={planning.refetch} />;
  const { jours, poles } = planning.data;
  const jour = jourChoisi && jours.includes(jourChoisi) ? jourChoisi : jourAOuvrir(jours, jourLocal());
  return (
    <>
      <Stack.Screen options={{ title: titre || 'Planning' }} />
      <FormScreen>
        {modification.isError && <Text tone="danger" accessibilityLiveRegion="polite">{messageDuPlanning(modification.error)}</Text>}
        {!poles.length
          ? <EmptyState icon="calendar" title="Pas encore de planning" message="Préparez les jours et les pôles dans l’espace bureau, sur un ordinateur." />
          : <>
              <PastillesDesJours jours={jours} jour={jour} onChoisir={setJourChoisi} />
              <JourneeDuPlanning actionId={actionId} planning={planning.data} jour={jour} />
            </>}
        <ListSection>
          <ListRow icon="external" title="Préparer les jours et les pôles" subtitle="Dans l’espace bureau (admin.monallianceo.fr)" onPress={() => ouvrirDansLEspaceBureau(actionId)} />
        </ListSection>
      </FormScreen>
    </>
  );
}

function PastillesDesJours({ jours, jour, onChoisir }: { jours: string[]; jour: string; onChoisir: (jour: string) => void }) {
  if (jours.length < 2) return null;
  const etiquettes = new Map(jours.map((j) => [jourCourt(j), j]));
  return <ChipBar options={[...etiquettes.keys()]} value={jourCourt(jour)} onChange={(etiquette) => onChoisir(etiquettes.get(etiquette)!)} />;
}

const VUES = ['Ce qui manque', 'Tous les créneaux'] as const;

/** Un jour : passé, le bilan et le pointage ; sinon ce qui manque, prévenir les membres, ses créneaux. */
function JourneeDuPlanning({ actionId, planning, jour }: { actionId: number; planning: Planning; jour: string }) {
  const { profile } = useMember();
  const modification = useModifierLePlanning(actionId);
  const derniereRelance = useDerniereRelance(actionId);
  const [vue, setVue] = useState<(typeof VUES)[number]>('Ce qui manque');
  const duJour = planningDuJour(planning, jour);
  const trous = trousDesPoles(duJour.poles, duJour.inscrits, profile.id);
  const toutLAction = trousDesPoles(planning.poles, planning.inscrits, profile.id);
  if (estActionPassee(jour, jourLocal())) {
    return (
      <>
        <Text variant="subhead" tone="secondary">{formatDayLong(jour)}</Text>
        <BilanDeLaJournee actionId={actionId} jour={jour} inscrits={duJour.inscrits} />
      </>
    );
  }
  async function seRetirer(inscrit: Inscrit) {
    const ok = await confirmAction({ title: 'Vous ne pouvez plus venir ?', message: 'La place redeviendra libre.', confirmLabel: 'Me désinscrire', destructive: true });
    if (ok) modification.mutate({ type: 'je-me-retire', inscrit });
  }
  return (
    <>
      <EnteteDuPlanning trous={toutLAction} ouvert={planning.ouvert} modifier={modification.mutate} enCours={modification.isPending}
        derniereRelance={derniereRelance.data ?? null}
        onPrevenir={() => router.push({ pathname: '/plus/bureau/relance', params: {
          action: String(actionId), ouvert: planning.ouvert ? '1' : '0',
          message: messageDeRelance(planning.titre, formatDayLong(planning.date).toLowerCase(), toutLAction, 60),
        } })} />
      <Text variant="subhead" tone="secondary">{formatDayLong(jour)}</Text>
      {billetsDeLaPersonne(duJour.poles, duJour.inscrits, profile.id).map(({ inscrit, nomDuPole, avec }) => (
        <BilletDeCreneau key={inscrit.id} nomDuPole={nomDuPole} heure={inscrit.debut}
          dureeMinutes={duJour.poles.find((p) => p.id === inscrit.pole_id)?.horaires?.dureeMinutes ?? 60}
          autres={avec.length} estNouveau={false} enCours={modification.isPending} onLiberer={() => seRetirer(inscrit)} compact />
      ))}
      {peutPointer(jour, jourLocal()) && <EntreeDuPointage actionId={actionId} jour={jour} inscrits={duJour.inscrits} />}
      <ChipBar options={VUES} value={vue} onChange={setVue} />
      <ListeDesTrous actionId={actionId} planning={duJour} moi={profile.id} modifier={modification.mutate}
        trous={vue === 'Ce qui manque' ? trous : creneauxDesPoles(duJour.poles, duJour.inscrits, profile.id)} />
    </>
  );
}
