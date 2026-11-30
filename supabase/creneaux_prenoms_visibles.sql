-- ── Les membres voient qui vient déjà sur un créneau (le prénom seulement) ────────────────────────
-- Avant : un adhérent voyait le nombre de places prises, jamais qui. Maintenant, pour donner envie
-- de rejoindre (« avec Léa, Paul »), plannings_ouverts renvoie aussi les prénoms par créneau.
-- Le nom de famille, l'e-mail et le téléphone restent invisibles. Script rejouable sans risque.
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
        -- Les prénoms de ceux qui viennent, par créneau (un nom écrit à la main : son premier mot).
        'presents', (select coalesce(jsonb_object_agg(t.heure, t.prenoms), '{}'::jsonb) from (
                   select to_char(i.debut, 'HH24:MI') heure,
                          jsonb_agg(coalesce(nullif(trim(pr.prenom), ''), nullif(split_part(trim(i.nom_libre), ' ', 1), ''), 'Un membre') order by i.created_at) prenoms
                     from public.inscriptions_creneaux i left join public.profiles pr on pr.id = i.membre
                    where i.pole_id = p.id and i.annulee_le is null and i.membre is distinct from auth.uid()
                    group by i.debut) t),
        'mes_inscriptions', (select coalesce(jsonb_agg(jsonb_build_object('id', i.id, 'jour', i.jour, 'debut', to_char(i.debut, 'HH24:MI'),
                                   'remplacant_recherche', i.remplacant_recherche_le is not null) order by i.debut), '[]'::jsonb)
                   from public.inscriptions_creneaux i
                  where i.pole_id = p.id and i.membre = auth.uid() and i.annulee_le is null),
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
