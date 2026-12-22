# Checklist de sécurité avant mise en production — EIFORCES

- **Date** : 22 décembre 2026
- **Objet** : conditions à remplir avant toute mise en ligne du site statique et du portail d'administration.
- **Rappel** : le portail admin est une protection **côté client** ; ne jamais y stocker de données sensibles ni le considérer comme une authentification serveur. Voir `SECURITY_REMAINING_RISKS.md` R-01.

## 1. Gouvernance et périmètre (à valider avant tout)

- [ ] La direction/équipe accepte formellement que `/admin` est un outil local de navigateur, sans backend, sans données sensibles et sans partage entre visiteurs (R-01, R-02).
- [ ] Si le portail doit gérer des données sensibles, des utilisateurs ou une publication réelle : **ne pas déployer en l'état**, prévoir un backend avec authentification/authorisation serveur (verdict 🔴).
- [ ] Les formulaires contact/newsletter/signalement sont identifiés comme non fonctionnels (aucun envoi) ; libellés à ajuster ou backend d'envoi à prévoir (R-05).
- [ ] Aucun secret réel, aucune donnée personnelle, aucun fichier `.env.local` n'est présent dans le dépôt ou dans un artefact partagé.

## 2. Configuration du portail administrateur

- [ ] Générer un hash avec le script dédié (saisie masquée, aucun mot de passe en clair dans l'historique shell) :
  ```bash
  npm run hash:admin
  ```
- [ ] Utiliser une phrase de passe **unique et longue** (≥ 16 caractères recommandé ; minimum imposé 12) ; ne pas réutiliser un mot de passe personnel ou professionnel.
- [ ] Créer `.env.local` (ignoré par Git) avec :
  ```
  VITE_ADMIN_USERNAME=<identifiant non trivial>
  VITE_ADMIN_PASSWORD_HASH=pbkdf2_sha256$600000$<sel>$<hash>
  ```
- [ ] Vérifier que `.env` / `.env.local` sont bien ignorés (`git status --ignored` / `git check-ignore -v .env.local`) et qu'aucun hash réel n'est commité.
- [ ] Ne pas utiliser `VITE_ADMIN_USERNAME=admin` par défaut ; personnaliser l'identifiant.
- [ ] Noter que le hash est intégré au bundle public : une phrase de passe faible est cassable hors ligne. Régénérer le hash en cas de changement d'administrateur ou de suspicion de compromission.
- [ ] Tester la connexion sur un build de préproduction, vérifier le message générique en cas d'erreur et le verrouillage après 5 échecs (puis vérifier que le verrouillage expire après 15 min).
- [ ] Vérifier que la session est bien stockée dans `sessionStorage` (`eiforces_admin_session`), expire après 30 min et qu'aucune clé `eiforces_admin_auth` ne subsiste dans `localStorage`.

## 3. Build et contrôles automatisés

- [ ] Utiliser Node 24.x (testé avec Node `v24.13.0`, npm `11.6.2`) et une installation propre :
  ```bash
  npm ci --no-audit --no-fund
  ```
- [ ] Exécuter et obtenir un résultat vert :
  ```bash
  npm run test:security      # 9/9 tests attendus
  npx tsc -b                 # 0 erreur
  npm run lint               # 0 erreur (2 warnings préexistants tolérés)
  npm run build
  npm run verify:security    # CSP/_headers/source maps/identifiants
  npm audit --audit-level=moderate   # 0 vulnérabilité attendue
  ```
- [ ] Vérifier que `dist/` contient : `index.html` avec la balise CSP `<meta>` et la meta `referrer`, `_headers`, les assets JS/CSS versionnés, les images/ressources publiques ; **aucun** fichier `.map`, aucun `.env`, aucun fichier de sauvegarde.
- [ ] Vérifier que le bundle ne contient ni `admin/admin`, ni `Indice: admin`, ni de mot de passe en clair :
  ```bash
  grep -RIn --exclude='*.map' -E 'admin/admin|Indice: admin' dist/ || echo "OK"
  ```
- [ ] Si le portail admin n'est pas destiné à la production : envisager de retirer les routes admin du build ou de bloquer `/admin` au niveau de l'hébergeur (règle d'accès/authentification externe), sans supprimer le code source.

## 4. Choix et configuration de l'hébergement (HTTPS + en-têtes)

- [ ] Choisir un hébergeur statique avec **HTTPS obligatoire** et certificat valide (TLS 1.2+ ; TLS 1.3 recommandé).
- [ ] Appliquer la configuration adaptée :
  - **Cloudflare Pages / Netlify** : `public/_headers` est copié dans `dist/_headers` au build ; vérifier qu'il est bien pris en compte.
  - **Vercel** : déployer `vercel.json` (en-têtes + rewrite SPA `/(.*) → /index.html`).
  - **Nginx** : partir de `deploy/nginx.conf.example`, remplacer domaine, chemins des certificats et `root`, puis tester `nginx -t` avant rechargement.
  - **Autre hébergeur** : reproduire les en-têtes de `public/_headers` dans sa configuration (CSP, HSTS, XCTO, X-Frame-Options, Referrer-Policy, Permissions-Policy, COOP/CORP, cache).
- [ ] Rediriger HTTP (80) vers HTTPS (443) et supprimer les protocoles TLS obsolètes (TLS 1.0/1.1, SSLv3).
- [ ] N'activer HSTS `includeSubDomains; preload` **qu'après** avoir vérifié que tous les sous-domaines sont servis en HTTPS et validé la décision d'inscription preload ; sinon adapter la directive (retirer `preload`/`includeSubDomains`).
- [ ] Configurer le cache : assets `/assets/*` immuables un an, `/index.html` non mis en cache, `/admin/*` `no-store`.
- [ ] Vérifier que les fichiers cachés et sauvegardes ne sont pas servis (Nginx : blocage `location ~ /\.(?!well-known)` ; autres hébergeurs : contrôle des règles).
- [ ] Vérifier que la méthode HTTP est limitée à `GET`/`HEAD` sur les ressources statiques.
- [ ] Si un WAF/CDN est utilisé, ne pas désactiver les règles de sécurité pour faire passer des assets ; documenter les exceptions éventuelles.

## 5. Vérifications après déploiement (obligatoires)

- [ ] Contrôler les en-têtes réels (remplacer le domaine) :
  ```bash
  curl.exe -sSI https://eiforces.example/ | grep -iE 'content-security-policy|strict-transport-security|x-content-type-options|x-frame-options|referrer-policy|permissions-policy|cache-control|cross-origin'
  ```
  Attendu : CSP complète avec `frame-ancestors 'none'` et `upgrade-insecure-requests`, HSTS, `nosniff`, `DENY`, `strict-origin-when-cross-origin`, Permissions-Policy restrictive.
- [ ] Vérifier la redirection HTTP → HTTPS :
  ```bash
  curl.exe -sSI http://eiforces.example/ | head -n 5
  ```
- [ ] Vérifier `/admin/login` et une route SPA profonde (ex. `/actualites`) : réponse 200 avec `index.html`, pas de 404.
- [ ] Vérifier l'en-tête `Content-Security-Policy` et l'absence de source maps exposées (`/assets/index-*.js.map` doit renvoyer 404).
- [ ] Vérifier la **console développeur** sur les pages principales (accueil, actualités, médiathèque, concours, contact, admin) : aucune violation CSP, polices Google chargées, logos partenaires (`flagcdn`), images `upload.wikimedia.org` et images locales visibles.
- [ ] Vérifier que les formulaires ne rechargent pas la page et n'ajoutent pas de paramètres PII dans l'URL.
- [ ] Vérifier le cadenas TLS et la chaîne de certificat ; scanner éventuellement avec SSL Labs (sans transmettre de données applicatives).
- [ ] Vérifier que `/admin` n'est pas indexé par les moteurs de recherche (robots/meta ou règles d'hébergement) et n'apparaît pas dans les résultats.
- [ ] Vérifier le comportement de déconnexion/expiration : fermer l'onglet invalide la session (`sessionStorage`), attendre l'expiration ou simuler l'expiration pour vérifier la redirection vers `/admin/login`.

## 6. Sécurité des postes et des données (exploitation)

- [ ] L'administration n'est utilisée que sur des postes/navigateurs de confiance, à jour, verrouillés physiquement.
- [ ] Aucune donnée sensible ou personnelle n'est saisie dans `/admin` (le contenu reste en `localStorage` local, non chiffré).
- [ ] Sauvegarder séparément les contenus édités si nécessaire ; ne pas s'attendre à leur partage entre navigateurs.
- [ ] Ne pas installer d'extension navigateur non maîtrisée sur le navigateur admin ; se déconnecter après usage.
- [ ] Limiter l'accès à l'hébergement et aux comptes de déploiement (MFA sur le fournisseur, principe du moindre privilège, clés de déploiement à rotation).
- [ ] Vérifier les enregistrements DNS (CAA si possible) et la configuration e-mail du domaine (SPF/DKIM/DMARC) séparément, si la messagerie institutionnelle est concernée.

## 7. Supervision, incidents et revue

- [ ] Mettre en place une supervision minimale : disponibilité, certificat TLS, erreurs 5xx, éventuels rapports CSP (`report-uri`/`report-to` si ajouté ultérieurement).
- [ ] Définir un canal de signalement de vulnérabilité (contact sécurité) et une procédure de correction.
- [ ] En cas de suspicion de compromission du mot de passe admin ou d'un poste : régénérer `.env.local` avec `npm run hash:admin`, reconstruire/déployer, effacer les sessions (`sessionStorage`) et vérifier les artefacts déployés.
- [ ] Planifier une revue périodique : `npm audit`, mise à jour des dépendances, relecture des en-têtes, test des CSP et des parcours admin.
- [ ] Conserver ce document et les rapports `docs/security/` à jour après chaque changement de stack ou de périmètre.

## 8. Décision de mise en production

| Point de contrôle | Statut | Responsable / date |
|---|---|---|
| Conditions R-01/R-02 acceptées (admin local sans données sensibles) ou backend prévu | ☐ | |
| `.env.local` configuré avec phrase de passe robuste (non commité) | ☐ | |
| `npm ci`, tests, lint, build, `verify:security`, audit verts | ☐ | |
| HTTPS + redirection 80→443 + certificat valide | ☐ | |
| En-têtes/CSP/HSTS vérifiés en ligne | ☐ | |
| Console navigateur sans violation CSP | ☐ | |
| Formulaires factices clarifiés ou backend conforme | ☐ | |
| Supervision et canal de signalement en place | ☐ | |

**Go / No-Go** : la mise en production publique du site vitrine est acceptable **uniquement si** toutes les cases des sections 1 à 5 sont cochées. Le portail admin ne doit être considéré comme sécurisé pour des données réelles qu'après mise en place d'une authentification serveur (sinon conserver un usage local strictement encadré).
