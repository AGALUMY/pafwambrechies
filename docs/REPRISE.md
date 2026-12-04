# Reprise du projet — Allianceo

Tout ce qu'il faut pour relancer Allianceo ou le confier à un autre prestataire si Andy Garcia (AGALUMY)
n'est plus en mesure de le faire. Les passages entre crochets sont à compléter.

## 1. Ce que c'est

Allianceo est l'espace des adhérents d'associations d'entreprises (premier client : la PAF de Wambrechies).
Une seule base de données sert toutes les associations ; chacune est cloisonnée par son `tenant_id`.

Quatre morceaux :

| Morceau | Dossier | Rôle |
|---|---|---|
| Espace adhérents (site web) | racine (`index.html`, `js/`, `css/`) | l'application web de chaque association |
| Bureau | `bureau/` (Vite + React) | l'outil des membres du bureau |
| Site vitrine | `site/` | présentation d'Allianceo, pages légales |
| Application mobile | `app/` (Expo) | une seule app iOS et Android pour toutes les associations, `fr.agalumy.allianceo` |

## 2. Les comptes à récupérer

Sans ces accès, rien ne peut être mis à jour. Ils sont rangés dans le coffre à mots de passe d'AGALUMY.

| Compte | Ce qu'il porte | Remarque |
|---|---|---|
| GitHub | le code | `AGALUMY/pafwambrechies` (organisation AGALUMY) |
| Supabase | base, comptes, fichiers, fonctions | projet `ancwbfyjzaebxahtlqkm` |
| Netlify | les sites web (un par association, plus le Bureau et le site vitrine) | [noms des sites] |
| Expo (EAS) | fabrication de l'app mobile | propriétaire `agalumy`, projet `89e143c3-1fb5-4435-9c4e-5b6fba75012f` |
| Google Play Console | publication Android | sans ce compte, plus aucune mise à jour Android |
| Apple App Store Connect | publication iOS | app n° `6829237313` |
| Resend | envoi des e-mails | expéditeur sur un domaine vérifié |
| Nom de domaine | [lequel, chez qui] | à renouveler sur plusieurs années |

## 3. Secrets

Ils ne sont jamais dans le code.

**Dans Supabase** (fonctions, `supabase/functions/`) : `SUPABASE_SERVICE_ROLE_KEY`, `RESEND_API_KEY`,
`RESEND_WEBHOOK_SECRET`, `EXPO_ACCESS_TOKEN` (notifications sur téléphone), `VAPID_PUBLIC_KEY` /
`VAPID_PRIVATE_KEY` / `VAPID_EMAIL` (notifications web), `MAIL_DOMAIN`, `RETOURS_EMAIL`, `ABONNEMENTS_EMAIL`.

**Dans Netlify** (par site d'association) : `TENANT_SLUG`. `SUPABASE_URL` et `SUPABASE_ANON_KEY` sont
publics et ont des valeurs par défaut dans `scripts/generate-config.js`.

## 4. Base de données

Les scripts SQL sont dans `supabase/*.sql`. [Préciser l'ordre d'application, ou passer aux migrations
versionnées avec `supabase migration fetch`.] Les sauvegardes de Supabase ne contiennent pas les fichiers
stockés (photos, documents) : à sauvegarder à part.

Fonctions planifiées et notifications : `supabase/functions/` (`notify-*`, `relancer-planning`, `send-mail`,
`resend-webhook`).

## 5. Gestes courants

- **Ajouter une association** : suivre `TENANT_SETUP.md` (5 à 10 minutes, aucun changement de code).
- **Mettre en ligne le site** : pousser sur `main`, Netlify reconstruit seul.
- **Publier l'app mobile** : depuis `app/`, `eas build --profile production` puis `eas submit`
  (voir `app/README.md`).
- **Vérifier que tout marche** : le cahier de recette `RECETTE.md`.

## 6. Premiers gestes en cas de reprise

1. Récupérer les accès du tableau 2 dans le coffre.
2. Vérifier que les abonnements payants (Supabase, Netlify, Apple, domaine) sont à jour : un compte
   impayé peut couper le service ou effacer des données.
3. Lire ce fichier, puis `TENANT_SETUP.md`, `app/README.md` et `DESIGN.md`.
4. Prévenir les associations clientes : [liste et contacts].
