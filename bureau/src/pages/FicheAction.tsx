import { useState } from 'react';

import type { PageProps } from '../App';
import { ChoixEmoji } from '../components/ui/ChoixEmoji';
import { Thread } from '../Discussion';
import { Drawer } from '../Drawer';
import { Icon } from '../Icon';
import { ACTION_STATUTS, nameOf, type Action, type BureauMember, type Tache } from '../lib';
import type { BrouillonAction } from '../modeles-actions';
import { EvenementDeLAction } from './EvenementDeLAction';
import { PlanningDeLAction } from './PlanningDeLAction';
import { TONE } from './PilotageViews';
import { TachesDeLAction } from './TachesDeLAction';
import { useFicheAction, type FicheActionEtat } from './useFicheAction';

type Props = {
  action: Action | null;
  /** Ce qui préremplit une nouvelle action (modèle, événement de l'agenda). */
  depart: BrouillonAction | null;
  taches: Tache[];
  members: BureauMember[];
  profile: PageProps['profile'];
  onClose: () => void;
  onChanged: () => void;
  onCreee: (id: number) => void;
};

/** La fiche d'une action du bureau : ses champs, ses tâches et sa discussion. */
export function FicheAction({ action, depart, taches, members, profile, onClose, onChanged, onCreee }: Props) {
  const fiche = useFicheAction({ action, depart, moi: profile.id, tenant: profile.tenant_id, onChanged, onClose, onCreee });
  const { id, champs } = fiche;
  return (
    <Drawer
      wide
      onClose={fiche.fermer}
      title={<span className="drawer-title"><span className="emoji-box">{champs.emoji || '📌'}</span>{id ? champs.titre || 'Action' : 'Nouvelle action'}</span>}
      subtitle={id ? <span className={'pill ' + TONE[champs.statut]}>{champs.statut}</span> : 'Son nom, ses dates et qui s’en occupe. Les tâches s’ajoutent ensuite, dans l’action.'}
      footer={<PiedDeFiche fiche={fiche} />}>
      <ChampsDeLAction fiche={fiche} members={members} />
      {id
        ? <TachesDeLAction fiche={fiche} taches={taches} members={members} moi={profile.id} />
        : <TachesDuModele nombre={fiche.tachesPrevues.length} />}
      {id && <EvenementDeLAction fiche={fiche} />}
      {id && <PlanningDeLAction actionId={id} />}
      {id && (
        <section className="drawer-section">
          <div className="section-head"><h3>Discussion</h3><span className="muted small">Bureau uniquement</span></div>
          <Thread profile={profile} actionId={id} placeholder={`Écrire à propos de « ${champs.titre || 'cette action'} »…`} />
        </section>
      )}
    </Drawer>
  );
}

function PiedDeFiche({ fiche }: { fiche: FicheActionEtat }) {
  if (!fiche.id) {
    return (
      <>
        <span className="grow" />
        <button className="ghost" onClick={fiche.fermer}>Annuler</button>
        <button className="primary" disabled={fiche.enCours || !fiche.champs.titre.trim()} onClick={fiche.creer}>{fiche.enCours ? 'Création…' : 'Créer l’action'}</button>
      </>
    );
  }
  return (
    <>
      <button className="ghost danger" onClick={fiche.supprimer}><Icon name="trash" size={15} /> Supprimer</button>
      <span className="grow" />
      <span className="muted small" aria-live="polite">{fiche.etat === 'a_enregistrer' ? 'Enregistrement…' : fiche.etat === 'enregistre' ? 'Enregistré ✓' : 'Les modifications s’enregistrent toutes seules'}</span>
      <button className="primary" onClick={fiche.fermer}>Fermer</button>
    </>
  );
}

function ChampsDeLAction({ fiche, members }: { fiche: FicheActionEtat; members: BureauMember[] }) {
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
