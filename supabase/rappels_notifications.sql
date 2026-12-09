-- ── Suivi du rappel « Tes notifications sont coupées » ──────────────────────────────────────────
-- L'app montre ce rappel au plus une fois par semaine (app/src/components/rappel-notifications.tsx).
-- Chaque fois qu'il est vu, une ligne garde qui, quand et la réponse :
--   * activees     : les notifications sont activées ;
--   * plus_tard    : « Plus tard » (ou la fenêtre fermée) ;
--   * pas_activees : « Activer » touché, mais refusé, ou retour des Réglages sans les activer.
-- Comme pour l'engagement (supabase/engagement.sql) : aucun adhérent ne lit cette table, il ajoute
-- ses propres lignes par noter_rappel_notifications, et seul le bureau obtient le suivi.
-- Effacement automatique au-delà de 13 mois. Peut être relancé sans risque.

create table if not exists public.rappels_notifications (
  id        bigint generated always as identity primary key,
  user_id   uuid not null references auth.users(id) on delete cascade,
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  vu_le     timestamptz not null default now(),
  reponse   text not null check (reponse in ('activees', 'plus_tard', 'pas_activees'))
);
create index if not exists rappels_notifications_tenant on public.rappels_notifications (tenant_id, user_id, vu_le);

-- Pas de politique : personne ne lit ni n'écrit directement, tout passe par les fonctions.
alter table public.rappels_notifications enable row level security;

create or replace function public.noter_rappel_notifications(p_reponse text)
returns void
language sql
security definer
set search_path = public
as $$
  insert into public.rappels_notifications (user_id, tenant_id, reponse)
  select p.id, p.tenant_id, p_reponse
    from public.profiles p
   where p.id = auth.uid();
$$;

revoke all on function public.noter_rappel_notifications(text) from public, anon;
grant execute on function public.noter_rappel_notifications(text) to authenticated;

-- Pour le bureau : chaque membre qui a vu le rappel, avec le nombre de « Plus tard » sur les
-- p_mois derniers mois, sa dernière réponse et tout son historique (le plus récent d'abord).
create or replace function public.rappels_notifications_bureau(p_mois int default 3)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_tenant uuid := public.current_tenant_id();
  v_depuis timestamptz := now() - make_interval(months => p_mois);
begin
  if not public.is_bureau_or_admin() then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  return coalesce((
    select jsonb_agg(m.membre)
      from (
        select jsonb_build_object(
          'id', r.user_id,
          'plus_tard', count(*) filter (where r.reponse = 'plus_tard' and r.vu_le >= v_depuis),
          'derniere_reponse', (array_agg(r.reponse order by r.vu_le desc))[1],
          'derniere_le', max(r.vu_le),
          'historique', jsonb_agg(jsonb_build_object('le', r.vu_le, 'reponse', r.reponse) order by r.vu_le desc)
        ) as membre
          from public.rappels_notifications r
         where r.tenant_id = v_tenant
         group by r.user_id
      ) m), '[]'::jsonb);
end;
$$;

revoke all on function public.rappels_notifications_bureau(int) from public, anon;
grant execute on function public.rappels_notifications_bureau(int) to authenticated;

-- Effacement au-delà de 13 mois, comme le reste du suivi d'engagement.
select cron.unschedule('rappels-notifications-retention') where exists (select 1 from cron.job where jobname = 'rappels-notifications-retention');
select cron.schedule(
  'rappels-notifications-retention',
  '50 3 * * *',
  $$ delete from public.rappels_notifications where vu_le < now() - interval '13 months' $$
);
