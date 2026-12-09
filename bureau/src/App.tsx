import type { Session } from '@supabase/supabase-js';
import { useEffect, useState } from 'react';

import { clearAsyncCache, supabase, useAsync, type Profile } from './lib';
import { Adherents } from './pages/Adherents';
import { Contenus } from './pages/Contenus';
import { Cotisations } from './pages/Cotisations';
import { Documents } from './pages/Documents';
import { BilanDesBenevoles } from './pages/BilanDesBenevoles';
import { Engagement } from './pages/Engagement';
import { Evenements } from './pages/Evenements';
import { Importer } from './pages/Importer';
import { Message } from './pages/Message';
import { Moderation } from './pages/Moderation';
import { SentOverlay } from './Compose';
import { ChatPanel, useUnread } from './Discussion';
import { PagePlanning } from './pages/PagePlanning';
import { PageAction } from './pages/PageAction';
import { PageMesTaches } from './pages/PageMesTaches';
import { Overview } from './pages/Overview';
import { Pilotage } from './pages/Pilotage';
import { Reglages } from './pages/Reglages';
import { Associations } from './pages/Associations';
import { Retours } from './pages/Retours';
import { estProprietaireDeLaPlateforme } from './retours';
import { Sondages } from './pages/Sondages';
import { Icon, Skeleton } from './Icon';
import { BarreMobile, NavigationDuBureau } from './NavigationDuBureau';
import { FiletDErreur } from './FiletDErreur';
import { EcranDePreparation, useEspacePrepare } from './EcranDePreparation';
import { applyBranding } from './theme';
import { Toasts } from './Toasts';

// cache : page atteinte par un lien (pas dans le menu) ; enTetePropre : la page affiche son propre titre.
type Page = { path: string; label: string; icon: string; sub: string; el: (p: PageProps) => JSX.Element; section?: string; admin?: boolean; plateforme?: boolean; cache?: boolean; enTetePropre?: boolean };
const PAGES: Page[] = [
  { path: 'accueil', label: 'Vue d’ensemble', icon: 'home', sub: 'L’essentiel de votre association en un coup d’œil', el: Overview },
  { path: 'pilotage', label: 'Pilotage', icon: 'tasks', sub: 'Les actions du bureau et la liste des choses à faire', el: Pilotage },
  { path: 'mes-taches', label: 'Mes tâches', icon: 'check', sub: '', el: PageMesTaches, enTetePropre: true },
  { path: 'planning', label: 'Planning', icon: 'tasks', sub: '', el: PagePlanning, cache: true, enTetePropre: true },
  { path: 'action', label: 'Action', icon: 'tasks', sub: '', el: PageAction, cache: true, enTetePropre: true },
  // Ancienne adresse des tâches seules : la page de l'action, qui les contient.
  { path: 'taches', label: 'Tâches', icon: 'tasks', sub: '', el: PageAction, cache: true, enTetePropre: true },
  { path: 'adherents', label: 'Adhérents', icon: 'users', sub: 'Qui fait partie de l’association, leurs rôles et leur accès à l’app', el: Adherents, section: 'Association' },
  { path: 'benevoles', label: 'Bénévoles', icon: 'tasks', sub: 'Qui a aidé combien de fois, pour l’assemblée générale ou pour remercier les plus présents', el: BilanDesBenevoles },
  { path: 'engagement', label: 'Engagement', icon: 'pulse', sub: 'Qui ouvre l’app, lit, réagit et propose, pour savoir avec qui reprendre contact', el: Engagement },
  { path: 'cotisations', label: 'Cotisations', icon: 'euro', sub: 'Qui est à jour, les paiements et les relances', el: Cotisations },
  { path: 'message', label: 'Envoyer un message', icon: 'mail', sub: 'Un e-mail à tous les adhérents ou à quelques-uns, au nom de l’association', el: Message },
  { path: 'evenements', label: 'Événements', icon: 'calendar', sub: 'Créez vos événements et suivez qui vient', el: Evenements },
  { path: 'sondages', label: 'Sondages', icon: 'flag', sub: 'Posez une question à tous les adhérents', el: Sondages },
  { path: 'actus', label: 'Actus', icon: 'sparkle', sub: 'Ce que les adhérents voient dans leur fil', el: (p) => <Contenus kind="actus" {...p} />, section: 'Contenus de l’app' },
  { path: 'offres', label: 'Offres', icon: 'tag', sub: 'Les bons plans proposés aux adhérents', el: (p) => <Contenus kind="offres" {...p} /> },
  { path: 'annuaire', label: 'Annuaire', icon: 'user', sub: 'Les fiches visibles dans l’app', el: (p) => <Contenus kind="annuaire" {...p} /> },
  { path: 'liens', label: 'Liens utiles', icon: 'external', sub: 'Sites et ressources partagés', el: (p) => <Contenus kind="liens" {...p} /> },
  { path: 'documents', label: 'Documents', icon: 'file', sub: 'Les fichiers partagés avec les adhérents', el: Documents },
  { path: 'moderation', label: 'Modération', icon: 'alert', sub: 'Signalements et boîte à idées', el: Moderation },
  { path: 'importer', label: 'Importer', icon: 'upload', sub: 'Ajoutez vos adhérents depuis un tableur', el: Importer, section: 'Administration' },
  { path: 'reglages', label: 'Réglages', icon: 'edit', sub: 'Identité, sections et vocabulaire de l’app', el: Reglages, admin: true },
  { path: 'retours', label: 'Retours', icon: 'sparkle', sub: 'Les bugs et idées envoyés par les membres de toutes les associations', el: Retours, section: 'Plateforme', plateforme: true },
  { path: 'associations', label: 'Associations', icon: 'euro', sub: 'L’abonnement de chaque association et la date de fin d’accès', el: Associations, plateforme: true },
];

// Anciennes adresses (liens qui circulent encore).
const ALIAS: Record<string, string> = { membres: 'adherents', envois: 'message' };
const current = () => { const h = location.hash.slice(1).split('?')[0] || 'accueil'; return ALIAS[h] ?? h; };
const useHash = () => {
  const [hash, setHash] = useState(current);
  useEffect(() => {
    const on = () => setHash(current());
    addEventListener('hashchange', on);
    return () => removeEventListener('hashchange', on);
  }, []);
  return hash;
};

export function App() {
  const [session, setSession] = useState<Session | null | undefined>(undefined);
  // Après un code de récupération, la personne est connectée mais doit choisir un mot de passe.
  const [recovery, setRecovery] = useState(false);
  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setSession(data.session));
    const { data } = supabase.auth.onAuthStateChange((e, s) => {
      setSession(s);
      if (e === 'PASSWORD_RECOVERY') setRecovery(true);
      if (e === 'SIGNED_OUT') { setRecovery(false); clearAsyncCache(); }
    });
    return () => data.subscription.unsubscribe();
  }, []);
  if (session === undefined) return <div className="center"><div className="card" style={{ width: 320 }}><Skeleton lines={4} /></div></div>;
  if (!session) return <Login onRecovery={() => setRecovery(true)} />;
  if (recovery) return <NewPassword onDone={() => setRecovery(false)} />;
  return <Shell userId={session.user.id} />;
}

function LoginPage({ children }: { children: React.ReactNode }) {
  return (
    <div className="login-page">
      <div className="login-brand">
        <div className="logo">A</div>
        <h1>Allianceo</h1>
        <p>L’espace de pilotage du bureau : adhérents, cotisations, événements et actions, au même endroit.</p>
        <ul>
          <li><Icon name="check" size={16} /> Les cotisations et les relances en un clic</li>
          <li><Icon name="check" size={16} /> Les actions du bureau et qui fait quoi</li>
          <li><Icon name="check" size={16} /> Les mêmes données que l’application</li>
        </ul>
      </div>
      <div className="login-form">{children}</div>
    </div>
  );
}

// Mot de passe oublié : un code à 8 chiffres par e-mail (même mécanisme que l'application,
// sans lien de redirection à configurer), puis choix d'un nouveau mot de passe.
function Login({ onRecovery }: { onRecovery: () => void }) {
  const [step, setStep] = useState<'login' | 'forgot' | 'code'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [code, setCode] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function run(fn: () => Promise<{ error: { message: string } | null }>, onOk: () => void, msg: string) {
    setBusy(true);
    setError('');
    const { error } = await fn();
    setBusy(false);
    if (error) return setError(msg);
    onOk();
  }
  const login = (e: React.FormEvent) => { e.preventDefault(); run(() => supabase.auth.signInWithPassword({ email: email.trim(), password }), () => undefined, 'Adresse e-mail ou mot de passe incorrect.'); };
  const askCode = (e: React.FormEvent) => { e.preventDefault(); run(() => supabase.auth.resetPasswordForEmail(email.trim()), () => setStep('code'), 'Impossible d’envoyer le code. Réessayez dans une minute.'); };
  const checkCode = (e: React.FormEvent) => {
    e.preventDefault();
    run(() => supabase.auth.verifyOtp({ email: email.trim(), token: code.replace(/\s/g, ''), type: 'recovery' }), onRecovery, 'Code incorrect ou expiré.');
  };

  if (step === 'forgot') return (
    <LoginPage>
      <form onSubmit={askCode}>
        <h2>Mot de passe oublié</h2>
        <p className="muted">Nous vous envoyons un code par e-mail pour choisir un nouveau mot de passe.</p>
        <label>Adresse e-mail<input type="email" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} required autoFocus /></label>
        {error && <p className="error">{error}</p>}
        <button className="primary big" disabled={busy}>{busy ? 'Envoi…' : 'Recevoir un code'}</button>
        <button type="button" className="link" onClick={() => { setStep('login'); setError(''); }}>← Retour à la connexion</button>
      </form>
    </LoginPage>
  );
  if (step === 'code') return (
    <LoginPage>
      <form onSubmit={checkCode}>
        <h2>Saisissez le code</h2>
        <p className="muted">Si un compte existe pour {email.trim()}, un e-mail avec un code vient de partir. Pensez aux courriers indésirables.</p>
        <label>Code reçu par e-mail<input type="text" inputMode="numeric" autoComplete="one-time-code" value={code} onChange={(e) => setCode(e.target.value)} required autoFocus /></label>
        {error && <p className="error">{error}</p>}
        <button className="primary big" disabled={busy}>{busy ? 'Vérification…' : 'Continuer'}</button>
        <button type="button" className="link" onClick={() => { setStep('forgot'); setError(''); }}>Renvoyer un code</button>
      </form>
    </LoginPage>
  );
  return (
    <LoginPage>
      <form onSubmit={login}>
        <h2>Connexion</h2>
        <p className="muted">Réservé aux membres du bureau.</p>
        <label>Adresse e-mail<input type="email" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} required /></label>
        <label>Mot de passe<input type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} required /></label>
        {error && <p className="error">{error}</p>}
        <button className="primary big" disabled={busy}>{busy ? 'Connexion…' : 'Se connecter'}</button>
        <button type="button" className="link" onClick={() => { setStep('forgot'); setError(''); }}>Mot de passe oublié ?</button>
      </form>
    </LoginPage>
  );
}

function NewPassword({ onDone }: { onDone: () => void }) {
  const [p1, setP1] = useState('');
  const [p2, setP2] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (p1.length < 8) return setError('8 caractères minimum.');
    if (p1 !== p2) return setError('Les deux mots de passe ne correspondent pas.');
    setBusy(true);
    setError('');
    const { error } = await supabase.auth.updateUser({ password: p1 });
    setBusy(false);
    if (error) return setError(error.message);
    onDone();
  }
  return (
    <LoginPage>
      <form onSubmit={submit}>
        <h2>Nouveau mot de passe</h2>
        <p className="muted">Choisissez un mot de passe d’au moins 8 caractères.</p>
        <label>Nouveau mot de passe<input type="password" autoComplete="new-password" value={p1} onChange={(e) => setP1(e.target.value)} required autoFocus /></label>
        <label>Confirmez-le<input type="password" autoComplete="new-password" value={p2} onChange={(e) => setP2(e.target.value)} required /></label>
        {error && <p className="error">{error}</p>}
        <button className="primary big" disabled={busy}>{busy ? 'Enregistrement…' : 'Enregistrer et continuer'}</button>
        <button type="button" className="link" onClick={() => supabase.auth.signOut()}>Annuler</button>
      </form>
    </LoginPage>
  );
}

// La discussion du bureau reste ouverte à droite, sur toutes les pages (repliable).
// Par défaut ouverte sur un grand écran ; le choix de chacun est retenu.
const CHAT_KEY = 'discussion-ouverte';
function initialChat() {
  try { const v = localStorage.getItem(CHAT_KEY); if (v) return v === '1'; } catch { /* sans stockage */ }
  return window.innerWidth >= 1280;
}

function Shell({ userId }: { userId: string }) {
  const hash = useHash();
  // Sur téléphone, le menu glisse par-dessus la page ; changer de page le referme.
  const [menuOuvert, setMenuOuvert] = useState(false);
  useEffect(() => setMenuOuvert(false), [hash]);
  // Une nouvelle page s'ouvre en haut, pas à la hauteur où l'on était sur la précédente.
  useEffect(() => { scrollTo(0, 0); }, [hash]);
  const [chatOpen, setChatOpenState] = useState(initialChat);
  const setChatOpen = (open: boolean) => { setChatOpenState(open); try { localStorage.setItem(CHAT_KEY, open ? '1' : '0'); } catch { /* sans stockage */ } };
  const me = useAsync(async () => {
    const { data, error } = await supabase.from('profiles').select('id, prenom, nom, email, role, tenant_id').eq('id', userId).single();
    if (error) throw error;
    const [{ data: t }, { data: b }, plateforme] = await Promise.all([
      supabase.from('tenants').select('name').eq('id', data.tenant_id).maybeSingle(),
      supabase.rpc('get_my_branding'),
      estProprietaireDeLaPlateforme(),
    ]);
    const branding = (b ?? {}) as Record<string, string | undefined>;
    return {
      profile: data as Profile,
      plateforme,
      association: branding.tenant_name?.trim() || (t?.name as string | undefined) || 'Mon association',
      logo: branding.tenant_logo_url?.trim() || null,
      colors: { primary: branding.tenant_primary_color, banner: branding.tenant_secondary_color },
    };
  }, [userId]);
  // Les couleurs de l'association, comme dans l'app ; à nouveau après un changement dans les Réglages.
  const colors = me.data?.colors;
  useEffect(() => { if (colors) applyBranding(colors.primary, colors.banner); }, [colors]);
  // Au premier affichage, tout l'espace se charge une fois derrière un court écran de préparation.
  const preparation = useEspacePrepare(!!me.data && me.data.profile.role !== 'adherent');
  const reloadMe = me.reload;
  useEffect(() => {
    addEventListener('branding-change', reloadMe);
    return () => removeEventListener('branding-change', reloadMe);
  }, [reloadMe]);

  if (me.loading && !me.data) return <div className="center"><div className="card" style={{ width: 320 }}><Skeleton lines={4} /></div></div>;
  if (!me.data) return <Denied text="Impossible de charger votre profil." />;
  const { profile, association, logo, plateforme } = me.data;
  if (profile.role === 'adherent') return <Denied text="Cet espace est réservé au bureau. Utilisez l’application sur votre téléphone." />;
  if (!preparation.pret) return <EcranDePreparation association={association} logo={logo} avancement={preparation.avancement} />;

  const pages = PAGES.filter((p) => (!p.admin || profile.role === 'admin') && (!p.plateforme || plateforme));
  const page = pages.find((p) => p.path === hash) ?? pages[0];
  const Page = page.el;
  return (
    <div className={'shell' + (chatOpen ? ' with-chat' : '') + (menuOuvert ? ' menu-ouvert' : '')}>
      <Toasts />
      <SentOverlay />
      <BarreMobile
        association={association}
        logo={logo}
        titre={page.label}
        onMenu={() => setMenuOuvert(true)}
        discussion={<button className="icon-btn" onClick={() => setChatOpen(true)} aria-label="Discussion du bureau"><Icon name="chat" size={20} /><UnreadDot tenant={profile.tenant_id} /></button>}
      />
      <NavigationDuBureau pages={pages.filter((p) => !p.cache)} pageActive={page.cache ? 'pilotage' : page.path} association={association} logo={logo} profile={profile} estPlateforme={plateforme} estOuvert={menuOuvert} onFermer={() => setMenuOuvert(false)} />
      <main>
        {!page.enTetePropre && <header className="page-head">
          <div>
            <h1>{page.label}</h1>
            <p className="muted">{page.sub}</p>
          </div>
          {!chatOpen && (
            <button className="chat-toggle" onClick={() => setChatOpen(true)} title="Afficher la discussion du bureau">
              <Icon name="chat" size={16} /> Discussion<UnreadDot tenant={profile.tenant_id} />
            </button>
          )}
        </header>}
        <div className="page" key={page.path}>
          <FiletDErreur cle={page.path}>
            <Page profile={profile} association={association} />
          </FiletDErreur>
        </div>
      </main>
      {chatOpen && <ChatPanel profile={profile} onClose={() => setChatOpen(false)} />}
    </div>
  );
}

/** Messages non lus, tous fils confondus (général et actions). */
function UnreadDot({ tenant }: { tenant: string }) {
  const unread = useUnread(tenant);
  const n = [...unread.values()].reduce((s, x) => s + x, 0);
  return n > 0 ? <span className="unread">{n > 99 ? '99+' : n}</span> : null;
}

function Denied({ text }: { text: string }) {
  return (
    <div className="center">
      <div className="card login">
        <h2>Accès refusé</h2>
        <p className="muted">{text}</p>
        <button onClick={() => supabase.auth.signOut()}>Se déconnecter</button>
      </div>
    </div>
  );
}

export type PageProps = { profile: Profile; association: string };
