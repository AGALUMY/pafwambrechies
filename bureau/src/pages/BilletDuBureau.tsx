import { billetsDeLaPersonne, libelleDeTranche, minutesDe, regrouperLesBillets } from '../creneaux';
import { dureeDuPole, type PlanningEtat } from './vue-du-jour';

type Props = { planning: PlanningEtat; moi: string };

/**
 * Les créneaux du membre du bureau connecté ce jour-là, dans une seule carte : les créneaux qui
 * se suivent sur un même pôle sont réunis (« Midi, relais déjeuner · 11 h – 15 h »), pour voir
 * d'un coup d'œil sa journée sans prendre la place du planning.
 */
export function BilletsDuBureau({ planning, moi }: Props) {
  const dureeDe = (poleId: number) => dureeDuPole(planning.poles.find((p) => p.id === poleId) ?? planning.poles[0]);
  const groupes = regrouperLesBillets(billetsDeLaPersonne(planning.poles, planning.inscrits, moi), dureeDe);
  if (!groupes.length) return null;
  const heures = (debut: string, fin: string) => libelleDeTranche(debut, minutesDe(fin) - minutesDe(debut));
  return (
    <div className="billet">
      <div className="billet-sur-titre">Votre présence ce jour</div>
      <ul className="billet-lignes">
        {groupes.map((groupe) => {
          const nombre = groupe.inscrits.length;
          function seRetirer() {
            const question = nombre > 1
              ? `Vous ne pouvez plus venir de ${heures(groupe.debut, groupe.fin)} ? Vos ${nombre} créneaux redeviendront libres.`
              : 'Vous ne pouvez plus venir sur ce créneau ? La place redeviendra libre.';
            if (confirm(question)) groupe.inscrits.forEach((inscrit) => planning.jeMeRetire(inscrit));
          }
          return (
            <li key={groupe.inscrits[0].id}>
              <span className="billet-heure">{groupe.nomDuPole} · {heures(groupe.debut, groupe.fin)}</span>
              {groupe.avec.length > 0 && <span className="billet-avec">avec {groupe.avec.join(', ')}</span>}
              <button className="billet-lien" onClick={seRetirer}>Je ne peux plus venir</button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
