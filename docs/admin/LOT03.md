# EIFORCES · LOT03 · Sécurisation de l’administration et des médias

## Avant de commencer

Archive différentielle à fusionner **à la racine du projet complet après le LOT02**, sur une copie de test. Elle remplace le LOT03 partiel. Si la première migration du lot partiel est déjà installée, son contenu est identique. Conserver les autres fichiers du projet, les dépendances du LOT02, les images et la configuration locale. Le ZIP ne contient aucun secret.

**Ne pas envoyer toutes les migrations en une seule fois.** Les quatre premières préparent l’application. La cinquième ferme le bucket. La réaliser uniquement quand le relais fonctionne et que les liens ont été contrôlés. Une mise en ligne statique de `dist` seule, y compris avec le fichier Vercel historique, ne suffit plus. Nginx et Vite ont une route prévue pour le relais.

Aucune migration de ce lot ne supprime de fichier, de média ou de catégorie. La mise à jour ne recopie aucun objet. Les choix de galerie du LOT02 restent en place. Les fichiers autrefois publics peuvent avoir été téléchargés ou mis en cache. Le passage en privé ne récupère pas ces copies.

## 1. Préparer la recette

1. Sauvegarder le code, la base, les politiques Storage et les objets. Vérifier la restauration sur une copie isolée. Maintenir un accès technique au tableau de bord Supabase indépendant de l’application.
2. Utiliser Node.js 24 récent et lancer `npm ci` à la racine. Conserver côté Vite uniquement `VITE_SUPABASE_URL` et `VITE_SUPABASE_ANON_KEY` pour Supabase. Configurer les deux sur le projet de test.
3. Activer dans Supabase Auth l’inscription et la vérification des facteurs TOTP. Désactiver les inscriptions publiques inutiles, conserver les quotas natifs Auth et vérifier les profils des comptes de test. Superviser le premier enrôlement des comptes de confiance. Prévoir deux administrateurs et une procédure de récupération d’accès avec vérification d’identité. Ne jamais transmettre le QR ou la clé TOTP par messagerie.
4. Installer sur l’hôte du relais ClamAV avec `clamscan` accessible dans le PATH et des signatures maintenues à jour. Vérifier le fonctionnement sous le compte de service sans privilèges. Réserver un répertoire temporaire privé hors du serveur web, de la mémoire pour trois analyses simultanées et un nettoyage des restes après un arrêt brutal. Le scanner refuse aussi les archives chiffrées et les dépassements de ses limites. En cas d’erreur ou d’absence du moteur, l’import est bloqué. Les objets antérieurs ne sont pas analysés rétroactivement.
5. Vérifier la liste des douze illustrations par défaut de `server/editorial-paths.json`. Seuls les chemins validés pour le site doivent y figurer. Cette liste permet d’afficher des illustrations intégrées au code même en l’absence d’un enregistrement de page. Elle n’ajoute rien à la galerie. Maintenir la liste lors de changements de `src/content/siteImages.ts`. Les URL historiques de la base restent des identifiants stables.
6. Préparer trois variables exclusivement pour le processus Node, dans le gestionnaire de secrets ou un fichier protégé **hors du projet et de la racine web**.

```dotenv
SUPABASE_URL=https://votre-projet.supabase.co
SUPABASE_ANON_KEY=cle_publique_du_meme_projet
SUPABASE_SERVICE_ROLE_KEY=cle_serveur_du_meme_projet
```

Ne jamais préfixer la clé serveur par `VITE_`. Ne pas la coller dans un ZIP, une capture, le navigateur ou une conversation. Restreindre sa lecture au compte du relais. La clé serveur contourne les politiques RLS.

## 2. Activer dans cet ordre

Prévoir une fenêtre de maintenance pour la bascule. Les anciennes interfaces de connexion, d’import et de formulaires cessent de fonctionner pendant cette opération. Appliquer seulement les migrations manquantes dans `supabase/migrations`, une par une via l’éditeur SQL du projet de test. Les migrations du projet jusqu’au LOT02 inclus sont un préalable.

| Ordre | Fichier | Effet |
|---|---|---|
| 1 | `20261230000000_lot03_media_delete_guard.sql` | Suppression définitive réservée à l’administrateur |
| 2 | `20261230010000_lot03_access.sql` | Droits, double authentification, sessions, journal et fonction de limitation des connexions |
| 3 | `20261230020000_lot03_forms.sql` | Validation et quotas sur les formulaires publics |
| 4 | `20261230030000_lot03_media_access.sql` | Fonction de contrôle pour le relais |
| 5, attendre la vérification | `20261230040000_lot03_private_bucket.sql` | Stockage privé et blocage des imports directs depuis le navigateur |

**Après l’étape 4**, dans Auth → Hooks, connecter le hook « Password Verification Attempt » à `public.eiforces_password_check` si l’offre le permet. Sans cette activation, le seuil personnalisé de cinq échecs par compte sur une fenêtre fixe de quinze minutes reste inactif. Le hook s’applique à tout le projet Auth. Le premier essai après cinq échecs est refusé jusqu’à la fin de la fenêtre. Si l’option manque, le signaler au responsable technique et valider les limites natives avec lui avant production.

Démarrer le relais local sur le même serveur que le proxy. Exemple Windows avec un fichier privé, dans un premier terminal ouvert à la racine du projet.

```powershell
node --env-file="C:\EIFORCES-prive\media.env" server/media.mjs
```

Dans un second terminal, toujours à la racine du projet, lancer le contrôle en lecture seule.

```powershell
node --env-file="C:\EIFORCES-prive\media.env" server/check-media.mjs
```

Sur un serveur qui injecte les variables, les commandes sont `node server/media.mjs` et `node server/check-media.mjs`. Le contrôle inspecte les références de pages, les versions de galerie, les PDF publiés, les couvertures et les illustrations par défaut. Il vérifie le relais et l’accès HTTP aux objets sans afficher les liens signés. Traiter chaque anomalie avant de continuer. Les anciennes URL sur un autre domaine, un autre bucket ou un chemin non normalisé demandent une vérification manuelle. Ne pas publier automatiquement un média pour corriger une erreur.

Démarrer `npm run dev` pour la recette. Pour le serveur, construire avec `npm run build` puis `npm run verify:security`. Servir `dist` via HTTPS et configurer `/api/eiforces/media` d’après `deploy/nginx.conf.example` avant la règle de réécriture SPA. Le relais écoute uniquement sur `127.0.0.1:8787`. Le gérer comme un service permanent avec redémarrage automatique. Ne pas mettre en cache les redirections, ni consigner les jetons, les URL signées ou les corps des requêtes. Prévoir des quotas réseau et un contrôle de charge sur le proxy. Un hébergement distinct du relais demande un proxy adéquat.

**Étape 5**. Après validation du site et du relais en recette, appliquer la dernière migration, relancer le contrôle et exécuter `tests/lot03-manual.md`. Vérifier aussi la limite de taille globale du projet Supabase. Elle peut être inférieure à celle du bucket. Ne pas rejouer les migrations historiques qui le rendaient public. Répéter la procédure sur la production uniquement après cette recette.

## 3. Résultat attendu

- Un compte éditeur peut modifier les contenus, téléverser, sélectionner, publier, retirer, archiver et restaurer. Les opérations de suppression définitive de médias, PDF, messages, signalements et abonnés, de réinitialisation du site, de gestion des rôles et de révocation appartiennent à l’administrateur. Les suppressions de cartes éditoriales dans une section restent des modifications de contenu.
- Au premier accès, scanner le QR dans l’application d’authentification. Ensuite, saisir le code à six chiffres. La session d’administration expire après 30 minutes sans activité enregistrée. Une session expirée ne se réactive pas au rechargement. Les droits sont revérifiés en base. La page « Utilisateurs & rôles » présente les 60 dernières actions. Un changement de rôle révoque les sessions administratives existantes du compte. La révocation bloque les droits de cette application et ne désactive pas le compte Auth. Pour suspendre les accès, retirer aussi le rôle.
- La vue publique utilise les seuls médias de galerie actifs, sélectionnés, dans leur version courante. Une image de page peut rester accessible sur cette page sans être sélectionnée pour la galerie. Une autorisation délivrée par le relais produit une redirection signée valable cinq minutes. Le retrait empêche de nouveaux liens une fois la modification enregistrée, sous réserve des autres usages publics. Les aperçus réservés au personnel passent par Storage avec leur session.
- Le serveur vérifie le rôle avant et après l’analyse, l’extension, le MIME déclaré, les signatures de format et la taille. Les limites sont de 20 Mo pour les images et PDF de la bibliothèque, 10 Mo pour les couvertures, 50 Mo pour les PDF de publication, 200 Mo pour les vidéos. Ces contrôles ne garantissent pas l’innocuité absolue d’un fichier. Un échec après transfert peut laisser un objet privé sans fiche. Le contrôler avant tout nettoyage manuel. Les chemins historiques `migrated/` sont protégés de la suppression physique directe.
- Contact, signalements et newsletter passent par une fonction SQL qui impose les champs, le statut initial, le refus des doublons rapprochés et des quotas par formulaire et adresse e-mail. Le quota complémentaire par IP dépend de la présence d’en-têtes fiables fournis par l’infrastructure. Vérifier leur réécriture par le proxy. Ce dispositif ne remplace pas une protection réseau contre un déni de service.

## 4. Contrôles locaux reproductibles

```powershell
npm ci
node --test tests/*.test.ts tests/*.test.mjs
npm run build
npm run verify:security
npm run lint
```

Pour le banc PostgreSQL isolé, installer temporairement PGlite sans modifier le manifeste. Il rejoue toutes les migrations, réapplique le LOT03 et simule les schémas Auth et Storage.

```powershell
npm install --no-save --package-lock=false @electric-sql/pglite@0.6.4
node tests/lot03-db.mjs
```

La recette Chromium facultative requiert Python avec Playwright et Chromium installés. Elle intercepte les requêtes avec des données fictives. Dans une copie réservée au test, définir `VITE_SUPABASE_URL=https://eiforces-test.supabase.co` et `VITE_SUPABASE_ANON_KEY=test` dans l’environnement du terminal, lancer `npm run build` puis `python tests/lot03-ui.py`. Ne jamais déployer ce build. Reconstruire avec la configuration de l’environnement ciblé.

## 5. Retour arrière

Si la bascule échoue, conserver le site en maintenance et restaurer ensemble la version de code et la sauvegarde de base correspondantes dans un environnement isolé. Vérifier les paramètres Auth et Storage séparément. Déconnecter le hook avant toute restauration qui retire sa fonction. Garder le bucket privé. Restaurer uniquement le code du LOT02 laisserait ses liens et ses formulaires incompatibles. Ne jamais rouvrir le stockage pour contourner un problème de relais. Vérifier les modifications intervenues depuis la sauvegarde avant toute restauration réelle.
