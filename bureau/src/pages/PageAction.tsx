import type { PageProps } from '../App';
import { Thread } from '../Discussion';
import { Icon, Skeleton } from '../Icon';
import { hashParam, isOverdue, type Action, type BureauMember } from '../lib';
import { EvenementDeLAction } from './EvenementDeLAction';
import { ChampsDeLAction } from './FicheAction';
export { adresseDeLAction } from './FicheAction';
import { TachesParEtapes, toutesLesTaches } from './PageTaches';
import { TONE } from './PilotageViews';
import { PlanningDeLAction } from './PlanningDeLAction';
import { useFicheAction, type FicheActionEtat } from './useFicheAction';
import { useTachesParEtapes, type TachesParEtapes as EtatDesTaches } from './useTachesParEtapes';

/**
 * La page d'une action (#action?id=12), en pleine page : les tâches par étapes à gauche, et à
 * droite ses infos, l'événement de l'agenda, le planning et la discussion du bureau.
 * L'ancienne adresse des tâches seules (#taches?action=12) mène ici aussi.
 */
export function PageAction({ profile }: PageProps) {
  const actionId = Number(hashParam('id') ?? hashParam('action'));
  if (!actionId) return <div className="card muted">Choisissez une action dans le Pilotage.</div>;
  return <ChargementDeLAction key={actionId} actionId={actionId} profile={profile} />;
}

type PropsDeChargement = { actionId: number; profile: PageProps['profile'] };

function ChargementDeLAction({ actionId, profile }: PropsDeChargement) {
  const page = useTachesParEtapes(actionId, profile.tenant_id);
  if (page.erreur && !page.estCharge) return <div className="card">Impossible de charger l’action : {page.erreur}</div>;
  if (!page.estCharge) return <div className="card"><Skeleton lines={8} /></div>;
  if (!page.action) return <div className="card muted">Cette action n’existe plus. <a href="#pilotage">Retour au Pilotage</a></div>;
  // Les champs ne se lisent qu'une fois l'action chargée : la fiche part de ses vraies valeurs.
  return <ActionEnPleinePage action={page.action} members={page.members ?? []} page={page} profile={profile} />;
}

type Props = { action: Action; members: BureauMember[]; page: EtatDesTaches; profile: PageProps['profile'] };

function ActionEnPleinePage({ action, members, page, profile }: Props) {
  const fiche = useFicheAction({
    action, depart: null, moi: profile.id, tenant: profile.tenant_id,
    onChanged: page.recharger, onClose: () => { location.hash = '#pilotage'; }, onCreee: () => undefined,
  });
  return (
    <div className="page-action">
      <EnTeteDeLAction fiche={fiche} page={page} />
      <div className="page-action-colonnes">
        <TachesParEtapes page={page} moi={profile.id} />
        <aside className="page-action-cote">
          <section className="carte-cote" aria-labelledby="titre-infos">
            <h2 id="titre-infos">L’action</h2>
            <ChampsDeLAction fiche={fiche} members={members} />
          </section>
          <section className="carte-cote"><EvenementDeLAction fiche={fiche} /></section>
          <section className="carte-cote"><PlanningDeLAction actionId={action.id} /></section>
          <section className="carte-cote" aria-labelledby="titre-discussion">
            <div className="section-head"><h2 id="titre-discussion">Discussion</h2><span className="muted small">Bureau uniquement</span></div>
            <Thread profile={profile} actionId={action.id} placeholder={`Écrire à propos de « ${fiche.champs.titre || 'cette action'} »…`} />
          </section>
        </aside>
      </div>
    </div>
  );
}

/** Le titre, le statut, une phrase qui dit où en sont les tâches, et l'enregistrement automatique. */
function EnTeteDeLAction({ fiche, page }: { fiche: FicheActionEtat; page: EtatDesTaches }) {
  const { champs } = fiche;
  const taches = toutesLesTaches(page.rangees);
  const aFaire = taches.filter((t) => !t.estTerminee);
  const enRetard = aFaire.filter((t) => isOverdue(t.modele.echeance, 'À faire')).length;
  return (
    <header className="taches-tete">
      <div>
        <p className="planning-fil"><a href="#pilotage">Pilotage</a> › {champs.titre || 'Action'}</p>
        <h1 className="page-action-titre"><span className="emoji-box">{champs.emoji || '📌'}</span>{champs.titre || 'Action'}</h1>
        <span className={'pill ' + TONE[champs.statut]}>{champs.statut}</span>
        <p className="planning-phrase">
          {!taches.length ? 'Aucune tâche pour l’instant : ajoutez la première dans une étape.'
            : !aFaire.length ? 'Tout est fait. Bravo !'
              : <>{aFaire.length} tâche{aFaire.length > 1 ? 's' : ''} à faire{enRetard ? <>, dont <em>{enRetard} en retard</em></> : null}.</>}
        </p>
      </div>
      <div className="page-action-outils">
        <span className="muted small" aria-live="polite">{fiche.etat === 'a_enregistrer' ? 'Enregistrement…' : fiche.etat === 'enregistre' ? 'Enregistré ✓' : 'Les modifications s’enregistrent toutes seules'}</span>
        <button className="ghost danger" onClick={fiche.supprimer}><Icon name="trash" size={15} /> Supprimer</button>
      </div>
    </header>
  );
}
