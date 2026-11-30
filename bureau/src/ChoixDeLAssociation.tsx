import { useEffect, useState } from 'react';

import { supabase, toast } from './lib';

// Le propriétaire de la plateforme passe d'une association à l'autre (supabase/platform_admin.sql),
// comme avec « Changer d'association » dans l'app. Tout ce qui est chargé appartient à l'ancienne
// association : on recharge la page entière plutôt que de vider chaque écran un par un.

type AssociationDeLaPlateforme = { id: string; slug: string; name: string; is_current: boolean };

export function ChoixDeLAssociation() {
  const [associations, setAssociations] = useState<AssociationDeLaPlateforme[]>([]);
  const [enCours, setEnCours] = useState(false);
  useEffect(() => {
    supabase.rpc('list_my_tenants').then(({ data }) => setAssociations((data as AssociationDeLaPlateforme[] | null) ?? []));
  }, []);
  if (associations.length < 2) return null;
  const actuelle = associations.find((a) => a.is_current)?.slug ?? '';

  async function changer(slug: string) {
    if (slug === actuelle) return;
    setEnCours(true);
    const { error } = await supabase.rpc('switch_tenant', { p_slug: slug });
    if (error) {
      setEnCours(false);
      toast(error.message, 'error');
      return;
    }
    location.hash = '#accueil';
    location.reload();
  }
  return (
    <label className="choix-association">
      <span className="small muted">Association affichée</span>
      <select value={actuelle} disabled={enCours} onChange={(e) => changer(e.target.value)}>
        {associations.map((a) => <option key={a.id} value={a.slug}>{a.name}</option>)}
      </select>
    </label>
  );
}
