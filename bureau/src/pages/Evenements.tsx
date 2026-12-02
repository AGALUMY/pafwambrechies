import { useEffect, useState } from 'react';

import type { PageProps } from '../App';
import { Compose } from '../Compose';
import { Drawer } from '../Drawer';
import { Empty, Icon, Skeleton } from '../Icon';
import { CaseEnvoiParEmail, envoyerAussiParEmail, useAdressesDesAdherents } from '../components/ui/CaseEnvoiParEmail';
import { emailDeLEvenement } from '../envoi-par-email';
import { daysUntil, fullName, hashParam, loadMembers, supabase, today, toast, useAsync, type Recipient } from '../lib';
import { compterPresentsParJour, estPasse, estSurPlusieursJours, formatJourCourt, formatPeriode, joursDeLEvenement, resumerJoursChoisis } from '../periode';

type Ev = { id: number; titre: string; date: string; date_fin: string | null; heure: string | null; lieu: string | null; description: string | null; participation: boolean };
type Reponse = 'present' | 'absent' | 'indecis';
/** Pour un événement sur plusieurs jours, le présent peut préciser ses jours et laisser un mot. */
type SaReponse = { reponse: Reponse; jours: string[] | null; precision: string | null };
type Member = { id: string | null; prenom: string | null; nom: string | null; email: string | null };
/** Une action du Pilotage, pour relier un événement à celle qui le prépare (supabase/action_evenement.sql). */
type ActionDuBureau = { id: number; titre: string; emoji: string | null; date_action: string; date_fin: string | null; evenement_id: number | null };

export async function chargerEvenements() {
  const [ev, rep, members, actions] = await Promise.all([
    supabase.from('evenements').select('id, titre, date, date_fin, heure, lieu, description, participation').order('date').order('heure'),
    supabase.from('evenement_reponses').select('evenement_id, user_id, reponse, jours, precision'),
    loadMembers(),
    supabase.from('actions').select('id, titre, emoji, date_action, date_fin, evenement_id'),
  ]);
  if (ev.error) throw ev.error;
  if (rep.error) throw rep.error;
  if (actions.error) throw actions.error;
  const answers: Record<number, Record<string, SaReponse>> = {};
  for (const { evenement_id, user_id, ...reponse } of rep.data as ({ evenement_id: number; user_id: string } & SaReponse)[]) (answers[evenement_id] ??= {})[user_id] = reponse;
  return { events: ev.data as Ev[], answers, members: members.filter((m) => m.inscrit), actions: actions.data as ActionDuBureau[] };
}

export function Evenements({ profile }: PageProps) {
  const [past, setPast] = useState(false);
  // #evenements?id=12 ouvre directement l'événement (liens de la vue d'ensemble et du Pilotage).
  const [open, setOpen] = useState<number | 'new' | null>(() => Number(hashParam('id')) || (hashParam('depuis_action') ? 'new' : null));
  // #evenements?depuis_action=12 : « Créer l'événement » depuis la fiche d'une action, formulaire prérempli.
  const [depuisAction, setDepuisAction] = useState(() => Number(hashParam('depuis_action')) || null);
  useEffect(() => {
    const on = () => {
      const id = Number(hashParam('id'));
      const action = Number(hashParam('depuis_action'));
      if (id) setOpen(id);
      if (action) { setDepuisAction(action); setOpen('new'); }
    };
    addEventListener('hashchange', on);
    return () => removeEventListener('hashchange', on);
  }, []);
  // Tout est chargé en trois requêtes, quel que soit le nombre d'événements.
  const data = useAsync(chargerEvenements, []);

  if (data.loading && !data.data) return <div className="card"><Skeleton lines={5} /></div>;
  if (data.error) return <p className="error">{data.error}</p>;
  const { events, answers, members, actions } = data.data!;
  const actionDe = (evenement: Ev) => actions.find((a) => a.evenement_id === evenement.id) ?? null;
  const actionDOrigine = open === 'new' && depuisAction ? actions.find((a) => a.id === depuisAction) ?? null : null;
  const fermer = () => { setOpen(null); setDepuisAction(null); if (location.hash.includes('?')) history.replaceState(null, '', '#evenements'); };
  const list = events.filter((e) => estPasse(e) === past);
  if (past) list.reverse();
  const current = open === 'new' ? null : open === null ? undefined : events.find((e) => e.id === open) ?? undefined;

  return (
    <>
      <div className="toolbar">
        <div className="chips">
          <button className={!past ? 'chip on' : 'chip'} onClick={() => setPast(false)}>À venir ({events.filter((e) => !estPasse(e)).length})</button>
          <button className={past ? 'chip on' : 'chip'} onClick={() => setPast(true)}>Passés ({events.filter(estPasse).length})</button>
        </div>
        <button className="push primary" onClick={() => setOpen('new')}><Icon name="plus" size={16} /> Nouvel événement</button>
      </div>
      {!list.length && (
        <Empty icon="calendar" title={past ? 'Aucun événement passé' : 'Aucun événement à venir'} hint="Les adhérents le verront dans l’agenda de l’application."
          action={!past ? <button className="primary" onClick={() => setOpen('new')}><Icon name="plus" size={15} /> Créer un événement</button> : undefined} />
      )}
      {list.map((e) => <EventCard key={e.id} e={e} action={actionDe(e)} answers={answers[e.id] ?? {}} members={members} onEdit={() => setOpen(e.id)} />)}
      {open !== null && current !== undefined && (
        <EventDrawer e={current} depuisAction={actionDOrigine} tenant={profile.tenant_id} onClose={fermer} onChanged={data.reload} />
      )}
    </>
  );
}

function EventCard({ e, action, answers, members, onEdit }: { e: Ev; action: ActionDuBureau | null; answers: Record<string, SaReponse>; members: Member[]; onEdit: () => void }) {
  const [openCol, setOpenCol] = useState<'present' | 'absent' | 'silence' | null>(null);
  const [compose, setCompose] = useState(false);
  const groups = {
    present: members.filter((m) => answers[m.id!]?.reponse === 'present'),
    absent: members.filter((m) => answers[m.id!]?.reponse === 'absent'),
    silence: members.filter((m) => !answers[m.id!] || answers[m.id!].reponse === 'indecis'),
  };
  const total = members.length || 1;
  const silent: Recipient[] = groups.silence.filter((m) => m.email).map((m) => ({ email: m.email!, user_id: m.id }));
  const d = daysUntil(e.date);
  const when = d === 0 ? 'aujourd’hui' : d === 1 ? 'demain' : d > 0 ? `dans ${d} jours` : !estPasse(e) ? 'en cours' : `il y a ${-d} jours`;

  const cols: { key: 'present' | 'absent' | 'silence'; label: string; tone: string }[] = [
    { key: 'present', label: 'Présents', tone: 'ok' },
    { key: 'absent', label: 'Absents', tone: 'bad' },
    { key: 'silence', label: 'Sans réponse', tone: 'neutral' },
  ];

  return (
    <section className="card">
      <div className="head">
        <div>
          <h2>{e.titre}</h2>
          <span className="muted">{formatPeriode(e)}{e.heure ? ` · ${e.heure}` : ''} · {when}{e.lieu ? ` · ${e.lieu}` : ''}</span>
        </div>
        <div className="btn-group">
          {e.participation && !estPasse(e) && silent.length > 0 && (
            <button onClick={() => setCompose(true)}><Icon name="mail" size={15} /> Relancer les {silent.length} silencieux</button>
          )}
          {action
            ? <a className="button" href={`#pilotage?action=${action.id}`} title="L’action du Pilotage qui prépare cet événement"><Icon name="tasks" size={15} /> {action.emoji ? `${action.emoji} ` : ''}Action : {action.titre}</a>
            : !estPasse(e) && <a className="button" href={`#pilotage?preparer=${e.id}`} title="Créer dans le Pilotage l’action et sa liste de tâches"><Icon name="tasks" size={15} /> Préparer cet événement</a>}
          <button className="icon-btn" onClick={onEdit} aria-label="Modifier" title="Modifier"><Icon name="edit" /></button>
        </div>
      </div>
      {e.description && <p className="muted pre">{e.description}</p>}
      {!e.participation ? (
        <p className="muted small">Les réponses ne sont pas demandées pour cet événement.</p>
      ) : (
        <>
          <div className="meter" aria-hidden>
            <span className="ok" style={{ width: `${(groups.present.length / total) * 100}%` }} />
            <span className="bad" style={{ width: `${(groups.absent.length / total) * 100}%` }} />
          </div>
          <div className="summary">
            {cols.map((c) => (
              <button key={c.key} className={'sum' + (openCol === c.key ? ' on' : '')} onClick={() => setOpenCol(openCol === c.key ? null : c.key)}>
                <span className={'badge ' + c.tone}>{groups[c.key].length}</span> {c.label}
              </button>
            ))}
          </div>
          {estSurPlusieursJours(e) && <PresentsParJour e={e} answers={answers} />}
          {openCol && (
            <ul className="plain compact names">
              {groups[openCol].map((m) => <li key={m.id}>{fullName(m)}{openCol === 'present' && estSurPlusieursJours(e) && <DetailDeLaPresence reponse={answers[m.id!]} />}</li>)}
              {!groups[openCol].length && <li className="muted">Personne.</li>}
            </ul>
          )}
        </>
      )}
      {compose && (
        <Compose
          to={silent}
          subject={`Seras-tu présent·e : ${e.titre} ?`}
          body={`Bonjour,\n\nPeux-tu répondre dans l’application pour « ${e.titre} » (${formatPeriode(e)}${e.lieu ? `, ${e.lieu}` : ''}) ?\n\nMerci !`}
          onClose={() => setCompose(false)}
        />
      )}
    </section>
  );
}

function PresentsParJour({ e, answers }: { e: Ev; answers: Record<string, SaReponse> }) {
  const parJour = compterPresentsParJour(joursDeLEvenement(e), Object.values(answers));
  return <p className="muted small">Présents par jour : {parJour.map(({ jour, presents }) => `${formatJourCourt(jour)} : ${presents}`).join(' · ')}</p>;
}

function DetailDeLaPresence({ reponse }: { reponse: SaReponse }) {
  return <span className="muted"> — {resumerJoursChoisis(reponse.jours)}{reponse.precision ? ` · « ${reponse.precision} »` : ''}</span>;
}

// ── Création / modification ──────────────────────────────────────────────────

// « heure » est un texte libre partagé avec l'application : "09:00 – 10:00".
const splitHeure = (h: string | null) => { const [debut = '', fin = ''] = (h ?? '').match(/\d{1,2}:\d{2}/g) ?? []; return { debut, fin }; };
const joinHeure = (debut: string, fin: string) => (debut && fin ? `${debut} – ${fin}` : debut || fin || null);

type PropsDuFormulaire = { e: Ev | null; depuisAction: ActionDuBureau | null; tenant: string; onClose: () => void; onChanged: () => void };

/** Crée l'événement ; s'il vient de la fiche d'une action, il lui est aussitôt relié. */
async function creerEtRelier(ligne: Record<string, unknown>, action: ActionDuBureau | null) {
  const creation = await supabase.from('evenements').insert(ligne).select('id').single();
  if (creation.error || !action) return creation;
  return supabase.from('actions').update({ evenement_id: (creation.data as { id: number }).id }).eq('id', action.id);
}

function EventDrawer({ e, depuisAction, tenant, onClose, onChanged }: PropsDuFormulaire) {
  const h = splitHeure(e?.heure ?? null);
  const [f, setF] = useState({
    titre: e?.titre ?? depuisAction?.titre ?? '', date: e?.date ?? depuisAction?.date_action ?? today(), date_fin: e?.date_fin ?? depuisAction?.date_fin ?? '', debut: e ? h.debut : '19:00', fin: e ? h.fin : '', lieu: e?.lieu ?? '',
    description: e?.description ?? '', participation: e?.participation ?? true,
  });
  const [busy, setBusy] = useState(false);
  const set = (k: keyof typeof f, v: string | boolean) => setF((s) => ({ ...s, [k]: v }));
  // Un nouvel événement peut doubler sa notification d'un e-mail à tous les adhérents.
  const [parEmail, setParEmail] = useState(false);
  const adresses = useAdressesDesAdherents(!e);

  async function save() {
    if (!f.titre.trim() || !f.date) return toast('Le titre et la date sont obligatoires.', 'error');
    if (f.date_fin && f.date_fin <= f.date) return toast('La date de fin doit être après la date de début (laissez-la vide pour un seul jour).', 'error');
    setBusy(true);
    const row = { titre: f.titre.trim(), date: f.date, date_fin: f.date_fin || null, heure: joinHeure(f.debut, f.fin), lieu: f.lieu.trim() || null, description: f.description.trim() || null, participation: f.participation };
    const { error } = e
      ? await supabase.from('evenements').update(row).eq('id', e.id)
      : await creerEtRelier({ ...row, tenant_id: tenant }, depuisAction);
    setBusy(false);
    if (error) return toast(error.message, 'error');
    toast(e ? 'Événement modifié' : 'Événement créé');
    if (!e && parEmail && adresses) await envoyerAussiParEmail(emailDeLEvenement(row), adresses);
    onChanged();
    onClose();
  }
  async function remove() {
    if (!e || !confirm(`Supprimer « ${e.titre} » ? Les réponses des adhérents seront perdues.`)) return;
    setBusy(true);
    const { error } = await supabase.from('evenements').delete().eq('id', e.id);
    setBusy(false);
    if (error) return toast(error.message, 'error');
    toast('Événement supprimé');
    onChanged();
    onClose();
  }

  return (
    <Drawer
      title={e ? 'Modifier l’événement' : 'Nouvel événement'}
      subtitle="Visible par tous les adhérents dans l’agenda de l’application."
      onClose={onClose}
      footer={
        <>
          {e && <button className="link danger" onClick={remove} disabled={busy}>Supprimer</button>}
          <span className="grow" />
          <button onClick={onClose} disabled={busy}>Annuler</button>
          <button className="primary" onClick={save} disabled={busy}>{busy ? 'Enregistrement…' : e ? 'Enregistrer' : 'Créer'}</button>
        </>
      }>
      <div className="form">
        <label>Titre<input type="text" value={f.titre} onChange={(ev) => set('titre', ev.target.value)} placeholder="Ex. : Assemblée générale" autoFocus /></label>
        <div className="form-row">
          <label>Date<input type="date" value={f.date} onChange={(ev) => set('date', ev.target.value)} /></label>
          <label>Date de fin <span className="muted small">(facultatif)</span><input type="date" value={f.date_fin} min={f.date} onChange={(ev) => set('date_fin', ev.target.value)} /></label>
          <label>Début<input type="time" value={f.debut} onChange={(ev) => set('debut', ev.target.value)} /></label>
          <label>Fin<input type="time" value={f.fin} onChange={(ev) => set('fin', ev.target.value)} /></label>
        </div>
        <label>Lieu<input type="text" value={f.lieu} onChange={(ev) => set('lieu', ev.target.value)} placeholder="Ex. : Salle des fêtes" /></label>
        <label>Description<textarea className="plain-text" rows={5} value={f.description} onChange={(ev) => set('description', ev.target.value)} placeholder="Programme, consignes, ce qu’il faut apporter…" /></label>
        <label className="switch">
          <input type="checkbox" checked={f.participation} onChange={(ev) => set('participation', ev.target.checked)} />
          <span className="track" /><span>Demander aux adhérents s’ils viennent</span>
        </label>
        {f.participation && <p className="muted small">Un rappel est envoyé dans l’application 7 jours puis 2 jours avant à ceux qui n’ont pas répondu.</p>}
      </div>
      {!e && <CaseEnvoiParEmail coche={parEmail} onChanger={setParEmail} adresses={adresses} />}
    </Drawer>
  );
}
