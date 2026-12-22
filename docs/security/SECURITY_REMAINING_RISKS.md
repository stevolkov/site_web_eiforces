# Risques de sécurité résiduels — EIFORCES

- **Date** : 22 décembre 2026
- **Portée** : risques subsistant après les corrections décrites dans `SECURITY_FIXES.md`.
- **Rappel du contexte** : application 100 % frontend statique, sans backend, sans base de données, sans API, sans cookie, sans envoi réel de formulaire. Le contenu administrable reste local au navigateur de l'administrateur.

## 1. Synthèse et conditions d'acceptation

| ID | Sévérité résiduelle | Sujet | Condition / action requise |
|---|---|---|---|
| R-01 | **ÉLEVÉE** (si le portail admin est présenté comme une protection réelle) | Authentification admin uniquement côté client | Accepter explicitement un usage local/sur appareil de confiance sans données sensibles, OU mettre en place une authentification/authorisation serveur |
| R-02 | **MOYENNE** | Contenu admin local non partagé, pas de backend | Considérer l'admin comme un outil local de prévisualisation/édition, pas comme un CMS multi-utilisateurs |
| R-03 | **MOYENNE** | En-têtes de sécurité non actifs tant que l'hébergeur n'est pas configuré et vérifié | Déployer la configuration adaptée à l'hébergeur et contrôler les en-têtes réels |
| R-04 | **MOYENNE** | Contrôles d'upload uniquement côté client | Ne pas exposer d'upload serveur sans validation serveur, analyse antivirus, quotas et stockage maîtrisé |
| R-05 | **FAIBLE** | Formulaires factices (contact, newsletter, signalement) | Informer les utilisateurs ou brancher un backend conforme (limitation, protection des données, anti-abus) |
| R-06 | **FAIBLE** | Données `localStorage` non validées structurellement | Accepté (impact local) ; valider par schéma si les données deviennent partagées/importées |
| R-07 | **FAIBLE** | Dépendances et chaîne d'approvisionnement | Rejouer `npm audit`, `npm ci`, `verify:security` en CI et avant chaque mise en production |
| R-08 | **FAIBLE** | Politique CSP perfectible (`style-src 'unsafe-inline'`, `img-src https:`) | Restreindre les domaines d'images et supprimer `'unsafe-inline'` si les styles inline sont éliminés |
| R-09 | **INFORMATION** | Absence de journalisation/surveillance applicative | Prévoir les logs d'hébergement, la supervision et une procédure d'incident |
| R-10 | **INFORMATION** | Fonctionnalités admin préexistantes limitées (blob URLs, 500 Mo) | Documenter ou faire évoluer hors urgence sécurité |

## 2. Description détaillée

### R-01 — Authentification admin cliente non infalsifiable (ÉLEVÉE)

**Constat.** Le portail `/admin` vérifie un hash PBKDF2-SHA256 dans le navigateur, stocke une session aléatoire dans `sessionStorage`, applique un TTL de 30 minutes et un verrouillage après 5 échecs. Toutefois :

- le hash du mot de passe est nécessairement présent dans le bundle JavaScript (variables `VITE_*` publiques) et peut donc être attaqué hors ligne par force brute/dictionnaire si le mot de passe est faible ;
- le jeton de session, le verrouillage et l'état d'authentification vivent dans le navigateur et peuvent être modifiés/supprimés via les outils de développement (ex. effacement de `eiforces_admin_lockout` pour réinitialiser les tentatives, écriture manuelle d'une session valide dans `sessionStorage`) ;
- aucune autorisation serveur n'existe : toute action admin (édition du contenu, upload local) s'exécute dans le navigateur de la personne qui la déclenche ;
- aucun mécanisme de révocation centralisé, de journal d'audit ou de politique de mot de passe serveur n'est possible.

**Impact.** Une personne qui accède au navigateur ou au bundle peut contourner l'écran de connexion. Dans l'état actuel de l'application, l'impact reste **limité au navigateur de cette personne** : le contenu `localStorage` n'est ni partagé ni envoyé à un serveur, et aucune donnée d'autrui n'est accessible. Le risque devient **critique** si l'admin est étendu à des données sensibles, à un stockage serveur, à la publication réelle de contenu ou à la gestion d'utilisateurs.

**Mesures déjà en place.** Identifiants en dur supprimés ; hash PBKDF2 600 000 itérations avec sel ; session 256 bits expirante en `sessionStorage` ; verrouillage temporaire ; messages génériques ; purge de l'ancien booléen `localStorage`.

**Conditions d'acceptation (obligatoires pour un verdict 🟠).**

1. Le portail admin est utilisé sur un appareil et un navigateur de confiance, sans données sensibles stockées.
2. Le mot de passe admin est une phrase de passe longue et unique (≥ 16 caractères recommandé, minimum imposé 12), générée avec `npm run hash:admin`.
3. Le hash est régénéré en cas de doute ou de départ d'un administrateur ; aucun `.env.local` n'est commité.
4. L'équipe et la direction comprennent que `/admin` **n'est pas une barrière de sécurité serveur** et ne stocke aucune donnée confidentielle.
5. Si l'une de ces conditions ne peut être tenue, ou si le portail doit protéger des données réelles : mettre en place un backend avec authentification forte (ex. fournisseur d'identité, MFA), sessions sécurisées (`HttpOnly`, `Secure`, `SameSite`), contrôle d'accès serveur, rate limiting et audit. Le verdict passe alors à **🔴** tant que ce backend n'est pas livré.

### R-02 — Portée fonctionnelle limitée du stockage local (MOYENNE)

**Constat.** Les modifications effectuées dans `/admin` sont stockées dans le `localStorage` du navigateur (`eiforces_db_*`) et ne sont jamais partagées avec les visiteurs ni avec un autre poste. Les photos uploadées sont des `blob:` URLs qui deviennent invalides après fermeture/rechargement de l'onglet.

**Impact.** Fonctionnel plutôt que sécurité : perte de contenu, fausse impression de publication, impossibilité de gérer le site à plusieurs. Aucune fuite de données.

**Recommandation.** Documenter clairement cet usage ou prévoir un CMS/backend si la publication réelle est attendue. En attendant, sauvegarder les contenus édités hors navigateur si nécessaire.

### R-03 — En-têtes de sécurité à activer et vérifier sur l'hébergement (MOYENNE)

**Constat.** Les fichiers `public/_headers`, `vercel.json` et `deploy/nginx.conf.example` sont fournis, mais aucun déploiement n'a été réalisé (contrainte respectée). Tant que l'hébergeur ne les applique pas, les en-têtes HTTP réels (CSP, HSTS, XCTO, X-Frame-Options, Referrer-Policy, Permissions-Policy, cache) ne sont pas garantis. De plus :

- `public/_headers` n'est interprété que par les hébergeurs compatibles (Cloudflare Pages, Netlify notamment) ; un autre hébergeur exige une configuration équivalente ;
- `deploy/nginx.conf.example` contient des placeholders (domaine, certificats, racine) et doit être adapté puis testé (`nginx -t`) ;
- HSTS `includeSubDomains; preload` est strict : à n'activer qu'après s'être assuré que tous les sous-domaines sont en HTTPS et éventuellement après inscription volontaire à la liste preload ;
- `Vite preview` et un serveur purement statique sans configuration ne servent pas ces en-têtes.

**Impact.** Exposition résiduelle au clickjacking, au MIME sniffing, à certaines XSS si une régression de validation survenait, et fuite de référent. Sans HTTPS/HSTS effectif, risque d'interception réseau.

**Recommandation.** Suivre `PRODUCTION_SECURITY_CHECKLIST.md` (configuration TLS, en-têtes, vérification `curl -I`, contrôle console CSP, absence de source maps).

### R-04 — Validation des téléversements côté client seulement (MOYENNE)

**Constat.** `AdminMedia.tsx` vérifie MIME + extension et limite à 500 Mo, mais il s'agit de contrôles navigateur : le type MIME déclaré par le fichier peut être falsifié et aucune analyse antivirus n'est réalisée. Aucun fichier n'est envoyé à un serveur, donc l'impact reste local (pression mémoire, contenu inattendu dans la médiathèque locale).

**Impact.** Si un backend d'upload est ajouté ultérieurement sans validation serveur, les risques deviendraient réels (fichiers malveillants, stockage abusif, XSS stockée via SVG/HTML).

**Recommandation.** Pour tout futur backend : validation MIME réelle par magic bytes, taille maximale côté serveur et proxy, renommage/stockage hors webroot ou bucket avec `Content-Disposition`, en-têtes `nosniff`, analyse antivirus, quotas, suppression/retenue.

### R-05 — Formulaires non fonctionnels et message de succès trompeur (FAIBLE)

**Constat.** Le formulaire de contact affiche « Message envoyé » sans transmettre de données ; le formulaire newsletter et le bouton « Signaler » ne réalisent aucun envoi. Les champs sont désormais bornés (`maxLength`, `required`, `preventDefault`), mais aucune donnée n'est traitée ni conservée.

**Impact.** Aucune fuite de données personnelles (bon point pour la vie privée), mais risque de confusion et d'expérience utilisateur : un visiteur peut croire avoir contacté l'école alors que son message est perdu. Risque de réputation/confiance.

**Recommandation.** Soit ajuster le libellé pour indiquer le canal réel (téléphone/e-mail/adresse), soit implémenter un backend d'envoi avec protection anti-spam (rate limiting, CAPTCHA ou honeypot, validation stricte, chiffrement TLS, minimisation et information RGPD, journalisation maîtrisée). Ne pas collecter de données personnelles sans base légale et information.

### R-06 — Contenu `localStorage` non validé structurellement (FAIBLE, accepté)

**Constat.** `getStoredData()` fait un `JSON.parse` sans schéma ni borne de taille. Un contenu corrompu ou forgé peut provoquer des erreurs de rendu (dates invalides, champs manquants) dans le navigateur concerné.

**Impact.** Déni de service local pour l'utilisateur lui-même ; pas d'exécution de code car React échappe le texte et les URLs sont assainies aux points d'injection. Aucune propagation entre visiteurs.

**Recommandation.** Accepté en l'état. Ajouter une validation de schéma et une limite de taille si les contenus deviennent partagés/importés depuis l'extérieur.

### R-07 — Dépendances et chaîne d'approvisionnement (FAIBLE)

**Constat.** `npm audit` est à 0 vulnérabilité au 22 décembre 2026 et `npm ci` fonctionne, mais de nouvelles vulnérabilités peuvent être publiées à tout moment. Aucune CI n'exécute encore ces contrôles automatiquement.

**Impact.** Régression silencieuse possible lors d'une mise à jour ou d'une nouvelle faille.

**Recommandation.** Ajouter en CI : `npm ci`, `npm audit --audit-level=high`, `npm run lint`, `npm run build`, `npm run test:security`, `npm run verify:security`. Utiliser Dependabot/Renovate ou une revue périodique. Éviter les dépendances inutiles (déjà fait pour `clsx`).

### R-08 — Politique CSP perfectible (FAIBLE)

**Constat.** La CSP autorise `style-src 'unsafe-inline'` (nécessaire aux styles inline React/framer-motion existants) et `img-src 'self' data: blob: https:` (nécessaire aux images externes configurées par l'admin et aux logos partenaires). Les polices proviennent de Google Fonts (requêtes vers un tiers) sans SRI.

**Impact.** Défense en profondeur légèrement réduite : une injection de style inline resterait possible, et une image externe arbitraire en HTTPS peut être chargée par un admin. Google Fonts voit l'adresse IP du visiteur (donnée technique) — aucune donnée applicative n'est envoyée.

**Recommandation.** À terme : auto-héberger les polices, restreindre `img-src` aux domaines réellement utilisés (ex. `flagcdn.com`, `upload.wikimedia.org`), supprimer `'unsafe-inline'` des styles si le code est migré vers des classes/CSS modules, et envisager SRI pour les ressources tierces.

### R-09 — Journalisation et surveillance (INFORMATION)

**Constat.** Application statique sans backend : aucun journal applicatif, aucune alerte en cas d'attaque ou d'erreur CSP, aucun mécanisme de détection.

**Impact.** Réaction plus lente en cas d'incident ou de défaut de configuration.

**Recommandation.** Utiliser les logs de l'hébergeur/CDN, surveiller les erreurs 5xx, la disponibilité, le certificat TLS et les éventuels rapports CSP. Ne pas journaliser de données personnelles inutiles.

### R-10 — Limites fonctionnelles admin préexistantes (INFORMATION)

**Constat.** Les `blob:` URLs des photos uploadées sont persistées dans `localStorage` mais ne survivent pas au rechargement ; la limite de 500 Mo par fichier peut entraîner une pression mémoire dans le navigateur admin ; le contenu n'est pas chiffré au repos dans le navigateur.

**Impact.** Fonctionnel/confidentialité locale (accès physique au navigateur non verrouillé). Aucun impact serveur.

**Recommandation.** Ne pas stocker de contenu sensible dans l'admin local ; verrouiller les postes ; si besoin, révoquer les `blob:` URLs à la suppression et réduire la taille maximale acceptée.

## 3. Priorisation des actions restantes

1. **Avant toute mise en ligne** : suivre la checklist de production (HTTPS, en-têtes réels, `.env.local` avec phrase de passe robuste, build + `verify:security`).
2. **Décision de gouvernance** : accepter formellement R-01 (usage local sans données sensibles) ou planifier un backend d'authentification.
3. **Court terme** : clarifier les formulaires factices (R-05) et vérifier la CSP dans la console du navigateur sur l'environnement réel.
4. **Moyen terme** : automatiser les contrôles en CI (R-07), restreindre la CSP/auto-héberger les polices (R-08), compléter la validation `localStorage` si le périmètre évolue (R-06).

## 4. Verdict argumenté

- **🟢 Vert** serait injustifié : l'authentification admin reste cliente et les en-têtes de sécurité ne sont pas encore vérifiés sur un hébergement réel.
- **🔴 Rouge** serait justifié si le portail admin devait protéger des données sensibles, publier du contenu partagé ou gérer des utilisateurs : aucune barrière serveur n'existe.
- **🟠 Orange (retenu)** : pour un site vitrine statique sans données sensibles, les failles critique/élevées identifiées dans le code sont corrigées et vérifiées par des tests réels, les risques résiduels sont connus, documentés et encadrés par des conditions de déploiement et d'usage explicites. Le passage au vert suppose la vérification des en-têtes en ligne et, idéalement, un backend d'authentification ou l'acceptation formelle de R-01.
