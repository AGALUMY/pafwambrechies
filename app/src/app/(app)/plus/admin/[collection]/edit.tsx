import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';

import { FieldView, PhotoField } from '@/components/form-fields';
import { CaseEnvoiParEmail } from '@/components/case-envoi-par-email';
import { FormScreen } from '@/components/form-screen';
import { HeaderButton } from '@/components/header-button';
import { RecadragePhoto } from '@/components/recadrage-photo';
import { Button } from '@/components/ui/button';
import { EmptyState, ErrorState, LoadingState } from '@/components/ui/states';
import { Text } from '@/components/ui/text';
import {
  adminErrorMessage,
  useAdminList,
  useCollection,
  useDeleteItem,
  useSaveItem,
  type Collection,
  type FormValues,
  type Row,
} from '@/lib/admin';
import { erreurDuFormulaire } from '@/lib/verifier-formulaire';
import { useEnvoiParEmail } from '@/hooks/use-envoi-par-email';
import { usePhotoDuFormulaire } from '@/hooks/use-photo-du-formulaire';
import { confirmAction } from '@/lib/confirm';

// Creates an item (no id) or edits one (id), for any admin collection.
export default function AdminEditScreen() {
  const { collection, id } = useLocalSearchParams<{ collection: string; id?: string }>();
  const c = useCollection(collection);
  if (!c) return <EmptyState title="Section inconnue" />;
  if (!id) return <EditForm collection={c} />;
  return <ExistingItem collection={c} id={Number(id)} />;
}

function ExistingItem({ collection: c, id }: { collection: Collection; id: number }) {
  const list = useAdminList(c);
  const row = list.data?.find((r) => r.id === id);
  if (row) return <EditForm key={id} collection={c} row={row} />;
  if (list.isPending) return <LoadingState />;
  if (list.isError) return <ErrorState onRetry={list.refetch} />;
  return <EmptyState title="Élément introuvable" message="Il a peut-être été supprimé." />;
}

/**
 * The form of a collection item. `own` is for a member editing their own directory entry:
 * their photos go in their own folder, a new entry is theirs, and it cannot be deleted.
 */
export function EditForm({
  collection: c,
  row,
  own,
}: {
  collection: Collection;
  row?: Row;
  own?: { memberId: string; title: string; hideFields?: string[]; canDelete?: boolean; submitLabel?: string };
}) {
  const save = useSaveItem(c);
  const remove = useDeleteItem(c);
  const [values, setValues] = useState<FormValues>(() => (row ? c.toValues(row) : c.defaults()));
  const { photo, setPhoto, picking, choosePhoto, aCadrer, validerLeCadrage, annulerLeCadrage } = usePhotoDuFormulaire(c);
  const [error, setError] = useState<string | null>(null);
  const envoi = useEnvoiParEmail(c.key, !row && !own);

  function update(key: string, value: string) {
    setValues((current) => {
      const next = { ...current, [key]: value };
      return c.derive ? c.derive(key, next) : next;
    });
  }

  function submit() {
    const refus = erreurDuFormulaire(c, values);
    if (refus) {
      setError(refus);
      return;
    }
    setError(null);
    save.mutate(
      {
        id: row?.id,
        values,
        photo,
        extra: own ? { [c.colonneAuteur ?? 'user_id']: own.memberId } : undefined,
        photoFolder: own?.memberId,
      },
      {
        onSuccess: () => {
          router.back();
          envoi.envoyerSiCoche(c.toPayload(values));
        },
        onError: (e) => setError(adminErrorMessage(e)),
      }
    );
  }

  async function destroy() {
    if (!row) return;
    const ok = await confirmAction({
      title: 'Supprimer définitivement ?',
      message: c.describe(row).title,
      confirmLabel: 'Supprimer',
      destructive: true,
    });
    if (ok) remove.mutate(row.id, { onSuccess: () => router.back(), onError: (e) => setError(adminErrorMessage(e)) });
  }

  return (
    <>
      <Stack.Screen
        options={{
          title: own ? own.title : row ? c.editTitle : c.newTitle,
          headerLeft: () => <HeaderButton title="Annuler" onPress={() => router.back()} />,
        }}
      />
      <FormScreen>
        <ChampsDuFormulaire collection={c} champsCaches={own?.hideFields} valeurs={values} onModifier={update}
          photo={photo?.uri ?? null} estEnChoix={picking} onChoisirPhoto={choosePhoto}
          onRetirerPhoto={(cle) => { setPhoto(null); update(cle, ''); }} />
        {!row && c.createHint && (
          <Text variant="footnote" tone="secondary">
            {c.createHint}
          </Text>
        )}
        {envoi.estPossible && <CaseEnvoiParEmail estCoche={envoi.estCoche} onChanger={envoi.setEstCoche} nombre={envoi.nombre} />}
        {error && <Text tone="danger">{error}</Text>}
        <Button title={row ? 'Enregistrer' : (own?.submitLabel ?? c.addLabel)} onPress={submit} loading={save.isPending} />
        {row && (!own || own.canDelete) && <Button title="Supprimer" variant="destructive" onPress={destroy} loading={remove.isPending} />}
      </FormScreen>
      <RecadragePhoto photo={aCadrer} onValider={validerLeCadrage} onAnnuler={annulerLeCadrage} />
    </>
  );
}

type PropsDesChamps = {
  collection: Collection; champsCaches?: string[]; valeurs: FormValues; onModifier: (cle: string, valeur: string) => void;
  photo: string | null; estEnChoix: boolean; onChoisirPhoto: () => void; onRetirerPhoto: (cle: string) => void;
};

/** Les champs de la collection, la photo comprise (moins ceux qu'un membre ne modifie pas sur sa propre fiche). */
function ChampsDuFormulaire({ collection: c, champsCaches, valeurs, onModifier, photo, estEnChoix, onChoisirPhoto, onRetirerPhoto }: PropsDesChamps) {
  return c.fields.filter((f) => !champsCaches?.includes(f.key)).map((field) =>
    field.type === 'photo' ? (
      <PhotoField key={field.key} label={field.label} uri={photo ?? (valeurs[field.key] || null)} loading={estEnChoix}
        whole={c.photo?.crop === false} onPick={onChoisirPhoto} onRemove={() => onRetirerPhoto(field.key)} />
    ) : (
      <FieldView key={field.key} field={field} value={valeurs[field.key] ?? ''} onChange={(value) => onModifier(field.key, value)} />
    )
  );
}
