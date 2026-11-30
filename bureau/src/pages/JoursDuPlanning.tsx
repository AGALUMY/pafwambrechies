import { useState } from 'react';

import { Icon } from '../Icon';
import { decalerLaDate, jourCourt, manqueParJour, polesDuJour } from '../jours';
import { dateLongue } from './PlanningDeLAction';
import type { PlanningComplet } from './usePlanning';

type Props = { planning: PlanningComplet; jourChoisi: string; onChoisir: (jour: string) => void; estPassee: boolean };

/**
 * Une pastille par jour, avec ce qui manque (« sam. 13 · 5 ») ou ✓ quand tout est rempli, puis
 * « Ajouter un jour » : on reprend la journée affichée (ses pôles et leurs réglages) ou on part de zéro.
 */
export function JoursDuPlanning({ planning, jourChoisi, onChoisir, estPassee }: Props) {
  const manques = manqueParJour(planning.poles, planning.jours, planning.inscrits);
  return (
    <div className="jours-planning">
      <div className="pastilles-jours" role="tablist" aria-label="Jours de l’action">
        {planning.jours.map((jour) => {
          const manque = manques.get(jour) ?? 0;
          const estChoisi = jour === jourChoisi;
          const sansPole = !polesDuJour(planning.poles, jour).length;
          return (
            <button key={jour} role="tab" aria-selected={estChoisi} className={'pastille-jour' + (estChoisi ? ' on' : '') + (sansPole ? '' : manque ? ' manque' : ' rempli')} onClick={() => onChoisir(jour)}>
              {jourCourt(jour)} {!sansPole && <span className="pastille-compte">{manque ? manque : <Icon name="check" size={12} />}</span>}
              <span className="sr-only">{sansPole ? ', pas encore de pôle' : manque ? `, il manque ${manque} personne${manque > 1 ? 's' : ''}` : ', tout est rempli'}</span>
            </button>
          );
        })}
      </div>
      {!estPassee && <AjoutDUnJour planning={planning} jourAffiche={jourChoisi} onAjoute={onChoisir} />}
      {!estPassee && planning.jours.length > 1 && <RetraitDuJour planning={planning} jour={jourChoisi} onRetire={onChoisir} />}
    </div>
  );
}

/** « + Ajouter un jour » : une date (le lendemain du dernier jour, proposé), puis reprendre ou partir de zéro. */
function AjoutDUnJour({ planning, jourAffiche, onAjoute }: { planning: PlanningComplet; jourAffiche: string; onAjoute: (jour: string) => void }) {
  const [estOuvert, setEstOuvert] = useState(false);
  const dernier = planning.jours.at(-1) ?? jourAffiche;
  const [date, setDate] = useState(decalerLaDate(dernier, 1));
  const nbPoles = polesDuJour(planning.poles, jourAffiche).length;
  const existeDeja = planning.jours.includes(date);
  async function ajouter(reprendre: boolean) {
    if (!date || existeDeja || !(await planning.ajouterJour(date, reprendre ? jourAffiche : null))) return;
    onAjoute(date);
    setEstOuvert(false);
  }
  if (!estOuvert) {
    return <button className="pastille-jour ajout" onClick={() => { setDate(decalerLaDate(dernier, 1)); setEstOuvert(true); }}><Icon name="plus" size={13} /> Ajouter un jour</button>;
  }
  return (
    <div className="ajout-jour">
      <label>Nouveau jour<input type="date" value={date} onChange={(e) => setDate(e.target.value)} /></label>
      {existeDeja && <span className="small error">Ce jour est déjà dans le planning.</span>}
      {nbPoles > 0 && (
        <button className="primary" disabled={!date || existeDeja} onClick={() => ajouter(true)}>
          Reprendre la journée du {jourCourt(jourAffiche)} ({nbPoles} pôle{nbPoles > 1 ? 's' : ''})
        </button>
      )}
      <button className={nbPoles ? '' : 'primary'} disabled={!date || existeDeja} onClick={() => ajouter(false)}>Partir de zéro</button>
      <button className="ghost" onClick={() => setEstOuvert(false)}>Annuler</button>
    </div>
  );
}

function RetraitDuJour({ planning, jour, onRetire }: { planning: PlanningComplet; jour: string; onRetire: (jour: string) => void }) {
  async function retirer() {
    const inscrits = planning.inscrits.filter((i) => i.jour === jour).length;
    const suite = inscrits ? `, ses pôles et ses ${inscrits} inscription${inscrits > 1 ? 's' : ''}` : ' et ses pôles';
    if (!confirm(`Retirer ${dateLongue(jour)}${suite} du planning ?`)) return;
    if (await planning.supprimerJour(jour)) onRetire(planning.jours.find((j) => j !== jour) ?? '');
  }
  return <button className="link danger retrait-jour" onClick={retirer}>Retirer ce jour</button>;
}
