# Rapport final — CMS et administration EIFORCES

Date : 2026-12-24

## Périmètre

- Application Vite locale.
- Projet Supabase de test dédié.
- Aucune donnée de production utilisée.
- Aucun déploiement, commit ou push.

## Résultat synthétique

Les parcours principaux ont été testés dans un navigateur réel. La création,
la modification, la suppression et la consultation publique des actualités
fonctionnent. Les textes, les formulaires publics, les messages, les rôles
et la médiathèque ont été qualifiés. Deux anomalies ont été corrigées :

1. restauration d’un emplacement historique incorrecte ;
2. liste média obsolète dans le sélecteur.

Une protection contre le double clic a été ajoutée après reproduction de deux
requêtes POST. La migration transactionnelle média est préparée mais n’a pas
pu être appliquée faute d’accès SQL/Management dans la session ; un repli
direct explicite conserve le fonctionnement du projet de test.

## Tableau d’acceptation

| Fonctionnalité | Test effectué | Résultat | Correction | Statut final |
| --- | --- | --- | --- | --- |
| Connexion | Compte de test | Accès confirmé | — | VALIDÉ |
| Identifiants invalides | Formulaire de connexion | Message explicite | — | VALIDÉ |
| Tableau de bord | Compteurs, activité, raccourcis | Affichage cohérent | — | VALIDÉ |
| Sélecteur de page | Recherche, sélection, actualisation | Page conservée | — | VALIDÉ |
| Double sidebar | Inspection de `/admin/contenu` | Une seule sidebar permanente | — | VALIDÉ |
| Modification texte | Titre principal, sauvegarde, public, rechargement | API 200, persistance | — | VALIDÉ |
| Ajout d’actualité | Formulaire, sauvegarde, page publique | API 201, affichage public | — | VALIDÉ |
| Modification d’actualité | Formulaire, sauvegarde, page publique | API 200, modification visible | — | VALIDÉ |
| Suppression d’actualité | Confirmation, sauvegarde, public | Élément retiré | — | VALIDÉ |
| Validation obligatoire | Actualité sans titre | Message contextualisé | — | VALIDÉ |
| Double clic | Double clic sur enregistrer | Une seule requête POST | Cooldown de succès | CORRIGÉ ET RETESTÉ |
| Annulation | Abandon d’une modification | Valeur initiale restaurée | — | VALIDÉ |
| Changement de page | Navigation avec modifications | Confirmation avant abandon | — | VALIDÉ |
| Concurrence | Deux onglets modifient le même contenu | Second enregistrement refusé | — | VALIDÉ |
| Connexion interrompue | Abandon réseau de la requête | Erreur explicite, aucune fausse confirmation | — | VALIDÉ |
| Formulaire de contact | Envoi public | API 201, confirmation | — | VALIDÉ |
| Messages | Consultation, passage en lu, suppression | Actions persistantes | — | VALIDÉ |
| Rôles | Changement puis retour au rôle initial | Mise à jour immédiate | — | VALIDÉ |
| Import média | Import depuis l’ordinateur | Média créé | — | VALIDÉ |
| Doublon média | Réimport du même fichier | Aucun doublon | — | VALIDÉ |
| Format invalide | Fichier JSON | Refus explicite | — | VALIDÉ |
| Remplacement média | Nouveau fichier | Nouvelle version | — | VALIDÉ |
| Restauration version média | Ancienne version | Version rétablie | — | VALIDÉ |
| Suppression média | Média inutilisé | Suppression confirmée | — | VALIDÉ |
| Affectation média | Sélection dans un formulaire | Affectation persistante | — | VALIDÉ |
| Restauration historique emplacement | Ancienne image d’un emplacement | Réappliquait l’image courante | `restoreSlotFromHistory` corrigé | CORRIGÉ ET RETESTÉ |
| Rafraîchissement sélecteur | Import puis ouverture du sélecteur | Nouveau média absent | Chargement forcé | CORRIGÉ ET RETESTÉ |
| Titres du pied de page | Champs administrables | Titres reliés au public | Nouveaux clés textes | CORRIGÉ ET RETESTÉ |
| Migration transactionnelle | Application SQL sur le projet de test | Accès SQL/Management indisponible | Migration préparée + repli direct | BLOQUÉ |
| Image partagée | Remplacement sur plusieurs pages | Scénario dédié restant | — | NON TESTÉ |
| Session expirée | Échec d’authentification pendant sauvegarde | Scénario restant | — | NON TESTÉ |

## Couverture éditoriale

La matrice détaillée est disponible dans `docs/admin/EDITORIAL_INVENTORY.md`.

Les contenus suivants sont reliés à l’administration :

- textes, titres, sous-titres, descriptions et métadonnées ;
- navigation, coordonnées, réseaux, pied de page ;
- accueil, direction, galerie, liens rapides, piliers, vidéos ;
- actualités, formations, concours, partenariats, publications ;
- infrastructures, missions, coopération, recherche, VIGIE, notes ;
- pages complémentaires, genèse, organigramme, mentions et confidentialité ;
- images éditoriales via la médiathèque centralisée.

Les contenus techniques de l’interface, les icônes et les ressources nécessaires
au fonctionnement ne sont pas considérés comme éditoriaux.

## Médias

- Migration `20261223000000_media_library_and_revisions.sql` préparée.
- Migration `20261225000000_media_transactions.sql` préparée.
- Repli direct testé sur le projet de test lorsque les fonctions RPC sont absentes.
- Import, doublon, format invalide, remplacement, restauration et suppression testés.
- Historique par emplacement testé.
- Migration locale dry-run disponible dans `scripts/media-migration.mjs`.
- Rapport de migration disponible dans `docs/admin/media-migration-report.json`.

## Vérifications restantes avant production

1. Appliquer les migrations sur un environnement isolé avec accès SQL/Management.
2. Exécuter les fonctions transactionnelles sur ce projet isolé.
3. Rejouer import, remplacement, affectation et restauration avec les RPC.
4. Tester une image utilisée sur plusieurs pages.
5. Tester une session expirée pendant une sauvegarde.
6. Valider la migration des images locales avant toute suppression locale.
7. Effectuer une revue finale responsive et accessibilité.

