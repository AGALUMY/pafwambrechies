import { Icon } from '../Icon';
import { resumeDeTousLesJours } from '../jours';
import { estActionPassee, jourLocal, phraseDuPointage, resumeDuPointage } from '../pointage';
import { usePlanning, type PlanningComplet } from './usePlanning';
import './planning.css';

/** L'adresse de la page Planning d'une action. */
export const adresseDuPlanning = (actionId: number) => `#planning?action=${actionId}`;

/**
 * Dans la fiche d'une action, le planning tient en une carte : où il en est (« Il manque
 * 8 personnes ») et un lien vers sa page, où l'on a la place de le remplir.
 */
export function PlanningDeLAction({ actionId }: { actionId: number }) {
  const planning = usePlanning(actionId);
  if (!planning.estCharge) return null;
  const aDesJours = planning.jours.length > 0;
  const estPret = aDesJours && planning.poles.length > 0;
  const { manque } = resumeDeTousLesJours(planning.poles, planning.jours, planning.inscrits);
  const estPassee = !!planning.action && estActionPassee(planning.action.dateFin ?? planning.action.date, jourLocal());
  const etat = etatDuPlanning(planning, estPret, estPassee, manque);
  return (
    <section className="drawer-section">
      <div className="section-head"><h3>Planning des présences</h3>{aDesJours && <StatutDuPlanning ouvert={planning.ouvert} />}</div>
      <a className={'carte-planning' + (estPret && manque && !estPassee ? ' manque' : '')} href={adresseDuPlanning(actionId)}>
        <span className="carte-planning-etat">{etat}</span>
        <span className="carte-planning-lien">{aDesJours ? 'Ouvrir le planning' : 'Préparer un planning'} <Icon name="right" size={15} /></span>
      </a>
    </section>
  );
}

/** La phrase de la carte : où en est le planning, ou le pointage une fois la journée passée. */
function etatDuPlanning(planning: PlanningComplet, estPret: boolean, estPassee: boolean, manque: number): string {
  if (!planning.jours.length) return 'Pas encore de planning';
  if (!estPret) return 'Planning à terminer : ajoutez les pôles';
  if (estPassee) return `Journée passée · ${phraseDuPointage(resumeDuPointage(planning.inscrits))}`;
  return manque ? `Il manque ${manque} personne${manque > 1 ? 's' : ''}` : 'Tout est rempli';
}

/** « Réservé au bureau » ou « Ouvert aux membres », avec une pastille de couleur. */
export function StatutDuPlanning({ ouvert }: { ouvert: boolean }) {
  return <span className={'statut-planning' + (ouvert ? ' ouvert' : '')}><i aria-hidden="true" />{ouvert ? 'Ouvert aux membres' : 'Réservé au bureau'}</span>;
}

/** « samedi 12 décembre » */
export const dateLongue = (jour: string) =>
  new Intl.DateTimeFormat('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' }).format(new Date(`${jour}T12:00:00Z`));
