# Corrections de sécurité appliquées — EIFORCES

> **Note de mise à jour (22 décembre 2026).** Document **historique** portant sur
> l'audit pré-Supabase. L'authentification PBKDF2 cliente, le stockage local et
> les formulaires factices décrits ci-dessous ont été remplacés par Supabase
> (Auth, RLS, Storage) ; voir `docs/backend/SUPABASE_SETUP.md`.

- **Date** : 22 décembre 2026
- **Périmètre** : durcissement du code source, des dépendances, du build et des configurations de déploiement.
- **Contraintes respectées** : design et expérience utilisateur globalement inchangés, aucune fonctionnalité métier supprimée, aucune donnée supprimée, aucun changement de stack, aucun déploiement/push, aucun secret réel, aucune donnée transmise à un service externe supplémentaire, aucune protection désactivée.
- **État Git** : modifications locales uniquement (aucun commit, aucun push). `package-lock.json` a été resynchronisé par `npm install`.

## F-01 — Remplacement des identifiants en dur et de l'authentification `localStorage`

### Fichiers

- **Ajout** `src/security/auth.ts`
- **Ajout** `scripts/generate-admin-hash.mjs`
- **Ajout** `.env.example`
- **Modifié** `src/pages/admin/AdminLogin.tsx`
- **Modifié** `src/pages/admin/AdminLayout.tsx`
- **Modifié** `.gitignore`

### Avant

- `AdminLogin.tsx` comparait `username === "admin" && password === "admin"` et affichait un message contenant l'indice `admin/admin`.
- La connexion écrivait `localStorage.setItem("eiforces_admin_auth", "true")`.
- `AdminLayout.tsx` lisait ce simple booléen, sans expiration, ni jeton, ni limitation des tentatives, ni déconnexion automatique.
- `.env` n'était pas ignoré par Git.

### Après

- **Suppression totale** des identifiants en dur et de l'indice. En l'absence de configuration valide, le portail affiche « Le portail d'administration n'est pas configuré sur cet environnement. » et refuse la connexion.
- **Configuration par variables d'environnement** (build Vite) :
  - `VITE_ADMIN_USERNAME` : nom d'utilisateur ;
  - `VITE_ADMIN_PASSWORD_HASH` : hash au format `pbkdf2_sha256$<itérations>$<sel_base64>$<hash_base64>`.
- **Génération du hash** : `npm run hash:admin` (`scripts/generate-admin-hash.mjs`).
  - Saisie masquée si terminal interactif (pas d'écho), ou lecture stdin si pipe.
  - Refuse un mot de passe de moins de 12 caractères ou de plus de 256 caractères.
  - 600 000 itérations PBKDF2-HMAC-SHA256, sel aléatoire de 16 octets, dérivation 32 octets.
  - N'écrit jamais le mot de passe sur stdout.
- **Vérification** (`src/security/auth.ts`) :
  - `parsePasswordHash` impose le préfixe `pbkdf2_sha256`, des itérations bornées (100 000 à 1 000 000), un sel ≥ 16 octets et un hash de 32 octets ;
  - `hashPassword` / `verifyPassword` utilisent Web Crypto (`crypto.subtle.deriveBits`, PBKDF2 SHA-256, 256 bits) ;
  - comparaison du hash en temps constant ;
  - la dérivation PBKDF2 est exécutée même si le nom d'utilisateur est incorrect ou l'entrée invalide (réduction des fuites temporelles) ;
  - identifiant limité à 128 caractères, mot de passe à 256.
- **Session** :
  - jeton aléatoire de 32 octets (base64url) généré par `crypto.getRandomValues` ;
  - stockage dans `sessionStorage` sous `eiforces_admin_session` (et non plus `localStorage`), donc limité à l'onglet et effacé à la fermeture ;
  - TTL de 30 minutes, validation de forme/date/plage à chaque lecture, suppression si invalide ou expirée ;
  - `AdminLayout` programme la déconnexion automatique à l'expiration et purge l'ancien marqueur `eiforces_admin_auth` du `localStorage` ;
  - déconnexion manuelle : suppression de la session + purge de l'ancien marqueur + redirection vers `/admin/login`.
- **Limitation des tentatives** :
  - 5 échecs consécutifs déclenchent un verrouillage de 15 minutes (état dans `localStorage` sous `eiforces_admin_lockout`) ;
  - message générique « Identifiants incorrects. » puis mention du verrouillage ;
  - compteur remis à zéro après succès ou après expiration.
- **Messages** : aucun indice sur les identifiants, sur l'existence du compte ou sur la cause exacte (hors configuration absente, nécessaire au diagnostic de déploiement).
- **Robustesse** : `authenticateAdmin` accepte des options injectables (`env`, `localStore`, `sessionStore`, `now`) pour les tests, sans modifier le comportement de production.
- **`.gitignore`** : ajout de `.env`, `.env.*`, avec exception `!.env.example`.
- **`.env.example`** : documente les deux variables avec un hash factice `REMPLACER_...`, sans secret réel.

### Risque résiduel

Une authentification exécutée uniquement dans le navigateur reste contournable (hash présent dans le bundle, `sessionStorage` modifiable, verrouillage effaçable). Cette mesure supprime les identifiants en clair et relève fortement la barrière, mais **ne remplace pas une authentification serveur**. Voir `SECURITY_REMAINING_RISKS.md` R-01.

## F-02 — Assainissement central des URLs et liens administrables

### Fichiers

- **Ajout** `src/security/url.ts`
- **Modifié** `src/pages/ConcoursPage.tsx`
- **Modifié** `src/pages/MediathequePage.tsx`
- **Modifié** `src/pages/ActualitesPage.tsx`
- **Modifié** `src/components/home/DirectorIntro.tsx`
- **Modifié** `src/components/home/Testimonial.tsx`
- **Modifié** `src/pages/OrganisationPage.tsx`
- **Modifié** `src/pages/admin/AdminContent.tsx`
- **Modifié** `src/pages/admin/AdminMedia.tsx`

### Fonctions ajoutées (`src/security/url.ts`)

| Fonction | Usage | Accepte | Refuse (retourne le fallback) |
|---|---|---|---|
| `sanitizeExternalUrl` | Liens externes/internes (`c.url`) | `https:`, `http:`, chemins commençant par `/` sans `//` ni `/\`, ancres `#...` simples | `javascript:`, `data:`, `vbscript:`, caractères de contrôle, `//evil`, `/\evil`, URLs avec `user:pass@`, valeurs non chaînes |
| `sanitizeMediaUrl` | `src` d'images/médias (`g.src`, `n.image`, `dg_photo`, `item.src`, uploads) | Chemins internes sûrs, `https:`, `http:`, `blob:http(s)://...` | `data:`, `javascript:`, `blob:javascript:`, `//evil`, caractères de contrôle, URLs avec identifiants |
| `sanitizePhoneHref` | Liens `tel:` dynamiques | Chiffres, `+`, `(`, `)`, `.`, `-`, espaces ; au moins 3 chiffres | Chaînes vides, caractères de contrôle, texte sans chiffres suffisants (`javascript:alert(1)` → `#`) |
| `sanitizeMailtoHref` | Liens `mailto:` dynamiques | Adresse e-mail au format raisonnable | Retours ligne/contrôle (`\r\nBcc:`), schémas, valeurs invalides |

### Application aux sinks

- `ConcoursPage.tsx` : `href={sanitizeExternalUrl(c.url)}`.
- `MediathequePage.tsx` : `safeSrc = sanitizeMediaUrl(g.src)` ; placeholder neutre si URL refusée.
- `ActualitesPage.tsx` : `sanitizeMediaUrl(n.image)` avant affichage.
- `DirectorIntro.tsx` / `Testimonial.tsx` : `sanitizeMediaUrl(texts.dg_photo, "/images/gouvernance/dg_gb_eiforces.jpg")`.
- `OrganisationPage.tsx` : `sanitizePhoneHref(texts.contact_phone)` et `sanitizeMailtoHref(texts.contact_email)`.
- `AdminContent.tsx` : prévisualisation d'image via `sanitizeMediaUrl(item.src)`.
- `AdminMedia.tsx` : affichage et copie de lien via `sanitizeMediaUrl`.

### Défense en profondeur

- CSP `script-src 'self'` ajoutée au build (voir F-04) : même en cas de régression sur un sink, les scripts inline et `javascript:` sont bloqués par le navigateur (hors `unsafe-inline` qui n'est pas accordé aux scripts).
- Aucun `dangerouslySetInnerHTML`/`innerHTML` introduit ou présent.

## F-03 — Validation des téléversements dans la médiathèque admin

### Fichier modifié : `src/pages/admin/AdminMedia.tsx`

- **Avant** : acceptation de tout fichier, type déterminé par simple inclusion de `image`/`video` dans `file.type` (tout le reste en `document`), aucune limite de taille, `title` non borné.
- **Après** :
  - taille maximale `500 * 1024 * 1024` octets (500 Mo), fichiers vides refusés ;
  - liste blanche couplée **MIME + extension** :
    - photo : `image/jpeg`, `image/png`, `image/webp`, `image/gif` + `.jpg/.jpeg/.png/.webp/.gif` ;
    - vidéo : `video/mp4`, `video/webm` + `.mp4/.webm` ;
    - document : `application/pdf` + `.pdf` ;
  - fichiers refusés listés à l'utilisateur dans un message explicite ;
  - `title` et `name` tronqués à 255 caractères ;
  - `URL.createObjectURL` limité aux photos (comportement préexistant conservé) ;
  - `accept` du champ fichier aligné sur la liste blanche ;
  - `navigator.clipboard?.writeText(...)` protégé par optional chaining et `.catch` ;
  - affichage et copie protégés par `sanitizeMediaUrl`.
- **Hors périmètre** : aucun stockage serveur n'existe ; ces contrôles sont côté client et ne remplacent pas une validation serveur si un upload réel est ajouté ultérieurement.

## F-04 — En-têtes de sécurité, CSP et configurations de déploiement

### Fichiers

- **Modifié** `vite.config.ts`
- **Modifié** `index.html`
- **Ajout** `public/_headers`
- **Ajout** `vercel.json`
- **Ajout** `deploy/nginx.conf.example`

### Détails

- **`vite.config.ts`** :
  - plugin `inject-production-csp` appliqué uniquement au build (`apply: 'build'`) : injecte une balise `<meta http-equiv="Content-Security-Policy">` dans `dist/index.html` ;
  - politique : `default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com data:; img-src 'self' data: blob: https:; media-src 'self' blob: https:; connect-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'` ;
  - directives volontairement omises de la balise meta (non applicables/à risque en meta) : `frame-ancestors`, `upgrade-insecure-requests` ; elles figurent dans les en-têtes HTTP des configurations d'hébergement ;
  - `build.sourcemap: false` explicite.
- **`index.html`** : ajout `<meta name="referrer" content="strict-origin-when-cross-origin" />`.
- **`public/_headers`** (Cloudflare Pages / Netlify) :
  - CSP complète avec `frame-ancestors 'none'` et `upgrade-insecure-requests` ;
  - `Strict-Transport-Security: max-age=31536000; includeSubDomains; preload` ;
  - `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin` ;
  - `Permissions-Policy` restrictif (caméra, micro, géolocalisation, paiement, USB, etc. désactivés) ;
  - `Cross-Origin-Opener-Policy: same-origin`, `Cross-Origin-Resource-Policy: same-origin`, `X-Permitted-Cross-Domain-Policies: none`, `X-DNS-Prefetch-Control: off` ;
  - cache immutable 1 an pour `/assets/*`, `no-cache` pour `/index.html`, `no-store` pour `/admin/*`.
- **`vercel.json`** : mêmes en-têtes + rewrite SPA `/(.*) → /index.html` + règles de cache.
- **`deploy/nginx.conf.example`** : exemple complet TLS 1.2/1.3, redirection 80→443, `server_tokens off`, HSTS, CSP et autres en-têtes, `client_max_body_size 1m`, blocage `location ~ /\.(?!well-known)`, `limit_except GET HEAD`, fallback SPA, cache des assets. Les chemins de certificats et le domaine sont des placeholders à adapter (fichier `.example`, non actif tel quel).

### Compatibilité CSP vérifiée par lecture de code

- Google Fonts : `fonts.googleapis.com` (CSS) et `fonts.gstatic.com` (polices), `data:` pour les polices.
- Images externes : `https:` (flagcdn, wikimedia, URLs admin https) + `blob:` et `data:` (icônes/favicon éventuels).
- Scripts : uniquement des modules locaux générés par Vite, aucun script inline.
- Styles : Tailwind compile en CSS externe, mais React utilise des styles inline (`style={{...}}`, transitions framer-motion) → `'unsafe-inline'` requis pour `style-src` uniquement.
- Aucun appel réseau applicatif → `connect-src 'self'`.
- Formulaires sans action distante → `form-action 'self'`.

## F-05 — Dépendances et chaîne d'approvisionnement

### Fichiers modifiés : `package.json`, `package-lock.json`

- `npm install` pour resynchroniser le lockfile (échec initial de `npm ci`).
- `npm audit fix` : mise à jour de `vite` (8.1.4 → 8.4.5), `react-router-dom`/`react-router` (7.18.1 → 7.18.8), `postcss` (8.5.16 → 8.5.35), `nanoid` (3.3.15 → 3.3.20), `source-map-js` (1.2.1 → 1.3.0), `browserslist` (4.28.5 → 4.30.0), `baseline-browser-mapping` (2.10.42 → 2.11.46), `postcss-selector-parser` (6.1.4 → 6.1.6), `picomatch` (4.0.5 → 4.0.7), `rolldown` (1.1.5 → 1.5.1), `lightningcss` (1.32.0 → 1.33.0), etc.
- Suppression de la dépendance inutilisée `clsx`.
- Résultat : **0 vulnérabilité** (`npm audit --audit-level=moderate`), `npm ci` reproductible.
- Scripts ajoutés dans `package.json` :
  - `hash:admin` → `node scripts/generate-admin-hash.mjs` ;
  - `test:security` → `node --test tests/security.test.ts` ;
  - `verify:security` → `node scripts/verify-security-build.mjs`.

## F-06 — Durcissement des formulaires et des liens

### Fichiers modifiés

- `src/components/layout/Footer.tsx` :
  - formulaire newsletter : `onSubmit={(e) => e.preventDefault()}`, `type="submit"`, `name="newsletter-email"`, `required`, `maxLength={254}`, `autoComplete="email"`, `aria-label` ; le bouton ne déclenche plus de rechargement de page ;
  - liens sociaux : `rel="noopener noreferrer"` (au lieu de `noreferrer` seul).
- `src/pages/ContactPage.tsx` :
  - `name`, `autoComplete` et `maxLength` ajoutés (nom 100, e-mail 254, message 5000) ;
  - `preventDefault()` déjà présent vérifié et conservé ; aucun envoi réseau.
- `src/components/home/Partners.tsx` : `rel="noopener noreferrer"`.
- `src/pages/admin/AdminLayout.tsx` : lien site public avec `rel="noopener noreferrer"`.
- `src/content/site.ts` : `webOriginal` passé en `https://www.eiforces.gov.cm`.

## F-07 — Tests et vérification automatique du build

### Fichiers ajoutés

- `tests/security.test.ts` — 9 tests couvrant l'assainissement des URLs/liens, PBKDF2, le parsing des hash, les sessions et le verrouillage des tentatives.
- `scripts/verify-security-build.mjs` — vérifie dans `dist/` : présence de la CSP `<meta>` et de ses directives clés, meta referrer, présence de `_headers` et des en-têtes attendus, absence de source maps, absence d'anciens identifiants codés en dur (`username === "admin"`, `password === "admin"`, `Indice: admin/admin`) et absence d'écriture de l'ancien marqueur `localStorage`.

## F-08 — Documentation

- Ajout des 5 rapports dans `docs/security/` :
  - `SECURITY_AUDIT.md`, `SECURITY_FIXES.md`, `SECURITY_TESTS.md`, `SECURITY_REMAINING_RISKS.md`, `PRODUCTION_SECURITY_CHECKLIST.md`.

## Récapitulatif des fichiers

| Type | Fichiers |
|---|---|
| Ajoutés | `src/security/url.ts`, `src/security/auth.ts`, `scripts/generate-admin-hash.mjs`, `scripts/verify-security-build.mjs`, `tests/security.test.ts`, `.env.example`, `public/_headers`, `vercel.json`, `deploy/nginx.conf.example`, `docs/security/*.md` |
| Modifiés | `package.json`, `package-lock.json`, `.gitignore`, `index.html`, `vite.config.ts`, `src/content/site.ts`, `src/pages/admin/AdminLogin.tsx`, `src/pages/admin/AdminLayout.tsx`, `src/pages/admin/AdminContent.tsx`, `src/pages/admin/AdminMedia.tsx`, `src/pages/ConcoursPage.tsx`, `src/pages/MediathequePage.tsx`, `src/pages/ActualitesPage.tsx`, `src/pages/OrganisationPage.tsx`, `src/pages/ContactPage.tsx`, `src/components/layout/Footer.tsx`, `src/components/home/Partners.tsx`, `src/components/home/DirectorIntro.tsx`, `src/components/home/Testimonial.tsx` |
| Supprimés | Aucun fichier source ; dépendance `clsx` retirée de `package.json`/lockfile |
| Non modifiés volontairement | Design global, routes, contenu métier, stockage `localStorage` existant (format conservé), structure de la stack |

## Vérifications finales (résumé)

| Commande | Résultat |
|---|---|
| `npm ci --no-audit --no-fund` | Succès (113 paquets installés) |
| `npm run test:security` | 9/9 tests réussis |
| `npx tsc -b` | 0 erreur |
| `npm run lint` | 0 erreur, 2 avertissements préexistants (`exhaustive-deps` dans `useHashScroll.ts` et `FormationsPage.tsx`) |
| `npm run build` | Succès (2229 modules, Vite 8.4.5, `dist/index.html` 1,56 kB, CSS 52,31 kB, JS 574,86 kB) |
| `npm run verify:security` | OK — 25 fichiers vérifiés, CSP/en-têtes présents, aucune source map, aucun identifiant codé en dur |
| `npm audit --audit-level=moderate` | 0 vulnérabilité |
| Smoke test `npm run preview` | `/` 200, `/admin/login` 200 (fallback SPA), asset JS 200, meta CSP et referrer présentes |

Détail des preuves et limites : `SECURITY_TESTS.md`.
