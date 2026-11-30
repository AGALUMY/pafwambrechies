import { useState } from 'react';

import { Icon } from '../Icon';
import type { PlanningComplet } from './usePlanning';

/**
 * Pas encore de planning : on commence par un jour (le premier de l'action, proposé), puis on y
 * ajoute ses pôles un par un. Les jours suivants se créent ensuite en reprenant celui-ci.
 */
export function CreationDuPlanning({ planning }: { planning: PlanningComplet }) {
  const [jour, setJour] = useState(planning.action?.date ?? '');
  const [enCours, setEnCours] = useState(false);
  async function commencer() {
    setEnCours(true);
    await planning.ajouterJour(jour, null);
    setEnCours(false);
  }
  return (
    <div className="card creation-planning">
      <p className="muted small">Besoin de bras ? Commencez par un jour, ajoutez-y vos pôles (stand, buvette…) avec leurs horaires, puis ajoutez les jours suivants en reprenant celui-ci.</p>
      <div className="form-row">
        <label>Premier jour du planning<input type="date" value={jour} onChange={(e) => setJour(e.target.value)} /></label>
        <button className="primary" disabled={!jour || enCours} onClick={commencer}><Icon name="plus" size={15} /> Commencer le planning</button>
      </div>
    </div>
  );
}
