import { useEffect, useState } from 'react';

import type { PageProps } from '../App';
import { creneauxDuPlanning, messageDeRelance, resumeDesTrous, tranchesDeLaJournee, trousDuPlanning } from '../creneaux';
import { Drawer } from '../Drawer';
import { Icon } from '../Icon';
import { actuDeRemerciement, adresseDeLActuPreremplie } from '../actu-merci';
import { jourAOuvrir, messageDeRelanceDesJours, nomDuJour, periodeDeLAction, resumeDeTousLesJours } from '../jours';
import { hashParam } from '../lib';
import { estActionPassee, jourLocal, peutPointer, phraseDuPointage, resumeDuPointage } from '../pointage';
import { BilletsDuBureau } from './BilletDuBureau';
import { CreationDuPlanning } from './CreationDuPlanning';
import { FeuilleDeRoute } from './FeuilleDeRoute';
import { JoursDuPlanning } from './JoursDuPlanning';
import { dateLongue, ListeDesPoles, ReglagesDuPlanning, resumeDesHoraires, StatutDuPlanning } from './PlanningDeLAction';
import { PlusieursCreneaux } from './PlusieursCreneaux';
import { PointageDuBureau } from './PointageDuBureau';
import { DerniereRelance, FenetreDeRelance } from './RelanceDuPlanning';
import { usePlanning, type PlanningComplet } from './usePlanning';
import { useRelance, type RelanceEtat } from './useRelance';
import { vueDuJour, type PlanningEtat } from './vue-du-jour';
import { GrilleDuPlanning, ListeDesTrous } from './VuesDuPlanning';
import './planning.css';

type Filtre = 'tout' | 'manque';

/** Vrai sur un écran étroit (téléphone) : on y ouvre directement « Ce qui manque », la grille n'y tient pas. */
function useEstEtroit() {
  const requete = '(max-width: 720px)';
  const [estEtroit, setEstEtroit] = useState(() => matchMedia(requete).matches);
  useEffect(() => {
    const liste = matchMedia(requete);
    const surChangement = () => setEstEtroit(liste.matches);
    liste.addEventListener('change', surChangement);
    return () => liste.removeEventListener('change', surChangement);
  }, []);
  return estEtroit;
}

/**
 * L'action de l'adresse (#planning?action=12) et si l'on regarde sa feuille de route (&feuille=1),
 * relues quand l'adresse change sans quitter la page (autre planning, aller-retour vers la feuille).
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
 * bouton pour ouvrir le planning aux membres, ses propres créneaux, puis tout le planning en
 * grille ou seulement ce qui manque. Les horaires et les pôles se règlent dans un tiroir.
 */
export function PagePlanning({ profile }: PageProps) {
  const { actionId, estFeuille, jour } = useAdresseDuPlanning();
  if (!actionId) return <div className="card muted">Choisissez une action dans le Pilotage pour voir son planning.</div>;
  return <PlanningDUneAction key={actionId} actionId={actionId} moi={profile.id} estFeuille={estFeuille} jourDeLAdresse={jour} />;
}

type PropsDuPlanning = { actionId: number; moi: string; estFeuille: boolean; jourDeLAdresse: string };

/** Le planning d'une action : sans jour, la création guidée ; sinon le jour choisi dans les pastilles. */
function PlanningDUneAction({ actionId, moi, estFeuille, jourDeLAdresse }: PropsDuPlanning) {
  const planning = usePlanning(actionId);
  const [jourChoisi, setJourChoisi] = useState(jourDeLAdresse);
  const relance = useRelance(actionId);
  if (!planning.estCharge) return <div className="card"><div className="skeleton" /></div>;
  const jour = planning.jours.find((j) => j.jour === jourChoisi) ?? jourAOuvrir(planning.jours, jourLocal());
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
      {planning.estSurPlusieursJours || !estPassee
        ? <JoursDuPlanning planning={planning} jourChoisi={jour} onChoisir={setJourChoisi} estPassee={estPassee} />
        : null}
      <JourneeDuPlanning planning={planning} vue={vue} moi={moi} actionId={actionId} />
    </div>
  );
}

/** Une journée du planning : pointage, ses propres créneaux, puis tout en grille ou ce qui manque. */
function JourneeDuPlanning({ planning, vue, moi, actionId }: { planning: PlanningComplet; vue: PlanningEtat; moi: string; actionId: number }) {
  const estEtroit = useEstEtroit();
  const [filtre, setFiltre] = useState<Filtre | null>(null);
  const [reglagesOuverts, setReglagesOuverts] = useState(false);
  const tranches = tranchesDeLaJournee(vue.horaires);
  const estPret = tranches.length > 0 && planning.poles.length > 0;
  const trous = trousDuPlanning(vue.poles, tranches, vue.inscrits, moi);
  const filtreActif = filtre ?? (estEtroit ? 'manque' : 'tout');
  const aujourdhui = jourLocal();
  const estPasse = estActionPassee(vue.jour, aujourdhui);
  const pointageVisible = peutPointer(vue.jour, aujourdhui);
  return (
    <>
      {!estPret && <div className="card planning-a-finir">Il reste à ajouter les pôles (stand, buvette…).<ReglagesEnLigne planning={planning} vue={vue} /></div>}
      {estPret && (
        <>
          {pointageVisible && <PointageDuBureau planning={vue} dureeMinutes={vue.horaires.dureeMinutes} />}
          {!estPasse && <div className="planning-bandeau">
            <BilletsDuBureau planning={vue} moi={moi} dureeMinutes={vue.horaires.dureeMinutes} />
            <div className="seg planning-filtres" role="group" aria-label="Que montrer">
              <button className={filtreActif === 'tout' ? 'on' : ''} aria-pressed={filtreActif === 'tout'} onClick={() => setFiltre('tout')}>Tout le planning</button>
              <button className={filtreActif === 'manque' ? 'on' : ''} aria-pressed={filtreActif === 'manque'} onClick={() => setFiltre('manque')}>
                Ce qui manque{trous.length > 0 && <span className="compte">{resumeDesTrous(trous).manque}</span>}
              </button>
            </div>
          </div>}
          {!vue.poles.length && <div className="card muted">Aucun pôle ce jour-là : tous sont marqués absents dans « Horaires et pôles ».</div>}
          {(filtreActif === 'tout' || estPasse) && !estEtroit && vue.poles.length > 0 && <GrilleDuPlanning planning={vue} tranches={tranches} moi={moi} />}
          {/* Sur téléphone, « Tout » est une liste : la grille ne tient pas sur un petit écran. */}
          {(filtreActif === 'manque' || estEtroit) && !(estPasse && !estEtroit) && (
            <ListeDesTrous trous={filtreActif === 'manque' && !estPasse ? trous : creneauxDuPlanning(vue.poles, tranches, vue.inscrits, moi)} planning={vue} moi={moi} />
          )}
        </>
      )}
      <div className="planning-pied">
        <span>{dateLongue(vue.jour)} · {resumeDesHoraires(vue.horaires)} · {vue.poles.length} pôle{vue.poles.length > 1 ? 's' : ''}</span>
        <button className="link" onClick={() => setReglagesOuverts(true)}>Horaires de ce jour et pôles</button>
        <a className="planning-imprimer" href={`#planning?action=${actionId}&feuille=1&jour=${vue.jour}`}><Icon name="printer" size={15} /> Imprimer la feuille de route</a>
      </div>
      {reglagesOuverts && (
        <Drawer title={`Horaires et pôles · ${dateLongue(vue.jour)}`} onClose={() => setReglagesOuverts(false)}>
          <ReglagesEnLigne planning={planning} vue={vue} />
        </Drawer>
      )}
    </>
  );
}

function ReglagesEnLigne({ planning, vue }: { planning: PlanningComplet; vue: PlanningEtat }) {
  return (
    <div className="planning-reglages">
      <ReglagesDuPlanning key={`${vue.jour}-${vue.horaires.debut}-${vue.horaires.fin}-${vue.horaires.dureeMinutes}`} planning={vue} horaires={vue.horaires} />
      <ListeDesPoles planning={planning} jour={vue.jour} />
      <PlusieursCreneaux planning={vue} horaires={vue.horaires} />
    </div>
  );
}

type PropsDEntete = { planning: PlanningComplet; actionId: number; relance: RelanceEtat };

/** Ce qui manque, sur toute l'action : par pôle pour un seul jour, par jour quand il y en a plusieurs. */
function resumeDuPlanning(planning: PlanningComplet) {
  const { manque, jourLePlusEnManque } = resumeDeTousLesJours(planning.poles, planning.jours, planning.inscrits);
  const seul = !planning.estSurPlusieursJours && planning.jours[0] ? vueDuJour(planning, planning.jours[0]) : null;
  const trousDuSeulJour = seul ? trousDuPlanning(seul.poles, tranchesDeLaJournee(seul.horaires), seul.inscrits) : [];
  const ou = jourLePlusEnManque ? nomDuJour(jourLePlusEnManque) : seul && resumeDesTrous(trousDuSeulJour).poleLePlusEnManque;
  const action = planning.action;
  const periode = action ? (seul ? dateLongue(action.date) : periodeDeLAction(action.date, action.dateFin)) : '';
  const message = !action ? '' : seul
    ? messageDeRelance(action.titre, periode, trousDuSeulJour, seul.horaires.dureeMinutes)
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
