import { useEffect, useState } from 'react';

import type { PageProps } from '../App';
import { messageDeRelance, resumeDesTrous } from '../creneaux';
import { Icon } from '../Icon';
import { actuDeRemerciement, adresseDeLActuPreremplie } from '../actu-merci';
import { creneauxDuJour, jourAOuvrir, messageDeRelanceDesJours, nomDuJour, periodeDeLAction, resumeDeTousLesJours, trousDuJour } from '../jours';
import { hashParam } from '../lib';
import { estActionPassee, jourLocal, peutPointer, phraseDuPointage, resumeDuPointage } from '../pointage';
import { AgendaDesJours } from './AgendaDesJours';
import { BilletsDuBureau } from './BilletDuBureau';
import { CreationDuPlanning } from './CreationDuPlanning';
import { FeuilleDeRoute } from './FeuilleDeRoute';
import { JoursDuPlanning } from './JoursDuPlanning';
import { dateLongue, StatutDuPlanning } from './PlanningDeLAction';
import { PointageDuBureau } from './PointageDuBureau';
import { PolesDuJour } from './PolesDuJour';
import { DerniereRelance, FenetreDeRelance } from './RelanceDuPlanning';
import { usePlanning, type PlanningComplet } from './usePlanning';
import { useRelance, type RelanceEtat } from './useRelance';
import { vueDuJour, type PlanningEtat } from './vue-du-jour';
import { ListeDesTrous } from './VuesDuPlanning';
import './planning.css';

type Filtre = 'poles' | 'manque';

/**
 * L'action de l'adresse (#planning?action=12), le jour (&jour=…) et si l'on regarde la feuille de
 * route (&feuille=1), relus quand l'adresse change sans quitter la page.
 */
function useAdresseDuPlanning() {
  const lire = () => ({ actionId: Number(hashParam('action')), estFeuille: hashParam('feuille') === '1', jour: hashParam('jour') ?? '' });
  const [adresse, setAdresse] = useState(lire);
  useEffect(() => {
    const surChangement = () => setAdresse(lire());
    addEventListener('hashchange', surChangement);
    return () => removeEventListener('hashchange', surChangement);
  }, []);
  return adresse;
}

/**
 * La page Planning d'une action (#planning?action=12) : une phrase qui dit ce qui manque, le
 * bouton pour ouvrir le planning aux membres, une pastille par jour, puis les pôles du jour.
 */
export function PagePlanning({ profile }: PageProps) {
  const { actionId, estFeuille, jour } = useAdresseDuPlanning();
  if (!actionId) return <div className="card muted">Choisissez une action dans le Pilotage pour voir son planning.</div>;
  return <PlanningDUneAction key={actionId} actionId={actionId} moi={profile.id} estFeuille={estFeuille} jourDeLAdresse={jour} />;
}

type PropsDuPlanning = { actionId: number; moi: string; estFeuille: boolean; jourDeLAdresse: string };

/** Le planning d'une action : sans jour, on commence par le premier ; sinon le jour choisi dans les pastilles. */
function PlanningDUneAction({ actionId, moi, estFeuille, jourDeLAdresse }: PropsDuPlanning) {
  const planning = usePlanning(actionId);
  const [jourChoisi, setJourChoisi] = useState(jourDeLAdresse);
  const [estEnAgenda, setEstEnAgenda] = useState(false);
  const relance = useRelance(actionId);
  if (!planning.estCharge) return <div className="card"><div className="skeleton" /></div>;
  const jour = planning.jours.includes(jourChoisi) ? jourChoisi : jourAOuvrir(planning.jours, jourLocal());
  if (!jour) {
    return (
      <div className="page-planning">
        <EnteteDeLaPage planning={planning} actionId={actionId} relance={relance} />
        <CreationDuPlanning planning={planning} />
      </div>
    );
  }
  const vue = vueDuJour(planning, jour);
  if (estFeuille) return <FeuilleDeRoute planning={vue} actionId={actionId} />;
  const estPassee = !!planning.action && estActionPassee(planning.action.dateFin ?? planning.action.date, jourLocal());
  return (
    <div className="page-planning">
      <EnteteDeLaPage planning={planning} actionId={actionId} relance={relance} />
      <div className="affichage-planning" role="group" aria-label="Affichage du planning">
        <button className={estEnAgenda ? '' : 'on'} aria-pressed={!estEnAgenda} onClick={() => setEstEnAgenda(false)}>
          <Icon name="list" size={18} /> Jour par jour
        </button>
        <button className={estEnAgenda ? 'on' : ''} aria-pressed={estEnAgenda} onClick={() => setEstEnAgenda(true)}>
          <Icon name="columns" size={18} /> Agenda de tous les jours
        </button>
      </div>
      {estEnAgenda
        ? <AgendaDesJours planning={planning} moi={moi} onOuvrirJour={(j) => { setJourChoisi(j); setEstEnAgenda(false); }} />
        : <>
            <JoursDuPlanning planning={planning} jourChoisi={jour} onChoisir={setJourChoisi} estPassee={estPassee} />
            <JourneeDuPlanning key={jour} planning={planning} vue={vue} moi={moi} actionId={actionId} />
          </>}
    </div>
  );
}

/** Une journée : pointage, ses propres créneaux, puis les pôles du jour (ou seulement ce qui manque). */
function JourneeDuPlanning({ planning, vue, moi, actionId }: { planning: PlanningComplet; vue: PlanningEtat; moi: string; actionId: number }) {
  const [filtre, setFiltre] = useState<Filtre>('poles');
  const trous = trousDuJour(vue.poles, vue.jour, vue.inscrits, moi);
  const aujourdhui = jourLocal();
  const estPasse = estActionPassee(vue.jour, aujourdhui);
  const aDesPoles = vue.poles.length > 0;
  return (
    <>
      <h2 className="titre-du-jour">{dateLongue(vue.jour)}</h2>
      {aDesPoles && peutPointer(vue.jour, aujourdhui) && <PointageDuBureau planning={vue} />}
      {aDesPoles && !estPasse && (
        <div className="planning-bandeau">
          <BilletsDuBureau planning={vue} moi={moi} />
          <div className="seg planning-filtres" role="group" aria-label="Que montrer">
            <button className={filtre === 'poles' ? 'on' : ''} aria-pressed={filtre === 'poles'} onClick={() => setFiltre('poles')}>Les pôles</button>
            <button className={filtre === 'manque' ? 'on' : ''} aria-pressed={filtre === 'manque'} onClick={() => setFiltre('manque')}>
              Ce qui manque{trous.length > 0 && <span className="compte">{resumeDesTrous(trous).manque}</span>}
            </button>
          </div>
        </div>
      )}
      {filtre === 'manque' && !estPasse
        ? <ListeDesTrous trous={trous} planning={vue} moi={moi} />
        : <PolesDuJour planning={planning} vue={vue} moi={moi} />}
      {estPasse && aDesPoles && <ListeDesTrous trous={creneauxDuJour(vue.poles, vue.jour, vue.inscrits, moi)} planning={vue} moi={moi} />}
      {aDesPoles && (
        <div className="planning-pied">
          <a className="planning-imprimer" href={`#planning?action=${actionId}&feuille=1&jour=${vue.jour}`}><Icon name="printer" size={15} /> Imprimer la feuille de route de ce jour</a>
        </div>
      )}
    </>
  );
}

type PropsDEntete = { planning: PlanningComplet; actionId: number; relance: RelanceEtat };

/** Ce qui manque, sur toute l'action : par pôle pour un seul jour, par jour quand il y en a plusieurs. */
function resumeDuPlanning(planning: PlanningComplet) {
  const { manque, jourLePlusEnManque } = resumeDeTousLesJours(planning.poles, planning.jours, planning.inscrits);
  const seul = !planning.estSurPlusieursJours ? planning.jours[0] : null;
  const trousDuSeulJour = seul ? trousDuJour(planning.poles, seul, planning.inscrits) : [];
  const ou = jourLePlusEnManque ? nomDuJour(jourLePlusEnManque) : seul && resumeDesTrous(trousDuSeulJour).poleLePlusEnManque;
  const action = planning.action;
  const periode = action ? (seul ? dateLongue(action.date) : periodeDeLAction(action.date, action.dateFin)) : '';
  const message = !action ? '' : seul
    ? messageDeRelance(action.titre, periode, trousDuSeulJour, 60)
    : messageDeRelanceDesJours(action.titre, periode, { manque, jourLePlusEnManque });
  return { manque, ou: ou ? (jourLePlusEnManque ? ou : `au pôle ${ou}`) : null, periode, message };
}

/** Le fil d'Ariane, le titre, la phrase qui résume ce qui manque et le bouton d'ouverture aux membres. */
function EnteteDeLaPage({ planning, actionId, relance }: PropsDEntete) {
  const [fenetreOuverte, setFenetreOuverte] = useState(false);
  const action = planning.action;
  const estPret = planning.jours.length > 0 && planning.poles.length > 0;
  const estPassee = !!action && estActionPassee(action.dateFin ?? action.date, jourLocal());
  const { manque, ou, periode, message } = resumeDuPlanning(planning);
  const titre = action ? `${action.emoji ? `${action.emoji} ` : ''}${action.titre}` : 'Action';
  const inscrits = planning.inscrits.length;
  const nbJours = planning.jours.length;
  return (
    <header className="planning-tete">
      <div>
        <p className="planning-fil"><a href="#pilotage">Pilotage</a> › <a href={`#pilotage?action=${actionId}`}>{titre}</a> › Planning</p>
        <h1>Planning · {action?.titre ?? 'Action'}</h1>
        {estPret && estPassee && (
          <p className="planning-phrase">{nbJours > 1 ? 'Les journées sont passées.' : 'La journée est passée.'} {inscrits ? phraseDuPointage(resumeDuPointage(planning.inscrits)) : 'Personne ne s’était inscrit.'}</p>
        )}
        {estPret && !estPassee && (
          <p className="planning-phrase">
            {manque
              ? <>Il manque <em>{manque} personne{manque > 1 ? 's' : ''}</em>{ou ? <>, surtout {ou}</> : null}.</>
              : <>Tout est rempli. Merci à tous !</>}
          </p>
        )}
        {action && nbJours > 0 && (
          <p className="planning-sous">{periode}{nbJours > 1 ? ` · ${nbJours} jours` : ''} · {inscrits} bénévole{inscrits > 1 ? 's' : ''}</p>
        )}
        <DerniereRelance relance={relance.derniere} />
      </div>
      {nbJours > 0 && estPassee && action && inscrits > 0 && (
        <div className="planning-actions">
          {/* Le bureau relit l'actu préparée, puis la publie lui-même depuis la page Actus. */}
          <button className="primary" onClick={() => { location.hash = adresseDeLActuPreremplie(actuDeRemerciement(action.titre, periode, planning.inscrits)); }}>
            Remercier dans une actu
          </button>
        </div>
      )}
      {nbJours > 0 && !estPassee && (
        <div className="planning-actions">
          <StatutDuPlanning ouvert={planning.ouvert} />
          {planning.ouvert
            ? <button onClick={() => planning.basculerOuverture(false)}>Réserver au bureau</button>
            : <button className={manque ? '' : 'primary'} disabled={!estPret} onClick={() => planning.basculerOuverture(true)}>Ouvrir aux membres</button>}
          {/* Le geste du bureau quand il manque du monde : un seul bouton principal à la fois. */}
          {estPret && manque > 0 && <button className="primary" onClick={() => setFenetreOuverte(true)}>Prévenir les membres</button>}
        </div>
      )}
      {fenetreOuverte && action && (
        <FenetreDeRelance relance={relance} estOuvert={planning.ouvert} messagePropose={message}
          onFermer={() => setFenetreOuverte(false)}
          onEnvoyee={() => { setFenetreOuverte(false); planning.recharger(); }} />
      )}
    </header>
  );
}
