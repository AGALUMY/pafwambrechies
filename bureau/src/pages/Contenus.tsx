import { useEffect, useMemo, useState, type MouseEvent } from 'react';

import type { PageProps } from '../App';
import { categoriesUtilisees, reprendreCategorieExistante } from '../categories-libres';
import { COLLECTIONS, withConfig, type Collection, type Field, type Row, type Values } from '../collections';
import { ChampCategorie } from '../components/ui/ChampCategorie';
import { CaseEnvoiParEmail, envoyerAussiParEmail, useAdressesDesAdherents } from '../components/ui/CaseEnvoiParEmail';
import { ChampPhoto } from '../components/ui/ChampPhoto';
import { emailDeLActu } from '../envoi-par-email';
import { OffresDeLaFiche } from './OffresDeLaFiche';
import { PersonnesDeLEntreprise } from './PersonnesDeLEntreprise';
import { Drawer } from '../Drawer';
import { Empty, Icon, Skeleton } from '../Icon';
import { hashParam, loadTenantConfig, supabase, toast, useAsync } from '../lib';

/** Une page par type de contenu (actus, offres, annuaire, liens) : liste, recherche, création, modification, suppression. */
// Une fonction par sorte de contenu, toujours la même : useAsync et le préchargement la
// reconnaissent (sa clé de mémoire est son texte plus la sorte de contenu).
const chargeurs = new Map<keyof typeof COLLECTIONS, () => Promise<Row[]>>();
export function chargeurDeContenus(kind: keyof typeof COLLECTIONS) {
  if (!chargeurs.has(kind)) {
    const { key, order } = COLLECTIONS[kind];
    chargeurs.set(kind, async () => {
      let requete = supabase.from(key).select('*');
      for (const o of order) requete = requete.order(o.column, { ascending: o.ascending, nullsFirst: o.nullsFirst });
      const { data, error } = await requete;
      if (error) throw error;
      return data as Row[];
    });
  }
  return chargeurs.get(kind)!;
}

export function Contenus({ kind, profile }: PageProps & { kind: keyof typeof COLLECTIONS }) {
  const config = useAsync(loadTenantConfig, []);
  const c = useMemo(() => (config.data ? withConfig(COLLECTIONS[kind], config.data) : COLLECTIONS[kind]), [kind, config.data]);
  const rows = useAsync(chargeurDeContenus(kind), [kind]);
  const [q, setQ] = useState('');
  // Une actu préparée ailleurs (« Merci aux bénévoles » depuis un planning) : #actus?nouveau=1&titre=…&contenu=…
  const [prerempli] = useState(() => (hashParam('nouveau') ? { titre: hashParam('titre') ?? '', contenu: hashParam('contenu') ?? '' } : null));
  const [open, setOpen] = useOuverture(prerempli ? 'new' : null);
  // L'adresse redevient #actus : recharger la page ne rouvre pas le formulaire prérempli.
  useEffect(() => { if (prerempli) history.replaceState(null, '', `#${kind}`); }, [prerempli, kind]);

  if ((rows.loading && !rows.data) || (config.loading && !config.data)) return <div className="card"><Skeleton lines={6} /></div>;
  if (rows.error) return <p className="error">{rows.error}</p>;
  const all = rows.data!;
  const needle = q.trim().toLowerCase();
  const found = needle ? all.filter((r) => Object.values(r).some((v) => typeof v === 'string' && v.toLowerCase().includes(needle))) : all;
  // Les propositions à valider passent en tête.
  const list = [...found.filter(estAValider), ...found.filter((r) => !estAValider(r))];
  const current = open === 'new' ? null : open === null ? undefined : all.find((r) => r.id === open) ?? undefined;
  const moduleOff = kind !== 'actus' && config.data && !config.data.modules[kind];

  return (
    <>
      {moduleOff && <p className="note small">Cette section est désactivée dans l’application : les adhérents ne la voient pas. Un administrateur peut la réactiver dans les réglages.</p>}
      <div className="toolbar">
        <div className="search"><Icon name="search" size={16} /><input type="search" placeholder="Rechercher" value={q} onChange={(e) => setQ(e.target.value)} /></div>
        <span className="muted small">{list.length} élément{list.length > 1 ? 's' : ''}</span>
        <button className="push primary" onClick={() => setOpen('new')}><Icon name="plus" size={16} /> {c.addLabel}</button>
      </div>
      {!list.length ? (
        <Empty icon="inbox" title={needle ? 'Rien ne correspond' : c.empty} hint={needle ? 'Essayez un autre mot.' : undefined} action={!needle ? <button className="primary" onClick={() => setOpen('new')}><Icon name="plus" size={15} /> {c.addLabel}</button> : undefined} />
      ) : (
        <div className="card flush">
          <ul className="items">
            {list.map((r) => <LigneContenu key={r.id} c={c} r={r} onOuvrir={() => setOpen(r.id)} onPublie={rows.reload} />)}
          </ul>
        </div>
      )}
      {open !== null && current !== undefined && (
        <ItemDrawer c={c} row={current} prerempli={current === null ? prerempli : null} tenant={profile.tenant_id} categories={categoriesUtilisees(all.map((r) => r.categorie))} onClose={() => setOpen(null)} onChanged={rows.reload} />
      )}
    </>
  );
}

/**
 * L'élément ouvert. #offres?id=12 l'ouvre directement (« Ses offres » dans une fiche de
 * l'annuaire) ; la page peut déjà être affichée, d'où l'écoute du changement d'adresse.
 */
function useOuverture(auDepart: 'new' | null) {
  const etat = useState<number | 'new' | null>(() => Number(hashParam('id')) || auDepart);
  const setOpen = etat[1];
  useEffect(() => {
    const surChangement = () => { const id = Number(hashParam('id')); if (id) setOpen(id); };
    addEventListener('hashchange', surChangement);
    return () => removeEventListener('hashchange', surChangement);
  }, [setOpen]);
  return etat;
}

const estAValider = (r: Row) => r.statut === 'en_attente';

function LigneContenu({ c, r, onOuvrir, onPublie }: { c: Collection; r: Row; onOuvrir: () => void; onPublie: () => void }) {
  const d = c.describe(r);
  const [enCours, setEnCours] = useState(false);
  // Publier d'un clic : les adhérents sont prévenus (notification) dès que la proposition passe en « publiée ».
  async function publier(e: MouseEvent) {
    e.stopPropagation();
    setEnCours(true);
    const { error } = await supabase.from(c.key).update({ statut: 'publiee' }).eq('id', r.id);
    setEnCours(false);
    if (error) return toast(error.message, 'error');
    toast('Publiée ✓');
    onPublie();
  }
  return (
    <li className="item" onClick={onOuvrir} role="button" tabIndex={0} onKeyDown={(e) => e.key === 'Enter' && onOuvrir()}>
      {c.photo && (d.image ? <img className="thumb" src={d.image} alt="" /> : <span className="thumb empty"><Icon name="file" size={18} /></span>)}
      <div className="grow">
        <strong>{d.title}</strong>
        <div className="muted small">{d.subtitle}</div>
      </div>
      {d.flag && <span className={'pill ' + (d.flagTone ?? 'neutral')}>{d.flag}</span>}
      {estAValider(r) && <button className="primary" onClick={publier} disabled={enCours}>{enCours ? 'Publication…' : 'Publier'}</button>}
      <Icon name="right" size={16} />
    </li>
  );
}

type PropsDuTiroir = { c: Collection; row: Row | null; prerempli?: Values | null; tenant: string; categories: string[]; onClose: () => void; onChanged: () => void };

function ItemDrawer({ c, row, prerempli, tenant, categories, onClose, onChanged }: PropsDuTiroir) {
  const [v, setV] = useState<Values>(() => ({ ...c.defaults(), ...(prerempli ?? {}), ...(row ? c.toValues(row) : {}) }));
  const [busy, setBusy] = useState(false);
  const set = (k: string, val: string) => setV((s) => ({ ...s, [k]: val }));
  // Une nouvelle actu peut doubler sa notification d'un e-mail à tous les adhérents.
  const peutEnvoyerParEmail = c.key === 'actus' && !row;
  const [parEmail, setParEmail] = useState(false);
  const adresses = useAdressesDesAdherents(peutEnvoyerParEmail);

  async function save() {
    const missing = c.fields.find((f) => f.required && !v[f.key]?.trim());
    if (missing) return toast(`Le champ « ${missing.label} » est obligatoire.`, 'error');
    const refus = c.verifier?.(v);
    if (refus) return toast(refus, 'error');
    setBusy(true);
    // « matinale expert » rejoint « Matinale Expert » au lieu de créer une catégorie de plus.
    const valeurs = Object.fromEntries(Object.entries(v).map(([cle, val]) => [cle, c.fields.find((f) => f.key === cle)?.type === 'categorie' ? reprendreCategorieExistante(val, categories) : val]));
    const payload = c.toPayload(valeurs);
    const res = row
      ? await supabase.from(c.key).update(payload).eq('id', row.id).select('id')
      : await supabase.from(c.key).insert({ ...payload, tenant_id: tenant }).select('id');
    setBusy(false);
    if (res.error) return toast(res.error.message, 'error');
    if (!res.data?.length) return toast('Modification refusée : réservée au bureau et aux administrateurs.', 'error');
    toast(row ? 'Modifications enregistrées' : 'Publié');
    if (peutEnvoyerParEmail && parEmail && adresses && v.statut !== 'en_attente') {
      await envoyerAussiParEmail(emailDeLActu({ titre: v.titre ?? '', excerpt: v.excerpt, contenu: v.contenu, date_evenement: v.date_evenement || null }), adresses);
    }
    onChanged();
    onClose();
  }
  async function remove() {
    if (!row || !confirm(`Supprimer « ${c.describe(row).title} » ?`)) return;
    setBusy(true);
    const { error } = await supabase.from(c.key).delete().eq('id', row.id);
    setBusy(false);
    if (error) return toast(error.message, 'error');
    toast('Supprimé');
    onChanged();
    onClose();
  }

  // Les champs « demi-largeur » consécutifs se partagent une ligne.
  const groups: Field[][] = [];
  for (const f of c.fields) {
    const last = groups[groups.length - 1];
    if (f.half && last && last[0].half && last.length < 2) last.push(f); else groups.push([f]);
  }

  return (
    <Drawer title={row ? c.describe(row).title || c.title : c.newTitle} subtitle={!row ? c.createHint : undefined} onClose={onClose}
      footer={<>{row && <button className="link danger" onClick={remove} disabled={busy}>Supprimer</button>}<span className="grow" /><button onClick={onClose} disabled={busy}>Annuler</button><button className="primary" onClick={save} disabled={busy}>{busy ? 'Enregistrement…' : row ? 'Enregistrer' : c.addLabel}</button></>}>
      <div className="form">
        {groups.map((g) => (
          <div key={g[0].key} className={g.length > 1 ? 'form-row' : undefined}>
            {g.map((f) => <FieldInput key={f.key} f={f} value={v[f.key] ?? ''} onChange={(val) => set(f.key, val)} photo={c.photo} categories={categories} autoFocus={f === c.fields[0] && !row} />)}
          </div>
        ))}
      </div>
      {peutEnvoyerParEmail && <CaseEnvoiParEmail coche={parEmail} onChanger={setParEmail} adresses={adresses} />}
      {c.key === 'annuaire' && row && <OffresDeLaFiche fiche={row} />}
      {c.key === 'annuaire' && row && <PersonnesDeLEntreprise fiche={row} />}
    </Drawer>
  );
}

function FieldInput({ f, value, onChange, photo, categories, autoFocus }: { f: Field; value: string; onChange: (v: string) => void; photo?: Collection['photo']; categories: string[]; autoFocus?: boolean }) {
  if (f.type === 'photo' && photo) return <ChampPhoto libelle={f.label} valeur={value} onChange={onChange} photo={photo} />;
  if (f.type === 'choice') {
    // Une valeur hors de la liste (« Général » d'une fiche importée) s'affiche telle quelle : sans
    // elle, le menu montrerait la première option alors que la fiche garde l'ancienne valeur.
    const horsListe = !!value && !(f.options ?? []).includes(value);
    return (
      <label>{f.label}<select value={value} onChange={(e) => onChange(e.target.value)} className={horsListe ? 'a-choisir' : undefined}>
        {horsListe && <option value={value}>{value} (à remplacer)</option>}
        {(f.options ?? []).map((o) => <option key={o} value={o}>{f.labels?.[o] ?? o}</option>)}
      </select></label>
    );
  }
  if (f.type === 'categorie') return <label>{f.label}<ChampCategorie valeur={value} categories={categories} onChange={onChange} placeholder={f.placeholder} /></label>;
  if (f.type === 'multiline') return <label>{f.label}<textarea className="plain-text" rows={6} value={value} onChange={(e) => onChange(e.target.value)} placeholder={f.placeholder} /></label>;
  const type = f.type === 'phone' ? 'tel' : f.type === 'url' ? 'text' : f.type;
  return <label>{f.label}{f.required && <span className="req"> *</span>}<input type={type} value={value} onChange={(e) => onChange(e.target.value)} placeholder={f.placeholder} autoFocus={autoFocus} /></label>;
}
