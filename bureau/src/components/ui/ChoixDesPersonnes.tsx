import { nameOf, type BureauMember } from '../../lib';

type Props = { membres: BureauMember[]; choisis: string[]; moi: string; onChanger: (choisis: string[]) => void };

/**
 * « Qui s'en occupe ? » : une case par membre du bureau, en liste serrée. Plusieurs cases cochées :
 * chacun aura la tâche dans les siennes et la cochera pour lui.
 */
export function ChoixDesPersonnes({ membres, choisis, moi, onChanger }: Props) {
  const bureau = membres.filter((m) => m.is_bureau || choisis.includes(m.id));
  const basculer = (id: string) => onChanger(choisis.includes(id) ? choisis.filter((c) => c !== id) : [...choisis, id]);
  return (
    <fieldset className="choix-personnes">
      <legend>Qui s’en occupe ?</legend>
      {bureau.map((m) => (
        <label key={m.id}>
          <input type="checkbox" checked={choisis.includes(m.id)} onChange={() => basculer(m.id)} />
          {nameOf(membres, m.id)}{m.id === moi ? ' (vous)' : ''}
        </label>
      ))}
      {choisis.length > 1 && <p className="small muted">Chacun l’aura dans ses tâches.</p>}
    </fieldset>
  );
}
