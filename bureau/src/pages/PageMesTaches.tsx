import type { PageProps } from '../App';
import { Empty, Icon, Skeleton } from '../Icon';
import { dueLabel, isOverdue, type Tache } from '../lib';
import { GROUPES_DE_MES_TACHES, phraseDeMesTaches } from '../mes-taches';
import { adresseDeLAction } from './FicheAction';
import { useMesTaches, type MesTachesEtat } from './useMesTaches';
import './taches.css';

/**
 * Mes tâches de toutes les actions (#mes-taches) : ce qui est en retard, ce qui tombe cette
 * semaine, le reste. On coche ici ; un clic sur la tâche ouvre son action.
 */
export function PageMesTaches({ profile }: PageProps) {
  const etat = useMesTaches(profile.id);
  if (etat.erreur && !etat.estCharge) return <div className="card">Impossible de charger vos tâches : {etat.erreur}</div>;
  if (!etat.groupes) return <div className="card"><Skeleton lines={6} /></div>;
  const groupes = etat.groupes;
  const total = GROUPES_DE_MES_TACHES.reduce((somme, g) => somme + groupes[g.cle].length, 0);
  return (
    <div className="mes-taches">
      <header>
        <h1>Mes tâches</h1>
        {/* Liste vide : le message vide suffit, la phrase le répéterait. */}
        {total > 0 && <p className="planning-phrase">{phraseDeMesTaches(groupes)}</p>}
      </header>
      {!total ? (
        <div className="card"><Empty icon="sparkle" title="Rien à faire pour vous" hint="Les tâches qu’on vous confie dans les actions apparaîtront ici." /></div>
      ) : GROUPES_DE_MES_TACHES.filter((g) => groupes[g.cle].length).map((g) => (
        <section key={g.cle} className={'card groupe-mes-taches ' + g.cle} aria-labelledby={`groupe-${g.cle}`}>
          <h2 id={`groupe-${g.cle}`}>{g.nom} <span className="muted">{groupes[g.cle].length}</span></h2>
          <ul className="todo">{groupes[g.cle].map((t) => <LigneDeMaTache key={t.id} tache={t} etat={etat} />)}</ul>
        </section>
      ))}
    </div>
  );
}

function LigneDeMaTache({ tache, etat }: { tache: Tache; etat: MesTachesEtat }) {
  const estCochee = etat.cochees.has(tache.id);
  const action = etat.actionDe(tache.action_id);
  const etape = etat.etapeDe(tache.etape_id);
  return (
    <li className={estCochee ? 'done row-out' : ''}>
      <button className={'check' + (estCochee ? ' on' : '')} aria-label={`Terminer « ${tache.libelle} »`} disabled={estCochee} onClick={() => etat.terminer(tache.id)}>
        {estCochee && <Icon name="check" size={12} />}
      </button>
      <a className="grow lien-ma-tache" href={adresseDeLAction(tache.action_id)}>
        <span className="t-title">{tache.libelle}</span>
        <span className="muted small">{action ? `${action.emoji || '📌'} ${action.titre}` : 'Action'}{etape ? ` · ${etape.nom}` : ''}</span>
      </a>
      {tache.echeance && <span className={'due' + (isOverdue(tache.echeance, tache.statut) ? ' late' : '')}>{dueLabel(tache.echeance)}</span>}
    </li>
  );
}
