import { useEffect, useRef, useState } from 'react';

import { avecMentionDeReprise, besoinDuCreneau, estDejaPrisALHeure, libelleDeTranche, type Pole } from '../creneaux';
import { chercherDesAdherents } from '../recherche-adherents';
import { Avatar, Icon } from '../Icon';
import type { Inscrit } from './usePlanning';
import { useAdherentsInscrits } from './useAdherentsInscrits';
import type { PlanningEtat } from './vue-du-jour';

export type Creneau = { pole: Pole; heure: string; planning: PlanningEtat; moi: string };

/**
 * Une case de la grille : qui vient, puis une case en pointillés par personne manquante. Un clic
 * sur une place libre ouvre, sur place, le choix « Je viens » ou « Ajouter quelqu'un ».
 */
export function CaseDuCreneau({ pole, heure, planning, moi }: Creneau) {
  const [estOuvert, setEstOuvert] = useState(false);
  const besoin = besoinDuCreneau(pole, heure);
  const inscrits = planning.inscrits.filter((i) => i.pole_id === pole.id && i.debut === heure);
  const libres = Math.max(0, besoin - inscrits.length);
  return (
    <div className="case-creneau">
      <div className="case-gens">
        {inscrits.map((inscrit) => <Personne key={inscrit.id} inscrit={inscrit} estMoi={inscrit.membre === moi} planning={planning} />)}
        {Array.from({ length: libres }, (_, rang) => (
          <button key={rang} className={'siege' + (estOuvert && rang === 0 ? ' actif' : '')} aria-haspopup="dialog"
            aria-label={`Place libre, ${pole.nom}, ${libelleDeTranche(heure, planning.horaires.dureeMinutes)}`}
            onClick={() => setEstOuvert(true)}>+ Place libre</button>
        ))}
      </div>
      {besoin === 0 && <span className="case-etat muted">Pas besoin</span>}
      {besoin > 0 && !libres && <span className="case-etat rempli"><Icon name="check" size={13} /> Complet</span>}
      {estOuvert && <ChoixDUnePlace pole={pole} heure={heure} planning={planning} moi={moi} onFermer={() => setEstOuvert(false)} />}
    </div>
  );
}

function Personne({ inscrit, estMoi, planning }: { inscrit: Inscrit; estMoi: boolean; planning: PlanningEtat }) {
  function retirer() {
    if (estMoi) {
      if (confirm('Vous ne pouvez plus venir sur ce créneau ? La place redeviendra libre.')) planning.jeMeRetire(inscrit);
    } else if (confirm(`Retirer ${inscrit.nom} de ce créneau ?`)) planning.retirerInscrit(inscrit);
  }
  return (
    <span className={'qui' + (estMoi ? ' moi' : '')} title={inscrit.a_compte ? 'Inscrit depuis l’app ou l’espace bureau' : 'Ajouté à la main'}>
      <span aria-hidden="true"><Avatar name={inscrit.nom} size={24} /></span>
      {avecMentionDeReprise(estMoi ? 'Vous' : inscrit.nom, inscrit.a_reprendre)}
      <button className="qui-retirer" onClick={retirer} aria-label={estMoi ? 'Je ne peux plus venir sur ce créneau' : `Retirer ${inscrit.nom}`}><Icon name="x" size={12} /></button>
    </span>
  );
}

/**
 * Le petit panneau d'une place libre, posé sur la case : il rappelle le pôle et l'heure, propose
 * « Je viens » (sauf si l'on tient déjà un poste à cette heure-là), l'ajout d'un nom et le nombre
 * de places. Échap ou un clic à côté le ferment, sans fermer le reste de la page.
 */
export function ChoixDUnePlace({ pole, heure, planning, moi, onFermer }: Creneau & { onFermer: () => void }) {
  const panneau = useRef<HTMLDivElement>(null);
  const besoin = besoinDuCreneau(pole, heure);
  const dejaPris = estDejaPrisALHeure(planning.inscrits, moi, heure);
  useEffect(() => {
    const siDehors = (evenement: MouseEvent) => { if (!panneau.current?.contains(evenement.target as Node)) onFermer(); };
    document.addEventListener('mousedown', siDehors);
    return () => document.removeEventListener('mousedown', siDehors);
  }, [onFermer]);
  const libelle = libelleDeTranche(heure, planning.horaires.dureeMinutes);
  return (
    <div ref={panneau} className="choix-place" role="dialog" aria-label={`${pole.nom}, ${libelle}`}
      onKeyDown={(e) => { if (e.key === 'Escape') { e.stopPropagation(); onFermer(); } }}>
      <div className="choix-titre">{pole.nom} <span>· {libelle}</span></div>
      {dejaPris
        ? <p className="small muted">Vous tenez déjà un poste à cette heure-là.</p>
        : <button className="primary choix-venir" autoFocus onClick={() => { planning.jeViens(pole, heure, moi); onFermer(); }}>Je viens</button>}
      <AjoutDeQuelquUn pole={pole} heure={heure} planning={planning} estPremierChamp={dejaPris} onAjoute={onFermer} />
      <div className="choix-ligne choix-places">
        <span className="small muted">Places sur ce créneau</span>
        <span className="choix-compteur">
          <button className="icon-btn" disabled={besoin === 0} onClick={() => planning.changerBesoin(pole, heure, besoin - 1)} aria-label="Une place de moins">−</button>
          <b>{besoin}</b>
          <button className="icon-btn" disabled={besoin >= 50} onClick={() => planning.changerBesoin(pole, heure, besoin + 1)} aria-label="Une place de plus">+</button>
        </span>
      </div>
    </div>
  );
}

type PropsDAjout = { pole: Pole; heure: string; planning: PlanningEtat; estPremierChamp: boolean; onAjoute: () => void };

/** « Ajouter quelqu'un » : un adhérent de l'app trouvé par son nom, ou un nom écrit à la main pour quelqu'un sans compte. */
function AjoutDeQuelquUn({ pole, heure, planning, estPremierChamp, onAjoute }: PropsDAjout) {
  const [saisie, setSaisie] = useState('');
  const adherents = useAdherentsInscrits();
  const dejaLa = new Set(planning.inscrits.filter((i) => i.debut === heure).map((i) => i.membre));
  const trouves = chercherDesAdherents(adherents.filter((a) => !dejaLa.has(a.id)), saisie);
  const ajouterUnNom = () => { if (saisie.trim()) { planning.ajouterUnNom(pole, heure, saisie); onAjoute(); } };
  return (
    <div className="choix-ajout">
      <label className="small muted" htmlFor={`ajout-${pole.id}-${heure}`}>Ajouter quelqu’un</label>
      <input id={`ajout-${pole.id}-${heure}`} value={saisie} placeholder="Nom d’un adhérent, ou Prénom Nom" autoFocus={estPremierChamp}
        onChange={(e) => setSaisie(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && !trouves.length && ajouterUnNom()} />
      {trouves.length > 0 && (
        <ul className="choix-trouves">
          {trouves.map((adherent) => (
            <li key={adherent.id}><button onClick={() => { planning.ajouterUnMembre(pole, heure, adherent.id); onAjoute(); }}>{adherent.nom}</button></li>
          ))}
        </ul>
      )}
      {saisie.trim().length > 1 && <button className="ghost small" onClick={ajouterUnNom}>Ajouter « {saisie.trim()} » sans compte</button>}
    </div>
  );
}
