import { useState } from 'react';

import type { EtapeRangee } from '../etapes';
import { Icon } from '../Icon';
import type { TacheAffichee } from '../taches-groupees';
import { EtapeDesTaches, type ContexteDesCartes } from './EtapeDesTaches';
import type { TachesParEtapes as EtatDesTaches } from './useTachesParEtapes';
import './taches.css';

export const toutesLesTaches = (rangees: EtapeRangee[]) => rangees.flatMap((r) => Object.values(r.colonnes).flat());

/**
 * Les tâches d'une action, étape par étape (dans la page de l'action) : le filtre « Mes tâches
 * seulement », les étapes l'une sous l'autre, repliables, et l'ajout d'une étape.
 */
export function TachesParEtapes({ page, moi }: { page: EtatDesTaches; moi: string }) {
  const [seulementMoi, setSeulementMoi] = useState(false);
  const [repliees, setRepliees] = useState<Set<number>>(new Set());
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
    <section className="page-taches" aria-label="Tâches">
      <div className="taches-barre">
        <h2>Tâches</h2>
        <label className="filtre-moi">
          <input type="checkbox" checked={seulementMoi} onChange={(e) => setSeulementMoi(e.target.checked)} /> Mes tâches seulement
        </label>
      </div>
      {page.rangees.map((rangee) => (
        <EtapeDesTaches key={rangee.etape.id} rangee={rangee} contexte={contexte} estOuverte={!repliees.has(rangee.etape.id)} onBasculer={() => basculer(rangee.etape.id)} />
      ))}
      <AjoutDEtape page={page} />
    </section>
  );
}

function AjoutDEtape({ page }: { page: EtatDesTaches }) {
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
