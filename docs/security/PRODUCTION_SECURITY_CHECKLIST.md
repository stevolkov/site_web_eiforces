# Checklist de sécurité avant mise en production — EIFORCES (Supabase)

- **Date** : 22 décembre 2026
- **Objet** : conditions à remplir avant mise en ligne du site EIFORCES avec son backend Supabase.
- **Référence d'intégration** : `docs/backend/SUPABASE_SETUP.md`.
- **Risques résiduels** : `SECURITY_REMAINING_RISKS.md`.

## 1. Projet Supabase et schéma

- [ ] Projet Supabase créé dans une région adaptée, propriétaire protégé par MFA.
- [ ] Migration `supabase/migrations/20261222000000_init_eiforces.sql` exécutée en entier (tables, triggers, RLS, bucket `media`).
- [ ] RLS active sur `profiles`, `site_content`, `contact_messages`, `reports`, `newsletter_subscribers`, `activity_log`.
- [ ] Politiques vérifiées : lecture publique de `site_content`, écriture réservée à `is_staff()`, formulaires en insertion seule pour `anon`, lecture des formulaires réservée au staff, `activity_log` illisible par `anon`.
- [ ] Bucket `media` : public, types MIME restreints, limite de taille cohérente avec le projet.
- [ ] Comptes admin créés dans **Authentication → Users**, promus via `profiles.role = 'admin'` (un compte par personne, pas de compte partagé).
- [ ] Aucun compte `viewer` ne peut accéder à `/admin` (test de connexion).

## 2. Variables et secrets

- [ ] `.env.local` non commité, contenant uniquement `VITE_SUPABASE_URL` et `VITE_SUPABASE_ANON_KEY`.
- [ ] Aucune clé `service_role` ni mot de passe base de données dans le dépôt, le bundle ou les variables `VITE_*`.
- [ ] Variables de production configurées chez l'hébergeur puis build relancé.
- [ ] Clé `anon` régénérable en cas d'abus (procédure documentée).

## 3. Build et contrôles automatisés

- [ ] Node 24.x et installation propre : `npm ci --no-audit --no-fund`.
- [ ] Résultats verts :

```bash
npm run test:security      # 8/8 tests attendus
npx tsc -b                 # 0 erreur
npm run lint               # 0 erreur
npm run build
npm run verify:security    # CSP/_headers/source maps/identifiants
npm audit --audit-level=moderate
```

- [ ] `dist/` contient `index.html` avec CSP `<meta>` (dont `connect-src` Supabase), `_headers`, les assets ; aucun `.map`, aucun `.env`, aucune sauvegarde.
- [ ] Le bundle ne contient ni `admin/admin`, ni `Indice: admin`, ni écriture de l'ancien marqueur `eiforces_admin_auth`.

## 4. Hébergement (HTTPS + en-têtes)

- [ ] HTTPS obligatoire, TLS 1.2+ (TLS 1.3 recommandé), redirection 80 → 443.
- [ ] Configuration d'en-têtes appliquée :
  - **Cloudflare Pages / Netlify** : `public/_headers` copié dans `dist/_headers` et pris en compte ;
  - **Vercel** : `vercel.json` déployé (en-têtes + rewrite SPA) ;
  - **Nginx** : `deploy/nginx.conf.example` adapté (domaine, certificats, `root`) puis testé avec `nginx -t` ;
  - **Autre** : reproduire les en-têtes de `public/_headers`.
- [ ] CSP vérifiée en ligne : `default-src 'self'`, `connect-src 'self' https://*.supabase.co wss://*.supabase.co`, `frame-ancestors 'none'`, `object-src 'none'`, `upgrade-insecure-requests`.
- [ ] HSTS activé uniquement après validation HTTPS de tous les sous-domaines.
- [ ] Cache : `/assets/*` immuables, `/index.html` et `/admin/*` en `no-store`.
- [ ] `/admin` non indexé (robots/meta ou règle d'hébergement).

## 5. Vérifications après déploiement

- [ ] En-têtes réels contrôlés (`curl -sSI https://votre-domaine/`).
- [ ] Routes SPA profondes (`/actualites`, `/admin/login`, `/contact`) répondent 200 sans 404.
- [ ] Console navigateur sans violation CSP (polices, images, requêtes Supabase).
- [ ] Parcours testés en production : connexion admin, garde de route, enregistrement de contenu visible en navigation privée, upload/suppression média, contact, signalement, newsletter, tableau de bord, gestion des rôles.
- [ ] Déconnexion admin functional et session Supabase révoquée.

## 6. Exploitation, données et incidents

- [ ] Information des visiteurs sur les formulaires et la politique de confidentialité (données collectées : nom, e-mail, message, signalement, e-mail newsletter).
- [ ] Sauvegardes ou exports réguliers de `site_content`, formulaires et Storage.
- [ ] Limitation anti-spam prévue ou mise en place (CAPTCHA / Edge Function / quotas) avant forte exposition.
- [ ] Surveillance : disponibilité, erreurs 5xx, usage Storage, alertes Supabase, certificat TLS.
- [ ] Procédure d'incident : révocation des sessions, rotation clé `anon`, désactivation d'un compte, restauration des données.
- [ ] Revue périodique : `npm audit`, mises à jour des dépendances, relecture des politiques RLS et des rôles.

## 7. Décision de mise en production

| Point de contrôle | Statut | Responsable / date |
|---|---|---|
| Migration SQL + RLS vérifiées | ⬜ | |
| Comptes admin créés et promus, accès `viewer` refusé | ⬜ | |
| Variables de production configurées, aucun secret exposé | ⬜ | |
| Tests, lint, build, `verify:security`, audit verts | ⬜ | |
| HTTPS + en-têtes/CSP vérifiés en ligne | ⬜ | |
| Parcours fonctionnels testés en production | ⬜ | |
| Sauvegardes, supervision et anti-spam définis | ⬜ | |

**Go / No-Go** : mise en production autorisée uniquement si toutes les cases
des sections 1 à 5 sont cochées et si les points de sauvegarde/supervision de la
section 6 sont planifiés.
