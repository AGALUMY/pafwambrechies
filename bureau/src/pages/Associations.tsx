import { useState } from 'react';

import {
  type AbonnementDUneAssociation, calculerLaFin, chargerLesAbonnements, enregistrerLAbonnement, etatDeLAbonnement,
  type EtatDAbonnement, type Formule, JOURS_D_ALERTE, LIBELLES_DES_ETATS, LIBELLES_DES_FORMULES, periodeSuivante,
} from '../abonnements';
import { Drawer as Panel } from '../Drawer';
import { Empty, Icon, Skeleton } from '../Icon';
import { formatDay, toast, today, useAsync } from '../lib';

const PASTILLE: Record<EtatDAbonnement, string> = { valide: 'pill ok', bientot: 'pill warn', termine: 'pill bad', aucun: 'pill neutral' };

/** Réservée au propriétaire de la plateforme : l'abonnement de chaque association et la date de fin d'accès. */
export function Associations() {
  const abonnements = useAsync(chargerLesAbonnements, []);
  const [ouverte, setOuverte] = useState<AbonnementDUneAssociation | null>(null);
  const liste = abonnements.data ?? [];
  const aRelancer = liste.filter((a) => ['bientot', 'termine'].includes(etatDeLAbonnement(a.fin, a.formule, today()))).length;

  return (
    <>
      {liste.length > 0 && (
        <p className="muted">{aRelancer === 0 ? 'Rien à facturer pour le moment.' : `${aRelancer} association${aRelancer > 1 ? 's' : ''} à renouveler.`}</p>
      )}
      {abonnements.loading && !abonnements.data ? <div className="card"><Skeleton lines={4} /></div>
        : abonnements.error ? <p className="error">{abonnements.error}</p>
        : !liste.length ? <Empty icon="check" title="Aucune association" />
        : <TableauDesAbonnements liste={liste} onOuvrir={setOuverte} />}
      {ouverte && <FicheDAbonnement abonnement={ouverte} onFermer={() => setOuverte(null)} onEnregistre={abonnements.reload} />}
    </>
  );
}

function TableauDesAbonnements({ liste, onOuvrir }: { liste: AbonnementDUneAssociation[]; onOuvrir: (a: AbonnementDUneAssociation) => void }) {
  return (
    <div className="card flush">
      <table className="clickable">
        <thead><tr><th>Association</th><th>Formule</th><th>Début</th><th>Fin d’accès</th><th>État</th></tr></thead>
        <tbody>
          {liste.map((abonnement) => {
            const etat = etatDeLAbonnement(abonnement.fin, abonnement.formule, today());
            return (
              <tr key={abonnement.tenant_id} onClick={() => onOuvrir(abonnement)}>
                <td><strong>{abonnement.association}</strong></td>
                <td>{abonnement.formule ? LIBELLES_DES_FORMULES[abonnement.formule] : '—'}</td>
                <td>{abonnement.debut ? formatDay(abonnement.debut) : '—'}</td>
                <td>{abonnement.fin ? formatDay(abonnement.fin) : '—'}</td>
                <td><span className={PASTILLE[etat]}>{LIBELLES_DES_ETATS[etat]}</span></td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function useFicheDAbonnement(abonnement: AbonnementDUneAssociation, onEnregistre: () => void, onFermer: () => void) {
  const [formule, setFormule] = useState<Formule>(abonnement.formule ?? 'annuel');
  const [debut, setDebut] = useState(abonnement.debut ?? today());
  const [note, setNote] = useState(abonnement.note ?? '');
  const [enCours, setEnCours] = useState(false);

  // Repart du lendemain de la fin actuelle, avec la formule choisie : il reste à enregistrer.
  function onRenouveler() {
    if (abonnement.fin) setDebut(periodeSuivante(abonnement.fin, formule).debut);
  }
  async function onEnregistrer() {
    setEnCours(true);
    try {
      await enregistrerLAbonnement(abonnement.tenant_id, formule, debut, note);
      toast('Abonnement enregistré');
      onEnregistre();
      onFermer();
    } catch (erreur) {
      toast((erreur as Error).message, 'error');
    } finally {
      setEnCours(false);
    }
  }
  return { formule, setFormule, debut, setDebut, note, setNote, enCours, onRenouveler, onEnregistrer };
}

function FicheDAbonnement({ abonnement, onFermer, onEnregistre }: { abonnement: AbonnementDUneAssociation; onFermer: () => void; onEnregistre: () => void }) {
  const fiche = useFicheDAbonnement(abonnement, onEnregistre, onFermer);
  const estRenouvelable = !!abonnement.fin && fiche.debut <= abonnement.fin;
  return (
    <Panel title={abonnement.association} subtitle="Abonnement à Allianceo" onClose={onFermer}
      footer={<><button onClick={onFermer} disabled={fiche.enCours}>Annuler</button><span className="grow" /><button className="primary" onClick={fiche.onEnregistrer} disabled={fiche.enCours || !fiche.debut}>{fiche.enCours ? 'Enregistrement…' : 'Enregistrer'}</button></>}>
      <div className="form">
        <div className="chips" role="radiogroup" aria-label="Formule">
          {(Object.keys(LIBELLES_DES_FORMULES) as Formule[]).map((formule) => (
            <button key={formule} role="radio" aria-checked={fiche.formule === formule} className={fiche.formule === formule ? 'chip on' : 'chip'} onClick={() => fiche.setFormule(formule)}>{LIBELLES_DES_FORMULES[formule]}</button>
          ))}
        </div>
        <label>Accès à partir du<input type="date" value={fiche.debut} onChange={(e) => fiche.setDebut(e.target.value)} /></label>
        {fiche.debut && (
          <p className="note">Accès jusqu’au <strong>{formatDay(calculerLaFin(fiche.debut, fiche.formule))}</strong>. Une alerte t’est envoyée par e-mail {JOURS_D_ALERTE[fiche.formule]} jours avant.</p>
        )}
        {estRenouvelable && <button onClick={fiche.onRenouveler}><Icon name="check" size={15} /> Renouveler à partir du {formatDay(periodeSuivante(abonnement.fin!, fiche.formule).debut)}</button>}
        <label>Note (facultative)<textarea rows={2} value={fiche.note} onChange={(e) => fiche.setNote(e.target.value)} placeholder="Ex. : facture n° 2026-014, payée par virement" /></label>
      </div>
    </Panel>
  );
}
