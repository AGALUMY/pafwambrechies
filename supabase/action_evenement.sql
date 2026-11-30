-- ── Une action du Pilotage reliée à son événement de l'agenda ────────────────────────────────────
-- « Marché de Noël » côté bureau (tâches, planning) et « Marché de Noël » côté adhérents (agenda,
-- qui vient) sont la même chose : on les relie pour passer de l'un à l'autre. Un événement n'est
-- relié qu'à une action ; le supprimer laisse l'action, sans lien. Script rejouable sans risque.
alter table public.actions add column if not exists evenement_id bigint references public.evenements(id) on delete set null;
create unique index if not exists actions_un_seul_evenement on public.actions (evenement_id) where evenement_id is not null;
