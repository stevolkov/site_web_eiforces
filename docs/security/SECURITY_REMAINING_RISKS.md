# Risques de sécurité résiduels — EIFORCES (architecture Supabase)

- **Date** : 22 décembre 2026
- **Périmètre** : site React/Vite statique + backend Supabase (Auth, Postgres/RLS, Storage).
- **Contexte** : l'audit initial portait sur une application 100 % frontend sans backend
  (authentification PBKDF2 cliente, contenus en `localStorage`, formulaires factices).
  L'intégration Supabase remplace ces mécanismes ; voir `docs/backend/SUPABASE_SETUP.md`.

## 1. Synthèse

| ID | Sévérité résiduelle | Sujet | Condition / action requise |
|---|---|---|---|
| R-01 | **FAIBLE** (après RLS) | Authentification et autorisation admin | RLS et rôles `profiles` appliqués ; MFA sur le compte Supabase ; politique de mot de passe robuste |
| R-02 | **FAIBLE** | Contenu partagé et intégrité des données | Écritures limitées au staff par RLS ; validation applicative + contraintes SQL |
| R-03 | **MOYENNE** | En-têtes de sécurité à vérifier sur l'hébergement réel | Déployer la configuration et contrôler les en-têtes en ligne |
| R-04 | **MOYENNE** | Uploads Storage côté client et abus | Bucket limité aux MIME autorisés ; limite de taille ; surveiller l'usage ; pas d'antivirus |
| R-05 | **MOYENNE** | Formulaires publics exposés au spam | Insérer uniquement ; prévoir CAPTCHA / rate limiting / Edge Function |
| R-06 | **FAIBLE** | Données JSONB `site_content` non schématisées | Assainissement des URLs au rendu ; validation à l'écriture ; surveiller les tailles |
| R-07 | **FAIBLE** | Dépendances et chaîne d'approvisionnement | Rejouer `npm audit`, `npm ci`, `verify:security` en CI et avant production |
| R-08 | **FAIBLE** | CSP perfectible (`style-src 'unsafe-inline'`, `img-src https:`) | Restreindre progressivement ; auto-héberger les polices |
| R-09 | **INFORMATION** | Journalisation et surveillance | Utiliser `activity_log`, logs Supabase et supervision hébergeur |
| R-10 | **INFORMATION** | Protection des données personnelles (formulaires) | Information des visiteurs, minimisation, durée de conservation, accès staff uniquement |

## 2. Détail

### R-01 — Authentification et autorisation (FAIBLE après RLS)

**Mesures en place.** Supabase Auth (mots de passe hachés côté serveur, jetons
JWT gérés par le SDK). Le rôle (`admin`, `editor`, `viewer`) est stocké dans
`profiles` et contrôlé par les fonctions `is_admin()` / `is_staff()` utilisées
dans les politiques RLS. Le client ne fait qu'afficher/masquer l'interface ;
toute écriture est refusée par Postgres si le rôle n'est pas staff. Un compte
`viewer` est déconnecté immédiatement après connexion.

**Risques restants.**
- La clé `anon` est publique : la sécurité dépend entièrement des politiques RLS.
  Toute modification future des politiques doit être revue et testée.
- Un compte admin compromis permet de modifier tout le contenu et de supprimer
  des médias. La MFA doit être activée sur le compte propriétaire Supabase et les
  mots de passe admin doivent être robustes et uniques.
- La session Supabase est persistée dans le `localStorage` du navigateur admin
  (comportement par défaut du SDK). Un poste non verrouillé donne accès à la
  session.

**Recommandations.** Activer MFA, limiter le nombre de comptes admin, révoquer
les utilisateurs dans Authentication, verrouiller les postes d'administration,
ne jamais exposer `service_role`.

### R-02 — Intégrité et partage des contenus (FAIBLE)

Les contenus sont stockés dans `site_content` (JSONB par clé) et partagés entre
visiteurs. Les politiques n'autorisent l'écriture qu'au staff. Les triggers
horodatent et journalisent les modifications dans `activity_log`.

**Risques restants.** Le JSONB n'est pas contraint par un schéma strict : une
valeur mal formée enregistrée par un admin pourrait dégrader l'affichage. Les
URLs et médias sont assainis au rendu (`sanitizeExternalUrl`,
`sanitizeMediaUrl`), ce qui neutralise `javascript:` et `data:`. La validation
de formulaire admin reste perfectible (longueurs, types).

### R-03 — En-têtes de sécurité (MOYENNE tant que non vérifiés en ligne)

`public/_headers`, `vercel.json` et `deploy/nginx.conf.example` incluent CSP,
HSTS, XCTO, X-Frame-Options, Referrer-Policy, Permissions-Policy et cache.
La CSP autorise désormais `connect-src 'self' https://*.supabase.co wss://*.supabase.co`
pour les appels Supabase. Tant que l'hébergeur n'est pas configuré et contrôlé
avec `curl -I`, ces en-têtes ne sont pas garantis.

### R-04 — Téléversements Storage (MOYENNE)

Le client vérifie extension/MIME et 500 Mo, et le bucket `media` restreint les
MIME autorisés (`image/jpeg`, `image/png`, `image/webp`, `image/gif`,
`video/mp4`, `video/webm`, `application/pdf`). En revanche, il n'y a ni analyse
antivirus, ni validation par magic bytes côté serveur, ni quota par utilisateur
au-delà des limites du bucket. Un fichier malveillant reste servi depuis un
domaine Supabase en `Content-Type` déclaré ; les images ne sont pas exécutées
comme scripts, mais un PDF ou une vidéo doit être traité avec prudence.

**Recommandations.** Surveiller l'usage Storage, réduire la taille maximale si
possible, ne pas ouvrir les médias dans un contexte privilégié, envisager une
Edge Function de validation si les uploads deviennent publics/très nombreux.

### R-05 — Spam et abus des formulaires publics (MOYENNE)

Les politiques RLS permettent à `anon` d'insérer uniquement dans
`contact_messages`, `reports` et `newsletter_subscribers`, avec des contraintes
de longueur et de format (e-mail). Il n'y a pas de rate limiting ni de CAPTCHA :
un tiers peut soumettre massivement des messages ou des inscriptions.

**Recommandations.** Ajouter un CAPTCHA/honeypot et/ou une Edge Function avec
limitation par IP, surveiller les volumes, prévoir un nettoyage des données.

### R-06 — Contenu JSONB non validé structurellement (FAIBLE)

`getStoredData` vérifie grossièrement le type (tableau/objet) avant de retourner
la valeur. Une donnée corrompue peut provoquer des erreurs de rendu côté client.
Les URLs sont assainies aux points d'injection ; React échappe les textes.

**Recommandation.** Ajouter si nécessaire une validation par schéma (Zod ou
équivalent) à l'enregistrement et au chargement.

### R-07 — Dépendances (FAIBLE)

`npm audit` doit être rejoué avant chaque mise en production ; `@supabase/supabase-js`
ajoute des dépendances transitive. Automatiser `npm ci`, `npm run test:security`,
`npm run lint`, `npm run build`, `npm run verify:security` en CI.

### R-08 — CSP perfectible (FAIBLE)

`style-src 'unsafe-inline'` reste nécessaire aux styles inline React/Framer Motion.
`img-src` autorise `https:` (images externes des contenus et logos partenaires).
`media-src` autorise `https:` pour les vidéos Supabase Storage. Google Fonts
reçoit l'IP du visiteur (aucune donnée applicative). Recommandation : auto-héberger
les polices et restreindre `img-src`/`media-src` aux domaines réellement utilisés
(`*.supabase.co`, `flagcdn.com`, `upload.wikimedia.org`) à terme.

### R-09 — Journalisation et surveillance (INFORMATION)

`activity_log` journalise les modifications de contenu et est lisible par le
staff uniquement. Les logs Supabase (Auth, API, Storage) et de l'hébergeur
doivent être consultés en cas d'incident. Aucune alerte automatique n'est
configurée par défaut.

### R-10 — Données personnelles des formulaires (INFORMATION)

Les formulaires collectent nom, e-mail, sujet, message, catégorie de
signalement et e-mail newsletter. Les données sont lisibles uniquement par le
staff (RLS) et doivent être couvertes par la politique de confidentialité du
site. Prévoir une durée de conservation, un canal de suppression et ne pas y
saisir de données sensibles. La page `/politique-de-confidentialite` doit être
relue pour mentionner Supabase comme sous-traitant d'hébergement.

## 3. Verdict

Avec la migration SQL appliquée et la checklist de production complétée,
l'architecture Supabase lève les risques critiques de l'ancien mode local
(authentification cliente, contenu non partagé, formulaires factices). Les
risques résiduels principaux sont opérationnels : configuration des en-têtes,
spam des formulaires publics et gouvernance des comptes admin. Un déploiement
sans exécution de la migration (RLS absente) ou avec exposition de la clé
`service_role` serait en revanche critique et ne doit pas avoir lieu.
