import { useState } from 'react';

import { Icon } from '../Icon';
import { dueLabel, isOverdue, nameOf, PRIORITES, type BureauMember, type Tache } from '../lib';
import type { Priorite } from '../modeles-actions';
import { phraseDuChangement, regrouperLesTaches, type TacheAffichee } from '../taches-groupees';
import type { FicheActionEtat, NouvelleTache } from './useFicheAction';

type Props = { fiche: FicheActionEtat; taches: Tache[]; members: BureauMember[]; moi: string };

const parEcheance = (a: Tache, b: Tache) => (a.echeance ?? '9999').localeCompare(b.echeance ?? '9999');

/**
 * Les tâches d'une action. Une tâche confiée à plusieurs membres s'affiche une seule fois, avec une
 * case par personne (« 3/5 faits ») ; elle n'est terminée que quand tout le monde l'a faite.
 */
export function TachesDeLAction({ fiche, taches, members, moi }: Props) {
  const affichees = regrouperLesTaches([...taches].sort(parEcheance))
    .sort((a, b) => Number(a.estTerminee) - Number(b.estTerminee));
  const terminees = affichees.filter((t) => t.estTerminee).length;
  return (
    <section className="drawer-section">
      <div className="section-head">
        <h3>Tâches</h3>
        <span className="muted small">{terminees}/{affichees.length} terminée{terminees > 1 ? 's' : ''}</span>
      </div>
      <ul className="task-list editable">
        {affichees.map((t) => t.lignes.length > 1
          ? <LigneDeTacheAPlusieurs key={t.cle} tache={t} fiche={fiche} members={members} moi={moi} />
          : <LigneDeTache key={t.cle} tache={t.modele} fiche={fiche} members={members} />)}
        {!affichees.length && <li className="muted small empty-line">Aucune tâche pour l’instant.</li>}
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
          <ReglagesDeTache tache={t} onChanger={(changement) => fiche.modifierTache(t, changement)} />
        </div>
        <TracesDesLignes lignes={[t]} members={members} />
      </div>
      {t.echeance && <span className={'due' + (isOverdue(t.echeance, t.statut) ? ' late' : '')}>{dueLabel(t.echeance)}</span>}
      <button className="icon-btn" aria-label="Supprimer la tâche" onClick={() => fiche.supprimerTache(t)}><Icon name="trash" size={15} /></button>
    </li>
  );
}

/**
 * Une tâche que chacun doit faire : une case par personne. Chacun ne coche que la sienne ; le
 * référent de l'action peut cocher pour les autres (quelqu'un qui l'a prévenu de vive voix).
 */
function LigneDeTacheAPlusieurs({ tache, fiche, members, moi }: { tache: TacheAffichee; fiche: FicheActionEtat; members: BureauMember[]; moi: string }) {
  const { modele, lignes, faites, estTerminee } = tache;
  const estReferent = fiche.champs.referent === moi;
  const changerPourTous = (changement: Partial<Tache>) => fiche.modifierLesTaches(lignes, changement);
  return (
    <li className={'task' + (estTerminee ? ' done' : '')}>
      <span className="compte-a-plusieurs" aria-label={`${faites} sur ${lignes.length} ont fait cette tâche`}>{faites}/{lignes.length}</span>
      <div className="grow">
        <div className="task-title">{modele.libelle}</div>
        <div className="personnes-de-tache">
          {lignes.map((ligne) => {
            const estFaite = ligne.statut === 'Terminé';
            return (
              <button key={ligne.id} className={'chip' + (estFaite ? ' on' : '')} aria-pressed={estFaite}
                disabled={ligne.responsable !== moi && !estReferent}
                title={traceDe(ligne, members) ?? (ligne.responsable !== moi && !estReferent ? 'Chacun coche sa propre case' : undefined)}
                onClick={() => fiche.modifierTache(ligne, { statut: estFaite ? 'À faire' : 'Terminé' })}>
                {estFaite && <Icon name="check" size={12} />} {nameOf(members, ligne.responsable)}
              </button>
            );
          })}
        </div>
        <div className="task-meta"><ReglagesDeTache tache={modele} onChanger={changerPourTous} /></div>
        <TracesDesLignes lignes={lignes} members={members} />
      </div>
      {modele.echeance && <span className={'due' + (isOverdue(modele.echeance, estTerminee ? 'Terminé' : 'À faire') ? ' late' : '')}>{dueLabel(modele.echeance)}</span>}
      <button className="icon-btn" aria-label="Supprimer la tâche pour tout le monde" onClick={() => fiche.supprimerLesTaches(lignes)}><Icon name="trash" size={15} /></button>
    </li>
  );
}

const traceDe = (tache: Tache, members: BureauMember[]) =>
  phraseDuChangement(tache.statut, tache.statut_change_par ? nameOf(members, tache.statut_change_par) : null, tache.statut_change_le);

/** Qui a coché ou décoché, et quand : une ligne discrète par changement connu, le plus récent d'abord. */
function TracesDesLignes({ lignes, members }: { lignes: Tache[]; members: BureauMember[] }) {
  const traces = [...lignes]
    .filter((t) => t.statut_change_le)
    .sort((a, b) => (b.statut_change_le ?? '').localeCompare(a.statut_change_le ?? ''))
    .map((t) => (lignes.length > 1 ? `${nameOf(members, t.responsable)} : ` : '') + traceDe(t, members));
  if (!traces.length) return null;
  return <div className="trace-tache">{traces.map((trace) => <span key={trace}>{trace}</span>)}</div>;
}

/** L'échéance et la priorité d'une tâche (pour une tâche à plusieurs : pour tout le monde). */
function ReglagesDeTache({ tache, onChanger }: { tache: Tache; onChanger: (changement: Partial<Tache>) => void }) {
  return (
    <>
      <input className="inline" type="date" value={tache.echeance ?? ''} onChange={(e) => onChanger({ echeance: e.target.value || null })} aria-label="Échéance" />
      <select className="inline" value={tache.priorite} onChange={(e) => onChanger({ priorite: e.target.value as Tache['priorite'] })} aria-label="Priorité">
        {PRIORITES.map((p) => <option key={p}>{p}</option>)}
      </select>
    </>
  );
}

/** « Pour qui ? » : on coche un ou plusieurs membres du bureau, ou « Tout le bureau ». */
function AjoutDeTache({ fiche, members, responsableParDefaut }: { fiche: FicheActionEtat; members: BureauMember[]; responsableParDefaut: string }) {
  const [nouvelle, setNouvelle] = useState<NouvelleTache>({ libelle: '', responsables: [responsableParDefaut].filter(Boolean), echeance: '', priorite: 'Moyenne' });
  const bureau = members.filter((m) => m.is_bureau);
  const estCoche = (id: string) => nouvelle.responsables.includes(id);
  const basculer = (id: string) => setNouvelle({ ...nouvelle, responsables: estCoche(id) ? nouvelle.responsables.filter((r) => r !== id) : [...nouvelle.responsables, id] });
  const toutLeMonde = bureau.length > 0 && bureau.every((m) => estCoche(m.id));
  async function ajouter() {
    if (!nouvelle.libelle.trim()) return;
    await fiche.ajouterTache(nouvelle);
    setNouvelle({ ...nouvelle, libelle: '', echeance: '' });
  }
  return (
    <div className="add-task">
      <input type="text" placeholder="Nouvelle tâche… (Entrée pour ajouter)" value={nouvelle.libelle} onChange={(e) => setNouvelle({ ...nouvelle, libelle: e.target.value })} onKeyDown={(e) => e.key === 'Enter' && ajouter()} />
      <div className="pour-qui" role="group" aria-label="Pour qui">
        <span className="small muted">Pour</span>
        <button type="button" className={'chip' + (toutLeMonde ? ' on' : '')} aria-pressed={toutLeMonde}
          onClick={() => setNouvelle({ ...nouvelle, responsables: toutLeMonde ? [] : bureau.map((m) => m.id) })}>Tout le bureau</button>
        {bureau.map((m) => (
          <button key={m.id} type="button" className={'chip' + (estCoche(m.id) ? ' on' : '')} aria-pressed={estCoche(m.id)} onClick={() => basculer(m.id)}>{nameOf(members, m.id)}</button>
        ))}
      </div>
      {nouvelle.responsables.length > 1 && <p className="small muted">Chacun l’aura dans ses tâches et la cochera pour lui.</p>}
      <div className="form-row">
        <input type="date" value={nouvelle.echeance} onChange={(e) => setNouvelle({ ...nouvelle, echeance: e.target.value })} aria-label="Échéance" />
        <select value={nouvelle.priorite} onChange={(e) => setNouvelle({ ...nouvelle, priorite: e.target.value as Priorite })} aria-label="Priorité">{PRIORITES.map((p) => <option key={p}>{p}</option>)}</select>
        <button className="primary" disabled={!nouvelle.libelle.trim()} onClick={ajouter}><Icon name="plus" size={15} /> Ajouter</button>
      </div>
    </div>
  );
}
