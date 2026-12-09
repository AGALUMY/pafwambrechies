import { useState, type ReactNode } from 'react';

import type { PageProps } from '../App';
import { Thread, useUnread } from '../Discussion';
import { Drawer } from '../Drawer';
import { Icon, Skeleton } from '../Icon';
import { hashParam, isOverdue, type Action, type BureauMember } from '../lib';
import { EvenementDeLAction } from './EvenementDeLAction';
import { ChampsDeLAction } from './FicheAction';
export { adresseDeLAction } from './FicheAction';
import { TachesParEtapes, toutesLesTaches } from './PageTaches';
import { TONE } from './PilotageViews';
import { adresseDuPlanning } from './PlanningDeLAction';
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
  const [discussionOuverte, setDiscussionOuverte] = useState(false);
  return (
    <div className="page-action">
      <EnTeteDeLAction fiche={fiche} page={page}>
        <a className="button ghost" href={adresseDuPlanning(action.id)}><Icon name="calendar" size={15} /> Planning des présences</a>
        <BoutonDeDiscussion actionId={action.id} tenant={profile.tenant_id} estOuverte={discussionOuverte} onBasculer={() => setDiscussionOuverte(!discussionOuverte)} />
        <button className="ghost danger" onClick={fiche.supprimer}><Icon name="trash" size={15} /> Supprimer</button>
      </EnTeteDeLAction>
      <div className="page-action-colonnes">
        <TachesParEtapes page={page} moi={profile.id} />
        <aside className="page-action-cote">
          <section className="carte-cote" aria-labelledby="titre-infos">
            <h2 id="titre-infos">L’action</h2>
            <ChampsDeLAction fiche={fiche} members={members} />
          </section>
          <section className="carte-cote"><EvenementDeLAction fiche={fiche} /></section>
        </aside>
      </div>
      {discussionOuverte && (
        // Un volet par-dessus la page, comme l'ancienne fiche : on discute sans perdre les tâches de vue.
        <Drawer title="Discussion" subtitle="Bureau uniquement" onClose={() => setDiscussionOuverte(false)}>
          <Thread profile={profile} actionId={action.id} placeholder={`Écrire à propos de « ${fiche.champs.titre || 'cette action'} »…`} />
        </Drawer>
      )}
    </div>
  );
}

type PropsDuBouton = { actionId: number; tenant: string; estOuverte: boolean; onBasculer: () => void };

/** Ouvre ou ferme la discussion de l'action ; une pastille dit combien de messages restent à lire. */
function BoutonDeDiscussion({ actionId, tenant, estOuverte, onBasculer }: PropsDuBouton) {
  const nonLus = useUnread(tenant).get(actionId) ?? 0;
  return (
    <button className={estOuverte ? 'primary' : 'ghost'} aria-pressed={estOuverte} onClick={onBasculer}>
      <Icon name="chat" size={15} /> Discussion{nonLus > 0 && <span className="unread" aria-label={`${nonLus} non lus`}>{nonLus}</span>}
    </button>
  );
}

/** Le titre, le statut, une phrase qui dit où en sont les tâches, et l'enregistrement automatique. */
function EnTeteDeLAction({ fiche, page, children }: { fiche: FicheActionEtat; page: EtatDesTaches; children: ReactNode }) {
  const { champs } = fiche;
  const taches = toutesLesTaches(page.rangees);
  const aFaire = taches.filter((t) => !t.estTerminee);
  const enRetard = aFaire.filter((t) => isOverdue(t.modele.echeance, 'À faire')).length;
  return (
    // Un bandeau qui reste en haut quand on fait défiler les tâches : le planning et la discussion restent à portée.
    <header className="taches-tete page-action-bandeau">
      <div>
        <p className="planning-fil"><a href="#pilotage">Pilotage</a> › {champs.titre || 'Action'}</p>
        <div className="page-action-ligne-titre">
          <h1 className="page-action-titre"><span className="emoji-box">{champs.emoji || '📌'}</span>{champs.titre || 'Action'}</h1>
          <span className={'pill ' + TONE[champs.statut]}>{champs.statut}</span>
        </div>
        <p className="planning-phrase">
          {!taches.length ? 'Aucune tâche pour l’instant : ajoutez la première dans une étape.'
            : !aFaire.length ? 'Tout est fait. Bravo !'
              : <>{aFaire.length} tâche{aFaire.length > 1 ? 's' : ''} à faire{enRetard ? <>, dont <em>{enRetard} en retard</em></> : null}.</>}
        </p>
      </div>
      <div className="page-action-outils">
        {/* Tout s'enregistre seul : on ne le dit qu'au moment où ça se passe, le bandeau reste court. */}
        <span className="muted small" aria-live="polite">{fiche.etat === 'a_enregistrer' ? 'Enregistrement…' : fiche.etat === 'enregistre' ? 'Enregistré ✓' : ''}</span>
        {children}
      </div>
    </header>
  );
}
