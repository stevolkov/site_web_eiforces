# Audit et harmonisation de l'éditeur de contenu

Date : 2026-12-24

> La mise en œuvre, les résultats des tests et les limites restantes sont
> détaillés dans
> [`CONTENT_EDITOR_HARMONIZATION_RAPPORT.md`](CONTENT_EDITOR_HARMONIZATION_RAPPORT.md).

Périmètre : pages publiques du site EIFORCES, contenu `src/content`, bibliothèque
médias Supabase et zone `/admin`. Aucun contenu de production n'est utilisé :
les tests sont réalisés sur le projet Supabase de test configuré dans le dépôt.

## 1. Méthode

1. Relecture de toutes les pages et de tous les composants publics.
2. Extraction des clés `texts.*` utilisées et comparaison avec les champs
   réellement présents dans `src/pages/admin/AdminContent.tsx`.
3. Comparaison des clés par défaut de `src/content/store.ts` avec les clés
   utilisées et administrables.
4. Contrôle des images : champs `ImageField`, médiathèque centrale, usages
   `media_usages`, versions et remplacement.
5. Contrôle de l'environnement Supabase de test et des contenus existants.

## 2. Chiffres clés de l'audit

| Indicateur | Valeur |
| --- | ---: |
| Clés texte par défaut (`DEFAULT_TEXTS`) | 228 |
| Clés texte présentes dans l'admin | 114 |
| Clés texte utilisées par les pages publiques | 163 |
| Clés publiques sans champ admin | 62 |
| Champs admin sans usage public | 13 |
| Clés par défaut non utilisées et non administrables (dormantes) | 52 |
| Clés présentes dans la base de test | 224 |
| Images éditoriales Supabase | 14 fichiers / 12 assets uniques |
| Emplacements média suivis | 20 |

Les clés dormantes contiennent notamment les textes des sections
`home_reach_*`, `home_news_*`, `home_testimonial_*`, les titres de coopération,
les titres de recherche/organisation/missions et les textes de contact. Les
composants publics utilisent encore des chaînes codées en dur à la place de
ces clés.

## 3. Causes racines

1. **Champs orphelins** : 13 champs sont éditables dans l'admin mais les pages
   utilisent une chaîne en dur (titres/sous-titres Infrastructures et
   Actualités, bloc Opérations grand public, coordonnées secondaires, slogan).
2. **Clés non branchées** : des composants (Hero, GlobalReach, NewsSection,
   Testimonial, Organisation, Missions, Recherche, Coopération, Contact)
   utilisent des textes en dur alors que les clés correspondantes existent.
3. **Clés non exposées** : de nombreux textes publics utilisent des clés
   `texts.*` qui n'ont pas de champ dans l'admin (badges et CTA du Hero,
   sections d'accueil, titres de formations, étapes de concours, publications,
   etc.).
4. **Organisation de l'éditeur** : l'onglet Accueil ne représente qu'une partie
   de la page ; les sections d'accueil sont dispersées dans « Pages
   complémentaires » ; la liste des publications est dans « Recherche » ;
   Genèse, Organigramme, Publications et Médiathèque n'ont pas d'onglet dédié.
5. **Sections partagées non signalées** : actualités, publications, partenaires,
   coordonnées et direction sont utilisées sur plusieurs pages mais gérées dans
   un seul onglet sans référence claire.
6. **Images** : le remplacement d'une version média crée une nouvelle URL sans
   mise à jour du contenu `site_content` ni des usages ; le texte de l'interface
   annonce pourtant une mise à jour automatique.
7. **Valeurs de repli** : de nombreux composants utilisent `texte || "valeur
   codée en dur"` et des listes de repli, ce qui masque un champ volontairement
   vidé.

## 4. État par page

| Page publique | Texte/édition actuelle | Écarts constatés |
| --- | --- | --- |
| Accueil | Onglet Accueil partiel + galerie/vidéos/piliers/liens dans Pages | Ordre et sections incomplets ; badges/CTA Hero, titres de toutes les sections et partenaires non exposés ; 12 clés `home_reach_*` et 6 clés `home_news_*` dormantes |
| Organisation | Onglet Organisation & missions | Coordonnées dupliquées avec Contact ; titres de cartes et faits rapides en dur ; direction DG dupliquée (`dg_name` / `dg_full_name`) |
| Genèse | Section dans Pages | Bannière finale, sur-titre et description de chronologie en dur |
| Missions | Onglet Organisation & missions | Titres de sections, objectifs concrets en dur ; liste de formation non éditable |
| Organigramme | Section dans Pages | Tête de page et titre de l'organigramme dans Pages ; structure du diagramme en dur ; `org_units` inutilisé |
| Infrastructures | Onglet Infrastructures | Titre/sous-titre, titre/texte du campus et alt image non reliés |
| Formations | Onglet Formations | Titre/intro du supérieur, titres des pôles et leurs descriptions, CTA candidature et libellés de documents absents ; documents dans un onglet séparé |
| Recherche | Onglet Recherche | Publications mélangées à Recherche ; titres VIGIE/notes/axes/thèmes en dur ou dormants ; CTA et descriptions en dur |
| Publications | Aucun onglet dédié | Titre/sous-titre dans Pages, liste dans Recherche, documents officiels dans Documents ; titre du catalogue et CTA en dur |
| Coopération | Onglet Coopération | Titres de sections dormant ; partenaires de la page d'accueil gérés dans Coopération alors qu'ils sont affichés sur l'accueil |
| Actualités | Onglet Actualités | Titre/sous-titre et bloc Opérations grand public éditables mais non reliés ; tags et libellé de filtre dormants ; CTA en dur |
| Concours | Onglet Concours | Étapes, calendrier, candidature, e-mails, voir aussi et libellés de boutons absents |
| Médiathèque | Textes dans Pages | Pas d'onglet dédié ; filtres et interface de galerie en dur |
| Contact | Onglet Contact | Coordonnées dupliquées ; titre/intro du formulaire, signalement, carte, horaires et libellés en dur ou dormants |
| Forum | Section dans Pages | CTA « Demander un accès » en dur |
| Mentions légales | Section dans Pages | Sous-titre et titre de carte en dur |
| Politique de confidentialité | Section dans Pages | Sous-titre et titre de carte en dur |
| Page introuvable | Section dans Pages | Champs présents et reliés |
| Documents & PDF | Onglet Documents | Onglet ressource non rattaché à une page ; catégories officiel/formation |
| En-tête / pied de page | Sections dans Pages | Champs présents pour une grande partie, mais l'onglet n'est pas clairement un onglet de paramètres du site ; marque et liens légaux en dur |
| Navigation | Liste dans Pages | Store éditable, à regrouper avec les paramètres du site |

## 5. Structure cible retenue

L'éditeur est réorganisé en onglets correspondant aux pages publiques :

- Accueil
- Organisation
- Genèse
- Missions
- Organigramme
- Infrastructures
- Formations (avec les fiches pédagogiques)
- Recherche
- Publications (avec les documents officiels)
- Coopération
- Actualités
- Concours
- Médiathèque
- Contact
- Forum
- Mentions légales
- Politique de confidentialité
- Page introuvable
- Site & navigation (identité, en-tête, pied de page, navigation)

Chaque onglet reprend les sections dans l'ordre de la page publique concernée.
Les contenus réellement partagés (actualités, publications, partenaires,
coordonnées, direction) restent à source unique et sont signalés dans les
sections qui les utilisent.

## 6. Images

- Toutes les images éditoriales sont dans Supabase Storage (bucket `media`).
- Le remplacement d'une version doit propager la nouvelle URL vers
  `site_content` et `media_usages`, puis rafraîchir le cache de contenu.
- Les anciennes versions restent dans `media_versions` avec leur date ; aucune
  suppression physique n'est effectuée.
- Les images techniques (logo, favicon, drapeaux) restent locales.

## 7. Exclusions assumées

Sont considérés comme libellés fonctionnels et non éditoriaux : libellés de
formulaires et messages de validation, filtres de liste, boutons de navigation
interne (précédent/suivant), libellés ARIA, structure interne du diagramme
d'organigramme et logos/drapeaux techniques.

## 8. Plan de correction

1. Fusionner les valeurs par défaut avec les textes stockés pour que les
   nouvelles clés soient disponibles sans attendre un enregistrement.
2. Brancher les composants publics sur les clés existantes et ajouter les clés
   manquantes pour les titres, textes, CTA et libellés éditoriaux.
3. Réorganiser les onglets et déplacer les sections d'accueil, publications,
   genèse, organigramme, médiathèque, site.
4. Ajouter les champs manquants et supprimer les champs orphelins/dupliqués.
5. Corriger la propagation des images remplacées/restaurées.
6. Tester les parcours réels et restaurer les contenus.
