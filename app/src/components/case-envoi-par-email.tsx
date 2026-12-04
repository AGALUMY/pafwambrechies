import { Switch } from 'react-native';

import { ListRow, ListSection } from '@/components/ui/list';
import { useTheme } from '@/theme';

type Props = { estCoche: boolean; onChanger: (estCoche: boolean) => void; nombre: number | null };

/** « Envoyer aussi par e-mail aux N adhérents », pour ceux qui n'ont pas l'app ou pas les notifications. */
export function CaseEnvoiParEmail({ estCoche, onChanger, nombre }: Props) {
  const { colors } = useTheme();
  return (
    <ListSection footer="Pour ceux qui n’ont pas l’app ou pas les notifications. L’e-mail part à l’enregistrement.">
      <ListRow
        icon="mail"
        title={nombre === null ? 'Envoyer aussi par e-mail' : `Envoyer aussi par e-mail aux ${nombre} adhérents`}
        hideChevron
        right={
          <Switch
            accessibilityLabel="Envoyer aussi par e-mail aux adhérents"
            value={estCoche}
            disabled={!nombre}
            onValueChange={onChanger}
            trackColor={{ true: colors.primary }}
          />
        }
      />
    </ListSection>
  );
}
