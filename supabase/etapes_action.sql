-- ── Les étapes d'une action ────────────────────────────────────────────────────────────────────────
-- Les tâches d'une action se rangent par étapes (Préparation, Organisation, Jour J, Après, Réseaux
-- sociaux), et dans chaque étape en trois colonnes : Urgent / Ensuite / Plus tard, c'est-à-dire la
-- priorité existante (Haute / Moyenne / Basse). Une tâche tout juste ajoutée sans colonne est
-- « à ranger » : on garde une priorité (l'appli téléphone en a besoin) et on la marque à part.
-- Chaque action reçoit ses 5 étapes, datées d'après la date de l'action ; on peut les renommer,
-- en ajouter, en supprimer, et changer leurs dates. Les tâches existantes rejoignent l'étape qui
-- colle à leur échéance.
-- Script rejouable sans risque.

create table if not exists public.etapes_action (
  id         bigint generated always as identity primary key,
  tenant_id  uuid not null references public.tenants (id) on delete cascade,
  action_id  bigint not null references public.actions (id) on delete cascade,
  nom        text not null check (length(trim(nom)) > 0),
  ordre      integer not null default 0,
  echeance   date,
  created_at timestamptz not null default now()
);
create index if not exists etapes_action_action_idx on public.etapes_action (action_id, ordre);

alter table public.etapes_action enable row level security;
drop policy if exists "Bureau lit les étapes" on public.etapes_action;
create policy "Bureau lit les étapes" on public.etapes_action for select
  using (tenant_id = current_tenant_id() and is_bureau_or_admin());
drop policy if exists "Bureau ajoute des étapes" on public.etapes_action;
create policy "Bureau ajoute des étapes" on public.etapes_action for insert
  with check (tenant_id = current_tenant_id() and is_bureau_or_admin());
drop policy if exists "Bureau modifie les étapes" on public.etapes_action;
create policy "Bureau modifie les étapes" on public.etapes_action for update
  using (tenant_id = current_tenant_id() and is_bureau_or_admin());
drop policy if exists "Bureau supprime des étapes" on public.etapes_action;
create policy "Bureau supprime des étapes" on public.etapes_action for delete
  using (tenant_id = current_tenant_id() and is_bureau_or_admin());

-- Supprimer une étape ne supprime pas ses tâches : elles redeviennent « sans étape ».
alter table public.taches add column if not exists etape_id bigint references public.etapes_action (id) on delete set null;
alter table public.taches add column if not exists a_ranger boolean not null default false;
create index if not exists taches_etape_idx on public.taches (etape_id) where etape_id is not null;

-- Les 5 étapes d'une action, datées d'après elle : Préparation 3 semaines avant, Organisation une
-- semaine avant, Jour J au dernier jour de l'action, Après une semaine plus tard, Réseaux sociaux sans date.
create or replace function public.creer_etapes_par_defaut(p_action public.actions)
returns void language sql security definer set search_path = public as $$
  insert into public.etapes_action (tenant_id, action_id, nom, ordre, echeance)
  select p_action.tenant_id, p_action.id, e.nom, e.ordre,
         case when e.decalage is null or p_action.date_action is null then null
              when e.depuis_la_fin then coalesce(p_action.date_fin, p_action.date_action) + e.decalage
              else p_action.date_action + e.decalage end
  from (values ('Préparation', 0, -21, false), ('Organisation', 1, -7, false), ('Jour J', 2, 0, true),
               ('Après', 3, 7, true), ('Réseaux sociaux', 4, null::int, false)) as e (nom, ordre, decalage, depuis_la_fin)
  where not exists (select 1 from public.etapes_action x where x.action_id = p_action.id);
$$;
revoke all on function public.creer_etapes_par_defaut(public.actions) from public, anon, authenticated;

create or replace function public.actions_creer_les_etapes()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  perform public.creer_etapes_par_defaut(new);
  return new;
end $$;
drop trigger if exists actions_creer_les_etapes on public.actions;
create trigger actions_creer_les_etapes after insert on public.actions
  for each row execute function public.actions_creer_les_etapes();

-- L'action change de date : ses étapes datées suivent du même nombre de jours.
create or replace function public.actions_decaler_les_etapes()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if old.date_action is not null and new.date_action is not null and new.date_action <> old.date_action then
    update public.etapes_action set echeance = echeance + (new.date_action - old.date_action)
    where action_id = new.id and echeance is not null;
  end if;
  return new;
end $$;
drop trigger if exists actions_decaler_les_etapes on public.actions;
create trigger actions_decaler_les_etapes after update of date_action on public.actions
  for each row execute function public.actions_decaler_les_etapes();

-- Les actions déjà créées reçoivent leurs étapes.
select public.creer_etapes_par_defaut(a) from public.actions a;

-- Les tâches existantes rejoignent l'étape qui colle à leur échéance (sans échéance : Préparation).
update public.taches t set etape_id = (
  select e.id from public.etapes_action e
  where e.action_id = t.action_id and e.nom = case
    when a.date_action is null or t.echeance is null then 'Préparation'
    when t.echeance < a.date_action - 7 then 'Préparation'
    when t.echeance < a.date_action then 'Organisation'
    when t.echeance <= coalesce(a.date_fin, a.date_action) then 'Jour J'
    else 'Après' end
  order by e.ordre limit 1)
from public.actions a
where a.id = t.action_id and t.etape_id is null;
