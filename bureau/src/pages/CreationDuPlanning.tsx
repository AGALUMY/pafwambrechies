import { useState } from 'react';

import { DUREES_DE_TRANCHE, minutesDe, type Horaires } from '../creneaux';
import { Icon } from '../Icon';
import { joursEntre, jourCourt } from '../jours';
import type { PlanningComplet } from './usePlanning';

const HORAIRES_PROPOSES: Horaires = { debut: '10:00', fin: '18:00', dureeMinutes: 120 };
type PoleAPreparer = { nom: string; personnes: number };

/**
 * Préparer un planning en trois temps : les jours, les horaires, les pôles. Les horaires valent
 * pour tous les jours ; chaque jour se règle ensuite à part (« Horaires de ce jour »).
 */
export function CreationDuPlanning({ planning }: { planning: PlanningComplet }) {
  const dateDeLAction = planning.action?.date ?? '';
  const finDeLAction = planning.action?.dateFin ?? dateDeLAction;
  // Les dates de la fiche (« Du … au … ») donnent les jours proposés.
  const [jours, setJours] = useState<string[]>(dateDeLAction ? joursEntre(dateDeLAction, finDeLAction) : []);
  const [horaires, setHoraires] = useState(HORAIRES_PROPOSES);
  const [poles, setPoles] = useState<PoleAPreparer[]>([]);
  const [enCours, setEnCours] = useState(false);
  const horairesValides = minutesDe(horaires.fin) - minutesDe(horaires.debut) >= horaires.dureeMinutes;

  async function creer() {
    setEnCours(true);
    if (await planning.ajouterJours([...jours].sort(), horaires)) {
      for (const pole of poles) await planning.ajouterPole(pole.nom, pole.personnes);
    }
    setEnCours(false);
  }
  return (
    <div className="card creation-planning">
      <p className="muted small">Besoin de bras ? Choisissez les jours, découpez-les en créneaux, ajoutez les pôles (stand, buvette…), puis ouvrez le planning aux membres pour qu’ils s’inscrivent depuis l’app.</p>
      <ChoixDesJours jours={jours} onChanger={setJours} dateDeDepart={dateDeLAction} dateDeFin={finDeLAction} />
      <ChoixDesHoraires horaires={horaires} onChanger={setHoraires} estValide={horairesValides} />
      <ChoixDesPoles poles={poles} onChanger={setPoles} />
      <button className="primary" disabled={!jours.length || !horairesValides || enCours} onClick={creer}>
        {enCours ? 'Création…' : `Créer le planning${jours.length > 1 ? ` sur ${jours.length} jours` : ''}`}
      </button>
    </div>
  );
}

/** 1. Les jours : une période en un geste, puis on retire ou on ajoute une date. */
function ChoixDesJours({ jours, onChanger, dateDeDepart, dateDeFin }: { jours: string[]; onChanger: (j: string[]) => void; dateDeDepart: string; dateDeFin: string }) {
  const [debut, setDebut] = useState(dateDeDepart);
  const [fin, setFin] = useState(dateDeFin);
  const [autre, setAutre] = useState('');
  const ajouter = (dates: string[]) => onChanger([...new Set([...jours, ...dates])].sort());
  return (
    <fieldset className="creation-etape">
      <legend>1. Les jours</legend>
      <div className="form-row">
        <label>Du<input type="date" value={debut} onChange={(e) => { setDebut(e.target.value); if (fin < e.target.value) setFin(e.target.value); }} /></label>
        <label>Au<input type="date" value={fin} min={debut} onChange={(e) => setFin(e.target.value)} /></label>
        <button disabled={!debut || !fin || fin < debut} onClick={() => onChanger(joursEntre(debut, fin))}>Prendre ces jours</button>
      </div>
      <div className="pastilles-jours">
        {jours.map((jour) => (
          <button key={jour} className="pastille-jour on" onClick={() => onChanger(jours.filter((j) => j !== jour))} aria-label={`Retirer le ${jourCourt(jour)}`}>
            {jourCourt(jour)} <Icon name="x" size={12} />
          </button>
        ))}
        {!jours.length && <span className="small muted">Aucun jour choisi.</span>}
      </div>
      <div className="form-row">
        <label>Une autre date (jours qui ne se suivent pas)<input type="date" value={autre} onChange={(e) => setAutre(e.target.value)} /></label>
        <button disabled={!autre} onClick={() => { ajouter([autre]); setAutre(''); }}>Ajouter</button>
      </div>
    </fieldset>
  );
}

/** 2. Les horaires, pour tous les jours. */
function ChoixDesHoraires({ horaires, onChanger, estValide }: { horaires: Horaires; onChanger: (h: Horaires) => void; estValide: boolean }) {
  return (
    <fieldset className="creation-etape">
      <legend>2. Les horaires (pour tous les jours, modifiables ensuite jour par jour)</legend>
      <div className="form-row planning-horaires">
        <label>De<input type="time" value={horaires.debut} onChange={(e) => onChanger({ ...horaires, debut: e.target.value })} /></label>
        <label>À<input type="time" value={horaires.fin} onChange={(e) => onChanger({ ...horaires, fin: e.target.value })} /></label>
        <label>Créneaux de
          <select value={horaires.dureeMinutes} onChange={(e) => onChanger({ ...horaires, dureeMinutes: Number(e.target.value) })}>
            {DUREES_DE_TRANCHE.map((d) => <option key={d} value={d}>{d < 60 ? `${d} min` : `${d / 60} h`.replace('.5 h', ' h 30')}</option>)}
          </select>
        </label>
      </div>
      {!estValide && <p className="small error">L’heure de fin doit laisser la place à au moins un créneau.</p>}
    </fieldset>
  );
}

/** 3. Les pôles, communs à tous les jours. */
function ChoixDesPoles({ poles, onChanger }: { poles: PoleAPreparer[]; onChanger: (p: PoleAPreparer[]) => void }) {
  const [nom, setNom] = useState('');
  const [personnes, setPersonnes] = useState(1);
  function ajouter() {
    if (!nom.trim()) return;
    onChanger([...poles, { nom: nom.trim(), personnes }]);
    setNom('');
    setPersonnes(1);
  }
  return (
    <fieldset className="creation-etape">
      <legend>3. Les pôles (facultatif, vous pourrez en ajouter après)</legend>
      <ul className="task-list">
        {poles.map((pole, rang) => (
          <li key={rang} className="task">
            <span className="grow">{pole.nom} · {pole.personnes} pers. en même temps</span>
            <button className="icon-btn" aria-label={`Retirer ${pole.nom}`} onClick={() => onChanger(poles.filter((_, r) => r !== rang))}><Icon name="x" size={14} /></button>
          </li>
        ))}
      </ul>
      <div className="quick-add">
        <Icon name="plus" size={15} />
        <input className="grow" value={nom} onChange={(e) => setNom(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && ajouter()} placeholder="Stand, buvette… (Entrée)" aria-label="Nom du pôle" />
        <label className="small muted planning-nombre"><input type="number" min="0" max="50" value={personnes} onChange={(e) => setPersonnes(Number(e.target.value))} aria-label="Personnes en même temps" /> pers.</label>
        {nom.trim() && <button className="ghost small" onClick={ajouter}>Ajouter</button>}
      </div>
    </fieldset>
  );
}
