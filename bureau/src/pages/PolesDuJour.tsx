import { useState } from 'react';

import { DUREES_DE_TRANCHE, minutesDe } from '../creneaux';
import { Icon } from '../Icon';
import { resumeDuPole, type PoleDuJour } from '../jours';
import type { PlanningComplet, ReglageDePole } from './usePlanning';
import type { PlanningEtat } from './vue-du-jour';
import { CarteDuPole } from './VuesDuPlanning';

const REGLAGE_PROPOSE: ReglageDePole = { nom: '', horaires: { debut: '10:00', fin: '18:00', dureeMinutes: 120 }, personnes: 2 };
const SUGGESTIONS = ['Stand', 'Buvette', 'Accueil', 'Installation', 'Rangement'];
const libelleDeDuree = (d: number) => (d < 60 ? `${d} min` : `${d / 60} h`.replace('.5 h', ' h 30'));

type Props = { planning: PlanningComplet; vue: PlanningEtat; moi: string };

/**
 * Les pôles d'un jour, l'un sous l'autre : chacun avec son réglage (« 10 h – 18 h · créneaux de
 * 2 h · 2 pers. »), « Modifier » et ses créneaux. En dessous, « Ajouter un pôle ».
 */
export function PolesDuJour({ planning, vue, moi }: Props) {
  const [enEdition, setEnEdition] = useState<number | 'nouveau' | null>(vue.poles.length ? null : 'nouveau');
  return (
    <div className="poles-du-jour">
      {vue.poles.map((pole) => enEdition === pole.id
        ? <FormulaireDePole key={pole.id} depart={{ nom: pole.nom, horaires: pole.horaires, personnes: pole.personnes }}
            onValider={async (r) => (await planning.modifierPole(pole, r)) && setEnEdition(null)} onAnnuler={() => setEnEdition(null)}
            onSupprimer={() => supprimer(planning, pole, vue) && setEnEdition(null)} />
        : <CarteDuPole key={pole.id} pole={pole} planning={vue} moi={moi} enTete={<EnTeteDuPole pole={pole} onModifier={() => setEnEdition(pole.id)} />} />)}
      {enEdition === 'nouveau'
        ? <FormulaireDePole depart={REGLAGE_PROPOSE} suggestions={SUGGESTIONS.filter((s) => !vue.poles.some((p) => p.nom === s))}
            onValider={async (r) => (await planning.ajouterPole(vue.jour, r)) && setEnEdition(null)}
            onAnnuler={vue.poles.length ? () => setEnEdition(null) : undefined} />
        : <button className="ajout-pole" onClick={() => setEnEdition('nouveau')}><Icon name="plus" size={15} /> Ajouter un pôle</button>}
    </div>
  );
}

function supprimer(planning: PlanningComplet, pole: PoleDuJour, vue: PlanningEtat): boolean {
  const inscrits = vue.inscrits.filter((i) => i.pole_id === pole.id).length;
  const question = inscrits ? `Supprimer « ${pole.nom} » et ses ${inscrits} inscription${inscrits > 1 ? 's' : ''} ?` : `Supprimer « ${pole.nom} » ?`;
  if (!confirm(question)) return false;
  planning.supprimerPole(pole);
  return true;
}

function EnTeteDuPole({ pole, onModifier }: { pole: PoleDuJour; onModifier: () => void }) {
  return (
    <div className="carte-pole-titre">
      <h3>{pole.nom}</h3>
      <span className="small muted">{resumeDuPole(pole)}</span>
      <button className="link" onClick={onModifier} aria-label={`Modifier le pôle ${pole.nom}`}>Modifier</button>
    </div>
  );
}

type PropsDuFormulaire = {
  depart: ReglageDePole; suggestions?: string[];
  onValider: (reglage: ReglageDePole) => void; onAnnuler?: () => void; onSupprimer?: () => void;
};

/** Le réglage d'un pôle, tout au même endroit : son nom, ses horaires, la durée de ses créneaux, combien de personnes. */
function FormulaireDePole({ depart, suggestions = [], onValider, onAnnuler, onSupprimer }: PropsDuFormulaire) {
  const [reglage, setReglage] = useState(depart);
  const { horaires } = reglage;
  const changerHoraires = (changement: Partial<typeof horaires>) => setReglage({ ...reglage, horaires: { ...horaires, ...changement } });
  const nombreDeCreneaux = Math.floor((minutesDe(horaires.fin) - minutesDe(horaires.debut)) / horaires.dureeMinutes);
  const estValide = reglage.nom.trim().length > 0 && nombreDeCreneaux >= 1;
  return (
    <form className="formulaire-pole" onSubmit={(e) => { e.preventDefault(); if (estValide) onValider(reglage); }}>
      <label className="grow">Nom du pôle
        <input value={reglage.nom} autoFocus placeholder="Stand, buvette…" onChange={(e) => setReglage({ ...reglage, nom: e.target.value })} />
      </label>
      {suggestions.length > 0 && !reglage.nom && (
        <div className="suggestions-pole">
          {suggestions.map((s) => <button key={s} type="button" className="chip" onClick={() => setReglage({ ...reglage, nom: s })}>+ {s}</button>)}
        </div>
      )}
      <div className="form-row planning-horaires">
        <label>De<input type="time" value={horaires.debut} onChange={(e) => changerHoraires({ debut: e.target.value })} /></label>
        <label>À<input type="time" value={horaires.fin} onChange={(e) => changerHoraires({ fin: e.target.value })} /></label>
      </div>
      <div className="choix-duree" role="group" aria-label="Créneaux de">
        <span className="small muted">Créneaux de</span>
        {DUREES_DE_TRANCHE.map((d) => (
          <button key={d} type="button" className={'chip' + (horaires.dureeMinutes === d ? ' on' : '')} aria-pressed={horaires.dureeMinutes === d} onClick={() => changerHoraires({ dureeMinutes: d })}>{libelleDeDuree(d)}</button>
        ))}
      </div>
      <div className="choix-personnes">
        <span className="small muted">Personnes en même temps</span>
        <button type="button" className="icon-btn" disabled={reglage.personnes <= 1} onClick={() => setReglage({ ...reglage, personnes: reglage.personnes - 1 })} aria-label="Une personne de moins">−</button>
        <b>{reglage.personnes}</b>
        <button type="button" className="icon-btn" disabled={reglage.personnes >= 50} onClick={() => setReglage({ ...reglage, personnes: reglage.personnes + 1 })} aria-label="Une personne de plus">+</button>
      </div>
      <p className="small muted">{nombreDeCreneaux >= 1 ? `${nombreDeCreneaux} créneau${nombreDeCreneaux > 1 ? 'x' : ''} de ${libelleDeDuree(horaires.dureeMinutes)}, ${reglage.personnes} personne${reglage.personnes > 1 ? 's' : ''} à chaque fois.` : 'L’heure de fin doit laisser la place à au moins un créneau.'}</p>
      <div className="formulaire-pole-pied">
        <button type="submit" className="primary" disabled={!estValide}>Valider ce pôle</button>
        {onAnnuler && <button type="button" className="ghost" onClick={onAnnuler}>Annuler</button>}
        <span className="grow" />
        {onSupprimer && <button type="button" className="ghost danger" onClick={onSupprimer}><Icon name="trash" size={15} /> Supprimer</button>}
      </div>
    </form>
  );
}
