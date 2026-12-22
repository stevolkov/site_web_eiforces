# Audit de sécurité — EIFORCES

> **Note de mise à jour (22 décembre 2026).** Cet audit est **historique** : il
> décrit l'état de l'application avant l'intégration Supabase (authentification
> PBKDF2 cliente, contenus en `localStorage`, formulaires factices). Ces points
> sont remplacés par Supabase Auth + RLS + Storage ; voir
> `docs/backend/SUPABASE_SETUP.md`, `SECURITY_REMAINING_RISKS.md` et la
> checklist `PRODUCTION_SECURITY_CHECKLIST.md` pour l'état actuel.

- **Date** : 22 décembre 2026
- **Périmètre** : application React/Vite EIFORCES (site vitrine public + portail d'administration frontend), dépendances, configuration de build et artefacts de production.
- **Version auditée** : commit `12ceadb` + modifications locales de durcissement (non commitées, non déployées).
- **Environnement d'exécution** : Windows/PowerShell, Node `v24.13.0`, npm `11.6.2`.
- **Méthode** : revue manuelle de l'intégralité des sources, recherche des sinks/sources dangereux (`href`, `src`, `dangerouslySetInnerHTML`, `innerHTML`, `eval`, `new Function`, `localStorage`, `fetch`, etc.), audit des dépendances (`npm audit`), inspection des fichiers de configuration et de déploiement, tests automatisés et contrôle du build de production.
- **Limites** : audit statique et tests locaux ; pas de test d'intrusion dynamique sur un hébergement réel, pas d'audit des en-têtes réellement servis par l'hébergeur (non déployé), pas de test navigateur automatisé E2E. Le skill Strix n'a pas été utilisé : il suppose un environnement Docker/LLM externe, contraire à la contrainte de non-transmission de données à un service externe supplémentaire.

## 1. Synthèse exécutive

L'application est un **site statique 100 % frontend** : aucun backend, aucune base de données, aucun cookie, aucune API applicative, aucun envoi réel de formulaire. Le contenu éditable par l'administration est stocké uniquement dans le `localStorage` du navigateur de l'administrateur et n'est pas partagé entre visiteurs. Le risque applicatif majeur ne vient donc pas d'une base de données ou d'une API, mais :

1. d'**identifiants administrateur codés en dur** et d'une **authentification cliente falsifiable** ;
2. d'**URLs administrables non validées** pouvant mener à une XSS (`javascript:`) ;
3. de l'**absence d'en-têtes de sécurité** et d'une configuration de déploiement durcie ;
4. de **dépendances vulnérables** et d'un `package-lock.json` désynchronisé.

### Bilan des constats

| Sévérité | Nombre | Corrigés | Résiduels / à conditionner |
|---|---:|---:|---:|
| CRITIQUE | 1 | 1 | 0 |
| ÉLEVÉE | 2 | 2 (dont 1 avec risque structurel résiduel documenté) | 0 bloquant côté code |
| MOYENNE | 3 | 3 (dont 1 dépend d'un déploiement réel) | 0 bloquant côté code |
| FAIBLE | 6 | 5 | 1 accepté (stockage local non validé) |
| INFORMATION | 2 | — | — |

**Verdict global : 🟠 PRÊT SOUS CONDITIONS.** Le code ne contient plus les failles critiques/élevées identifiées, mais l'authentification administrateur reste une protection **côté client non infalsifiable** et les en-têtes de sécurité ne seront actifs qu'après configuration de l'hébergeur. Voir `SECURITY_REMAINING_RISKS.md` et `PRODUCTION_SECURITY_CHECKLIST.md`. Si le portail admin doit protéger des données sensibles ou partagées, le verdict devient **🔴** : une authentification et une autorisation serveur sont alors indispensables.

## 2. Surface d'attaque et frontières de confiance

| Composant | Description | Données traitées | Confiance |
|---|---|---|---|
| Navigateur visiteur | Site public React Router | Contenu public statique | Non fiable |
| Navigateur administrateur | `/admin`, contenu éditable | Hash PBKDF2 (bundle), `sessionStorage` (jeton de session), `localStorage` (`eiforces_db_*`, compteur de verrouillage) | Non fiable (contrôlé par l'utilisateur) |
| Bundle statique | `dist/` servi par l'hébergeur | Code JS/CSS/HTML, images locales | Intégrité = hébergeur + HTTPS |
| Hébergement | Cloudflare Pages / Netlify (`_headers`), Vercel (`vercel.json`) ou Nginx (`deploy/nginx.conf.example`) | Réponses HTTP, en-têtes de sécurité | À configurer et vérifier |
| Services externes | Google Fonts, `flagcdn.com`, `upload.wikimedia.org`, images `https:` saisies par l'admin | Requêtes de ressources publiques | Tiers, aucune donnée applicative sensible envoyée |

### Données et actifs

- **Aucun secret serveur**, aucune clé d'API, aucun cookie, aucune donnée personnelle persistée côté application.
- **Mot de passe admin** : jamais stocké en clair dans le code ; seul un hash PBKDF2-SHA256 configurable via `VITE_ADMIN_PASSWORD_HASH` est intégré au bundle (donc public par nature — voir risques résiduels).
- **Contenu administrable** : stocké dans le navigateur de l'admin (`localStorage`), non partagé, perdu si le stockage est effacé.
- **Formulaires contact / newsletter / signalement** : état React local uniquement ; aucun envoi réseau.

## 3. Constats détaillés

### A-01 — CRITIQUE — Identifiants administrateur codés en dur et divulgués

- **Emplacement** : `src/pages/admin/AdminLogin.tsx` (version initiale).
- **Constat** : identifiants `admin` / `admin` en dur, comparaison directe, message d'erreur révélant l'indice `admin/admin`.
- **Impact** : accès administrateur immédiat à toute personne connaissant ou devinant les identifiants ; secret exposé dans le bundle et le dépôt ; confusion avec un vrai contrôle d'accès.
- **Référentiels** : OWASP Top 10 2021 A07 (Identification and Authentication Failures), A05 (Security Misconfiguration) ; CWE-798, CWE-259 ; ASVS V2.
- **Correction** : suppression totale des identifiants et de l'indice ; vérification PBKDF2-SHA256 via Web Crypto avec hash configuré par `.env.local` (généré par `npm run hash:admin`), messages d'erreur génériques. Voir `SECURITY_FIXES.md` §F-01.

### A-02 — ÉLEVÉE — Authentification et autorisation administrateur uniquement clientes et falsifiables

- **Emplacement** : `src/pages/admin/AdminLogin.tsx`, `src/pages/admin/AdminLayout.tsx` (version initiale).
- **Constat** : simple booléen `localStorage.eiforces_admin_auth = "true"`, sans expiration, sans jeton, sans limitation des tentatives, sans révocation, sans contrôle serveur. Toute personne peut poser ce booléen dans la console.
- **Impact** : contournement complet du portail admin côté navigateur ; si le portail protégeait des données sensibles, faille critique. Dans l'état actuel, l'impact est limité au navigateur de l'attaquant (le contenu admin n'est ni partagé ni envoyé à un serveur), mais l'illusion de sécurité reste dangereuse.
- **Référentiels** : OWASP Top 10 2021 A07, A01 (Broken Access Control) ; CWE-287, CWE-613, CWE-384 ; ASVS V2, V4 ; OWASP API Security Top 10 2023 — non applicable faute d'API (analogie API5 Broken Function Level Authorization pour la logique cliente).
- **Correction** : hash PBKDF2-SHA256 (600 000 itérations, sel 16 octets, comparaison en temps constant), session aléatoire 256 bits en `sessionStorage`, TTL 30 minutes avec déconnexion automatique, verrouillage 15 minutes après 5 échecs, purge de l'ancien marqueur `localStorage`, messages génériques. Voir `SECURITY_FIXES.md` §F-01.
- **Statut** : corrigé techniquement ; **risque structurel résiduel** : une protection purement cliente reste contournable par un utilisateur maîtrisant son navigateur. Documenté en R-01.

### A-03 — ÉLEVÉE — XSS potentielle via URLs et chemins administrables non validés

- **Emplacement** : `src/pages/ConcoursPage.tsx` (`href={c.url}`), `src/pages/MediathequePage.tsx` (`img src={g.src}`), `src/pages/ActualitesPage.tsx` (`n.image`), `src/components/home/DirectorIntro.tsx` et `Testimonial.tsx` (`texts.dg_photo`), `src/pages/AdminContent.tsx`, `src/pages/admin/AdminMedia.tsx`, `src/pages/OrganisationPage.tsx` (`tel:`/`mailto:` depuis `texts`).
- **Constat** : les champs `url`, `src`, `dg_photo`, `contact_phone`, `contact_email` sont éditables via l'admin et injectés directement dans des attributs `href`/`src`. Une valeur `javascript:alert(...)` dans `c.url` déclenche une XSS au clic (le contenu étant persisté dans `localStorage`, la charge est réexécutée). `data:` et URLs arbitraires pouvaient être injectés dans des images.
- **Impact** : exécution de script dans le navigateur de la victime (vol de session admin, altération du contenu), même si le contenu admin est local au navigateur — un admin compromis ou un contenu importé malveillant peut s'auto-injecter.
- **Référentiels** : OWASP Top 10 2021 A03 (Injection) ; CWE-79, CWE-83 ; ASVS V5.
- **Correction** : module central `src/security/url.ts` (`sanitizeExternalUrl`, `sanitizeMediaUrl`, `sanitizePhoneHref`, `sanitizeMailtoHref`) appliqué à tous les sinks ; seuls `http/https`, chemins internes sûrs, ancres simples et `blob:http(s)://` (uploads locaux) sont acceptés ; `javascript:`, `data:`, `vbscript:`, `//evil`, `/\evil`, caractères de contrôle et URLs avec identifiants sont rejetés. CSP `script-src 'self'` en défense en profondeur. Voir `SECURITY_FIXES.md` §F-02.

### A-04 — MOYENNE — Téléversement administrateur sans validation de type ni de taille

- **Emplacement** : `src/pages/admin/AdminMedia.tsx` (version initiale).
- **Constat** : acceptation de tout fichier, classification uniquement sur `file.type`, aucune limite de taille malgré l'interface annonçant « JPG, PNG, MP4, PDF (Max: 500Mo) », création d'`URL.createObjectURL` sans contrôle. Aucun envoi serveur (stockage local navigateur).
- **Impact** : saturation mémoire/stockage du navigateur admin, dépôt de fichiers inattendus (ex. SVG/HTML), confusion sur les formats supportés. Pas d'exécution serveur puisque rien n'est envoyé.
- **Référentiels** : OWASP Top 10 2021 A04 (Insecure Design), A05 ; CWE-434, CWE-400 ; ASVS V5, V12.
- **Correction** : liste blanche MIME + extension (JPG/JPEG/PNG/WEBP/GIF, MP4/WEBM, PDF), taille max 500 Mo, refus des fichiers vides, noms tronqués à 255 caractères, `URL.createObjectURL` limité aux photos, messages de refus, nettoyage de `navigator.clipboard` optionnel, `accept` du champ fichier aligné. Voir `SECURITY_FIXES.md` §F-03.
- **Limite** : contrôle côté client uniquement ; ne protège pas un futur backend d'upload (voir R-04).

### A-05 — MOYENNE — Absence d'en-têtes de sécurité et de configuration de déploiement durcie

- **Emplacement** : `index.html`, absence de configuration d'hébergement/CI.
- **Constat** : aucune CSP, HSTS, `X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, `Permissions-Policy`, `Cache-Control` ; site exposé au framing, au MIME sniffing et sans politique de contenu.
- **Impact** : défense en profondeur insuffisante contre XSS, clickjacking, fuites de référent, capture de périphériques ; cache potentiellement incohérent pour l'entrée SPA et `/admin`.
- **Référentiels** : OWASP Top 10 2021 A05 (Security Misconfiguration) ; CWE-693, CWE-1021 ; ASVS V14.
- **Correction** : CSP en balise `<meta>` injectée au build (`vite.config.ts`), meta `referrer`, `public/_headers` (Cloudflare Pages/Netlify), `vercel.json`, `deploy/nginx.conf.example` (TLS, redirection HTTPS, HSTS, en-têtes, cache, blocage des fichiers cachés, limitation des méthodes). Voir `SECURITY_FIXES.md` §F-04.
- **Statut** : configuration créée ; **activation et vérification sur l'hébergeur réel restent à faire** (R-03).

### A-06 — MOYENNE — Dépendances vulnérables, lockfile désynchronisé, dépendance inutilisée

- **Emplacement** : `package.json`, `package-lock.json`.
- **Constat** : `npm ci` échouait (`@emnapi/core@1.11.3` et `@emnapi/wasi-threads@1.2.3` absents du lockfile). `npm audit` initial remontait **9 vulnérabilités (2 modérées, 6 élevées, 1 critique)**, notamment via `browserslist`, `vite`, `react-router`, `postcss`, `nanoid`, `source-map-js`, `baseline-browser-mapping`. `clsx` déclaré mais importé nulle part.
- **Impact** : build non reproductible, exposition à des vulnérabilités connues de la chaîne de build et du runtime.
- **Référentiels** : OWASP Top 10 2021 A06 (Vulnerable and Outdated Components), A08 ; CWE-1104 ; ASVS V14.2.
- **Correction** : `npm install`, `npm audit fix`, suppression de `clsx` ; versions finales notables : `vite 8.4.5`, `react-router-dom 7.18.8`, `react 19.2.7`, `postcss 8.5.35`, `nanoid 3.3.20`, `source-map-js 1.3.0`. `npm ci` réel rejoué avec succès ; `npm audit` final : **0 vulnérabilité**.
- **Limite** : audit instantané, à rejouer en CI (R-06).

### A-07 — FAIBLE — Formulaires sans garde-fous complets et fonctionnalité d'envoi factice

- **Emplacement** : `src/components/layout/Footer.tsx`, `src/pages/ContactPage.tsx`.
- **Constat** : formulaire newsletter sans `onSubmit` (rechargement de page), champs sans `name`, `maxLength` ni `autoComplete` ; formulaire de contact sans `name`/`maxLength`/`autoComplete` sur certains champs et affichant « Message envoyé » sans aucun envoi réel ; bouton « Signaler » sans traitement.
- **Impact** : rechargement/perte de saisie, risque de fuite de données de formulaire dans l'URL ou l'historique si un `name` était ajouté sans `preventDefault`, mauvaise information de l'utilisateur. Aucune donnée n'est réellement transmise dans l'état actuel.
- **Référentiels** : OWASP Top 10 2021 A04, A05 ; CWE-20, CWE-472 ; ASVS V5.
- **Correction** : newsletter `onSubmit={(e) => e.preventDefault()}`, `type="submit"`, `name`, `required`, `maxLength={254}`, `autoComplete="email"`, `aria-label` ; champs contact `name`, `autoComplete`, `maxLength` (100 / 254 / 5000) ; le formulaire contact faisait déjà `preventDefault()` (vérifié et conservé). Aucun backend n'a été inventé.
- **Statut** : garde-fous ajoutés ; l'absence d'envoi réel est un risque fonctionnel/confiance documenté en R-05.

### A-08 — FAIBLE — Liens `target="_blank"` sans `noopener`

- **Emplacement** : `src/components/layout/Footer.tsx`, `src/components/home/Partners.tsx`, `src/pages/admin/AdminLayout.tsx`.
- **Constat** : `rel="noreferrer"` seul ou attribut `rel` absent.
- **Impact** : accès potentiel à `window.opener` (reverse tabnabbing) sur navigateurs anciens.
- **Référentiels** : CWE-1022, CWE-200 ; ASVS V5.
- **Correction** : `rel="noopener noreferrer"` sur les trois occurrences.

### A-09 — FAIBLE — Lien institutionnel en HTTP

- **Emplacement** : `src/content/site.ts` (`SITE.social.webOriginal`).
- **Constat** : `http://www.eiforces.gov.cm`.
- **Impact** : trafic potentiellement interceptable/altérable, mauvaise pratique.
- **Référentiels** : OWASP A02 (Cryptographic Failures) ; CWE-319.
- **Correction** : passage en `https://www.eiforces.gov.cm`.

### A-10 — FAIBLE — Fichiers d'environnement non ignorés par Git

- **Emplacement** : `.gitignore`.
- **Constat** : `.env` et variantes non listés ; risque de commit accidentel de secrets locaux.
- **Référentiels** : CWE-538, CWE-200 ; ASVS V14.
- **Correction** : ajout `.env`, `.env.*`, exception `!.env.example` ; création de `.env.example` sans secret réel ; script `hash:admin` à saisie masquée.

### A-11 — FAIBLE — Données `localStorage` non validées structurellement (accepté)

- **Emplacement** : `src/content/store.ts` (`getStoredData`).
- **Constat** : `JSON.parse` sans validation de schéma ni borne de taille ; un contenu corrompu ou forgé peut provoquer des erreurs de rendu (dates invalides, champs manquants) dans le navigateur de l'admin.
- **Impact** : déni de service local/plantage UI dans le navigateur de l'utilisateur lui-même ; pas d'exécution de code car React échappe les textes et les URLs sont assainies aux sinks.
- **Référentiels** : CWE-20, CWE-502 (contexte limité) ; ASVS V5.
- **Statut** : **accepté en l'état** (risque faible, stockage local non partagé). Recommandation : validation de schéma (ex. Zod) si le stockage devient partagé/backend.

### A-12 — FAIBLE — Absence de tests de sécurité automatisés et de vérification du build

- **Constat** : aucun script de test, aucune vérification que le build ne contient pas de secrets/source maps/CSP.
- **Impact** : régressions silencieuses possibles lors des évolutions.
- **Correction** : `tests/security.test.ts` (9 tests, runner natif Node 24), `scripts/verify-security-build.mjs`, scripts npm `test:security`, `verify:security`, `hash:admin`. Voir `SECURITY_TESTS.md`.

### A-13 — INFORMATION — Points positifs constatés

- Aucun `dangerouslySetInnerHTML`, `innerHTML`, `eval(`, `new Function`, `document.write`, `postMessage` ou `window.open` dans les sources (hors commentaire de `url.ts`).
- Aucun `fetch`/XHR/API applicative, aucun cookie, aucun stockage de mot de passe en clair, aucun secret cloud.
- `sourcemap: false` explicite dans `vite.config.ts` ; aucune source map dans `dist`.
- Aucun formulaire ne transmet de données à un tiers ; aucune donnée supplémentaire n'a été ajoutée vers l'extérieur.
- Le build de production ne contient plus `admin/admin` ni l'ancien marqueur d'authentification (vérifié par script et recherche manuelle).

### A-14 — INFORMATION — Limites fonctionnelles préexistantes du portail admin

- Les photos téléversées utilisent des `blob:` URLs stockées dans `localStorage` : elles deviennent invalides après rechargement de la page (comportement préexistant, liaison de l'image au document navigateur).
- Le contenu admin reste local au navigateur et n'est jamais partagé entre visiteurs ; toute persistance multi-postes nécessiterait un backend (hors périmètre de la stack).
- 500 Mo par fichier est une limite d'interface ; un navigateur admin peut malgré tout subir une pression mémoire avec de très gros fichiers.

## 4. Référentiels OWASP / ASVS — synthèse

| Référentiel | Sujets concernés | Évaluation |
|---|---|---|
| OWASP Top 10 2021 A01 | Contournement du contrôle d'accès admin client | Amélioré, risque résiduel structurel (R-01) |
| A02 | HTTPS, HSTS, lien HTTP | Configuré côté application ; HSTS à vérifier à l'hébergement |
| A03 | XSS via URLs administrables | Sinks assainis + CSP |
| A04 | Validation d'upload, formulaires, conception | Upload encadré, formulaires durcis ; pas de backend |
| A05 | Configuration, en-têtes, CSP | Fichiers créés, vérification live requise |
| A06 | Dépendances et chaîne d'approvisionnement | 0 vulnérabilité connue à date, lockfile synchronisé |
| A07 | Authentification | Identifiants en dur supprimés, PBKDF2/session/verrouillage ; pas de frontière serveur |
| A08 | Intégrité build/approvisionnement | `npm ci` reproductible, source maps désactivées ; SRI/CD sobre non ajouté |
| A09 | Journalisation/surveillance | Sans objet côté application statique ; logs d'hébergement à prévoir |
| A10 | SSRF | Non applicable (aucune requête serveur) |
| API Security Top 10 2023 | API inexistantes | Non applicable — l'unique logique « admin » est cliente (voir R-01) |
| ASVS 4.0.3 | V2 (auth), V4 (accès), V5 (validation), V8 (données), V14 (config) | Plusieurs exigences satisfaites au niveau frontend ; conformité complète impossible sans backend pour la gestion des sessions/autorisations |

## 5. Conclusion

Les vulnérabilités **critique** et **élevées** identifiées dans le code ont été corrigées par des mesures de durcissement vérifiées (suppression des identifiants en dur, assainissement central des URLs, CSP/en-têtes, dépendances à jour, validation des uploads). Le **risque structurel** lié à une authentification frontend sans backend demeure et doit être accepté explicitement (usage local/trusted device, aucune donnée sensible) ou traité par la mise en place d'une authentification serveur. Les en-têtes de production doivent être activés et vérifiés sur l'hébergement choisi. Voir `SECURITY_FIXES.md`, `SECURITY_TESTS.md`, `SECURITY_REMAINING_RISKS.md` et `PRODUCTION_SECURITY_CHECKLIST.md`.
