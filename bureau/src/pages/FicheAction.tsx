import { useState } from 'react';

import type { PageProps } from '../App';
import { ChoixEmoji } from '../components/ui/ChoixEmoji';
import { Thread } from '../Discussion';
import { Drawer } from '../Drawer';
import { Icon } from '../Icon';
import { ACTION_STATUTS, dueLabel, isOverdue, nameOf, PRIORITES, type Action, type BureauMember, type Tache } from '../lib';
import type { BrouillonAction, Priorite } from '../modeles-actions';
import { PlanningDeLAction } from './PlanningDeLAction';
import { TONE } from './PilotageViews';
import { useFicheAction, type FicheActionEtat, type NouvelleTache } from './useFicheAction';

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

function TachesDeLAction({ fiche, taches, members, moi }: { fiche: FicheActionEtat; taches: Tache[]; members: BureauMember[]; moi: string }) {
  const liste = [...taches].sort((a, b) => (a.statut === 'Terminé') === (b.statut === 'Terminé') ? (a.echeance ?? '9999').localeCompare(b.echeance ?? '9999') : a.statut === 'Terminé' ? 1 : -1);
  const terminees = liste.filter((t) => t.statut === 'Terminé').length;
  return (
    <section className="drawer-section">
      <div className="section-head">
        <h3>Tâches</h3>
        <span className="muted small">{terminees}/{liste.length} terminée{terminees > 1 ? 's' : ''}</span>
      </div>
      <ul className="task-list editable">
        {liste.map((t) => <LigneDeTache key={t.id} tache={t} fiche={fiche} members={members} />)}
        {!liste.length && <li className="muted small empty-line">Aucune tâche pour l’instant.</li>}
      </ul>
      <AjoutDeTache fiche={fiche} members={members} responsableParDefaut={fiche.champs.referent || moi} />
    </section>
  );
}

function LigneDeTache({ tache: t, fiche, members }: { tache: Tache; fiche: FicheActionEtat; members: BureauMember[] }) {
  const estTerminee = t.statut === 'Terminé';
  return (
    <li className={'task' + (estTerminee ? ' done' : '')}>
      <button className={'check' + (estTerminee ? ' on' : '')} aria-label={estTerminee ? 'Rouvrir' : 'Terminer'} onClick={() => fiche.modifierTache(t, { statut: estTerminee ? 'À faire' : 'Terminé' })}>{estTerminee && <Icon name="check" size={12} />}</button>
      <div className="grow">
        <div className="task-title">{t.libelle}</div>
        <div className="task-meta">
          <select className="inline" value={t.responsable ?? ''} onChange={(e) => fiche.modifierTache(t, { responsable: e.target.value || null })} aria-label="Responsable">
            <option value="">Non assigné</option>{members.filter((m) => m.is_bureau || m.id === t.responsable).map((m) => <option key={m.id} value={m.id}>{nameOf(members, m.id)}</option>)}
          </select>
          <input className="inline" type="date" value={t.echeance ?? ''} onChange={(e) => fiche.modifierTache(t, { echeance: e.target.value || null })} aria-label="Échéance" />
          <select className="inline" value={t.priorite} onChange={(e) => fiche.modifierTache(t, { priorite: e.target.value as Tache['priorite'] })} aria-label="Priorité">
            {PRIORITES.map((p) => <option key={p}>{p}</option>)}
          </select>
        </div>
      </div>
      {t.echeance && <span className={'due' + (isOverdue(t.echeance, t.statut) ? ' late' : '')}>{dueLabel(t.echeance)}</span>}
      <button className="icon-btn" aria-label="Supprimer la tâche" onClick={() => fiche.supprimerTache(t)}><Icon name="trash" size={15} /></button>
    </li>
  );
}

function AjoutDeTache({ fiche, members, responsableParDefaut }: { fiche: FicheActionEtat; members: BureauMember[]; responsableParDefaut: string }) {
  const [nouvelle, setNouvelle] = useState<NouvelleTache>({ libelle: '', responsable: responsableParDefaut, echeance: '', priorite: 'Moyenne' });
  async function ajouter() {
    if (!nouvelle.libelle.trim()) return;
    await fiche.ajouterTache(nouvelle);
    setNouvelle({ ...nouvelle, libelle: '', echeance: '' });
  }
  return (
    <div className="add-task">
      <input type="text" placeholder="Nouvelle tâche… (Entrée pour ajouter)" value={nouvelle.libelle} onChange={(e) => setNouvelle({ ...nouvelle, libelle: e.target.value })} onKeyDown={(e) => e.key === 'Enter' && ajouter()} />
      <div className="form-row">
        <select value={nouvelle.responsable} onChange={(e) => setNouvelle({ ...nouvelle, responsable: e.target.value })} aria-label="Responsable"><option value="">Non assigné</option>{members.filter((m) => m.is_bureau).map((m) => <option key={m.id} value={m.id}>{nameOf(members, m.id)}</option>)}</select>
        <input type="date" value={nouvelle.echeance} onChange={(e) => setNouvelle({ ...nouvelle, echeance: e.target.value })} aria-label="Échéance" />
        <select value={nouvelle.priorite} onChange={(e) => setNouvelle({ ...nouvelle, priorite: e.target.value as Priorite })} aria-label="Priorité">{PRIORITES.map((p) => <option key={p}>{p}</option>)}</select>
        <button className="primary" disabled={!nouvelle.libelle.trim()} onClick={ajouter}><Icon name="plus" size={15} /> Ajouter</button>
      </div>
    </div>
  );
}
