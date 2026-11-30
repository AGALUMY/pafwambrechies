import { StyleSheet, View } from 'react-native';

import { ChipBar } from '@/components/ui/chip-bar';
import { jourCourt, placesLibresDuJour, type PlanningOuvert } from '@/lib/mes-creneaux';

type Props = { planning: PlanningOuvert; jours: string[]; jourChoisi: string; onChoisir: (jour: string) => void };

/** Une pastille par jour de l'action, avec ses places libres (« sam. 12 · 5 ») ; rien pour une action d'un jour. */
export function JoursDuPlanningMembre({ planning, jours, jourChoisi, onChoisir }: Props) {
  if (jours.length < 2) return null;
  const etiquettes = jours.map((jour) => {
    const libres = placesLibresDuJour(planning, jour);
    return { jour, etiquette: `${jourCourt(jour)} · ${libres ? libres : '✓'}` };
  });
  const choisie = etiquettes.find((e) => e.jour === jourChoisi)?.etiquette ?? etiquettes[0].etiquette;
  return (
    <View style={styles.bloc}>
      <ChipBar options={etiquettes.map((e) => e.etiquette)} value={choisie}
        onChange={(etiquette) => onChoisir(etiquettes.find((e) => e.etiquette === etiquette)!.jour)} />
    </View>
  );
}

const styles = StyleSheet.create({
  bloc: { marginHorizontal: -16 },
});
