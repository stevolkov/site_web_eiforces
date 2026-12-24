# Migration des images éditoriales vers Supabase Storage

Ce document décrit la procédure à suivre pour téléverser les images du site
dans Supabase, puis basculer le contenu du site et la médiathèque sur ces
images.

> **Important :** les pages utilisent désormais les URL Supabase. Tant que la
> commande de migration n'a pas été exécutée, les photos éditoriales ne
> s'affichent pas. Il faut donc lancer la procédure avant de déployer cette
> version du site.

## Ce qui a été préparé dans le dépôt

- Les chemins `/images/...` ne sont plus utilisés dans le code des pages.
- Les images éditoriales sont référencées via `src/content/siteImages.ts`, qui
  pointe vers le bucket public Supabase `media`, préfixe `migrated/`.
- L'ancien onglet « Médiathèque » de l'éditeur de contenus a été retiré : la
  gestion des images passe désormais uniquement par `/admin/medias`.
- Les images manquantes (`/images/stages/...`) ont été retirées ; les sections
  concernées utilisent désormais les champs administrables existants.
- `scripts/media-migration.mjs` garde sa logique de dry-run et d'upload.
- `scripts/sync-site-images.mjs` met à jour `site_content` et crée les lignes
  `media_usages` (emplacements utilisés) après l'upload.

## Pré-requis

1. Les migrations SQL du dossier `supabase/migrations/` doivent être appliquées
   sur le projet Supabase cible (au minimum celles qui créent les tables
   `media_*` et `site_content`).
2. Disposer de la clé `service_role` du projet Supabase cible. Elle ne doit
   jamais être placée dans une variable `VITE_*`, dans le dépôt ou dans le
   frontend.
3. Le fichier `.env.migration.local` (ignoré par Git via `.env.*`) doit exister
   à la racine du projet.

## 1. Créer le fichier local de configuration

Créer `eiforces-redesign/.env.migration.local` :

```env
VITE_SUPABASE_URL=https://wwxrxqbiueowedrsilto.supabase.co
SUPABASE_SERVICE_ROLE_KEY=colle_ici_la_cle_service_role
```

- `VITE_SUPABASE_URL` est déjà présent dans `.env` ; il peut être recopié ici.
- La clé `service_role` se trouve dans le tableau de bord Supabase :
  **Project Settings → API → `service_role` secret**.
- Ce fichier est ignoré par Git et ne doit pas être partagé.
- Ne pas écrire `VITE_SUPABASE_SERVICE_ROLE_KEY` : le préfixe `VITE_` exposerait
  la clé dans le bundle client.

## 2. Lancer l'upload et la synchronisation

Depuis la racine du projet :

```powershell
npm run migrate:images
```

Cette commande téléverse les images de `public/images` vers le bucket `media`
et crée les ressources/versions dans `media_assets` et `media_versions`.
Le rapport et le manifeste sont mis à jour dans `docs/admin/`.

Ensuite :

```powershell
npm run sync:images
```

Cette commande :

- vérifie que chaque image dispose bien d'une URL publique Supabase ;
- remplace les chemins `/images/...` restants dans `site_content` ;
- crée les lignes `media_usages` pour les emplacements du site.

Les deux commandes peuvent être enchaînées :

```powershell
npm run migrate:site-images
```

Remarque : le dry-run peut encore signaler des chaînes `/images/...` dans la
documentation, les tests et les scripts de migration. Ce ne sont pas des liens
utilisés par les pages du site ; le code de l'application n'en contient plus.

Pour visualiser ce que la synchronisation ferait sans écrire :

```powershell
node scripts/sync-site-images.mjs --dry-run
```

## 3. Vérifier

1. L'upload doit afficher `migré(s)`, `doublon(s)` et `échec(s)` ; il ne doit y
   avoir aucun échec.
2. `npm run sync:images` doit indiquer :
   - les images distantes vérifiées ;
   - les contenus mis à jour (`news`, `texts`) ;
   - les emplacements synchronisés (hero, DG, galerie, vidéos, actualités).
3. Dans `/admin/medias`, les images doivent apparaître comme **Utilisées**.
4. Sur le site public, vérifier l'accueil, `/actualites`, `/mediatheque` et
   `/infrastructures`.

## 4. Retirer les images locales (après validation uniquement)

Tant que l'upload et la synchronisation ne sont pas validés, `public/images`
reste la source de sauvegarde. Une fois les images visibles sur le site :

- déplacer `public/images` hors de `public/` (par exemple dans un dossier de
  sauvegarde à la racine, ou dans une archive) ;
- reconstruire le site :

```powershell
npm run build
```

Ne supprimer `public/images` qu'après avoir vérifié que les images Supabase
sont bien chargées : sans ce dossier, il n'existe plus de sauvegarde locale.

Les images techniques (`logo.png`, favicon, drapeaux) restent volontairement
dans `public/`.

## 5. En cas de problème

- L'upload est idempotent : une nouvelle exécution de
  `node scripts/media-migration.mjs --apply --resume` reprend les fichiers
  déjà migrés.
- Les contenus modifiés par `sync-site-images.mjs` sont versionnés dans
  `site_content_revisions`.
- Si une URL Supabase est inaccessible, la synchronisation s'arrête avant de
  modifier `site_content`.

## 6. Basculer plus tard vers un autre projet Supabase

Le manifeste et les identifiants d'assets sont liés au projet Supabase utilisé
lors de la migration. Pour refaire la migration vers un autre projet
(production, par exemple) :

1. restaurer les images locales depuis `EIFORCES/_site_images_backup_2026-12-24/images`
   vers `public/images` ;
2. réinitialiser `docs/admin/media-migration-manifest.json` (supprimer le fichier
   ou remettre `"files": {}`) ;
3. renseigner l'URL et la clé du nouveau projet dans `.env` et
   `.env.migration.local` ;
4. relancer `npm run migrate:site-images`, puis reconstruire le site avec
   `npm run build`.

Ne pas réutiliser le manifeste du projet de test pour un autre projet : les
identifiants d'assets ne seraient pas valides.
