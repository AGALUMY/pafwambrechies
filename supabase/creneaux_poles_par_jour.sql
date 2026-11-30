-- ── Des pôles propres à chaque jour, chacun avec ses horaires ─────────────────────────────────────
-- Avant (creneaux_plusieurs_jours.sql) : les pôles étaient communs à toute l'action et les horaires
-- réglés par jour. Maintenant, on construit jour par jour : un pôle appartient à un jour et porte
-- ses propres horaires (« Stand : 10 h – 18 h, créneaux de 2 h, 2 personnes »). Le jour suivant
-- reprend les pôles de la veille, qu'on garde ou qu'on retouche.
--
-- jours_action garde la liste des jours ; ses horaires deviennent un résumé (le plus tôt, le plus
-- tard, la plus courte durée) calculé à partir des pôles, pour les anciennes versions de l'app.
-- À jouer après creneaux_plusieurs_jours.sql. Script rejouable sans risque.

-- 1. Les pôles portent leur jour et leurs horaires ────────────────────────────────────────────────
alter table public.poles
  add column if not exists jour date,
  add column if not exists debut time,
  add column if not exists fin time,
  add column if not exists duree_minutes integer;

alter table public.poles drop constraint if exists poles_horaires_valides;
alter table public.poles add constraint poles_horaires_valides check (
  (debut is null and fin is null and duree_minutes is null)
  or (debut < fin and duree_minutes between 15 and 720)
);

-- Un jour peut exister sans pôle encore : ses horaires de résumé restent vides.
alter table public.jours_action alter column debut drop not null;
alter table public.jours_action alter column fin drop not null;
alter table public.jours_action alter column duree_minutes drop not null;
alter table public.jours_action drop constraint if exists jours_action_horaires;
alter table public.jours_action add constraint jours_action_horaires check (debut is null or fin is null or debut < fin);
alter table public.jours_action drop constraint if exists jours_action_duree_minutes_check;
alter table public.jours_action add constraint jours_action_duree_minutes_check check (duree_minutes is null or duree_minutes between 15 and 720);

-- 2. Les pôles d'avant (communs à tous les jours) deviennent un pôle par jour ───────────────────────
-- Le pôle garde le premier jour où il est présent ; les autres jours reçoivent une copie, et les
-- inscriptions de ces jours-là passent sur leur copie.
do $$
declare
  p public.poles;
  j public.jours_action;
  premier boolean;
  copie bigint;
begin
  for p in select * from public.poles where jour is null loop
    premier := true;
    for j in select * from public.jours_action where action_id = p.action_id and not (jour = any(p.jours_exclus)) order by jour loop
      if premier then
        update public.poles set jour = j.jour, debut = j.debut, fin = j.fin, duree_minutes = j.duree_minutes,
               besoins_par_creneau = (select coalesce(jsonb_object_agg(case when cle like j.jour::text || ' %' then substr(cle, 12) else cle end, valeur), '{}'::jsonb)
                                        from jsonb_each(p.besoins_par_creneau) e(cle, valeur)
                                       where cle not like '____-__-__ %' or cle like j.jour::text || ' %')
         where id = p.id;
        premier := false;
      else
        insert into public.poles (tenant_id, action_id, nom, personnes, ordre, jour, debut, fin, duree_minutes, besoins_par_creneau)
        values (p.tenant_id, p.action_id, p.nom, p.personnes, p.ordre, j.jour, j.debut, j.fin, j.duree_minutes,
                (select coalesce(jsonb_object_agg(case when cle like j.jour::text || ' %' then substr(cle, 12) else cle end, valeur), '{}'::jsonb)
                   from jsonb_each(p.besoins_par_creneau) e(cle, valeur)
                  where cle not like '____-__-__ %' or cle like j.jour::text || ' %'))
        returning id into copie;
        update public.inscriptions_creneaux set pole_id = copie where pole_id = p.id and jour = j.jour;
      end if;
    end loop;
  end loop;
end $$;

-- 3. Les horaires de résumé d'un jour suivent ses pôles ───────────────────────────────────────────
create or replace function public.jours_action_resumer(p_action bigint, p_jour date)
returns void language sql security definer set search_path = public as $$
  update public.jours_action j
     set debut = r.debut, fin = r.fin, duree_minutes = r.duree
    from (select min(debut) debut, max(fin) fin, min(duree_minutes) duree
            from public.poles where action_id = p_action and jour = p_jour) r
   where j.action_id = p_action and j.jour = p_jour;
$$;
revoke all on function public.jours_action_resumer(bigint, date) from public, anon, authenticated;

create or replace function public.poles_apres_changement()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if current_setting('allianceo.decalage', true) = 'oui' then
    return null;
  end if;
  if tg_op <> 'INSERT' and old.jour is not null then
    perform public.jours_action_resumer(old.action_id, old.jour);
  end if;
  if tg_op <> 'DELETE' and new.jour is not null then
    perform public.jours_action_resumer(new.action_id, new.jour);
  end if;
  return null;
end $$;
revoke all on function public.poles_apres_changement() from public, anon, authenticated;

drop trigger if exists poles_apres_changement on public.poles;
create trigger poles_apres_changement
  after insert or update of jour, debut, fin, duree_minutes or delete on public.poles
  for each row execute function public.poles_apres_changement();

select public.jours_action_resumer(action_id, jour) from public.jours_action;

-- 4. Décaler la date de l'action emmène aussi les pôles ───────────────────────────────────────────
create or replace function public.actions_decaler_le_planning()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  ecart integer := new.date_action - old.date_action;
begin
  if pg_trigger_depth() > 1 or ecart = 0
     or not exists (select 1 from public.jours_action where action_id = new.id) then
    return new;
  end if;
  -- Le drapeau fait taire, le temps du décalage, les suivis automatiques et la garde des places.
  perform set_config('allianceo.decalage', 'oui', true);
  update public.jours_action set jour = jour + 100000 where action_id = new.id;
  update public.jours_action set jour = jour - 100000 + ecart where action_id = new.id;
  update public.poles set jour = jour + ecart where action_id = new.id and jour is not null;
  update public.inscriptions_creneaux i set jour = i.jour + ecart
    from public.poles p where p.id = i.pole_id and p.action_id = new.id;
  perform set_config('allianceo.decalage', '', true);
  if old.date_fin is not null then
    new.date_fin := old.date_fin + ecart;
  end if;
  return new;
end $$;

-- 5. Inscriptions : le jour et les horaires sont ceux du pôle ───────────────────────────────────
create or replace function public.inscriptions_creneaux_jour_par_defaut()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.jour is null then
    select coalesce(p.jour, a.date_action) into new.jour
      from public.poles p join public.actions a on a.id = p.action_id
     where p.id = new.pole_id;
  end if;
  return new;
end $$;

create or replace function public.inscriptions_creneaux_verifier()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  le_pole public.poles;
  deja integer;
  depuis_le_debut integer; -- en minutes
begin
  if current_setting('allianceo.decalage', true) = 'oui' then
    return new;
  end if;
  -- Le verrou sur le pôle fait passer les inscriptions une par une.
  select * into le_pole from public.poles where id = new.pole_id for update;
  depuis_le_debut := (extract(epoch from new.debut - le_pole.debut) / 60)::integer;
  if le_pole.debut is null
     or new.jour is distinct from le_pole.jour
     or depuis_le_debut < 0
     or depuis_le_debut + le_pole.duree_minutes > (extract(epoch from le_pole.fin - le_pole.debut) / 60)::integer
     or depuis_le_debut % le_pole.duree_minutes <> 0 then
    raise exception 'Ce créneau n''existe pas.' using errcode = 'P0001';
  end if;
  select count(*) into deja from public.inscriptions_creneaux
   where pole_id = new.pole_id and debut = new.debut and annulee_le is null and id is distinct from new.id;
  if deja >= coalesce((le_pole.besoins_par_creneau ->> to_char(new.debut, 'HH24:MI'))::integer, le_pole.personnes) then
    raise exception 'Ce créneau est complet.' using errcode = 'P0001';
  end if;
  new.tenant_id := le_pole.tenant_id;
  return new;
end $$;

-- 6. Ce que voit un adhérent : chaque pôle avec son jour et ses horaires ──────────────────────────
create or replace function public.plannings_ouverts()
returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', a.id, 'emoji', a.emoji, 'titre', a.titre, 'date', a.date_action, 'date_fin', a.date_fin,
    'debut', to_char(a.creneau_debut, 'HH24:MI'), 'fin', to_char(a.creneau_fin, 'HH24:MI'),
    'duree_minutes', a.creneau_duree_minutes,
    'jours', (select coalesce(jsonb_agg(j.jour order by j.jour), '[]'::jsonb) from public.jours_action j where j.action_id = a.id),
    'poles', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'id', p.id, 'nom', p.nom, 'personnes', p.personnes, 'besoins_par_creneau', p.besoins_par_creneau,
        'jour', p.jour, 'debut', to_char(p.debut, 'HH24:MI'), 'fin', to_char(p.fin, 'HH24:MI'), 'duree_minutes', p.duree_minutes,
        'pris', (select coalesce(jsonb_object_agg(t.heure, t.nombre), '{}'::jsonb) from (
                   select to_char(i.debut, 'HH24:MI') heure, count(*) nombre from public.inscriptions_creneaux i
                    where i.pole_id = p.id and i.annulee_le is null group by i.debut) t),
        'mes_inscriptions', (select coalesce(jsonb_agg(jsonb_build_object('id', i.id, 'jour', i.jour, 'debut', to_char(i.debut, 'HH24:MI'),
                                   'remplacant_recherche', i.remplacant_recherche_le is not null) order by i.debut), '[]'::jsonb)
                   from public.inscriptions_creneaux i
                  where i.pole_id = p.id and i.membre = auth.uid() and i.annulee_le is null),
        -- Les places dont la personne cherche un remplaçant, sans son nom.
        'a_reprendre', (select coalesce(jsonb_agg(jsonb_build_object('id', i.id, 'jour', i.jour, 'debut', to_char(i.debut, 'HH24:MI')) order by i.debut), '[]'::jsonb)
                   from public.inscriptions_creneaux i
                  where i.pole_id = p.id and i.annulee_le is null and i.remplacant_recherche_le is not null
                    and i.membre is distinct from auth.uid())
      ) order by p.jour, p.ordre, p.id), '[]'::jsonb)
      from public.poles p where p.action_id = a.id and p.debut is not null)
  ) order by a.date_action, a.id), '[]'::jsonb)
  from public.actions a
  where a.tenant_id = public.current_tenant_id()
    and a.ouvert_aux_membres
    and exists (select 1 from public.poles p where p.action_id = a.id and p.debut is not null)
    and coalesce(a.date_fin, a.date_action) >= (now() at time zone 'Europe/Paris')::date;
$$;

-- 7. L'ancienne façon de réserver (sans jour) : le jour du pôle ────────────────────────────────
create or replace function public.prendre_creneau(p_pole bigint, p_debut time)
returns bigint language sql security definer set search_path = public as $$
  select public.prendre_creneau_du_jour(p_pole, (
    select coalesce(p.jour, a.date_action) from public.poles p join public.actions a on a.id = p.action_id where p.id = p_pole), p_debut);
$$;
