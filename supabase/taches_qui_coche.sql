-- ── Qui a coché (ou décoché) une tâche, et quand ─────────────────────────────────────────────────
-- Une tâche cochée sans qu'on sache par qui laisse un doute (« c'est bizarre qu'elle l'ait cochée »).
-- La base note elle-même la personne connectée et l'heure à chaque changement de statut ; l'espace
-- bureau l'affiche dans la fiche de l'action. Script rejouable sans risque.
alter table public.taches
  add column if not exists statut_change_par uuid references public.profiles(id) on delete set null,
  add column if not exists statut_change_le timestamptz;

create or replace function public.taches_noter_qui_coche()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.statut is distinct from old.statut then
    new.statut_change_par := auth.uid();
    new.statut_change_le := now();
  end if;
  return new;
end $$;
revoke all on function public.taches_noter_qui_coche() from public, anon, authenticated;

drop trigger if exists taches_noter_qui_coche on public.taches;
create trigger taches_noter_qui_coche
  before update of statut on public.taches
  for each row execute function public.taches_noter_qui_coche();
