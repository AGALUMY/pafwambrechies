-- L'abonnement de chaque association à Allianceo (ce qu'elle paie à AGALUMY), suivi par le
-- propriétaire de la plateforme seul : début de l'accès, formule (mensuelle ou annuelle) et date
-- de fin, calculée par l'espace bureau. Une alerte part par e-mail avant la fin, pour facturer le
-- renouvellement à temps : 30 jours avant pour l'annuel, 7 jours pour le mensuel.
--
-- Les bureaux des associations n'y ont aucun accès. Relançable sans risque.

create table if not exists public.abonnements (
  tenant_id          uuid primary key references public.tenants(id) on delete cascade,
  formule            text not null check (formule in ('mensuel', 'annuel')),
  debut              date not null,
  fin                date not null check (fin >= debut),
  note               text,
  -- La date de fin pour laquelle l'alerte est déjà partie : une seule alerte par période.
  alerte_envoyee_pour date,
  updated_at         timestamptz not null default now()
);
alter table public.abonnements enable row level security;

drop policy if exists "Abonnements : la plateforme seule" on public.abonnements;
create policy "Abonnements : la plateforme seule" on public.abonnements for all to authenticated
  using (public.is_platform_admin()) with check (public.is_platform_admin());

-- Toutes les associations (même sans abonnement saisi), avec leur nom affiché dans l'app.
create or replace function public.abonnements_de_la_plateforme()
returns table (
  tenant_id uuid, association text, formule text, debut date, fin date, note text
)
language sql security definer stable set search_path = public as $$
  select t.id, coalesce(nullif(trim(s.value), ''), t.name), a.formule, a.debut, a.fin, a.note
    from public.tenants t
    left join public.abonnements a on a.tenant_id = t.id
    left join public.app_settings s on s.tenant_id = t.id and s.key = 'tenant_name'
   where public.is_platform_admin()
   order by a.fin nulls last, 2;
$$;
revoke all on function public.abonnements_de_la_plateforme() from public, anon;
grant execute on function public.abonnements_de_la_plateforme() to authenticated;

-- Chaque matin (8 h ou 9 h à Paris), notify-abonnements envoie l'alerte des fins proches.
-- Utilise le secret Vault 'service_role_key' déjà créé pour les autres rappels.
create extension if not exists pg_cron;
create extension if not exists pg_net;

select cron.unschedule('abonnements-alertes')
  where exists (select 1 from cron.job where jobname = 'abonnements-alertes');

select cron.schedule(
  'abonnements-alertes',
  '0 7 * * *',
  $$
  select net.http_post(
    url := 'https://ancwbfyjzaebxahtlqkm.supabase.co/functions/v1/notify-abonnements',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', 'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'service_role_key')
    ),
    body := '{}'::jsonb
  );
  $$
);
