import { useState } from 'react';

import { Icon } from '../Icon';
import { jourCourt, manqueParJour, type JourDuPlanning } from '../jours';
import { dateLongue } from './PlanningDeLAction';
import type { PlanningComplet } from './usePlanning';

type Props = { planning: PlanningComplet; jourChoisi: JourDuPlanning; onChoisir: (jour: string) => void; estPassee: boolean };

/**
 * Une pastille par jour, avec ce qui manque (« sam. 13 · 5 ») ou ✓ quand tout est rempli. Sous la
 * rangée, les gestes du jour affiché : copier vers d'autres jours, retirer le jour.
 */
export function JoursDuPlanning({ planning, jourChoisi, onChoisir, estPassee }: Props) {
  const manques = manqueParJour(planning.poles, planning.jours, planning.inscrits);
  return (
    <div className="jours-planning">
      <div className="pastilles-jours" role="tablist" aria-label="Jours de l’action">
        {planning.jours.map(({ jour }) => {
          const manque = manques.get(jour) ?? 0;
          const estChoisi = jour === jourChoisi.jour;
          return (
            <button key={jour} role="tab" aria-selected={estChoisi} className={'pastille-jour' + (estChoisi ? ' on' : '') + (manque ? ' manque' : ' rempli')} onClick={() => onChoisir(jour)}>
              {jourCourt(jour)} <span className="pastille-compte">{manque ? manque : <Icon name="check" size={12} />}</span>
              <span className="sr-only">{manque ? `, il manque ${manque} personne${manque > 1 ? 's' : ''}` : ', tout est rempli'}</span>
            </button>
          );
        })}
        {!estPassee && <AjoutDUnJour planning={planning} horaires={jourChoisi.horaires} onAjoute={onChoisir} />}
      </div>
      {!estPassee && <GestesDuJour planning={planning} jourChoisi={jourChoisi} onApresRetrait={onChoisir} />}
    </div>
  );
}

/** « + Ajouter un jour » : une date, avec les horaires du jour affiché. */
function AjoutDUnJour({ planning, horaires, onAjoute }: { planning: PlanningComplet; horaires: JourDuPlanning['horaires']; onAjoute: (jour: string) => void }) {
  const [estOuvert, setEstOuvert] = useState(false);
  const [date, setDate] = useState('');
  async function ajouter() {
    if (!date || !(await planning.ajouterJours([date], horaires))) return;
    onAjoute(date);
    setEstOuvert(false);
    setDate('');
  }
  if (!estOuvert) return <button className="pastille-jour ajout" onClick={() => setEstOuvert(true)}><Icon name="plus" size={13} /> Ajouter un jour</button>;
  return (
    <span className="ajout-jour">
      <input type="date" value={date} autoFocus onChange={(e) => setDate(e.target.value)} aria-label="Date du jour à ajouter" />
      <button className="primary" disabled={!date || planning.jours.some((j) => j.jour === date)} onClick={ajouter}>Ajouter</button>
      <button className="ghost" onClick={() => setEstOuvert(false)}>Annuler</button>
    </span>
  );
}

/** « Copier ce jour vers… » et « Retirer ce jour », pour le jour affiché. */
function GestesDuJour({ planning, jourChoisi, onApresRetrait }: { planning: PlanningComplet; jourChoisi: JourDuPlanning; onApresRetrait: (jour: string) => void }) {
  const [copieOuverte, setCopieOuverte] = useState(false);
  const autres = planning.jours.filter((j) => j.jour !== jourChoisi.jour);
  const inscritsDuJour = planning.inscrits.filter((i) => i.jour === jourChoisi.jour).length;
  async function retirer() {
    const suite = inscritsDuJour ? ` et ses ${inscritsDuJour} inscription${inscritsDuJour > 1 ? 's' : ''}` : '';
    if (!confirm(`Retirer ${dateLongue(jourChoisi.jour)}${suite} du planning ?`)) return;
    if (await planning.supprimerJour(jourChoisi.jour)) onApresRetrait(autres[0]?.jour ?? '');
  }
  return (
    <div className="gestes-jour">
      {autres.length > 0 && <button className="link" onClick={() => setCopieOuverte(!copieOuverte)}>Copier ce jour vers…</button>}
      {planning.jours.length > 1 && <button className="link danger" onClick={retirer}>Retirer ce jour</button>}
      {copieOuverte && <CopieDuJour planning={planning} source={jourChoisi} autres={autres} onFermer={() => setCopieOuverte(false)} />}
    </div>
  );
}

function CopieDuJour({ planning, source, autres, onFermer }: { planning: PlanningComplet; source: JourDuPlanning; autres: JourDuPlanning[]; onFermer: () => void }) {
  const [cibles, setCibles] = useState<string[]>(autres.map((j) => j.jour));
  const basculer = (jour: string) => setCibles(cibles.includes(jour) ? cibles.filter((j) => j !== jour) : [...cibles, jour]);
  async function copier() {
    if (await planning.copierLeJour(source, cibles)) onFermer();
  }
  return (
    <div className="copie-jour">
      <p className="small muted">Mêmes horaires, mêmes nombres de personnes et mêmes pôles absents que {dateLongue(source.jour)}. Les inscriptions ne bougent pas.</p>
      <div className="pastilles-jours">
        {autres.map(({ jour }) => (
          <label key={jour} className="case-jour"><input type="checkbox" checked={cibles.includes(jour)} onChange={() => basculer(jour)} /> {jourCourt(jour)}</label>
        ))}
      </div>
      <button className="primary" disabled={!cibles.length} onClick={copier}>Copier vers {cibles.length} jour{cibles.length > 1 ? 's' : ''}</button>
      <button className="ghost" onClick={onFermer}>Annuler</button>
    </div>
  );
}
