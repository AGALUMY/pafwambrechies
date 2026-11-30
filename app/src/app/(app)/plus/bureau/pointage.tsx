import { Stack, useLocalSearchParams } from 'expo-router';

import { FormScreen } from '@/components/form-screen';
import { TrancheDuPointage } from '@/components/pointage';
import { EmptyState, ErrorState, LoadingState } from '@/components/ui/states';
import { Text } from '@/components/ui/text';
import { messageDuPlanning, planningDuJour, useModifierLePlanning, usePlanning } from '@/lib/planning';
import { jourLocal, phraseDuPointage, resumeDuPointage, tranchesAPointer } from '@/lib/pointage';

/**
 * Le jour J, sur le téléphone du responsable : qui est vraiment venu. Un toucher par personne,
 * rangées par heure d'arrivée ; sans pointage, l'inscription compte comme tenue.
 */
export default function PointageScreen() {
  const { action, jour } = useLocalSearchParams<{ action: string; jour?: string }>();
  const actionId = Number(action);
  const planning = usePlanning(actionId);
  const modification = useModifierLePlanning(actionId);

  if (planning.isPending) return <LoadingState />;
  if (planning.isError) return <ErrorState onRetry={planning.refetch} />;
  // Sur plusieurs jours, on pointe le jour demandé (par défaut aujourd'hui) : les autres jours ont leur propre pointage.
  const duJour = planningDuJour(planning.data, jour ?? jourLocal());
  const inscrits = duJour.inscrits;
  if (!inscrits.length) return <EmptyState title="Personne à pointer" message="Aucun inscrit ce jour-là." />;
  return (
    <>
      <Stack.Screen options={{ title: 'Pointage' }} />
      <FormScreen>
        <Text variant="headline" accessibilityLiveRegion="polite">{phraseDuPointage(resumeDuPointage(inscrits))}</Text>
        <Text variant="footnote" tone="secondary">Touchez « Venu » ou « Absent ». Retouchez pour annuler. Sans pointage, la personne compte comme venue.</Text>
        {modification.isError && <Text tone="danger" accessibilityLiveRegion="polite">{messageDuPlanning(modification.error)}</Text>}
        {/* Chaque pôle a sa durée de créneau : on range par heure d'arrivée (« À 10 h »). */}
        {tranchesAPointer(duJour, 0).map((tranche) => (
          <TrancheDuPointage key={tranche.heure} tranche={{ ...tranche, libelle: `À ${tranche.libelle.split(' – ')[0]}` }} enCours={modification.isPending}
            onPointer={(inscrit, presence) => modification.mutate({ type: 'pointer', inscrit, presence })} />
        ))}
      </FormScreen>
    </>
  );
}
