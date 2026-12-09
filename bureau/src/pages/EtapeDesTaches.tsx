import { useCallback, useState, type DragEvent, type ReactNode } from 'react';

import { Bulle } from '../components/ui/Bulle';
import { ChoixDesPersonnes } from '../components/ui/ChoixDesPersonnes';
import { COLONNES, type Colonne, type Etape, type EtapeRangee } from '../etapes';
import { Icon } from '../Icon';
import { formatDay, type BureauMember } from '../lib';
import type { TacheAffichee } from '../taches-groupees';
import { CarteDeTache } from './CarteDeTache';
import type { NouvelleTacheDEtape, TachesParEtapes } from './useTachesParEtapes';

export type ContexteDesCartes = {
  page: TachesParEtapes; etapes: Etape[]; members: BureauMember[]; moi: string; estReferent: boolean;
  /** Ne montrer que les tâches où « moi » figure. */
  estVisible: (tache: TacheAffichee) => boolean;
  trouverTache: (cle: string) => TacheAffichee | undefined;
};

type Props = { rangee: EtapeRangee; contexte: ContexteDesCartes; estOuverte: boolean; onBasculer: () => void };

/** Une étape : son en-tête (avancement, date), la zone « À ranger » avec l'ajout, puis les trois colonnes. */
export function EtapeDesTaches({ rangee, contexte, estOuverte, onBasculer }: Props) {
  const { etape, faites, total } = rangee;
  return (
    <section className={'etape' + (estOuverte ? '' : ' repliee')} aria-labelledby={`etape-${etape.id}`}>
      <EnTeteDEtape etape={etape} faites={faites} total={total} estOuverte={estOuverte} onBasculer={onBasculer} page={contexte.page} />
      {estOuverte && (
        <div className="etape-corps">
          <ZoneDeDepot etapeId={etape.id} colonne="a_ranger" contexte={contexte} className="a-ranger">
            <span className="a-ranger-titre">À ranger</span>
            <div className="a-ranger-cartes">
              {rangee.colonnes.a_ranger.filter(contexte.estVisible).map((t) => <CarteDeTache key={t.cle} tache={t} etapeId={etape.id} {...contexte} />)}
            </div>
            <BarreDAjout etape={etape} contexte={contexte} />
          </ZoneDeDepot>
          <div className="colonnes-taches">
            {COLONNES.map((c) => <ColonneDeTaches key={c.cle} etapeId={etape.id} colonne={c.cle} nom={c.nom} taches={rangee.colonnes[c.cle].filter(contexte.estVisible)} contexte={contexte} />)}
          </div>
        </div>
      )}
    </section>
  );
}

type PropsDEnTete = { etape: Etape; faites: number; total: number; estOuverte: boolean; onBasculer: () => void; page: TachesParEtapes };

function EnTeteDEtape({ etape, faites, total, estOuverte, onBasculer, page }: PropsDEnTete) {
  const [estEnEdition, setEstEnEdition] = useState(false);
  const fermer = useCallback(() => setEstEnEdition(false), []);
  return (
    <header className="etape-tete">
      <button className="etape-titre" aria-expanded={estOuverte} onClick={onBasculer}>
        <Icon name={estOuverte ? 'down' : 'right'} size={16} />
        <h2 id={`etape-${etape.id}`}>{etape.nom}</h2>
        {etape.echeance && <span className="etape-date">à finir pour le {formatDay(etape.echeance)}</span>}
      </button>
      <span className="etape-avancement">
        {faites}/{total} faite{faites > 1 ? 's' : ''}
        <span className="barre" aria-hidden="true"><i style={{ width: total ? `${(faites / total) * 100}%` : 0 }} /></span>
      </span>
      <span className="ancre-bulle">
        <button className="icon-btn" aria-label={`Modifier l’étape ${etape.nom}`} aria-expanded={estEnEdition} onClick={() => setEstEnEdition(!estEnEdition)}><Icon name="edit" size={15} /></button>
        {estEnEdition && (
          <Bulle libelle={`Modifier l’étape ${etape.nom}`} onFermer={fermer}>
            <label className="champ-bulle">Nom
              <input defaultValue={etape.nom} onBlur={(e) => e.target.value.trim() && e.target.value !== etape.nom && page.modifierEtape(etape, { nom: e.target.value.trim() })} />
            </label>
            <label className="champ-bulle">À finir pour le
              <input type="date" value={etape.echeance ?? ''} onChange={(e) => page.modifierEtape(etape, { echeance: e.target.value || null })} />
            </label>
            <PlaceDeLEtape etape={etape} page={page} />
            <button className="ghost danger" onClick={() => page.supprimerEtape(etape)}><Icon name="trash" size={15} /> Supprimer l’étape</button>
          </Bulle>
        )}
      </span>
    </header>
  );
}

/** Monter ou descendre l'étape parmi les autres : la placer où l'on veut, cran par cran. */
function PlaceDeLEtape({ etape, page }: { etape: Etape; page: TachesParEtapes }) {
  const rang = page.rangees.findIndex((r) => r.etape.id === etape.id);
  return (
    <div className="place-etape" role="group" aria-label="Place de l’étape">
      <button className="ghost" disabled={rang <= 0} onClick={() => page.deplacerEtape(etape, -1)}><Icon name="up" size={15} /> Monter</button>
      <button className="ghost" disabled={rang >= page.rangees.length - 1} onClick={() => page.deplacerEtape(etape, 1)}><Icon name="down" size={15} /> Descendre</button>
    </div>
  );
}

type PropsDeZone = { etapeId: number; colonne: Colonne; contexte: ContexteDesCartes; className: string; children: ReactNode };

/** Une zone où l'on peut lâcher une tâche glissée : elle change alors d'étape ou de colonne. */
function ZoneDeDepot({ etapeId, colonne, contexte, className, children }: PropsDeZone) {
  const [estSurvolee, setEstSurvolee] = useState(false);
  function deposer(e: DragEvent) {
    e.preventDefault();
    setEstSurvolee(false);
    const tache = contexte.trouverTache(e.dataTransfer.getData('text/plain'));
    if (tache) contexte.page.deplacerTache(tache, etapeId, colonne);
  }
  return (
    <div className={className + (estSurvolee ? ' survolee' : '')} onDrop={deposer}
      onDragOver={(e) => { e.preventDefault(); setEstSurvolee(true); }} onDragLeave={() => setEstSurvolee(false)}>
      {children}
    </div>
  );
}

type PropsDeColonne = { etapeId: number; colonne: Colonne; nom: string; taches: TacheAffichee[]; contexte: ContexteDesCartes };

/** Une colonne : les tâches à faire, puis les faites repliées derrière « ✓ 2 faites ». */
function ColonneDeTaches({ etapeId, colonne, nom, taches, contexte }: PropsDeColonne) {
  const [faitesVisibles, setFaitesVisibles] = useState(false);
  const aFaire = taches.filter((t) => !t.estTerminee);
  const faites = taches.filter((t) => t.estTerminee);
  return (
    <ZoneDeDepot etapeId={etapeId} colonne={colonne} contexte={contexte} className={`colonne-taches c-${colonne}`}>
      <h3><i aria-hidden="true" />{nom}</h3>
      {aFaire.map((t) => <CarteDeTache key={t.cle} tache={t} etapeId={etapeId} {...contexte} />)}
      {!aFaire.length && <p className="colonne-vide">{faites.length ? 'Tout est fait' : 'Glissez une tâche ici'}</p>}
      {faites.length > 0 && (
        <button className="faites-repli" aria-expanded={faitesVisibles} onClick={() => setFaitesVisibles(!faitesVisibles)}>
          <Icon name={faitesVisibles ? 'down' : 'right'} size={13} /> {faites.length} faite{faites.length > 1 ? 's' : ''}
        </button>
      )}
      {faitesVisibles && faites.map((t) => <CarteDeTache key={t.cle} tache={t} etapeId={etapeId} {...contexte} />)}
    </ZoneDeDepot>
  );
}

const BROUILLON_VIDE: NouvelleTacheDEtape = { libelle: '', responsables: [], echeance: '', colonne: 'a_ranger' };

/** Ajouter une tâche : son libellé, puis qui, pour quand et dans quelle colonne, avant « Ajouter ». */
function BarreDAjout({ etape, contexte }: { etape: Etape; contexte: ContexteDesCartes }) {
  const [brouillon, setBrouillon] = useState(BROUILLON_VIDE);
  const [choixOuvert, setChoixOuvert] = useState(false);
  const fermer = useCallback(() => setChoixOuvert(false), []);
  const changer = (changement: Partial<NouvelleTacheDEtape>) => setBrouillon({ ...brouillon, ...changement });
  async function ajouter() {
    if (!brouillon.libelle.trim()) return;
    await contexte.page.ajouterTache(etape, brouillon);
    // La colonne et les personnes restent : on enchaîne souvent plusieurs tâches au même endroit.
    setBrouillon({ ...brouillon, libelle: '', echeance: '' });
  }
  const nombre = brouillon.responsables.length;
  return (
    <div className="barre-ajout">
      <input className="barre-ajout-libelle" placeholder={`+ Ajouter une tâche à « ${etape.nom} »`} aria-label={`Nouvelle tâche pour ${etape.nom}`}
        value={brouillon.libelle} onChange={(e) => changer({ libelle: e.target.value })} onKeyDown={(e) => e.key === 'Enter' && ajouter()} />
      <span className="ancre-bulle">
        <button className="mini" aria-expanded={choixOuvert} onClick={() => setChoixOuvert(!choixOuvert)}>{nombre ? `${nombre} personne${nombre > 1 ? 's' : ''}` : '+ Qui ?'}</button>
        {choixOuvert && (
          <Bulle libelle="Qui s’en occupe ?" onFermer={fermer}>
            <ChoixDesPersonnes membres={contexte.members} choisis={brouillon.responsables} moi={contexte.moi} onChanger={(responsables) => changer({ responsables })} />
          </Bulle>
        )}
      </span>
      <input type="date" aria-label="Pour quand" title={etape.echeance ? 'Vide : la date de l’étape' : undefined} value={brouillon.echeance} onChange={(e) => changer({ echeance: e.target.value })} />
      <select aria-label="Colonne" value={brouillon.colonne} onChange={(e) => changer({ colonne: e.target.value as Colonne })}>
        <option value="a_ranger">À ranger</option>
        {COLONNES.map((c) => <option key={c.cle} value={c.cle}>{c.nom}</option>)}
      </select>
      <button className="primary" disabled={!brouillon.libelle.trim()} onClick={ajouter}><Icon name="plus" size={15} /> Ajouter</button>
    </div>
  );
}
