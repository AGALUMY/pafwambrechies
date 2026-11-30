-- ── Une tâche que chacun doit faire ──────────────────────────────────────────────────────────────
-- « S'enregistrer », « Mettre dans son agenda » : le bureau coche plusieurs membres. Chaque personne
-- reçoit sa propre ligne de tâche (notification, rappels et « mes tâches » marchent sans changement),
-- et toutes ces lignes partagent le même groupe : l'espace bureau les montre comme une seule tâche,
-- avec une case par personne (« 3/5 faits »).
-- Script rejouable sans risque.
alter table public.taches add column if not exists groupe uuid;
create index if not exists taches_groupe_idx on public.taches (groupe) where groupe is not null;
