import type { Row } from '../collections';
import { Icon } from '../Icon';
import { today, useAsync } from '../lib';
import { offresEnCoursDeLEntreprise } from '../offres-du-commercant';
import { chargeurDeContenus } from './Contenus';

type Offre = Row & { commercant: string; expiration: string | null };

/** Dans la fiche d'une entreprise : ses offres en cours, chacune ouvrable d'un clic (le pendant de l'appli). */
export function OffresDeLaFiche({ fiche }: { fiche: Row }) {
  const offres = useAsync(chargeurDeContenus('offres'), ['offres']);
  const sesOffres = offresEnCoursDeLEntreprise((offres.data ?? []) as Offre[], fiche.nom_entreprise as string | null, today());
  if (!sesOffres.length) return null;
  return (
    <section className="offres-de-la-fiche">
      <h3 className="sect">{sesOffres.length > 1 ? 'Ses offres' : 'Son offre'}</h3>
      <ul className="plain compact">
        {sesOffres.map((offre) => (
          <li key={offre.id}>
            <a className="grow" href={`#offres?id=${offre.id}`}>
              <Icon name="tag" size={15} /> {String(offre.titre)}
              {!!offre.tag && <span className="muted small"> · {String(offre.tag)}</span>}
            </a>
            {offre.statut === 'en_attente' && <span className="pill warn">À valider</span>}
          </li>
        ))}
      </ul>
    </section>
  );
}
