# Tests et vérifications de sécurité — EIFORCES

> **Note de mise à jour (22 décembre 2026).** Les résultats ci-dessous portent
> sur l'audit pré-Supabase. La suite actuelle (`npm run test:security`) couvre
> l'assainissement des URLs, la validation des formulaires, le nettoyage des
> noms de fichiers Storage et les politiques RLS du schéma Supabase.

- **Date d'exécution** : 22 décembre 2026
- **Environnement** : Windows/PowerShell, Node `v24.13.0`, npm `11.6.2`.
- **État du dépôt au moment des tests** : modifications locales non commitées, aucun déploiement.
- **Principe** : seuls les tests réellement exécutés sont reportés ci-dessous ; les limites sont explicitées en fin de document.

## 1. Résumé des résultats

| # | Vérification / commande | Résultat final | Preuve |
|---|---|---|---|
| 1 | `npm ci --no-audit --no-fund` | ✅ Succès | `added 113 packages in 26s` — lockfile reproductible |
| 2 | `npm run test:security` | ✅ 9/9 réussis | `tests 9 / pass 9 / fail 0` (~1,36 s) |
| 3 | `npx tsc -b` | ✅ 0 erreur | Aucune sortie d'erreur |
| 4 | `npm run lint` | ✅ 0 erreur, 2 avertissements préexistants | `oxlint` : `useHashScroll.ts:18`, `FormationsPage.tsx:26` (`react-hooks/exhaustive-deps`) |
| 5 | `npm run build` | ✅ Succès | Vite 8.4.5, 2229 modules, `dist/index.html` 1,56 kB, CSS 52,31 kB, JS 574,86 kB |
| 6 | `npm run verify:security` | ✅ OK | 25 fichiers vérifiés, CSP/en-têtes présents, aucune source map, aucun identifiant codé en dur |
| 7 | `npm audit --audit-level=moderate` | ✅ 0 vulnérabilité | `found 0 vulnerabilities` |
| 8 | `npm audit --omit=dev --json` | ✅ 0 vulnérabilité | `audit_omitdev_total=0` (0 critical/high/moderate/low/info) |
| 9 | Smoke test HTTP `npm run preview` | ✅ OK | `/` = 200, `/admin/login` = 200 (fallback SPA), asset JS = 200, meta CSP et referrer présentes |
| 10 | Test d'injection des variables d'environnement au build | ✅ OK | Un utilisateur factice `audit-test-user` apparaît dans un build temporaire `dist-check`, puis nettoyé |
| 11 | Script `hash:admin` | ✅ OK | Mot de passe court refusé (`exit=1`) ; phrase de test ≥ 12 caractères produit un hash `pbkdf2_sha256$600000$…` (aucun secret réel utilisé) |
| 12 | Revue statique des sinks dangereux | ✅ OK | Aucun `dangerouslySetInnerHTML`, `innerHTML`, `eval(`, `new Function`, `document.write`, `postMessage`, `window.open` dans les sources (seule occurrence : commentaire dans `url.ts`) |
| 13 | Liens `target="_blank"` | ✅ OK | 3 occurrences (`Footer.tsx`, `Partners.tsx`, `AdminLayout.tsx`) toutes avec `rel="noopener noreferrer"` |
| 14 | Recherche d'identifiants en dur | ✅ OK | Plus de `admin/admin` ni d'indice dans les sources ni dans le bundle (vérifié par `verify:security`) |

## 2. Détail des tests unitaires (`tests/security.test.ts`)

Commande : `npm run test:security` → `node --test tests/security.test.ts` (runner natif Node 24, type stripping TypeScript, aucune dépendance de test ajoutée).

| Test | Ce qui est vérifié | Résultat |
|---|---|---|
| `sanitizeExternalUrl accepte les liens légitimes` | `https://`, `http://`, chemin interne `/actualites`, ancre `#annonces`, chaîne vide → `#` | ✅ |
| `sanitizeExternalUrl bloque les schémas dangereux` | `javascript:`, casse mixte `JaVaScRiPt:`, caractère de contrôle `\n`, `data:text/html`, `vbscript:`, `//evil.example`, `/\evil.example`, `https://user:pass@…` → `#` | ✅ |
| `sanitizeMediaUrl autorise images locales, https et blob, refuse data/javascript` | `/images/a.jpg`, `https://cdn…`, `blob:https://…`, `blob:http://localhost:5173/…` acceptés ; `blob:javascript:…`, `javascript:`, `data:image/svg+xml…`, `//evil.example`, fallback | ✅ |
| `sanitizePhoneHref et sanitizeMailtoHref filtrent les caractères dangereux` | Téléphone formaté accepté ; `javascript:alert(1)` → `#` ; chaîne vide → `#` ; e-mail valide → `mailto:` ; injection `\r\nBcc:` → `#` ; `javascript:` → `#` | ✅ |
| `PBKDF2 : génération, format et vérification` | `hashPassword` (100 000 itérations pour le test), préfixe/format, sel 16 octets, hash 32 octets, bon mot de passe `true`, mauvais `false` | ✅ |
| `parsePasswordHash rejette les formats faibles ou corrompus` | Chaîne vide, 1 000 itérations (sous le seuil), base64 invalide, algorithme `md5` → `null` | ✅ |
| `Session : création, expiration et validation de forme` | Jeton + TTL, session valide à `now`, invalide à l'expiration, jeton trop court, expiration hors plage, `null` | ✅ |
| `Configuration admin : refuse l'absence ou un hash invalide` | Variables absentes → `null`, hash `"admin"` → `null`, itérations faibles → `null` | ✅ |
| `authenticateAdmin : succès, échec, verrouillage après 5 tentatives` | Environnement non configuré → `not_configured` ; bons identifiants → session écrite dans `sessionStorage`, pas de compteur d'échec ; 5 échecs → `invalid` puis `locked` avec `retryAfterMs > 0` ; après 15 min + 1 s → succès à nouveau (stores mémoire injectés) | ✅ |

Sortie finale :

```
✔ sanitizeExternalUrl accepte les liens légitimes
✔ sanitizeExternalUrl bloque les schémas dangereux
✔ sanitizeMediaUrl autorise images locales, https et blob, refuse data/javascript
✔ sanitizePhoneHref et sanitizeMailtoHref filtrent les caractères dangereux
✔ PBKDF2 : génération, format et vérification
✔ parsePasswordHash rejette les formats faibles ou corrompus
✔ Session : création, expiration et validation de forme
✔ Configuration admin : refuse l'absence ou un hash invalide
✔ authenticateAdmin : succès, échec, verrouillage après 5 tentatives
ℹ tests 9
ℹ suites 0
ℹ pass 9
ℹ fail 0
```

## 3. Vérification du build de production (`scripts/verify-security-build.mjs`)

Commande : `npm run build` puis `npm run verify:security`.

Le script échoue (code de sortie 1) si l'un des contrôles suivants n'est pas satisfait :

- `dist/index.html` contient une balise `<meta http-equiv="Content-Security-Policy">` ;
- les directives `default-src 'self'`, `script-src 'self'`, `object-src 'none'`, `base-uri 'self'`, `form-action 'self'` sont présentes ;
- la meta `referrer` vaut `strict-origin-when-cross-origin` ;
- `dist/_headers` existe et contient `Content-Security-Policy:`, `Strict-Transport-Security:`, `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy:`, `Permissions-Policy:`, `frame-ancestors 'none'` ;
- aucun fichier `.map` (source maps) dans `dist/` ;
- le bundle JS ne contient pas `username === "admin"`, `username === 'admin'`, `password === "admin"`, `password === 'admin'`, `Indice: admin/admin`, ni d'écriture de l'ancien marqueur `localStorage("eiforces_admin_auth")`.

Résultat observé :

```
> node scripts/verify-security-build.mjs
OK — 25 fichiers vérifiés, CSP/en-têtes présents, aucune source map, aucun identifiant codé en dur.
```

## 4. Smoke test HTTP local

Démarrage de `npm run preview -- --port 4173 --strictPort`, requêtes PowerShell `Invoke-WebRequest`, puis arrêt du serveur (port vérifié libéré) :

```
root=200 csp_meta=True referrer_meta=True
admin_login=200 spa_fallback=True
asset=/assets/index-B-2ONRPJ.js status=200 bytes=574869
port_free=True
```

- `/` sert l'application avec la CSP injectée et la meta referrer.
- `/admin/login` renvoie le fallback SPA (`<div id="root">`).
- L'asset JS principal est servi correctement.

**Important** : `vite preview` ne lit pas `public/_headers` et n'applique pas `vercel.json`/`nginx.conf.example`. Ce test valide le contenu de `dist/`, pas les en-têtes HTTP réels d'un hébergement de production. La vérification des en-têtes en ligne reste à faire (voir `PRODUCTION_SECURITY_CHECKLIST.md`).

## 5. Tests de configuration et d'outillage

### Injection des variables admin au build

Un build temporaire vers `dist-check` avec `VITE_ADMIN_USERNAME=audit-test-user` et un hash factice valide a confirmé que Vite injecte bien les variables dans l'objet `import.meta.env` remplacé au build : `audit-test-user` est présent dans le bundle généré. Le dossier temporaire et les variables d'environnement ont été supprimés immédiatement après. Aucun identifiant réel n'a été utilisé.

### Génération de hash (`npm run hash:admin`)

- Mot de passe de test `Phrase-de-test-2026!` piped sur stdin → ligne `VITE_ADMIN_PASSWORD_HASH=pbkdf2_sha256$600000$…` (format conforme) ; le mot de passe n'apparaît pas dans la sortie.
- Mot de passe `short` → message « Le mot de passe doit contenir au moins 12 caractères. » et `exit=1`.

### Audit initial (avant corrections) et incidents de banc

Pour mémoire et traçabilité :

- `npm ci` initial a échoué (`EUSAGE`) car `package-lock.json` était désynchronisé (`@emnapi/core@1.11.3`, `@emnapi/wasi-threads@1.2.3` manquants) ; résolu par `npm install` puis `npm audit fix`, et `npm ci` final réussi.
- `npm audit` initial relevait **9 vulnérabilités** (2 modérées, 6 élevées, 1 critique) ; `npm audit` final : **0**.
- Un premier essai de `npm run build` a échoué sur une allocation mémoire du processus Node (`FATAL ERROR: Zone Allocation failed - process out of memory`) dans cet environnement Windows ; les builds suivants (après corrections TypeScript puis `npm ci`) ont tous réussi sans changer la configuration mémoire.
- Les tests ont détecté puis permis de corriger un comportement trop permissif de `sanitizePhoneHref` (`javascript:alert(1)` produisait `tel:alert1`), désormais rejeté (`#`) avec exigence d'au moins 3 chiffres ; et une erreur de typage `Uint8Array<ArrayBufferLike>` vs `BufferSource` dans `auth.ts`, corrigée.

## 6. Ce qui n'a pas été testé

- **Pas de test E2E navigateur** (Playwright/Cypress non installés, pas de nouvelle stack ajoutée) : le parcours de connexion admin, la déconnexion automatique après 30 min et les erreurs CSP en console n'ont pas été exercés dans un vrai navigateur.
- **Pas de test des en-têtes HTTP sur hébergement réel** : `_headers`, `vercel.json` et `nginx.conf.example` n'ont pas été déployés (contrainte de non-déploiement). La syntaxe Nginx et l'application Vercel/Cloudflare restent à valider au déploiement.
- **Pas de test d'intrusion dynamique ni d'analyse Strix** : contrainte de non-transmission/Docker.
- **Pas de test de résistance hors ligne du hash PBKDF2** : le hash étant public dans le bundle, sa robustesse dépend de l'entropie du mot de passe choisi.
- **Pas de test de charge/mémoire sur un fichier de 500 Mo** dans `AdminMedia`.
- `npm audit` est un instantané à la date d'exécution ; les vulnérabilités publiées ultérieurement ne sont pas couvertes.
- Les avertissements `oxlint` préexistants (`useHashScroll.ts`, `FormationsPage.tsx`) n'ont pas été corrigés pour ne pas modifier le comportement de défilement hors périmètre.

## 7. Reproductibilité

```bash
npm ci --no-audit --no-fund
npm run test:security
npx tsc -b
npm run lint
npm run build
npm run verify:security
npm audit --audit-level=moderate
npm run preview -- --port 4173
```

Pour initialiser le portail admin avant un build de production :

```bash
npm run hash:admin
# reporter VITE_ADMIN_PASSWORD_HASH et VITE_ADMIN_USERNAME dans .env.local
npm run build
npm run verify:security
```
