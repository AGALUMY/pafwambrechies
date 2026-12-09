import type { PageProps } from '../App';
import { ChoixEmoji } from '../components/ui/ChoixEmoji';
import { Drawer } from '../Drawer';
import { ACTION_STATUTS, nameOf, type Action, type BureauMember } from '../lib';
import type { BrouillonAction } from '../modeles-actions';
import { useFicheAction, type FicheActionEtat } from './useFicheAction';

/** L'adresse de la page d'une action (PageAction). */
export const adresseDeLAction = (actionId: number) => `#action?id=${actionId}`;

type Props = {
  /** Ce qui préremplit la nouvelle action (modèle, événement de l'agenda). */
  depart: BrouillonAction | null;
  members: BureauMember[];
  profile: PageProps['profile'];
  onClose: () => void;
  onChanged: () => void;
};

/**
 * Créer une action : l'essentiel (nom, dates, référent) dans un panneau. Une fois créée, elle
 * s'ouvre en pleine page (PageAction), où se règlent ses tâches, son planning et sa discussion.
 */
export function FicheAction({ depart, members, profile, onClose, onChanged }: Props) {
  const fiche = useFicheAction({
    action: null, depart, moi: profile.id, tenant: profile.tenant_id, onChanged, onClose,
    onCreee: (id) => { location.hash = adresseDeLAction(id); },
  });
  return (
    <Drawer
      wide
      onClose={fiche.fermer}
      title={<span className="drawer-title"><span className="emoji-box">{fiche.champs.emoji || '📌'}</span>Nouvelle action</span>}
      subtitle="Son nom, ses dates et qui s’en occupe. Les tâches s’ajoutent ensuite, dans l’action."
      footer={<PiedDeFiche fiche={fiche} />}>
      <ChampsDeLAction fiche={fiche} members={members} />
      <TachesDuModele nombre={fiche.tachesPrevues.length} />
    </Drawer>
  );
}

function PiedDeFiche({ fiche }: { fiche: FicheActionEtat }) {
  return (
    <>
      <span className="grow" />
      <button className="ghost" onClick={fiche.fermer}>Annuler</button>
      <button className="primary" disabled={fiche.enCours || !fiche.champs.titre.trim()} onClick={fiche.creer}>{fiche.enCours ? 'Création…' : 'Créer l’action'}</button>
    </>
  );
}

/** Les champs d'une action : dans le panneau de création, puis dans la colonne de sa page. */
export function ChampsDeLAction({ fiche, members }: { fiche: FicheActionEtat; members: BureauMember[] }) {
  const { champs, modifier, id } = fiche;
  const personnes = members.filter((m) => m.is_bureau || m.id === champs.referent);
  const statutEtBudget = (
    <div className="form-row">
      <label>Statut<select value={champs.statut} onChange={(e) => modifier('statut', e.target.value as Action['statut'])}>{ACTION_STATUTS.map((s) => <option key={s}>{s}</option>)}</select></label>
      <label>Budget (€)<input type="number" min="0" value={champs.budget} onChange={(e) => modifier('budget', e.target.value)} placeholder="—" /></label>
    </div>
  );
  return (
    <div className="form">
      <div className="form-row">
        <label className="w-emoji">Icône<ChoixEmoji valeur={champs.emoji} onChange={(emoji) => modifier('emoji', emoji)} /></label>
        <label className="grow">Titre<input type="text" value={champs.titre} onChange={(e) => modifier('titre', e.target.value)} placeholder="Ex. Organiser le Beaujolais nouveau" autoFocus={!id} /></label>
      </div>
      <div className="form-row">
        <label>Du<input type="date" value={champs.date_action} onChange={(e) => modifier('date_action', e.target.value)} /></label>
        <label>Au (si plusieurs jours)<input type="date" value={champs.date_fin} min={champs.date_action} onChange={(e) => modifier('date_fin', e.target.value)} /></label>
        <label>Référent<select value={champs.referent} onChange={(e) => modifier('referent', e.target.value)}><option value="">Non assigné</option>{personnes.map((m) => <option key={m.id} value={m.id}>{nameOf(members, m.id)}</option>)}</select></label>
      </div>
      {/* À la création, l'essentiel seulement : statut et budget se règlent ensuite, dans l'action. */}
      {id && statutEtBudget}
    </div>
  );
}

/** Un modèle (ou un événement de l'agenda) prépare des tâches : on le dit, elles se revoient dans l'action. */
function TachesDuModele({ nombre }: { nombre: number }) {
  if (!nombre) return null;
  return <p className="muted small">Cette action arrive avec {nombre} tâche{nombre > 1 ? 's' : ''} préparée{nombre > 1 ? 's' : ''}, à revoir une fois l’action créée.</p>;
}
