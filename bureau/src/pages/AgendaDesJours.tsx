import { blocsDuPole, colonnesDuJour, couleursDesPoles, echelleDesHeures, type BlocDAgenda } from '../agenda';
import { libelleDeTranche } from '../creneaux';
import { jourCourt, polesDuJour, type PoleDuJour } from '../jours';
import type { PlanningComplet } from './usePlanning';

const PIXELS_PAR_HEURE = 64;

type Props = { planning: PlanningComplet; moi: string; onOuvrirJour: (jour: string) => void };

/**
 * Tous les jours de l'action côte à côte : les heures de haut en bas, une piste par pôle dans sa
 * couleur, chaque créneau en bloc (« 2/4 », les prénoms). Ses propres créneaux sont entourés. Un
 * clic sur un bloc ouvre ce jour pour y inscrire quelqu'un.
 */
export function AgendaDesJours({ planning, moi, onOuvrirJour }: Props) {
  const echelle = echelleDesHeures(planning.poles);
  if (!echelle.heures.length) return <div className="card muted">Ajoutez des pôles pour voir l’agenda.</div>;
  const hauteur = ((echelle.fin - echelle.debut) / 60) * PIXELS_PAR_HEURE;
  const couleurDe = couleursDesPoles(planning.poles);
  const nomsDesPoles = [...new Set(planning.poles.map((p) => p.nom))].sort((a, b) => couleurDe(a) - couleurDe(b));
  return (
    <section className="card agenda-carte">
      <ul className="agenda-legende" aria-label="Couleurs des pôles">
        {nomsDesPoles.map((nom) => <li key={nom}><i className={`agenda-couleur-${couleurDe(nom)}`} aria-hidden="true" />{nom}</li>)}
        <li><i className="agenda-moi-exemple" aria-hidden="true" />Vos créneaux</li>
      </ul>
      <div className="agenda" style={{ '--hauteur-agenda': `${hauteur}px` } as React.CSSProperties}>
        <div className="agenda-heures" aria-hidden="true">
          {echelle.heures.map((heure, rang) => <span key={heure} style={{ top: `${(rang * 60 * 100) / (echelle.fin - echelle.debut)}%` }}>{libelleDeTranche(heure, 0).split(' – ')[0]}</span>)}
        </div>
        {planning.jours.map((jour) => (
          <div key={jour} className="agenda-jour">
            <button className="agenda-jour-titre" onClick={() => onOuvrirJour(jour)}>{jourCourt(jour)}</button>
            <PistesDuJour poles={polesDuJour(planning.poles, jour)} planning={planning} echelle={echelle} moi={moi} couleurDe={couleurDe} onOuvrir={() => onOuvrirJour(jour)} />
          </div>
        ))}
      </div>
    </section>
  );
}

type PropsDesPistes = {
  poles: PoleDuJour[]; planning: PlanningComplet; echelle: { debut: number; fin: number }; moi: string;
  couleurDe: (nom: string) => number; onOuvrir: () => void;
};

/** Les colonnes d'un jour : une seule tant que les pôles se succèdent, plusieurs seulement quand ils ont lieu en même temps. */
function PistesDuJour({ poles, planning, echelle, moi, couleurDe, onOuvrir }: PropsDesPistes) {
  const { colonneDe, nombre } = colonnesDuJour(poles);
  return (
    <div className="agenda-pistes">
      {Array.from({ length: nombre }, (_, colonne) => (
        <div key={colonne} className="agenda-piste">
          {poles.filter((p) => colonneDe.get(p.id) === colonne).flatMap((pole) => blocsDuPole(pole, planning.inscrits, echelle, moi)
            .map((bloc) => <BlocDuCreneau key={`${pole.id}-${bloc.heure}`} bloc={bloc} couleur={couleurDe(pole.nom)} onOuvrir={onOuvrir} />))}
        </div>
      ))}
    </div>
  );
}

function BlocDuCreneau({ bloc, couleur, onOuvrir }: { bloc: BlocDAgenda; couleur: number; onOuvrir: () => void }) {
  const libelle = libelleDeTranche(bloc.heure, bloc.minutes);
  const etat = bloc.pris >= bloc.besoin ? 'plein' : 'manque';
  // Moins d'une heure : tout sur une ligne, sinon le texte déborde du bloc.
  const estCourt = bloc.minutes < 60;
  return (
    <button className={`agenda-bloc agenda-couleur-${couleur} ${etat}${bloc.estAMoi ? ' a-moi' : ''}${estCourt ? ' court' : ''}`}
      style={{ top: `${bloc.haut}%`, height: `${bloc.hauteur}%` }} onClick={onOuvrir}
      title={`${bloc.pole.nom} · ${libelle} · ${bloc.pris}/${bloc.besoin}${bloc.noms.length ? ` : ${bloc.noms.join(', ')}` : ''}`}>
      <span className="agenda-bloc-pole">{bloc.pole.nom}</span>
      <span className="agenda-bloc-compte">{libelle} · {bloc.pris}/{bloc.besoin}</span>
      {bloc.noms.length > 0 && <span className="agenda-bloc-noms">{bloc.noms.join(', ')}</span>}
    </button>
  );
}
