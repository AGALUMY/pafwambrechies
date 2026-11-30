import { useState, type ReactNode } from 'react';

import { besoinDuCreneau, estDejaPrisALHeure, libelleDeTranche, type Trou } from '../creneaux';
import { Icon } from '../Icon';
import { tranchesDuPole, type PoleDuJour } from '../jours';
import { CaseDuCreneau, ChoixDUnePlace } from './PlacesDuCreneau';
import { dureeDuPole, type PlanningEtat } from './vue-du-jour';

type PropsDeCarte = { pole: PoleDuJour; planning: PlanningEtat; moi: string; enTete: ReactNode };

/** Combien de places un pôle offre sur la journée, et combien sont prises : pour sa jauge. */
function remplissage(pole: PoleDuJour, planning: PlanningEtat) {
  const tranches = tranchesDuPole(pole);
  const places = tranches.reduce((total, heure) => total + besoinDuCreneau(pole, heure), 0);
  const prises = tranches.reduce((total, heure) =>
    total + Math.min(besoinDuCreneau(pole, heure), planning.inscrits.filter((i) => i.pole_id === pole.id && i.debut === heure).length), 0);
  return { places, prises, estBien: places > 0 && prises >= places };
}

function Jauge({ pole, planning }: { pole: PoleDuJour; planning: PlanningEtat }) {
  const { places, prises, estBien } = remplissage(pole, planning);
  return (
    <div className="jauge" role="img" aria-label={`${prises} places prises sur ${places}`}>
      <div className={estBien ? 'bien' : ''} style={{ width: `${places ? Math.round((prises / places) * 100) : 0}%` }} />
    </div>
  );
}

/**
 * Un pôle du jour en carte : son réglage en une ligne (enTete), sa jauge, puis une ligne par
 * créneau avec qui vient et les places libres. Chaque pôle a ses horaires : pas de grille commune.
 */
export function CarteDuPole({ pole, planning, moi, enTete }: PropsDeCarte) {
  const { places, prises, estBien } = remplissage(pole, planning);
  return (
    <section className="carte-pole">
      <div className="carte-pole-tete">
        {enTete}
        <span className={'jauge-chiffre' + (estBien ? ' bien' : '')}>{prises}/{places}</span>
      </div>
      <Jauge pole={pole} planning={planning} />
      <ul className="carte-pole-creneaux">
        {tranchesDuPole(pole).map((heure) => {
          const besoin = besoinDuCreneau(pole, heure);
          const pris = planning.inscrits.filter((i) => i.pole_id === pole.id && i.debut === heure).length;
          return (
            <li key={heure} className={besoin === 0 ? 'ferme' : pris >= besoin ? 'plein' : ''}>
              <span className="carte-pole-heure">{libelleDeTranche(heure, pole.horaires.dureeMinutes)}</span>
              <CaseDuCreneau pole={pole} heure={heure} planning={planning} moi={moi} />
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/** Les créneaux en liste (ce qui manque, ou tout sur téléphone) : une ligne par créneau, « Je viens » s'il reste une place. */
export function ListeDesTrous({ trous, planning, moi }: { trous: Trou[]; planning: PlanningEtat; moi: string }) {
  if (!trous.length) return <div className="trous-vide">Tout est rempli. Merci à tous !</div>;
  return (
    <ul className="liste-trous">
      {trous.map((trou) => <LigneDeTrou key={`${trou.pole.id}-${trou.heure}`} trou={trou} planning={planning} moi={moi} />)}
    </ul>
  );
}

function LigneDeTrou({ trou, planning, moi }: { trou: Trou; planning: PlanningEtat; moi: string }) {
  const [estOuvert, setEstOuvert] = useState(false);
  const dejaPris = estDejaPrisALHeure(planning.inscrits, moi, trou.heure);
  return (
    <li className="trou">
      <div className="trou-quoi">
        <b>{trou.pole.nom} · {libelleDeTranche(trou.heure, dureeDuPole(trou.pole))}</b>
        <span>{trou.presents.length ? `Avec ${trou.presents.join(', ')}` : 'Personne pour l’instant'}</span>
      </div>
      {trou.manque
        ? <span className="trou-manque">{trou.manque} place{trou.manque > 1 ? 's' : ''}</span>
        : <span className="trou-complet">Complet</span>}
      {trou.manque > 0 && (dejaPris
        ? <button onClick={() => setEstOuvert(true)}>Ajouter un nom</button>
        : <button onClick={() => planning.jeViens(trou.pole, trou.heure, moi)}>Je viens</button>)}
      <button className="icon-btn trou-plus" aria-label={`Autres choix pour ${trou.pole.nom}, ${libelleDeTranche(trou.heure, dureeDuPole(trou.pole))}`} onClick={() => setEstOuvert(true)}><Icon name="dots" size={16} /></button>
      {estOuvert && <ChoixDUnePlace pole={trou.pole} heure={trou.heure} planning={planning} moi={moi} onFermer={() => setEstOuvert(false)} />}
    </li>
  );
}
