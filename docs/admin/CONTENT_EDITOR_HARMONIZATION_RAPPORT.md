# Rapport final — Audit et harmonisation de l'éditeur de contenu

Date : 2026-12-24

Projet : EIFORCES — site vitrine et espace d'administration

Environnement de test : projet Supabase `wwxrxqbiueowedrsilto` uniquement.
Aucun contenu de production n'a été modifié.

Ce rapport complète l'audit initial conservé dans
[`CONTENT_EDITOR_HARMONIZATION.md`](CONTENT_EDITOR_HARMONIZATION.md).

## 1. Résumé

L'éditeur de contenu a été réorganisé pour suivre les pages publiques. Les
champs orphelins et les clés existantes non branchées ont été reliés aux pages,
les champs manquants ont été ajoutés, les doublons de sources ont été supprimés
et la propagation des versions média a été corrigée.

Validation par les chiffres : **299 clés textuelles publiques, 299 champs
correspondants dans l'éditeur, aucune clé publique sans champ**. Il reste
5 clés historiques inutilisées, documentées en section 8.

## 2. Chiffres avant / après

| Indicateur | Avant | Après |
| --- | ---: | ---: |
| Clés texte par défaut (`DEFAULT_TEXTS`) | 228 | 304 |
| Clés texte présentes dans l'admin | 114 | 300* |
| Clés texte utilisées par les pages publiques | 163 | 299 |
| Clés publiques sans champ admin | 62 | **0** |
| Clés publiques sans valeur par défaut | 0 | **0** |
| Champs admin sans usage public | 13 | 1* (faux positif technique) |
| Clés par défaut dormantes | 52 | 5 |
| Onglets de l'éditeur | 11 | 19 |

\* Le comptage automatique inclut une clé technique `bilaterale` (structure de
liste) qui n'est pas un texte éditorial. Les 5 clés restantes sont listées en
section 8.1.

Les 76 nouvelles clés correspondent aux sur-titres de pages, aux titres et CTA
qui étaient codés en dur, aux textes de contact, de formations, de recherche et
de publications, ainsi qu'aux libellés du pied de page et des pages annexes.

## 3. Structure finale de l'éditeur

Chaque onglet possède un accès direct à la page publique correspondante via le
lien « Voir la page publique ».

| Onglet | Chemin public | Page / usage |
| --- | --- | --- |
| Accueil | `/` | Toutes les sections de la page d'accueil |
| Organisation | `/organisation` | Page Organisation |
| Genèse et évolution | `/organisation/genese` | Page Genèse |
| Missions et objectifs | `/organisation/missions` | Page Missions |
| Organigramme | `/organisation/organigramme` | Page Organigramme |
| Infrastructures | `/infrastructures` | Page Infrastructures |
| Formations | `/formations` | Formations et fiches pédagogiques |
| Recherche & CRD | `/recherche` | Recherche, VIGIE et notes |
| Publications | `/publications` | Publications et documents officiels |
| Coopération | `/cooperation` | Coopération |
| Actualités | `/actualites` | Actualités et communiqués |
| Concours | `/concours` | Concours |
| Médiathèque | `/mediatheque` | Textes de la médiathèque |
| Contact | `/contact` | Contact et coordonnées partagées |
| Forum | `/forum` | Forum |
| Mentions légales | `/mentions-legales` | Mentions légales |
| Politique de confidentialité | `/politique-de-confidentialite` | Politique de confidentialité |
| Page introuvable | `/page-introuvable` | Page 404 |
| Site & navigation | `/` | Identité, en-tête, pied de page et menu |

Les onglets sont regroupés dans le sélecteur de pages en : Accueil,
Présentation, Formations & recherche, Vie de l'école, Pages annexes et
Paramètres du site.

### Changements de structure

- Séparation de l'ancien onglet « Organisation & missions » en deux onglets.
- Création des onglets Genèse, Organigramme, Publications et Médiathèque.
- Création des onglets Forum, Mentions légales, Politique de confidentialité
  et Page introuvable.
- Création de l'onglet Site & navigation pour l'identité, l'en-tête, le pied de
  page et le menu, auparavant mélangés dans « Pages complémentaires ».
- Suppression de l'onglet « Documents & PDF » : les documents officiels sont
  désormais dans Publications et les fiches pédagogiques dans Formations.
- Les sections d'accueil (galerie, vidéos, piliers, liens rapides, partenaires)
  sont revenues dans l'onglet Accueil, dans l'ordre de la page.

## 4. Correspondance sections publiques ↔ éditeur

Les sections sont listées dans l'ordre d'affichage public.

| Page publique | Sections publiques | Emplacement éditeur | Remarque |
| --- | --- | --- | --- |
| Accueil | Bandeau d'actualité ; bandeau d'ouverture et chiffres clés ; portrait du DG ; photos et calendrier ; liens rapides ; piliers ; présentation de l'école ; formations à la une ; rayonnement continental et direction ; actualités à la une ; centre de recherche et publications ; vidéos et annonces ; mot du DG ; partenaires ; appel à l'action | Onglet Accueil, sections dans le même ordre | Les listes actualités, formations, publications, statistiques et direction sont partagées et signalées dans les sections concernées |
| Organisation | En-tête ; statut ; organigramme ; direction ; coordonnées ; présentation rapide ; bandeau missions | Onglet Organisation | Coordonnées : onglet Contact. Organigramme et membres : onglet Organigramme. Missions affichées : onglet Missions. DG : onglet Accueil > Portrait |
| Genèse et évolution | En-tête ; chronologie ; bannière finale | Onglet Genèse et évolution | Chronologie éditable |
| Missions et objectifs | En-tête ; cinq missions ; triple objectif ; formation — objectifs concrets | Onglet Missions et objectifs | Listes et objectifs de formation éditables |
| Organigramme | En-tête ; diagramme et membres du Conseil d'administration | Onglet Organigramme | Structure graphique du diagramme fixe, membres éditables |
| Infrastructures | En-tête ; bâtiments et équipements ; présentation du campus | Onglet Infrastructures | Image et alt du campus éditables |
| Formations | En-tête ; onglets supérieur / fondamental / thématique ; programmes ; pôles ; thématiques ; documentation | Onglet Formations | Fiches pédagogiques dans le même onglet |
| Recherche & CRD | En-tête ; CRD, axes, publications, thèmes ; archive VIGIE ; notes d'éclairage ; appel à l'action | Onglet Recherche & CRD | Liste des publications partagée et gérée dans Publications |
| Publications | En-tête ; catalogue ; documents officiels ; abonnement ; médiathèque | Onglet Publications | Documents officiels dans le même onglet |
| Coopération | En-tête ; partenariats bilatéraux ; multilatéraux ; autres partenariats | Onglet Coopération | Chaque section a son titre et son étiquette |
| Actualités | En-tête ; filtre ; liste des actualités ; bloc Opérations grand public | Onglet Actualités | Le bloc Opérations est après la liste, comme sur la page |
| Concours | En-tête ; annonces ; déroulement ; contact candidatures ; calendrier ; voir aussi | Onglet Concours | E-mails de candidature éditables |
| Médiathèque | En-tête ; filtres ; galerie | Onglet Médiathèque | Les médias sont dans la médiathèque centrale |
| Contact | En-tête ; formulaire ; coordonnées ; signalement ; carte | Onglet Contact | Coordonnées à source unique, utilisées aussi par l'en-tête, le pied de page, l'Organisation et les pages légales |
| Forum | En-tête ; contenu et bouton d'accès | Onglet Forum | |
| Mentions légales | En-tête ; contenu | Onglet Mentions légales | |
| Politique de confidentialité | En-tête ; contenu | Onglet Politique de confidentialité | |
| Page introuvable | Message et bouton de retour | Onglet Page introuvable | |
| Toutes pages | En-tête, pied de page, navigation | Onglet Site & navigation | Paramètres globaux |

### Sections partagées

- **Actualités** : la liste est modifiée dans l'onglet Actualités. L'accueil,
  le bandeau d'actualité, la section actualités et les annonces vidéo
  l'utilisent. Chaque section concernée le signale.
- **Publications** : la liste est modifiée dans Publications. L'accueil,
  le CRD et la page Recherche l'utilisent. Le CRD le signale.
- **Formations** : la liste est modifiée dans Formations. Les formations à la
  une et la présentation de l'école l'utilisent.
- **Partenaires de l'accueil** : liste modifiée dans Accueil. La page
  Coopération a ses propres listes de partenariats.
- **Coordonnées** : gérées dans Contact. L'en-tête, le pied de page,
  l'Organisation et les mentions légales les consomment.
- **Direction** : le nom, le grade, le titre et la photo du DG sont dans
  Accueil > Portrait. Le nom et la fonction sont réutilisés dans le rayonnement
  et le mot du DG ; l'Organisation utilise le même DG.
- **Statistiques** : gérées dans le bandeau d'ouverture de l'accueil.
- **Images et documents** : médiathèque centrale Supabase.

## 5. Corrections apportées

### 5.1 Champs orphelins

Les 13 champs admin auparavant sans effet public ont été reliés ou supprimés :
titres et sous-titres des pages Infrastructures et Actualités, bloc Opérations
grand public, coordonnées secondaires, slogan. Le slogan est désormais affiché
dans le pied de page. Le doublon `dg_full_name` a été remplacé par
`dg_grade` + `dg_name` + `dg_title`.

### 5.2 Clés branchées et champs ajoutés

- 47 des 52 clés dormantes ont été reliées aux pages (actualités d'accueil,
  rayonnement, témoignage, titres de coopération, d'organisation, de missions et
  de recherche, contact, concours, etc.).
- 62 clés publiques sans champ admin ont reçu leur champ.
- Des clés ont été ajoutées pour les sur-titres de pages, les CTA, les libellés
  de sections, les documents, la médiathèque, le forum, les mentions légales,
  la politique de confidentialité et le pied de page.
- Les valeurs de 17 clés anciennement dormantes ou orphelines ont été alignées
  dans la base de test sur le contenu actuellement affiché.

### 5.3 Doublons et mauvaise localisation

- Coordonnées : supprimées de l'onglet Organisation, conservées une seule fois
  dans Contact.
- Partenaires de l'accueil : déplacés de Coopération vers Accueil.
- Liste des publications : déplacée de Recherche vers Publications.
- Documents : répartis entre Publications et Formations.
- Identité, en-tête, pied de page et navigation : regroupés dans Site &
  navigation.
- DG : `dg_full_name` supprimé au profit des champs uniques de l'accueil.
- Section Opérations grand public : replacée après la liste des actualités.
- Ordre de l'onglet Accueil aligné sur la page publique.

### 5.4 Images et médiathèque

- Correction de `replaceMediaAssetFile` et `restoreMediaAssetVersion` : la
  nouvelle URL est propagée dans `site_content` et `media_usages`, le cache de
  contenu est mis à jour et la médiathèque est rechargée.
- Les versions précédentes restent conservées ; aucune version n'est écrasée.
- Les notices de l'interface ne promettent plus une propagation inexacte.
- Les lectures de contenu et de médiathèque sont rendues uniques pour éviter
  qu'une réponse HTTP en cache masque une publication récente.
- Le client Supabase force `cache: no-store` sur ses requêtes.

### 5.5 Cache et chargement

Le contenu par défaut du code est affiché pendant le chargement initial, puis
remplacé par les données Supabase. Pour rendre la lecture fiable après
publication, `loadAllContent` ajoute un filtre unique sans effet sur les
données et la médiathèque fait de même sur ses quatre requêtes.

### 5.6 Modifications visibles intentionnelles

Pour donner une destination aux champs orphelins et corriger des incohérences :

- le slogan du site (auparavant orphelin) est affiché dans le pied de page ;
- le formulaire Contact affiche son texte d'introduction, le bloc Carte affiche
  le titre « Nous trouver » et les coordonnées affichent le téléphone
  secondaire et la boîte postale, données déjà présentes mais masquées ;
- les liens légaux du pied de page utilisent les titres des pages Mentions
  légales et Politique de confidentialité ;
- la ligne « Direction » de l'Organisation utilise le titre du DG
  (`dg_title`) et le nom construit avec le grade et le nom, au lieu du doublon
  `dg_full_name` ;
- le bouton de l'appel à l'action de la page Recherche, qui pointait vers
  `/publications`, s'appelle désormais « Voir les publications » au lieu de
  « Voir la médiathèque ».


## 6. Tests fonctionnels réalisés

Tous les tests ont été exécutés dans Chrome réel via Playwright, sur le serveur
de développement local et le projet Supabase de test.

### 6.1 Tour des onglets de l'éditeur

- 19 onglets ouverts.
- 0 erreur console.
- Chaque onglet charge son titre, ses sections et son lien « Voir la page
  publique ».

### 6.2 Modification de texte et publication

Résultats : **11 vérifications réussies**, 0 erreur JavaScript.

1. Titre de la page Infrastructures (champ auparavant orphelin) modifié puis
   publié.
2. Titre visible sur `/infrastructures`.
3. Persistance après rechargement public.
4. Persistance dans l'éditeur après rechargement.
5. Restauration du titre et retour à l'affichage original.
6. Aucun effet de bord sur le titre principal de l'accueil.
7. Titre du formulaire Contact (clé anciennement dormante) modifié puis publié.
8. Titre du formulaire visible sur `/contact`.
9. Restauration du titre Contact.
10. Ajout d'une infrastructure dynamique, visible sur la page publique et
    persistante après rechargement.
11. Suppression de l'infrastructure dynamique, disparition sur la page publique
    et dans l'éditeur après rechargement.

### 6.3 Remplacement et restauration d'une version média

Média de test : « Mission d'études 2026 — Genève et Maroc ».

- Remplacement du fichier par une image PNG de test : nouvelle version créée
  dans Supabase Storage, contenu de l'article mis à jour, emplacement média mis
  à jour, page `/actualites` affichant la nouvelle image.
- Ancienne version conservée dans l'historique.
- Restauration de la version 1 : contenu et page publique revenus à l'image
  d'origine.
- **0 erreur JavaScript**.
- Version courante finale : version 1.

Ce test a mis en évidence puis validé la correction de la propagation des
versions. Les essais intermédiaires ont créé les versions 2 à 6 ; la version 1
est rétablie comme version courante. L'historique de ce média contient donc des
versions de test que l'interface ne permet pas de supprimer.

### 6.4 Toutes les routes publiques

18 routes testées, **0 erreur JavaScript** :

`/`, `/organisation`, `/organisation/genese`, `/organisation/missions`,
`/organisation/organigramme`, `/infrastructures`, `/formations`, `/recherche`,
`/publications`, `/cooperation`, `/actualites`, `/concours`, `/mediatheque`,
`/contact`, `/forum`, `/mentions-legales`,
`/politique-de-confidentialite`, `/page-introuvable`.

### 6.5 Qualité et sécurité

- `npx tsc -p tsconfig.app.json --noEmit` : OK.
- `npm run build` : OK (avertissement de taille de chunk uniquement).
- `npm run test:security` : 9 tests / 9 réussis.
- `npm run verify:security` : OK (12 fichiers, CSP, en-têtes, pas de source map).

## 7. Contenu restant en dur

Les éléments suivants restent techniques ou structurels et ne sont pas
administrables :

- libellés de champs de formulaire, messages de validation et libellés de
  chargement (« Envoi… », « Vérification… ») ;
- filtres de la médiathèque (« Tous les médias », « Galerie photos », etc.) ;
- libellés ARIA, icônes, bouton « Esc », indicateur de langue « FR » ;
- numéro « 404 », mot décoratif « EIFORCES » du bandeau de page ;
- structure interne du diagramme d'organigramme : directions, pôles et
  partenaires affichés dans le diagramme sont un graphique fixe ;
- drapeaux des partenaires de l'accueil : images techniques externes
  (`flagcdn.com`, Wikimedia) indexées par le code du partenaire ; le code, le
  nom et le rôle sont éditables, l'image du drapeau n'a pas de champ dédié ;
- logo, favicon et drapeaux techniques locaux, conformément au choix initial ;
- valeurs de repli du code : de nombreux composants utilisent encore
  `texte || "valeur de repli"` ou des tableaux d'images de repli si un champ ou
  une liste est vidé. Ces replis ne remplacent jamais une valeur enregistrée,
  mais ils réapparaissent lorsqu'un champ est volontairement laissé vide. C'est
  la principale limite restante par rapport à une suppression complète des
  contenus de repli.

Textes légaux : les intitulés de la liste « Création, Siège Social, Campus
d'Instruction, Téléphone, E-mail » restent fixes ; leurs valeurs sont éditables.

## 8. Limites et points d'attention

### 8.1 Cinq clés historiques inutilisées

`contact_hours_title`, `cooperation_intro_text`, `dg_full_name`,
`missions_pillars_raw`, `missions_tasks_raw`.

Ces clés ne sont ni affichées ni administrées. Elles sont conservées pour ne pas
supprimer de données existantes. `dg_full_name` est remplacé par les champs DG.

### 8.2 Données de contenu dans l'environnement de test

Le projet de test ne contenait initialement que deux lignes `site_content` :
`texts` et `news`. Les autres sections (galerie, vidéos, piliers, liens rapides,
partenaires, formations, etc.) utilisent les valeurs par défaut du code tant
qu'elles n'ont pas été enregistrées depuis l'admin. L'éditeur et le site public
partagent bien ces valeurs, mais la propagation d'une version média ne peut
mettre à jour que les données réellement présentes dans `site_content`. Après
un premier enregistrement de la section concernée, la propagation s'applique
normalement.

### 8.3 Suppression d'un utilisateur ayant créé des versions média

La suppression physique d'un compte ayant créé des versions média échoue
actuellement : la clé étrangère `media_versions.created_by` est en
`ON DELETE SET NULL`, ce qui déclenche une mise à jour bloquée par le trigger
d'immuabilité des versions. Le compte de test a donc été neutralisé : rôle
`viewer`, bannissement et suppression de son profil de l'administration. Son
compte d'authentification reste présent et référencé par les versions de test.
Une migration devra assouplir ce cas ou permettre la suppression des versions
de test.

### 8.4 Historique média de test

Les versions 2 à 6 du média « Mission d'études 2026 — Genève et Maroc » sont des
versions de test. La version 1 est courante, le contenu et les emplacements
sont restaurés, mais l'historique ne peut pas être purgé par l'interface.

### 8.5 Autres limites

- Le projet n'a pas de workflow brouillon/publication séparé : « Enregistrer et
  publier » publie immédiatement. Le statut « Enregistrement confirmé » est
  affiché.
- Les sections partagées sont à source unique et renvoyées par un texte de
  renvoi ; il n'y a pas de bouton de navigation interne entre onglets, mais le
  sélecteur de pages reste visible en permanence.
- Les médias déjà présents dans la bibliothèque et les usages historiques
  peuvent encore afficher des libellés de pages anciens dans la médiathèque ;
  les nouveaux libellés des 19 onglets ont été ajoutés au mapping.

## 9. Conclusion

Les 299 clés textuelles publiques disposent désormais d'un champ dans
l'éditeur, les clés historiques orphelines ont été branchées, les doublons de
sources ont été supprimés et chaque page publique possède son onglet dans
l'ordre de ses sections. Les tests réels de modification, de publication, de
suppression de liste, de remplacement d'image et de restauration ont réussi.

Les limites restantes concernent principalement des libellés techniques ou
structurels, les valeurs de repli du code et deux points de l'environnement de
test (contenu non semé et historique média de test). Elles sont détaillées
ci-dessus et ne remettent pas en cause la correspondance entre l'éditeur et les
sections publiques.
