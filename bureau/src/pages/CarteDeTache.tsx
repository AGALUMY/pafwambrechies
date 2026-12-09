import { useCallback, useState } from 'react';

import { Bulle } from '../components/ui/Bulle';
import { ChoixDesPersonnes } from '../components/ui/ChoixDesPersonnes';
import { colonneDe, COLONNES, type Colonne, type Etape } from '../etapes';
import { Avatar, Icon } from '../Icon';
import { dueLabel, isOverdue, nameOf, type BureauMember, type Tache } from '../lib';
import { phraseDuChangement, type TacheAffichee } from '../taches-groupees';
import type { TachesParEtapes } from './useTachesParEtapes';

/** etapeId : l'étape où la carte est rangée (une tâche venue de l'appli n'en a pas encore d'enregistrée). */
type Props = { tache: TacheAffichee; etapeId: number; page: TachesParEtapes; etapes: Etape[]; members: BureauMember[]; moi: string; estReferent: boolean };

const traceDe = (ligne: Tache, members: BureauMember[]) =>
  phraseDuChangement(ligne.statut, ligne.statut_change_par ? nameOf(members, ligne.statut_change_par) : null, ligne.statut_change_le);

/**
 * Une tâche : sa case, son libellé, les initiales de qui s'en occupe et sa date. Elle se fait
 * glisser vers une autre colonne ou étape ; « Modifier » fait la même chose au clavier.
 */
export function CarteDeTache({ tache, etapeId, page, etapes, members, moi, estReferent }: Props) {
  const [estOuverte, setEstOuverte] = useState(false);
  const fermer = useCallback(() => setEstOuverte(false), []);
  const { modele, lignes, estTerminee } = tache;
  const enRetard = isOverdue(modele.echeance, estTerminee ? 'Terminé' : 'À faire');
  return (
    <div className={'carte-tache' + (estTerminee ? ' faite' : '')} draggable
      onDragStart={(e) => { e.dataTransfer.setData('text/plain', tache.cle); e.dataTransfer.effectAllowed = 'move'; }}>
      <div className="carte-tache-haut">
        {lignes.length === 1
          ? <CaseDeLaTache ligne={modele} page={page} members={members} />
          : <span className="compte-a-plusieurs" aria-label={`${tache.faites} sur ${lignes.length} ont fait cette tâche`}>{tache.faites}/{lignes.length}</span>}
        <span className="carte-tache-libelle">{modele.libelle}</span>
      </div>
      <div className="carte-tache-bas">
        <PersonnesDeLaTache tache={tache} page={page} members={members} moi={moi} estReferent={estReferent} />
        <span className="ancre-bulle">
          <button className="mini" aria-expanded={estOuverte} onClick={() => setEstOuverte(!estOuverte)}>{modele.responsable ? 'Modifier' : '+ Qui ?'}</button>
          {estOuverte && <ReglagesDeLaCarte tache={tache} etapeId={etapeId} page={page} etapes={etapes} members={members} moi={moi} onFermer={fermer} />}
        </span>
        {modele.echeance && <span className={'carte-tache-date' + (enRetard ? ' retard' : '')}>{enRetard ? 'En retard · ' : ''}{dueLabel(modele.echeance)}</span>}
      </div>
    </div>
  );
}

function CaseDeLaTache({ ligne, page, members }: { ligne: Tache; page: TachesParEtapes; members: BureauMember[] }) {
  const estFaite = ligne.statut === 'Terminé';
  return (
    <button className={'check' + (estFaite ? ' on' : '')} aria-label={estFaite ? 'Rouvrir la tâche' : 'Marquer comme faite'}
      title={traceDe(ligne, members) ?? undefined} onClick={() => page.cocherUneLigne(ligne)}>
      {estFaite && <Icon name="check" size={12} />}
    </button>
  );
}

/**
 * Les initiales de qui s'en occupe. Pour une tâche à plusieurs, chacun coche sa propre pastille ;
 * le référent de l'action peut cocher pour les autres (quelqu'un qui l'a prévenu de vive voix).
 */
function PersonnesDeLaTache({ tache, page, members, moi, estReferent }: Omit<Props, 'etapes' | 'etapeId'>) {
  const lignes = tache.lignes.filter((l) => l.responsable);
  if (tache.lignes.length === 1) return <span className="qui">{lignes.map((l) => <Avatar key={l.id} name={nameOf(members, l.responsable)} size={24} />)}</span>;
  return (
    <span className="qui">
      {lignes.map((l) => {
        const estFaite = l.statut === 'Terminé';
        const peutCocher = l.responsable === moi || estReferent;
        const nom = nameOf(members, l.responsable);
        return (
          <button key={l.id} className={'personne' + (estFaite ? ' faite' : '')} aria-pressed={estFaite} disabled={!peutCocher}
            title={traceDe(l, members) ?? (peutCocher ? `${nom} : cocher` : 'Chacun coche sa propre case')}
            aria-label={`${nom} : ${estFaite ? 'fait' : 'à faire'}`} onClick={() => page.cocherUneLigne(l)}>
            <Avatar name={nom} size={24} />{estFaite && <Icon name="check" size={10} />}
          </button>
        );
      })}
    </span>
  );
}

function ReglagesDeLaCarte({ tache, etapeId, page, etapes, members, moi, onFermer }: Omit<Props, 'estReferent'> & { onFermer: () => void }) {
  const { modele } = tache;
  const responsables = tache.lignes.map((l) => l.responsable).filter((r): r is string => !!r);
  return (
    <Bulle libelle={`Modifier « ${modele.libelle} »`} onFermer={onFermer}>
      <ChoixDesPersonnes membres={members} choisis={responsables} moi={moi} onChanger={(choisis) => page.confierA(tache, choisis)} />
      <label className="champ-bulle">Pour quand
        <input type="date" value={modele.echeance ?? ''} onChange={(e) => page.modifierLesLignes(tache, { echeance: e.target.value || null })} />
      </label>
      <label className="champ-bulle">Colonne
        <select value={colonneDe(modele)} onChange={(e) => page.deplacerTache(tache, etapeId, e.target.value as Colonne)}>
          <option value="a_ranger">À ranger</option>
          {COLONNES.map((c) => <option key={c.cle} value={c.cle}>{c.nom}</option>)}
        </select>
      </label>
      <label className="champ-bulle">Étape
        <select value={etapeId} onChange={(e) => page.deplacerTache(tache, Number(e.target.value), colonneDe(modele))}>
          {etapes.map((e) => <option key={e.id} value={e.id}>{e.nom}</option>)}
        </select>
      </label>
      <button className="ghost danger" onClick={() => page.supprimerTache(tache)}><Icon name="trash" size={15} /> Supprimer la tâche</button>
    </Bulle>
  );
}
