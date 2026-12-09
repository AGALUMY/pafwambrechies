import { useState } from 'react';

import type { PageProps } from '../App';
import { Empty, Icon, Skeleton } from '../Icon';
import { cotisStatus, daysUntil, dueLabel, formatDay, fullName, isOverdue, loadBureau, loadMembers, supabase, toast, today, useAsync } from '../lib';
import { filtreNonTermines } from '../periode';
import { chargerLEtatDesBenevoles, phraseDesBenevoles } from '../accueil-benevoles';
import { BenevolesDeLAccueil } from './BenevolesDeLAccueil';

export function Overview({ profile }: PageProps) {
  const members = useAsync(loadMembers, []);
  const bureau = useAsync(loadBureau, []);
  const benevoles = useAsync(chargerLEtatDesBenevoles, []);

  if (members.loading && !members.data) return <><div className="stats">{[0,1,2,3].map((i) => <div key={i} className="card stat"><Skeleton lines={2} /></div>)}</div><div className="card"><Skeleton lines={5} /></div></>;
  if (members.error) return <p className="error">{members.error}</p>;
  const all = members.data!;
  const waiting = all.filter((m) => !m.inscrit);
  const upToDate = all.filter((m) => cotisStatus(m.valide_jusqu) === 'a_jour').length;
  const expired = all.filter((m) => cotisStatus(m.valide_jusqu) === 'expiree').length;
  const never = all.length - upToDate - expired;
  const toChase = all.length - upToDate;

  const hour = new Date().getHours();


  return (
    <>
      <p className="hello">{hour < 18 ? 'Bonjour' : 'Bonsoir'} {profile.prenom ?? ''}. {benevoles.data ? phraseDesBenevoles(benevoles.data) : ''}</p>
      <div className="stats">
        <Stat icon="users" tone="brand" label="Adhérents" value={all.length} href="#adherents" />
        <Stat icon="check" tone="ok" label="Cotisations à jour" value={upToDate} href="#cotisations?filtre=a_jour" />
        <Stat icon="alert" tone={toChase ? 'warn' : 'ok'} label="À relancer" value={toChase} href="#cotisations?filtre=a_relancer" />
        <Stat icon="mail" tone="info" label="Pas encore inscrits" value={waiting.length} href="#adherents?onglet=acces" />
      </div>

      <div className="grid2">
        <section className="card">
          <div className="head"><h2>Cotisations</h2><a href="#cotisations?filtre=a_relancer">Voir les adhérents à relancer →</a></div>
          <div className="donut-wrap">
            <Donut parts={[{ v: upToDate, c: 'var(--ok)' }, { v: expired, c: 'var(--bad)' }, { v: never, c: 'var(--line-strong)' }]} label={all.length ? `${Math.round((upToDate / all.length) * 100)} %` : '—'} />
            <ul className="legend">
              <li><i style={{ background: 'var(--ok)' }} />À jour <strong>{upToDate}</strong></li>
              <li><i style={{ background: 'var(--bad)' }} />Expirées <strong>{expired}</strong></li>
              <li><i style={{ background: 'var(--line-strong)' }} />Jamais réglées <strong>{never}</strong></li>
            </ul>
          </div>
        </section>

        <MesTaches profile={profile} bureau={bureau} />

        <BenevolesDeLAccueil etat={benevoles.data ?? null} enChargement={benevoles.loading} />
        <ProchainsEvenements />

        <section className="card">
          <div className="head"><h2>À relancer en priorité</h2></div>
          {toChase ? (
            <ul className="plain">
              {all.filter((m) => cotisStatus(m.valide_jusqu) !== 'a_jour').slice(0, 5).map((m) => (
                <li key={m.key}><span className="grow">{fullName(m)}</span><span className="muted small">{m.valide_jusqu ? `expirée le ${formatDay(m.valide_jusqu)}` : 'jamais réglée'}</span></li>
              ))}
            </ul>
          ) : <Empty icon="check" title="Tout le monde est à jour" />}
        </section>
      </div>
    </>
  );
}

/** Les tâches du Pilotage confiées à la personne connectée ; les cocher ici les termine. */
function MesTaches({ profile, bureau }: { profile: PageProps['profile']; bureau: ReturnType<typeof useAsync<Awaited<ReturnType<typeof loadBureau>>>> }) {
  // Cocher une tâche ici la termine, comme dans le Pilotage : elle reste cochée un instant, puis disparaît.
  const [ticked, setTicked] = useState<Set<number>>(new Set());
  async function finish(id: number) {
    setTicked((s) => new Set(s).add(id));
    const { error } = await supabase.from('taches').update({ statut: 'Terminé' }).eq('id', id);
    if (error) {
      setTicked((s) => { const n = new Set(s); n.delete(id); return n; });
      return toast(error.message, 'error');
    }
    toast('Tâche terminée ✓');
    setTimeout(bureau.reload, 700);
  }

  const b = bureau.data;
  const openTasks = b?.taches.filter((t) => t.statut !== 'Terminé') ?? [];
  const late = openTasks.filter((t) => isOverdue(t.echeance, t.statut));
  const mine = openTasks.filter((t) => t.responsable === profile.id).sort((x, y) => (x.echeance ?? '9999').localeCompare(y.echeance ?? '9999'));
  return (
        <section className="card">
      <div className="head"><h2>Mes tâches</h2><a href="#mes-taches">Toutes mes tâches →</a></div>
      {bureau.loading && !b ? <Skeleton lines={3} /> : mine.length ? (
        <ul className="todo compact">
          {mine.slice(0, 5).map((t) => (
            <li key={t.id} className={ticked.has(t.id) ? 'done row-out' : ''}>
              <button className={'check' + (ticked.has(t.id) ? ' on' : '')} aria-label="Terminer la tâche" title="Terminer la tâche" disabled={ticked.has(t.id)} onClick={() => finish(t.id)}>
                {ticked.has(t.id) && <Icon name="check" size={12} />}
              </button>
              <div className="grow"><div className="t-title">{t.libelle}</div></div>
              {t.echeance && <span className={'due' + (isOverdue(t.echeance, t.statut) ? ' late' : '')}>{dueLabel(t.echeance)}</span>}
            </li>
          ))}
        </ul>
      ) : <Empty icon="sparkle" title="Rien à faire pour vous" hint="Vos tâches du pilotage apparaîtront ici." />}
      {late.length > 0 && <p className="note-bad"><Icon name="alert" size={15} /> {late.length} tâche{late.length > 1 ? 's' : ''} en retard dans le bureau</p>}
    </section>
  );
}

function Stat({ icon, tone, label, value, note, href }: { icon: string; tone: string; label: string; value: number; note?: string; href: string }) {
  return (
    <a href={href} className="card stat link-card">
      <span className={'tile ' + tone}><Icon name={icon} /></span>
      <div><strong>{value}</strong><span className="muted">{label}{note ? ` · ${note}` : ''}</span></div>
    </a>
  );
}

function Donut({ parts, label }: { parts: { v: number; c: string }[]; label: string }) {
  const total = parts.reduce((s, p) => s + p.v, 0) || 1;
  const r = 52, C = 2 * Math.PI * r;
  let offset = 0;
  return (
    <svg viewBox="0 0 140 140" width="150" height="150" role="img" aria-label={`Cotisations à jour : ${label}`}>
      <circle cx="70" cy="70" r={r} fill="none" stroke="var(--line)" strokeWidth="16" />
      {parts.map((p, i) => {
        const len = (p.v / total) * C;
        const el = <circle key={i} cx="70" cy="70" r={r} fill="none" stroke={p.c} strokeWidth="16" strokeDasharray={`${len} ${C - len}`} strokeDashoffset={-offset} transform="rotate(-90 70 70)" />;
        offset += len;
        return p.v ? el : null;
      })}
      <text x="70" y="76" textAnchor="middle" fontSize="22" fontWeight="700" fill="var(--text)">{label}</text>
    </svg>
  );
}

export async function chargerProchainsEvenements() {
  const { data, error } = await supabase.from('evenements').select('id, titre, date, date_fin').or(filtreNonTermines()).order('date').limit(4);
  if (error) throw error;
  return data as { id: number; titre: string; date: string; date_fin: string | null }[];
}

/** Les quatre prochains événements, y compris ceux en cours sur plusieurs jours. */
function ProchainsEvenements() {
  const events = useAsync(chargerProchainsEvenements, []);
  return (
    <section className="card">
      <div className="head"><h2>Prochains événements</h2><a href="#evenements">Tout voir →</a></div>
      {events.data?.length ? (
        <ul className="plain">
          {events.data.map((e) => <LigneEvenement key={e.id} e={e} />)}
        </ul>
      ) : <Empty icon="calendar" title="Aucun événement à venir" />}
    </section>
  );
}

function LigneEvenement({ e }: { e: { id: number; titre: string; date: string } }) {
  const d = daysUntil(e.date);
  return (
    <li>
      <a className="row-link" href={`#evenements?id=${e.id}`}>
        <span className="date-chip"><b>{new Date(e.date + 'T00:00:00').getDate()}</b>{new Date(e.date + 'T00:00:00').toLocaleDateString('fr-FR', { month: 'short' })}</span>
        <span className="grow">{e.titre}</span>
        <span className="muted small">{d < 0 ? 'en cours' : d === 0 ? 'aujourd’hui' : d === 1 ? 'demain' : `dans ${d} j`}</span>
      </a>
    </li>
  );
}
