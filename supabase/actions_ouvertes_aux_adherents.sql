-- Ouvrir une action aux adhérents qui y ont une tâche (appli téléphone).
--
-- Règle : un adhérent voit une action dès qu'on lui confie une tâche dedans ; il voit alors toute
-- l'action (étapes, tâches, qui fait quoi, dates) et coche SES tâches. Seul le bureau crée,
-- modifie ou confie.
--
-- Les tables restent fermées aux adhérents (les actions contiennent le budget, les profils les
-- e-mails) : tout passe par les fonctions ci-dessous, qui vérifient le droit et ne renvoient que
-- ce qu'il faut voir.

-- 1. A-t-on (la personne connectée) une tâche dans cette action ?
create or replace function public.a_une_tache_dans_l_action(p_action bigint)
returns boolean
language sql
security definer
stable
set search_path = public
as $$
  select exists (
    select 1 from public.taches t
    where t.action_id = p_action
      and t.responsable = auth.uid()
      and t.tenant_id = public.current_tenant_id()
  );
$$;
revoke all on function public.a_une_tache_dans_l_action(bigint) from public, anon;
grant execute on function public.a_une_tache_dans_l_action(bigint) to authenticated;

-- 2. Mes actions : celles où l'on m'a confié au moins une tâche, avec mon nombre de tâches à faire
--    et en retard (pour la pastille de l'appli).
create or replace function public.mes_actions_d_equipe()
returns table (id bigint, titre text, emoji text, date_action date, date_fin date, statut text, a_faire integer, en_retard integer)
language sql
security definer
stable
set search_path = public
as $$
  select a.id, a.titre, a.emoji, a.date_action, a.date_fin, a.statut,
    count(*) filter (where t.statut <> 'Terminé')::integer,
    count(*) filter (where t.statut <> 'Terminé' and t.echeance < current_date)::integer
  from public.actions a
  join public.taches t on t.action_id = a.id and t.responsable = auth.uid()
  where a.tenant_id = public.current_tenant_id()
  group by a.id
  order by a.date_action nulls last, a.id;
$$;
revoke all on function public.mes_actions_d_equipe() from public, anon;
grant execute on function public.mes_actions_d_equipe() to authenticated;

-- 3. Une action vue par son équipe : l'action (sans budget), ses étapes, toutes ses tâches avec le
--    prénom et l'initiale du nom de chaque personne. Vide si l'on n'a aucune tâche dedans.
create or replace function public.action_de_l_equipe(p_action bigint)
returns jsonb
language sql
security definer
stable
set search_path = public
as $$
  select case when not public.a_une_tache_dans_l_action(p_action) then null else jsonb_build_object(
    'action', (
      select jsonb_build_object('id', a.id, 'titre', a.titre, 'emoji', a.emoji, 'date_action', a.date_action,
        'date_fin', a.date_fin, 'statut', a.statut,
        'referent', (select trim(coalesce(p.prenom, '') || ' ' || coalesce(left(p.nom, 1) || '.', '')) from public.profiles p where p.id = a.referent))
      from public.actions a where a.id = p_action
    ),
    'etapes', coalesce((
      select jsonb_agg(jsonb_build_object('id', e.id, 'nom', e.nom, 'ordre', e.ordre, 'echeance', e.echeance) order by e.ordre, e.id)
      from public.etapes_action e where e.action_id = p_action
    ), '[]'::jsonb),
    'taches', coalesce((
      select jsonb_agg(jsonb_build_object('id', t.id, 'libelle', t.libelle, 'responsable', t.responsable,
        'personne', trim(coalesce(p.prenom, '') || ' ' || coalesce(left(p.nom, 1) || '.', '')),
        'echeance', t.echeance, 'statut', t.statut, 'priorite', t.priorite, 'etape_id', t.etape_id,
        'a_ranger', t.a_ranger, 'groupe', t.groupe) order by t.echeance nulls last, t.id)
      from public.taches t left join public.profiles p on p.id = t.responsable
      where t.action_id = p_action
    ), '[]'::jsonb)
  ) end;
$$;
revoke all on function public.action_de_l_equipe(bigint) from public, anon;
grant execute on function public.action_de_l_equipe(bigint) to authenticated;

-- 4. Cocher (ou décocher) MA tâche : seulement la sienne, et seulement « fait / à faire ».
--    Le déclencheur taches_noter_qui_coche note qui a coché, comme côté bureau.
create or replace function public.cocher_ma_tache(p_tache bigint, p_faite boolean)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.taches
  set statut = case when p_faite then 'Terminé' else 'À faire' end
  where id = p_tache
    and responsable = auth.uid()
    and tenant_id = public.current_tenant_id();
  if not found then
    raise exception 'Cette tâche n’est pas la vôtre.' using errcode = '42501';
  end if;
end;
$$;
revoke all on function public.cocher_ma_tache(bigint, boolean) from public, anon;
grant execute on function public.cocher_ma_tache(bigint, boolean) to authenticated;

-- 5. Côté bureau : les adhérents à qui l'on peut confier une tâche (prénom, nom ; pas d'e-mail).
create or replace function public.adherents_a_qui_confier()
returns table (id uuid, prenom text, nom text)
language sql
security definer
stable
set search_path = public
as $$
  select p.id, p.prenom, p.nom
  from public.profiles p
  where public.is_bureau_or_admin()
    and p.tenant_id = public.current_tenant_id()
    and p.role not in ('bureau', 'admin')
  order by p.prenom nulls last, p.nom nulls last;
$$;
revoke all on function public.adherents_a_qui_confier() from public, anon;
grant execute on function public.adherents_a_qui_confier() to authenticated;
