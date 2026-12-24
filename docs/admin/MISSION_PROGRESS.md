# Mission refonte administration EIFORCES — suivi des lots

Dernière mise à jour : 2026-12-24

Périmètre : dépôt `eiforces-redesign`. Environnement de test isolé : projet Supabase dédié `eiforceswebsite` (`wwxrxqbiueowedrsilto`), 1 seul compte admin, aucune donnée métier. Aucun déploiement, commit ni push.

| Lot | Intitulé | État | Notes |
| --- | --- | --- | --- |
| 01 | Audit fonctionnel réel de l’existant | Terminé | Voir `docs/admin/FUNCTIONAL_AUDIT.md` ; tests navigateur réels sur projet Supabase de test |
| 02 | Inventaire couverture éditoriale | Terminé | Voir `docs/admin/EDITORIAL_INVENTORY.md` |
| 03 | Suppression double sidebar + sélecteur de pages + en-tête éditeur | Terminé | Implémentation présente dans le dépôt ; navigation testée |
| 04 | Autonomie éditoriale (couverture 100 % du contenu pertinent) | En cours | Corrections fonctionnelles issues de l’audit |
| 05 | Médias centralisés Supabase Storage + métadonnées PostgreSQL | Terminé | Migration `20261223000000_media_library_and_revisions.sql` + service central |
| 05b | Transactions atomiques des médias | En cours | Migration `20261225000000_media_transactions.sql` préparée ; repli direct testé sur projet de test |
| 06 | Refonte médiathèque | Terminé | Vues, filtres, pagination, aperçu, usages et archives présents |
| 07 | Interface visuelle des champs image | Terminé | Import, bibliothèque, remplacement, métadonnées et historique |
| 08 | Fiabilisation publication / historique / dernier auteur | Terminé | Sauvegarde confirmée, concurrence, historique contenu et média |
| 09 | Préparation migration images locales (dry-run) | Terminé | Inventaire, rapport et script de migration disponibles |
| 10 | Messages, formulaires, utilisateurs, tableau de bord | Terminé | Parcours réels testés sur projet de test |
| 11 | Tests d’acceptation complets et cas d’erreur | En cours | Cas principaux validés ; scénarios réseau/session/partage à poursuivre |
| 12 | Rapport final avec statuts exclusifs | À faire | |

## Journal de l’audit

- 2026-12-24 — Inventaire des modules, stores, migrations média et historique démarré.
- 2026-12-24 — Le dépôt contient déjà des migrations média, un service `mediaLibrary`, des révisions de contenu et un sélecteur de pages. Ces éléments doivent être qualifiés par des tests réels avant validation.
- 2026-12-24 — Les tests de production ne doivent pas être exécutés avec les données réelles.
- 2026-12-24 — Parcours réels testés : connexion, publication texte, ajout/modification/suppression d’une actualité, formulaire de contact, messages, rôles, import/remplacement/restauration/suppression média, concurrence de sauvegarde.
- 2026-12-24 — Deux anomalies reproduites : restauration d’emplacement historique incorrecte et liste média obsolète dans le sélecteur. Corrections appliquées puis retestées.
- 2026-12-24 — Migration transactionnelle média préparée. Le projet de test ne dispose pas encore des fonctions RPC ; le repli direct a été testé avec succès.

## Environnement de test

- Supabase de test : `https://wwxrxqbiueowedrsilto.supabase.co` (projet `eiforceswebsite`, créé le 22/12/2026, vide).
- Migrations exécutées uniquement sur cet environnement de test via l’API Management (SQL), jamais sur un projet de production.
- Les données de test créées seront nettoyées ou identifiées clairement ; aucune donnée de production n’est utilisée.
