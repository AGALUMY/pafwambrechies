-- ── Une action sur plusieurs jours ───────────────────────────────────────────────────────────────
-- Avant : une action avait une date et un seul jeu d'horaires (supabase/creneaux.sql).
-- Maintenant : une action a une liste de jours, qui se suivent ou non, chacun avec ses horaires et
-- la durée de ses créneaux. Les pôles restent communs à toute l'action ; un pôle peut être absent
-- un jour (« Pas ce jour-là »). Chaque inscription garde son jour.
--
-- Compatibilité : les actions existantes deviennent des actions d'un seul jour, les inscriptions
-- prennent le jour de leur action. Les anciennes versions de l'app (qui ne connaissent pas les
-- jours) continuent de marcher : elles lisent et réservent le premier jour.
-- À jouer après creneaux.sql et presences_benevoles.sql. Script rejouable sans risque.

-- 1. Les jours d'une action ─────────────────────────────────────────────────────────────────────
create table if not exists public.jours_action (
  id            bigint generated always as identity primary key,
  tenant_id     uuid not null default public.current_tenant_id() references public.tenants(id) on delete cascade,
  action_id     bigint not null references public.actions(id) on delete cascade,
  jour          date not null,
  debut         time not null,
  fin           time not null,
  duree_minutes integer not null check (duree_minutes between 15 and 720),
  constraint jours_action_horaires check (debut < fin),
  constraint jours_action_un_par_date unique (action_id, jour)
);
alter table public.jours_action enable row level security;
drop policy if exists "Jours d'action : le bureau gère" on public.jours_action;
create policy "Jours d'action : le bureau gère" on public.jours_action for all to authenticated
  using (tenant_id = public.current_tenant_id() and public.is_bureau_or_admin())
  with check (tenant_id = public.current_tenant_id() and public.is_bureau_or_admin());

-- La dernière date de l'action : le Pilotage affiche « du 12 au 14 déc. », et une action n'est
-- passée qu'après son dernier jour.
alter table public.actions add column if not exists date_fin date;

-- Les plannings existants deviennent des plannings d'un jour.
insert into public.jours_action (tenant_id, action_id, jour, debut, fin, duree_minutes)
select a.tenant_id, a.id, a.date_action, a.creneau_debut, a.creneau_fin, a.creneau_duree_minutes
  from public.actions a
 where a.creneau_debut is not null
on conflict (action_id, jour) do nothing;

-- 2. L'action suit ses jours ─────────────────────────────────────────────────────────────────────
-- date_action devient le premier jour, date_fin le dernier ; les anciennes colonnes d'horaires
-- recopient celles du premier jour, pour les anciennes versions de l'app et les rappels.
create or replace function public.actions_suivre_les_jours(p_action bigint)
returns void language plpgsql security definer set search_path = public as $$
declare
  premier public.jours_action;
  dernier date;
begin
  select * into premier from public.jours_action where action_id = p_action order by jour limit 1;
  select max(jour) into dernier from public.jours_action where action_id = p_action;
  if premier.id is null then
    update public.actions set creneau_debut = null, creneau_fin = null, creneau_duree_minutes = null, date_fin = null
     where id = p_action;
  else
    update public.actions
       set date_action = premier.jour, date_fin = nullif(dernier, premier.jour),
           creneau_debut = premier.debut, creneau_fin = premier.fin, creneau_duree_minutes = premier.duree_minutes
     where id = p_action;
  end if;
end $$;
revoke all on function public.actions_suivre_les_jours(bigint) from public, anon, authenticated;

create or replace function public.jours_action_apres_changement()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  -- Pendant un décalage (section suivante), l'action se met à jour elle-même.
  if current_setting('allianceo.decalage', true) = 'oui' then
    return null;
  end if;
  perform public.actions_suivre_les_jours(coalesce(new.action_id, old.action_id));
  return null;
end $$;
revoke all on function public.jours_action_apres_changement() from public, anon, authenticated;

drop trigger if exists jours_action_apres_changement on public.jours_action;
create trigger jours_action_apres_changement
  after insert or update or delete on public.jours_action
  for each row execute function public.jours_action_apres_changement();

update public.actions a set date_fin = null where date_fin is not null
   and not exists (select 1 from public.jours_action j where j.action_id = a.id);
select public.actions_suivre_les_jours(a.id) from public.actions a
 where exists (select 1 from public.jours_action j where j.action_id = a.id);

-- Quand on change la date de l'action depuis le Pilotage, tout le planning glisse d'autant :
-- jours, inscriptions, « Pas ce jour-là » et nombres propres à un jour. pg_trigger_depth() = 1 :
-- seulement quand la date est changée à la main, pas quand elle suit ses jours (section ci-dessus).
create or replace function public.actions_decaler_le_planning()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  ecart integer := new.date_action - old.date_action;
begin
  if pg_trigger_depth() > 1 or ecart = 0
     or not exists (select 1 from public.jours_action where action_id = new.id) then
    return new;
  end if;
  -- Le drapeau fait taire, le temps du décalage, le suivi des jours (l'action est déjà en train
  -- d'être modifiée) et la garde des places (une ligne déplacée croiserait les autres en route).
  perform set_config('allianceo.decalage', 'oui', true);
  -- Deux temps pour ne jamais heurter l'unicité (action, jour) en cours de route.
  update public.jours_action set jour = jour + 100000 where action_id = new.id;
  update public.jours_action set jour = jour - 100000 + ecart where action_id = new.id;
  update public.inscriptions_creneaux i set jour = i.jour + ecart
    from public.poles p where p.id = i.pole_id and p.action_id = new.id;
  update public.poles p
     set jours_exclus = array(select d + ecart from unnest(p.jours_exclus) d),
         besoins_par_creneau = (
           select coalesce(jsonb_object_agg(
                    case when cle ~ '^\d{4}-\d{2}-\d{2} ' then to_char(left(cle, 10)::date + ecart, 'YYYY-MM-DD') || substr(cle, 11) else cle end,
                    valeur), '{}'::jsonb)
             from jsonb_each(p.besoins_par_creneau) as e(cle, valeur))
   where p.action_id = new.id;
  perform set_config('allianceo.decalage', '', true);
  if old.date_fin is not null then
    new.date_fin := old.date_fin + ecart;
  end if;
  return new;
end $$;
revoke all on function public.actions_decaler_le_planning() from public, anon, authenticated;

drop trigger if exists actions_decaler_le_planning on public.actions;
create trigger actions_decaler_le_planning
  before update of date_action on public.actions
  for each row execute function public.actions_decaler_le_planning();

-- 3. Les pôles : absents certains jours ───────────────────────────────────────────────────────
alter table public.poles add column if not exists jours_exclus date[] not null default '{}';

-- Combien il faut de personnes : rien un jour où le pôle est absent ; sinon l'exception de ce
-- jour (« 2026-12-13 10:00 »), puis celle de l'heure pour tous les jours (« 10:00 »), puis le
-- nombre du pôle.
create or replace function public.besoin_du_creneau(p_pole public.poles, p_jour date, p_debut time)
returns integer language sql immutable set search_path = public as $$
  select case when p_jour = any(p_pole.jours_exclus) then 0 else coalesce(
    (p_pole.besoins_par_creneau ->> (to_char(p_jour, 'YYYY-MM-DD') || ' ' || to_char(p_debut, 'HH24:MI')))::integer,
    (p_pole.besoins_par_creneau ->> to_char(p_debut, 'HH24:MI'))::integer,
    p_pole.personnes) end;
$$;

-- 4. Les inscriptions : chacune a son jour ──────────────────────────────────────────────────────
alter table public.inscriptions_creneaux add column if not exists jour date;
update public.inscriptions_creneaux i set jour = a.date_action
  from public.poles p join public.actions a on a.id = p.action_id
 where p.id = i.pole_id and i.jour is null;

-- Sans jour précisé (anciennes versions de l'app et de l'espace bureau) : le premier jour.
create or replace function public.inscriptions_creneaux_jour_par_defaut()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.jour is null then
    select coalesce(min(j.jour), min(a.date_action)) into new.jour
      from public.poles p
      join public.actions a on a.id = p.action_id
      left join public.jours_action j on j.action_id = a.id
     where p.id = new.pole_id;
  end if;
  return new;
end $$;
revoke all on function public.inscriptions_creneaux_jour_par_defaut() from public, anon, authenticated;

-- Le nom commence par « a » : Postgres lance les déclencheurs par ordre alphabétique, celui-ci
-- doit passer avant la garde des places, qui a besoin du jour.
drop trigger if exists a_inscriptions_creneaux_jour on public.inscriptions_creneaux;
create trigger a_inscriptions_creneaux_jour
  before insert on public.inscriptions_creneaux
  for each row execute function public.inscriptions_creneaux_jour_par_defaut();

alter table public.inscriptions_creneaux alter column jour set not null;

drop index if exists public.inscriptions_creneaux_unique;
create unique index if not exists inscriptions_creneaux_unique_par_jour
  on public.inscriptions_creneaux (pole_id, jour, debut, membre) where annulee_le is null and membre is not null;
create index if not exists inscriptions_creneaux_jour_idx on public.inscriptions_creneaux (pole_id, jour, debut);

-- 5. La garde : un jour et une heure qui existent, et jamais plus de monde que de places ────────
create or replace function public.inscriptions_creneaux_verifier()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  le_pole public.poles;
  le_jour public.jours_action;
  deja integer;
  depuis_le_debut integer; -- en minutes
begin
  -- Un décalage de tout le planning (section 2) déplace des places déjà vérifiées.
  if current_setting('allianceo.decalage', true) = 'oui' then
    return new;
  end if;
  -- Le verrou sur le pôle fait passer les inscriptions une par une.
  select * into le_pole from public.poles where id = new.pole_id for update;
  select * into le_jour from public.jours_action where action_id = le_pole.action_id and jour = new.jour;
  -- En minutes plutôt qu'en heures : une heure + 2 h repasserait par minuit sans prévenir.
  depuis_le_debut := (extract(epoch from new.debut - le_jour.debut) / 60)::integer;
  if le_jour.id is null
     or depuis_le_debut < 0
     or depuis_le_debut + le_jour.duree_minutes > (extract(epoch from le_jour.fin - le_jour.debut) / 60)::integer
     or depuis_le_debut % le_jour.duree_minutes <> 0 then
    raise exception 'Ce créneau n''existe pas.' using errcode = 'P0001';
  end if;
  select count(*) into deja from public.inscriptions_creneaux
   where pole_id = new.pole_id and jour = new.jour and debut = new.debut and annulee_le is null and id is distinct from new.id;
  if deja >= public.besoin_du_creneau(le_pole, new.jour, new.debut) then
    raise exception 'Ce créneau est complet.' using errcode = 'P0001';
  end if;
  new.tenant_id := le_pole.tenant_id;
  return new;
end $$;
revoke all on function public.inscriptions_creneaux_verifier() from public, anon, authenticated;

drop trigger if exists inscriptions_creneaux_verifier on public.inscriptions_creneaux;
create trigger inscriptions_creneaux_verifier
  before insert or update of pole_id, jour, debut, annulee_le on public.inscriptions_creneaux
  for each row when (new.annulee_le is null)
  execute function public.inscriptions_creneaux_verifier();

-- 6. Ce que voit un adhérent ──────────────────────────────────────────────────────────────────
-- Les champs d'avant (date, debut, fin, pris…) décrivent le premier jour, pour les anciennes
-- versions de l'app ; « jours », « jours_exclus » et « pris_par_jour » servent aux nouvelles.
create or replace function public.plannings_ouverts()
returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', a.id, 'emoji', a.emoji, 'titre', a.titre, 'date', a.date_action, 'date_fin', a.date_fin,
    'debut', to_char(a.creneau_debut, 'HH24:MI'), 'fin', to_char(a.creneau_fin, 'HH24:MI'),
    'duree_minutes', a.creneau_duree_minutes,
    'jours', (select coalesce(jsonb_agg(jsonb_build_object('jour', j.jour, 'debut', to_char(j.debut, 'HH24:MI'),
                 'fin', to_char(j.fin, 'HH24:MI'), 'duree_minutes', j.duree_minutes) order by j.jour), '[]'::jsonb)
                from public.jours_action j where j.action_id = a.id),
    'poles', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'id', p.id, 'nom', p.nom, 'personnes', p.personnes, 'besoins_par_creneau', p.besoins_par_creneau,
        'jours_exclus', to_jsonb(p.jours_exclus),
        'pris', (select coalesce(jsonb_object_agg(t.heure, t.nombre), '{}'::jsonb) from (
                   select to_char(i.debut, 'HH24:MI') heure, count(*) nombre from public.inscriptions_creneaux i
                    where i.pole_id = p.id and i.jour = a.date_action and i.annulee_le is null group by i.debut) t),
        'pris_par_jour', (select coalesce(jsonb_object_agg(t.cle, t.nombre), '{}'::jsonb) from (
                   select to_char(i.jour, 'YYYY-MM-DD') || ' ' || to_char(i.debut, 'HH24:MI') cle, count(*) nombre
                     from public.inscriptions_creneaux i
                    where i.pole_id = p.id and i.annulee_le is null group by i.jour, i.debut) t),
        'mes_inscriptions', (select coalesce(jsonb_agg(jsonb_build_object('id', i.id, 'jour', i.jour, 'debut', to_char(i.debut, 'HH24:MI'),
                                   'remplacant_recherche', i.remplacant_recherche_le is not null) order by i.jour, i.debut), '[]'::jsonb)
                   from public.inscriptions_creneaux i
                  where i.pole_id = p.id and i.membre = auth.uid() and i.annulee_le is null),
        -- Les places dont la personne cherche un remplaçant, sans son nom.
        'a_reprendre', (select coalesce(jsonb_agg(jsonb_build_object('id', i.id, 'jour', i.jour, 'debut', to_char(i.debut, 'HH24:MI')) order by i.jour, i.debut), '[]'::jsonb)
                   from public.inscriptions_creneaux i
                  where i.pole_id = p.id and i.annulee_le is null and i.remplacant_recherche_le is not null
                    and i.membre is distinct from auth.uid())
      ) order by p.ordre, p.id), '[]'::jsonb)
      from public.poles p where p.action_id = a.id)
  ) order by a.date_action, a.id), '[]'::jsonb)
  from public.actions a
  where a.tenant_id = public.current_tenant_id()
    and a.ouvert_aux_membres
    and exists (select 1 from public.jours_action j where j.action_id = a.id)
    and coalesce(a.date_fin, a.date_action) >= (now() at time zone 'Europe/Paris')::date;
$$;

-- 7. Prendre un créneau d'un jour ───────────────────────────────────────────────────────────────
create or replace function public.prendre_creneau_du_jour(p_pole bigint, p_jour date, p_debut time)
returns bigint language plpgsql security definer set search_path = public as $$
declare
  nouvelle bigint;
begin
  if not exists (
    select 1 from public.poles p join public.actions a on a.id = p.action_id
     where p.id = p_pole and a.tenant_id = public.current_tenant_id() and a.ouvert_aux_membres
  ) or p_jour < (now() at time zone 'Europe/Paris')::date then
    raise exception 'Ce planning n''est pas ouvert.' using errcode = 'P0001';
  end if;
  -- On ne peut pas être à deux pôles à la même heure, le même jour, sur la même action.
  if exists (
    select 1 from public.inscriptions_creneaux i join public.poles p on p.id = i.pole_id
     where i.membre = auth.uid() and i.jour = p_jour and i.debut = p_debut and i.annulee_le is null
       and p.action_id = (select action_id from public.poles where id = p_pole)
  ) then
    raise exception 'Vous êtes déjà inscrit à cette heure-là.' using errcode = 'P0001';
  end if;
  insert into public.inscriptions_creneaux (pole_id, jour, debut, membre) values (p_pole, p_jour, p_debut, auth.uid())
  returning id into nouvelle;
  return nouvelle;
end $$;

-- L'ancienne version, sans jour : le premier jour de l'action.
create or replace function public.prendre_creneau(p_pole bigint, p_debut time)
returns bigint language sql security definer set search_path = public as $$
  select public.prendre_creneau_du_jour(p_pole, (
    select a.date_action from public.poles p join public.actions a on a.id = p.action_id where p.id = p_pole), p_debut);
$$;

revoke all on function public.prendre_creneau_du_jour(bigint, date, time) from public, anon;
grant execute on function public.prendre_creneau_du_jour(bigint, date, time) to authenticated;
revoke all on function public.prendre_creneau(bigint, time) from public, anon;
grant execute on function public.prendre_creneau(bigint, time) to authenticated;

-- 8. Ce que voit le bureau : les inscrits d'une action, avec leur jour ───────────────────────────
drop function if exists public.inscrits_de_l_action(bigint);
create or replace function public.inscrits_de_l_action(p_action bigint)
returns table (id bigint, pole_id bigint, debut text, membre uuid, nom text, a_compte boolean, a_reprendre boolean, presence text, jour date)
language sql stable security definer set search_path = public as $$
  select i.id, i.pole_id, to_char(i.debut, 'HH24:MI'), i.membre,
         coalesce(i.nom_libre, nullif(trim(concat_ws(' ', pr.prenom, pr.nom)), ''), 'Adhérent'),
         i.membre is not null, i.remplacant_recherche_le is not null, i.presence, i.jour
    from public.inscriptions_creneaux i
    join public.poles p on p.id = i.pole_id
    left join public.profiles pr on pr.id = i.membre
   where p.action_id = p_action and i.annulee_le is null
     and p.tenant_id = public.current_tenant_id() and public.is_bureau_or_admin()
   order by i.jour, i.debut, i.created_at;
$$;
revoke all on function public.inscrits_de_l_action(bigint) from public, anon;
grant execute on function public.inscrits_de_l_action(bigint) to authenticated;

-- 9. Remplacement : le jour de la place compte, pas la date de l'action ─────────────────────────
create or replace function public.chercher_remplacant(p_inscription bigint)
returns void language plpgsql security definer set search_path = public as $$
begin
  update public.inscriptions_creneaux set remplacant_recherche_le = now()
   where id = p_inscription and membre = auth.uid() and annulee_le is null
     and remplacant_recherche_le is null and jour >= (now() at time zone 'Europe/Paris')::date;
  if not found then
    raise exception 'Cette inscription n''existe plus.' using errcode = 'P0001';
  end if;
end $$;

create or replace function public.reprendre_creneau(p_inscription bigint)
returns bigint language plpgsql security definer set search_path = public as $$
declare
  ancienne public.inscriptions_creneaux;
  l_action bigint;
  nouvelle bigint;
begin
  -- Le verrou sur la ligne : deux personnes qui touchent « Je la prends » en même temps ne
  -- peuvent pas toutes les deux reprendre la place.
  select i.* into ancienne from public.inscriptions_creneaux i
    join public.poles p on p.id = i.pole_id join public.actions a on a.id = p.action_id
   where i.id = p_inscription and i.annulee_le is null and i.remplacant_recherche_le is not null
     and a.tenant_id = public.current_tenant_id() and a.ouvert_aux_membres
     and i.jour >= (now() at time zone 'Europe/Paris')::date
     for update of i;
  if ancienne.id is null then
    raise exception 'Cette place a déjà été reprise.' using errcode = 'P0001';
  end if;
  if ancienne.membre = auth.uid() then
    raise exception 'C''est votre propre place.' using errcode = 'P0001';
  end if;
  select action_id into l_action from public.poles where id = ancienne.pole_id;
  if exists (
    select 1 from public.inscriptions_creneaux i join public.poles p on p.id = i.pole_id
     where i.membre = auth.uid() and i.jour = ancienne.jour and i.debut = ancienne.debut
       and i.annulee_le is null and p.action_id = l_action
  ) then
    raise exception 'Vous êtes déjà inscrit à cette heure-là.' using errcode = 'P0001';
  end if;
  -- D'abord libérer, puis inscrire : la garde des places compte les inscriptions en cours.
  update public.inscriptions_creneaux
     set annulee_le = now(), annulation_notifiee = true, reprise_par = auth.uid(), reprise_notifiee = false
   where id = ancienne.id;
  insert into public.inscriptions_creneaux (pole_id, jour, debut, membre) values (ancienne.pole_id, ancienne.jour, ancienne.debut, auth.uid())
  returning id into nouvelle;
  return nouvelle;
end $$;

-- 10. Échanges : le créneau visé a aussi un jour ────────────────────────────────────────────────
alter table public.echanges_creneaux add column if not exists jour_vise date;
update public.echanges_creneaux e set jour_vise = a.date_action
  from public.poles p join public.actions a on a.id = p.action_id
 where p.id = e.pole_vise and e.jour_vise is null;
alter table public.echanges_creneaux alter column jour_vise set not null;

create or replace function public.proposer_echange_du_jour(p_inscription bigint, p_pole bigint, p_jour date, p_debut time)
returns bigint language plpgsql security definer set search_path = public as $$
declare
  mienne public.inscriptions_creneaux;
  l_action public.actions;
  nouvel bigint;
begin
  select i.* into mienne from public.inscriptions_creneaux i
   where i.id = p_inscription and i.membre = auth.uid() and i.annulee_le is null for update;
  if mienne.id is null then
    raise exception 'Cette inscription n''existe plus.' using errcode = 'P0001';
  end if;
  select a.* into l_action from public.actions a join public.poles p on p.action_id = a.id where p.id = mienne.pole_id;
  if not exists (select 1 from public.poles where id = p_pole and action_id = l_action.id) then
    raise exception 'Choisissez un créneau de la même action.' using errcode = 'P0001';
  end if;
  if not l_action.ouvert_aux_membres or least(mienne.jour, p_jour) < (now() at time zone 'Europe/Paris')::date then
    raise exception 'Ce planning n''est plus ouvert.' using errcode = 'P0001';
  end if;
  if p_pole = mienne.pole_id and p_jour = mienne.jour and p_debut = mienne.debut then
    raise exception 'C''est déjà votre créneau.' using errcode = 'P0001';
  end if;
  -- Une proposition en cours à la fois par place : la nouvelle remplace l'ancienne.
  update public.echanges_creneaux set statut = 'annule' where inscription_offerte = mienne.id and statut = 'en_attente';
  insert into public.echanges_creneaux (tenant_id, inscription_offerte, propose_par, pole_vise, jour_vise, debut_vise)
  values (l_action.tenant_id, mienne.id, auth.uid(), p_pole, p_jour, p_debut)
  returning id into nouvel;
  return nouvel;
end $$;

-- L'ancienne version, sans jour : le créneau visé est le même jour que la place offerte.
create or replace function public.proposer_echange(p_inscription bigint, p_pole bigint, p_debut time)
returns bigint language sql security definer set search_path = public as $$
  select public.proposer_echange_du_jour(p_inscription, p_pole,
    (select jour from public.inscriptions_creneaux where id = p_inscription), p_debut);
$$;

create or replace function public.mes_echanges()
returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', e.id, 'action', p_off.action_id, 'sens', case when e.propose_par = auth.uid() then 'propose' else 'recu' end,
    'inscription_offerte', e.inscription_offerte,
    'offert', jsonb_build_object('pole', p_off.nom, 'jour', i_off.jour, 'debut', to_char(i_off.debut, 'HH24:MI')),
    'vise', jsonb_build_object('pole', p_vis.nom, 'jour', e.jour_vise, 'debut', to_char(e.debut_vise, 'HH24:MI')),
    'mon_inscription', case when e.propose_par = auth.uid() then e.inscription_offerte else (
      select i.id from public.inscriptions_creneaux i
       where i.pole_id = e.pole_vise and i.jour = e.jour_vise and i.debut = e.debut_vise
         and i.membre = auth.uid() and i.annulee_le is null limit 1) end
  ) order by e.created_at), '[]'::jsonb)
  from public.echanges_creneaux e
  join public.inscriptions_creneaux i_off on i_off.id = e.inscription_offerte
  join public.poles p_off on p_off.id = i_off.pole_id
  join public.poles p_vis on p_vis.id = e.pole_vise
  where e.statut = 'en_attente' and e.tenant_id = public.current_tenant_id()
    and i_off.annulee_le is null and least(i_off.jour, e.jour_vise) >= (now() at time zone 'Europe/Paris')::date
    and (e.propose_par = auth.uid() or exists (
      select 1 from public.inscriptions_creneaux i
       where i.pole_id = e.pole_vise and i.jour = e.jour_vise and i.debut = e.debut_vise
         and i.membre = auth.uid() and i.annulee_le is null));
$$;

create or replace function public.accepter_echange(p_echange bigint)
returns void language plpgsql security definer set search_path = public as $$
declare
  e public.echanges_creneaux;
  offerte public.inscriptions_creneaux;
  mienne public.inscriptions_creneaux;
  l_action bigint;
begin
  select * into e from public.echanges_creneaux where id = p_echange and statut = 'en_attente' for update;
  if e.id is null then
    raise exception 'Cet échange n''est plus proposé.' using errcode = 'P0001';
  end if;
  select * into offerte from public.inscriptions_creneaux where id = e.inscription_offerte and annulee_le is null for update;
  select * into mienne from public.inscriptions_creneaux
   where pole_id = e.pole_vise and jour = e.jour_vise and debut = e.debut_vise
     and membre = auth.uid() and annulee_le is null for update;
  if offerte.id is null or mienne.id is null then
    raise exception 'Cet échange n''est plus possible.' using errcode = 'P0001';
  end if;
  select action_id into l_action from public.poles where id = e.pole_vise;
  -- Personne ne doit se retrouver à deux endroits à la même heure le même jour.
  if exists (select 1 from public.inscriptions_creneaux i join public.poles p on p.id = i.pole_id
              where p.action_id = l_action and i.annulee_le is null and i.id <> mienne.id
                and i.membre = auth.uid() and i.jour = offerte.jour and i.debut = offerte.debut)
     or exists (select 1 from public.inscriptions_creneaux i join public.poles p on p.id = i.pole_id
              where p.action_id = l_action and i.annulee_le is null and i.id <> offerte.id
                and i.membre = offerte.membre and i.jour = mienne.jour and i.debut = mienne.debut) then
    raise exception 'L''un de vous deux est déjà pris à cette heure-là.' using errcode = 'P0001';
  end if;
  -- On échange les personnes, pas les créneaux : chaque créneau garde le même nombre d'inscrits.
  update public.inscriptions_creneaux set membre = offerte.membre, remplacant_recherche_le = null where id = mienne.id;
  update public.inscriptions_creneaux set membre = auth.uid(), remplacant_recherche_le = null where id = offerte.id;
  update public.echanges_creneaux set statut = 'accepte', accepte_par = auth.uid(), auteur_prevenu = false where id = e.id;
  update public.echanges_creneaux set statut = 'annule'
   where statut = 'en_attente' and id <> e.id and inscription_offerte in (offerte.id, mienne.id);
end $$;

revoke all on function public.proposer_echange_du_jour(bigint, bigint, date, time) from public, anon;
grant execute on function public.proposer_echange_du_jour(bigint, bigint, date, time) to authenticated;
revoke all on function public.proposer_echange(bigint, bigint, time) from public, anon;
grant execute on function public.proposer_echange(bigint, bigint, time) to authenticated;

-- 11. Bilan des bénévoles : la date d'un créneau est son jour ──────────────────────────────────
create or replace function public.bilan_des_benevoles(p_debut date, p_fin date)
returns table (cle text, nom text, a_compte boolean, creneaux integer, actions integer, absences integer, derniere date)
language sql stable security definer set search_path = public as $$
  with lignes as (
    select coalesce(i.membre::text, 'libre:' || lower(trim(i.nom_libre))) as cle,
           coalesce(nullif(trim(concat_ws(' ', pr.prenom, pr.nom)), ''), i.nom_libre, 'Adhérent') as nom,
           i.membre is not null as a_compte, i.presence, a.id as action_id, i.jour
      from public.inscriptions_creneaux i
      join public.poles p on p.id = i.pole_id
      join public.actions a on a.id = p.action_id
      left join public.profiles pr on pr.id = i.membre
     where i.annulee_le is null
       and a.tenant_id = public.current_tenant_id() and public.is_bureau_or_admin()
       and i.jour between p_debut and least(p_fin, current_date)
  )
  select cle, min(nom), bool_or(a_compte),
         (count(*) filter (where presence is distinct from 'absent'))::integer,
         (count(distinct action_id) filter (where presence is distinct from 'absent'))::integer,
         (count(*) filter (where presence = 'absent'))::integer,
         max(jour) filter (where presence is distinct from 'absent')
    from lignes
   group by cle
   order by 4 desc, 2;
$$;

-- La colonne garde son nom (date_action) pour l'espace bureau ; elle donne le jour du créneau.
create or replace function public.creneaux_du_benevole(p_cle text, p_debut date, p_fin date)
returns table (action_id bigint, titre text, emoji text, date_action date, pole text, debut text, presence text)
language sql stable security definer set search_path = public as $$
  select a.id, a.titre, a.emoji, i.jour, p.nom, to_char(i.debut, 'HH24:MI'), i.presence
    from public.inscriptions_creneaux i
    join public.poles p on p.id = i.pole_id
    join public.actions a on a.id = p.action_id
   where i.annulee_le is null
     and coalesce(i.membre::text, 'libre:' || lower(trim(i.nom_libre))) = p_cle
     and a.tenant_id = public.current_tenant_id() and public.is_bureau_or_admin()
     and i.jour between p_debut and least(p_fin, current_date)
   order by i.jour desc, i.debut;
$$;
