import { Icon } from '../Icon';
import { isOverdue, type Tache } from '../lib';
import { regrouperLesTaches } from '../taches-groupees';
import { adresseDesTaches } from './PageTaches';

/**
 * Dans la fiche d'une action, les tâches tiennent en une carte : où elles en sont, et le lien vers
 * la page des tâches par étapes, où elles s'ajoutent et se rangent.
 */
export function TachesDeLAction({ actionId, taches }: { actionId: number; taches: Tache[] }) {
  const affichees = regrouperLesTaches(taches);
  const aFaire = affichees.filter((t) => !t.estTerminee);
  const enRetard = aFaire.filter((t) => isOverdue(t.modele.echeance, 'À faire')).length;
  const etat = !affichees.length ? 'Pas encore de tâche'
    : !aFaire.length ? `Tout est fait (${affichees.length} tâche${affichees.length > 1 ? 's' : ''})`
      : `${aFaire.length} à faire sur ${affichees.length}${enRetard ? `, dont ${enRetard} en retard` : ''}`;
  return (
    <section className="drawer-section">
      <div className="section-head"><h3>Tâches</h3></div>
      <a className={'carte-planning' + (enRetard ? ' manque' : '')} href={adresseDesTaches(actionId)}>
        <span className="carte-planning-etat">{etat}</span>
        <span className="carte-planning-lien">{affichees.length ? 'Ouvrir les tâches' : 'Ajouter des tâches'} <Icon name="right" size={15} /></span>
      </a>
    </section>
  );
}
