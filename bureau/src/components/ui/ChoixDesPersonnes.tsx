import { useState } from 'react';

import { nameOf, type BureauMember } from '../../lib';
import { chercherDesAdherents } from '../../recherche-adherents';

type Props = { membres: BureauMember[]; choisis: string[]; moi: string; onChanger: (choisis: string[]) => void };

/**
 * « Qui s'en occupe ? » : une case par membre du bureau, en liste serrée, puis une recherche pour
 * confier aussi la tâche à un adhérent. Plusieurs cases cochées : chacun aura la tâche dans les
 * siennes et la cochera pour lui.
 */
export function ChoixDesPersonnes({ membres, choisis, moi, onChanger }: Props) {
  const visibles = membres.filter((m) => m.is_bureau || choisis.includes(m.id));
  const basculer = (id: string) => onChanger(choisis.includes(id) ? choisis.filter((c) => c !== id) : [...choisis, id]);
  return (
    <fieldset className="choix-personnes">
      <legend>Qui s’en occupe ?</legend>
      {visibles.map((m) => (
        <label key={m.id}>
          <input type="checkbox" checked={choisis.includes(m.id)} onChange={() => basculer(m.id)} />
          {nameOf(membres, m.id)}{m.id === moi ? ' (vous)' : ''}{!m.is_bureau && <span className="muted small"> · adhérent</span>}
        </label>
      ))}
      <AjoutDUnAdherent membres={membres} choisis={choisis} onAjouter={(id) => onChanger([...choisis, id])} />
      {choisis.length > 1 && <p className="small muted">Chacun l’aura dans ses tâches.</p>}
    </fieldset>
  );
}

type PropsDAjout = { membres: BureauMember[]; choisis: string[]; onAjouter: (id: string) => void };

/** Chercher un adhérent par son nom (deux lettres suffisent) et le cocher d'un clic. */
function AjoutDUnAdherent({ membres, choisis, onAjouter }: PropsDAjout) {
  const [saisie, setSaisie] = useState('');
  const candidats = membres.filter((m) => !m.is_bureau && !choisis.includes(m.id)).map((m) => ({ id: m.id, nom: nameOf(membres, m.id) }));
  if (!candidats.length) return null;
  const trouves = chercherDesAdherents(candidats, saisie);
  return (
    <div className="ajout-adherent">
      <input type="search" placeholder="+ Ajouter un adhérent" aria-label="Chercher un adhérent" value={saisie} onChange={(e) => setSaisie(e.target.value)} />
      {trouves.map((a) => (
        <button key={a.id} type="button" className="ghost" onClick={() => { onAjouter(a.id); setSaisie(''); }}>{a.nom}</button>
      ))}
      {saisie.trim().length >= 2 && !trouves.length && <p className="small muted">Personne à ce nom.</p>}
    </div>
  );
}
