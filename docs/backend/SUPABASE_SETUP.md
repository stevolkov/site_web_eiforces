# Intégration Supabase — guide pas à pas

Ce guide décrit comment brancher le site EIFORCES sur votre projet Supabase :
authentification de l'administration, contenus éditables, médiathèque (Storage),
formulaires contact / signalement / newsletter, messages et tableau de bord.

> **Principe de sécurité** : la clé `anon` Supabase est publique (elle est intégrée
> au bundle). Toute la protection des données repose sur les **politiques RLS**
> du fichier `supabase/migrations/20261222000000_init_eiforces.sql`.
> Ne placez **jamais** la clé `service_role` dans une variable `VITE_*`.

---

## 1. Créer le projet Supabase

1. Connectez-vous sur <https://supabase.com/dashboard> et créez un projet.
2. Choisissez un nom (ex. `eiforces-site`), un mot de passe de base de données
   robuste (conservez-le dans votre gestionnaire de mots de passe) et la région
   la plus proche de vos utilisateurs.
3. Attendez la fin du provisionnement du projet.

## 2. Exécuter le schéma SQL (tables, RLS, Storage)

Le fichier de migration contient tout le nécessaire :

- `profiles` : utilisateurs + rôle (`admin`, `editor`, `viewer`) ;
- `site_content` : contenus éditables par section (JSONB) ;
- `contact_messages`, `reports`, `newsletter_subscribers` : formulaires ;
- `activity_log` : journal d'activité alimenté par triggers ;
- politiques RLS et bucket Storage public `media` (limite 500 Mo, MIME filtrés).

**Méthode A — éditeur SQL (recommandée pour démarrer)**

1. Dans le tableau de bord Supabase, ouvrez **SQL Editor** → **New query**.
2. Copiez tout le contenu de
   `supabase/migrations/20261222000000_init_eiforces.sql`.
3. Collez-le puis cliquez sur **Run**. Le message `Success` confirme la création.

**Méthode B — CLI Supabase (si vous l'utilisez déjà)**

```bash
supabase link --project-ref <votre-project-ref>
supabase db push
```

Vérifications rapides dans le tableau de bord :

- **Table Editor** : les 6 tables existent ;
- **Storage** : le bucket `media` est créé, marqué public ;
- **Authentication → Policies** : les politiques RLS sont listées.

## 3. Créer le compte administrateur

1. Allez dans **Authentication → Users → Add user → Create new user**.
2. Saisissez l'e-mail et un mot de passe robuste, cochez **Auto Confirm User**
   (sinon confirmez l'utilisateur manuellement).
3. Le trigger `handle_new_user` crée automatiquement une ligne `profiles` avec
   le rôle `viewer` (aucun accès au back-office).
4. Promouvez ce compte en administrateur dans **SQL Editor** :

```sql
update public.profiles
set role = 'admin', updated_at = now()
where email = 'votre.admin@eiforces.gov.cm';
```

> Rôles disponibles : `admin` (tout, y compris la gestion des rôles),
> `editor` (contenus, médias, messages), `viewer` (aucun accès back-office).
> Pour un simple éditeur : `set role = 'editor'`. Pour retirer un accès :
> `set role = 'viewer'` (ou supprimez l'utilisateur dans Authentication).

## 4. Configurer l'environnement local

1. Dans Supabase : **Project Settings → API** (ou **Data API** selon la version
   du tableau de bord). Copiez :
   - **Project URL** → `https://xxxxx.supabase.co`
   - **anon public** (ou **publishable**) key
2. À la racine du projet, créez `.env.local` à partir de `.env.example` :

```bash
copy .env.example .env.local        # Windows
cp .env.example .env.local          # macOS / Linux
```

3. Renseignez les deux variables :

```env
VITE_SUPABASE_URL=https://xxxxx.supabase.co
VITE_SUPABASE_ANON_KEY=eyJ...
```

4. Relancez le serveur :

```bash
npm run dev
```

> Sans ces variables, le site reste consultable en mode statique (contenu par
> défaut de `src/content/site.ts`) et les formulaires répondent que le service
> n'est pas configuré. C'est le comportement de repli prévu.

## 5. Tester l'intégration

| Fonction | Manipulation | Résultat attendu |
|---|---|---|
| Connexion admin | `http://localhost:5173/admin/login` | Redirection vers `/admin` |
| Garde de route | Ouvrir `/admin` sans être connecté | Redirection vers `/admin/login` |
| Contenus | `/admin/contenu` → modifier un texte, un titre, un partenaire… | Enregistrement dans `site_content`, visible en navigation privée après rechargement |
| Stats & DG | Modifier Accueil → Stats ou DG | Valeurs mises à jour sur l'accueil (`Hero`, `GlobalReach`) |
| Médiathèque | `/admin/medias` → téléverser une image | Objet dans Storage `media`, URL `https://…/storage/v1/object/public/media/…` persistante |
| Suppression média | Supprimer un média | Objet retiré du bucket et métadonnée retirée de `site_content` |
| Contact | `/contact` → envoyer un message | Ligne dans `contact_messages`, visible dans `/admin/messages` |
| Signalement | `/contact` → bouton Signaler | Ligne dans `reports`, visible dans `/admin/messages` |
| Newsletter | Champ dans le pied de page | Ligne dans `newsletter_subscribers`, visible dans `/admin/messages` |
| Tableau de bord | `/admin` | Compteurs réels + journal d'activité |
| Utilisateurs | `/admin/utilisateurs` (admin uniquement) | Liste des profils, changement de rôle |

Le contenu par défaut n'est pas pré-inséré dans `site_content` : tant qu'une
section n'a pas été enregistrée depuis l'admin, le site affiche la valeur par
défaut de `src/content/site.ts`. Dès le premier enregistrement, la ligne est
créée et partagée avec tous les visiteurs.

## 6. Déployer

1. Ajoutez `VITE_SUPABASE_URL` et `VITE_SUPABASE_ANON_KEY` dans les variables
   d'environnement de votre hébergeur (Vercel, Netlify, Cloudflare Pages, etc.)
   pour l'environnement de production, puis relancez un build.
2. La CSP autorise déjà `https://*.supabase.co` et `wss://*.supabase.co` dans
   `vite.config.ts` (balise `<meta>` du build), `public/_headers`, `vercel.json`
   et `deploy/nginx.conf.example`.
3. Vérifiez le build avant mise en ligne :

```bash
npm run build
npm run test:security
npm run verify:security
```

4. En production, testez une connexion admin, un enregistrement de contenu et
   un envoi de formulaire, puis vérifiez la console navigateur (aucune violation
   CSP).

## 7. Exploitation et sécurité

- **Comptes** : un compte par personne, jamais de compte partagé ; activez la
  MFA sur le compte Supabase propriétaire du projet.
- **Mots de passe** : politique robuste côté Supabase
  (**Authentication → Providers → Email** / politiques de mot de passe).
- **Sauvegardes** : activez les sauvegardes (plan payant) ou exportez
  régulièrement `site_content`, formulaires et Storage.
- **Anti-abus formulaires** : les politiques RLS limitent la forme des données
  mais n'empêchent pas le spam. Ajoutez un CAPTCHA (Supabase Auth / hCaptcha /
  Turnstile via Edge Function) ou une limitation de débit avant une forte
  exposition publique.
- **Storage** : surveillez l'usage du bucket `media` ; la limite de 500 Mo par
  fichier est refusée si le projet Supabase impose une limite globale plus basse
  (à ajuster dans **Storage → Settings** et dans le SQL si besoin).
- **Rotation** : en cas d'abus de la clé `anon`, régénérez-la dans
  **Project Settings → API** puis mettez à jour les variables de build.
- **Ne jamais exposer** la clé `service_role` ni le mot de passe de la base.

## 8. Dépannage

| Symptôme | Piste |
|---|---|
| « Supabase n'est pas configuré » | `.env.local` absent/incomplet, ou serveur non relancé après modification |
| Connexion refusée avec « pas le rôle administrateur » | Profil encore `viewer` : exécuter l'`update` de l'étape 3, puis se reconnecter |
| Contenu non partagé entre navigateurs | Vérifier que l'enregistrement a bien réussi (bandeau d'erreur rouge) et que les variables pointent vers le bon projet |
| Upload média refusé | Format hors liste (JPG/PNG/WEBP/GIF/MP4/WEBM/PDF) ou fichier > 500 Mo ou limite globale Supabase Storage |
| Erreur RLS `new row violates row-level security policy` | Le profil connecté n'a pas le rôle `editor`/`admin`, ou la migration SQL n'a pas été exécutée en entier |
| Formulaires en erreur | Vérifier les politiques d'insertion `anon` et la configuration Auth (pas de restriction bloquant les requêtes anonymes) |
| CSP bloque Supabase | Vérifier que la version déployée inclut la CSP mise à jour (`connect-src … https://*.supabase.co wss://*.supabase.co`) |

## 9. Images éditoriales

Les photos éditoriales du site sont hébergées dans le bucket Supabase Storage
`media` (et non plus dans `public/images`). La procédure d'upload, de
synchronisation des contenus et de création des usages médias est décrite dans
[`docs/admin/IMAGE_MIGRATION_RUNBOOK.md`](../admin/IMAGE_MIGRATION_RUNBOOK.md).
