# Audit fonctionnel de l’administration — LOT 01

Date : 2026-12-24

Environnement : projet Supabase de test dédié, application Vite locale.
Les données de production n’ont pas été utilisées.

## Résultat synthétique

La connexion, la navigation, la publication des textes, les listes dynamiques,
les formulaires publics, les messages, les rôles et les opérations média ont été
testés dans un navigateur réel. Deux anomalies ont été reproduites puis corrigées
dans le code :

1. la restauration d’un emplacement historique réappliquait l’image courante ;
2. le sélecteur d’image pouvait conserver une liste média obsolète.

## Tableau des tests

| Fonctionnalité | Test effectué | Résultat | Correction | Statut final |
| --- | --- | --- | --- | --- |
| Connexion administrateur | Connexion avec le compte de test | Accès au tableau de bord | — | VALIDÉ |
| Identifiants incorrects | Soumission avec des identifiants invalides | Message d’erreur explicite | — | VALIDÉ |
| Tableau de bord | Chargement des compteurs, activité et raccourcis | Affichage cohérent | — | VALIDÉ |
| Sélecteur de pages | Recherche, choix et actualisation | Page conservée après rechargement | — | VALIDÉ |
| Double sidebar | Inspection de `/admin/contenu` | Une seule sidebar permanente | — | VALIDÉ |
| Modifier un titre | Modification, sauvegarde, consultation publique, rechargement | API 200, valeur persistante | — | VALIDÉ |
| Ajouter une actualité | Création depuis le formulaire, sauvegarde, consultation publique | API 201, affichage public | — | VALIDÉ |
| Modifier une actualité | Modification, sauvegarde, consultation publique | API 200, valeur modifiée | — | VALIDÉ |
| Supprimer une actualité | Suppression, confirmation, sauvegarde, consultation publique | Élément retiré | — | VALIDÉ |
| Champs obligatoires | Validation d’une actualité sans titre | Message contextualisé | — | VALIDÉ |
| Concurrence de sauvegarde | Deux onglets modifient le même contenu | Le second enregistrement est refusé | — | VALIDÉ |
| Formulaire de contact public | Envoi d’un message de test | API 201, confirmation publique | — | VALIDÉ |
| Message de contact | Consultation, passage en lu, suppression | Actions persistantes | — | VALIDÉ |
| Rôle utilisateur | Changement temporaire puis retour au rôle initial | Mise à jour immédiate | — | VALIDÉ |
| Import média | Import d’une image depuis l’ordinateur | Média créé et persistant | — | VALIDÉ |
| Doublon média | Réimport du même fichier | Aucun doublon créé | — | VALIDÉ |
| Format média invalide | Import d’un fichier JSON | Refus explicite | — | VALIDÉ |
| Remplacement média | Remplacement du fichier d’un média existant | Nouvelle version créée | — | VALIDÉ |
| Restauration de version média | Restauration d’une ancienne version du média | Version rétablie | — | VALIDÉ |
| Suppression média | Suppression d’un média inutilisé | Suppression transactionnelle | — | VALIDÉ |
| Affectation média à un emplacement | Sélection depuis la bibliothèque, sauvegarde, affichage public | Affectation persistante | — | VALIDÉ |
| Restauration historique d’emplacement | Restauration de l’ancienne image d’un emplacement | Réappliquait l’image courante | Correction de `restoreSlotFromHistory` | CORRIGÉ ET RETESTÉ |
| Rafraîchissement du sélecteur média | Import puis ouverture du sélecteur dans une autre page | Nouveau média absent de la liste | Chargement forcé à l’ouverture | CORRIGÉ ET RETESTÉ |
| Restauration d’une ancienne URL locale | Restauration depuis l’historique d’un emplacement local | Ancienne URL rétablie | Correction de `restoreSlotFromHistory` | CORRIGÉ ET RETESTÉ |

## Anomalies à traiter dans les lots suivants

- La médiathèque contient encore des archives de test créées pendant l’audit.
- Certaines pages publiques restent à comparer ligne par ligne avec l’inventaire éditorial.
- Les scénarios d’interruption réseau, session expirée et double clic doivent être rejoués après les corrections finales.
- Les tests d’images partagées entre plusieurs pages doivent être effectués sur un scénario dédié.
- La migration automatique des images locales reste une préparation, pas une application en production.

## Nettoyage effectué

- L’actualité de test a été supprimée.
- Le message de contact de test a été supprimé.
- Le rôle de test a été remis à « Aucun accès ».
- La photographie du directeur général a été remise à la source locale d’origine.
- Le titre principal a été remis à sa valeur initiale.

