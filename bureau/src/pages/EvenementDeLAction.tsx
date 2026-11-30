import { useState } from 'react';

import { Icon } from '../Icon';
import { periodeDeLAction } from '../jours';
import { supabase, today, useAsync } from '../lib';
import type { FicheActionEtat } from './useFicheAction';

type EvenementCourt = { id: number; titre: string; date: string; date_fin: string | null };

/** Les événements que l'on peut relier : ceux à venir, plus celui déjà relié (même passé). */
async function chargerLesEvenements(relie: number | null): Promise<EvenementCourt[]> {
  const filtre = relie ? `date.gte.${today()},id.eq.${relie}` : `date.gte.${today()}`;
  const { data, error } = await supabase.from('evenements').select('id, titre, date, date_fin').or(filtre).order('date');
  if (error) throw error;
  return data as EvenementCourt[];
}

/**
 * Dans la fiche d'une action : l'événement de l'agenda qu'elle prépare. Relié, on l'ouvre ou on
 * le délie ; sinon, on le crée (formulaire prérempli, que l'on valide soi-même : créer un
 * événement prévient les adhérents) ou on en choisit un qui existe déjà.
 */
export function EvenementDeLAction({ fiche }: { fiche: FicheActionEtat }) {
  const relie = fiche.champs.evenement_id;
  const evenements = useAsync(() => chargerLesEvenements(relie), [relie]);
  const [choixOuvert, setChoixOuvert] = useState(false);
  const evenement = evenements.data?.find((e) => e.id === relie) ?? null;
  return (
    <section className="drawer-section">
      <div className="section-head"><h3>Événement dans l’agenda</h3><span className="muted small">Ce que voient les adhérents</span></div>
      {relie && evenement ? (
        <div className="evenement-relie">
          <span className="grow"><strong>{evenement.titre}</strong> <span className="muted small">· {periodeDeLAction(evenement.date, evenement.date_fin)}</span></span>
          <a className="button" href={`#evenements?id=${evenement.id}`}><Icon name="calendar" size={15} /> Ouvrir</a>
          <button className="ghost" onClick={() => fiche.modifier('evenement_id', null)}>Délier</button>
        </div>
      ) : (
        <div className="evenement-a-relier">
          <p className="muted small">Pas encore d’événement : les adhérents ne voient pas cette action dans leur agenda.</p>
          <div className="btn-group">
            <a className="button primary" href={`#evenements?depuis_action=${fiche.id}`}><Icon name="plus" size={15} /> Créer l’événement</a>
            {!!evenements.data?.length && <button onClick={() => setChoixOuvert(!choixOuvert)}>Relier à un événement existant</button>}
          </div>
          {choixOuvert && (
            <select aria-label="Événement à relier" defaultValue="" onChange={(e) => { fiche.modifier('evenement_id', Number(e.target.value)); setChoixOuvert(false); }}>
              <option value="" disabled>Choisir un événement à venir…</option>
              {evenements.data!.map((e) => <option key={e.id} value={e.id}>{e.titre} · {periodeDeLAction(e.date, e.date_fin)}</option>)}
            </select>
          )}
        </div>
      )}
    </section>
  );
}
