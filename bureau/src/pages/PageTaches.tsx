import { useState } from 'react';

import type { PageProps } from '../App';
import type { EtapeRangee } from '../etapes';
import { Icon, Skeleton } from '../Icon';
import { hashParam, isOverdue } from '../lib';
import type { TacheAffichee } from '../taches-groupees';
import { EtapeDesTaches, type ContexteDesCartes } from './EtapeDesTaches';
import { useTachesParEtapes, type TachesParEtapes } from './useTachesParEtapes';
import './taches.css';

/** L'adresse de la page des tâches d'une action. */
export const adresseDesTaches = (actionId: number) => `#taches?action=${actionId}`;

/** La page des tâches d'une action (#taches?action=12) : ses étapes l'une sous l'autre. */
export function PageTaches({ profile }: PageProps) {
  const actionId = Number(hashParam('action'));
  if (!actionId) return <div className="card muted">Choisissez une action dans le Pilotage pour voir ses tâches.</div>;
  return <TachesDUneAction key={actionId} actionId={actionId} moi={profile.id} tenant={profile.tenant_id} />;
}

const toutesLesTaches = (rangees: EtapeRangee[]) => rangees.flatMap((r) => Object.values(r.colonnes).flat());

function TachesDUneAction({ actionId, moi, tenant }: { actionId: number; moi: string; tenant: string }) {
  const page = useTachesParEtapes(actionId, tenant);
  const [seulementMoi, setSeulementMoi] = useState(false);
  const [repliees, setRepliees] = useState<Set<number>>(new Set());
  if (page.erreur && !page.estCharge) return <div className="card">Impossible de charger les tâches : {page.erreur}</div>;
  if (!page.estCharge) return <div className="card"><Skeleton lines={6} /></div>;
  const taches = toutesLesTaches(page.rangees);
  const contexte: ContexteDesCartes = {
    page, etapes: page.etapes ?? [], members: page.members ?? [], moi, estReferent: page.action?.referent === moi,
    estVisible: (t: TacheAffichee) => !seulementMoi || t.lignes.some((l) => l.responsable === moi),
    trouverTache: (cle: string) => taches.find((t) => t.cle === cle),
  };
  const basculer = (id: number) => {
    const suivantes = new Set(repliees);
    if (!suivantes.delete(id)) suivantes.add(id);
    setRepliees(suivantes);
  };
  return (
    <div className="page-taches">
      <EnTeteDesTaches page={page} actionId={actionId} taches={taches} seulementMoi={seulementMoi} onSeulementMoi={setSeulementMoi} />
      {page.rangees.map((rangee) => (
        <EtapeDesTaches key={rangee.etape.id} rangee={rangee} contexte={contexte} estOuverte={!repliees.has(rangee.etape.id)} onBasculer={() => basculer(rangee.etape.id)} />
      ))}
      <AjoutDEtape page={page} />
    </div>
  );
}

type PropsDEnTete = { page: TachesParEtapes; actionId: number; taches: TacheAffichee[]; seulementMoi: boolean; onSeulementMoi: (oui: boolean) => void };

/** Le titre, et une phrase qui dit où on en est : « 4 tâches à faire, dont 2 en retard. » */
function EnTeteDesTaches({ page, actionId, taches, seulementMoi, onSeulementMoi }: PropsDEnTete) {
  const action = page.action;
  const titre = action ? `${action.emoji ? `${action.emoji} ` : ''}${action.titre}` : 'Action';
  const aFaire = taches.filter((t) => !t.estTerminee);
  const enRetard = aFaire.filter((t) => isOverdue(t.modele.echeance, 'À faire')).length;
  return (
    <header className="taches-tete">
      <div>
        <p className="planning-fil"><a href="#pilotage">Pilotage</a> › <a href={`#pilotage?action=${actionId}`}>{titre}</a> › Tâches</p>
        <h1>Tâches · {action?.titre ?? 'Action'}</h1>
        <p className="planning-phrase">
          {!taches.length ? 'Aucune tâche pour l’instant : ajoutez la première dans une étape.'
            : !aFaire.length ? 'Tout est fait. Bravo !'
              : <>{aFaire.length} tâche{aFaire.length > 1 ? 's' : ''} à faire{enRetard ? <>, dont <em>{enRetard} en retard</em></> : null}.</>}
        </p>
      </div>
      <label className="filtre-moi">
        <input type="checkbox" checked={seulementMoi} onChange={(e) => onSeulementMoi(e.target.checked)} /> Mes tâches seulement
      </label>
    </header>
  );
}

function AjoutDEtape({ page }: { page: TachesParEtapes }) {
  const [nom, setNom] = useState('');
  const ajouter = () => {
    if (!nom.trim()) return;
    page.ajouterEtape(nom.trim());
    setNom('');
  };
  return (
    <div className="ajout-etape">
      <input placeholder="Nouvelle étape (ex. Bilan)" aria-label="Nom de la nouvelle étape" value={nom} onChange={(e) => setNom(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && ajouter()} />
      <button className="ghost" disabled={!nom.trim()} onClick={ajouter}><Icon name="plus" size={15} /> Ajouter une étape</button>
    </div>
  );
}
