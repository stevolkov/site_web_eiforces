# EIFORCES · LOT02 · Administration et médiathèque

Ce correctif s’applique au projet eiforces-redesign après le LOT01. Il contient uniquement les fichiers modifiés ou ajoutés. Les fichiers de configuration locale, les photos, les dépendances et la compilation sont exclus.

## Installation

1. Conservez une copie de votre projet actuel et enregistrez vos modifications en cours. Si des fichiers ont changé depuis le LOT01, comparez-les avant de les remplacer.
2. Dans Windows, décompressez l’archive dans un dossier temporaire. Copiez les dossiers src, supabase, tests et docs dans le dossier eiforces-redesign qui contient package.json. Fusionnez les dossiers et remplacez les fichiers concernés. Conservez votre fichier .env.
3. Dans Supabase, vérifiez que vous êtes sur le projet voulu et que les migrations antérieures, notamment 20261227000000 et 20261228000000 du LOT01, sont appliquées. Dans SQL Editor, ouvrez une nouvelle requête, copiez le contenu complet de `supabase/migrations/20261229000000_lot02_gallery_usage.sql` puis exécutez-le une fois. Le déploiement habituel des migrations peut aussi effectuer cette étape. La migration est rejouable. Les fichiers du dossier tests sont réservés à une base de test.
4. Si les dépendances du projet sont déjà installées, aucune installation supplémentaire n’est nécessaire. Depuis la racine, lancez `npm run build` puis `npm run dev` pour le contrôle local. Pour le site hébergé, déployez ensuite le code selon la procédure habituelle.

La migration ne réinitialise aucune sélection et ne supprime aucun enregistrement lors de son installation. Elle protège les médias sélectionnés contre la suppression et l’archivage, y compris lors du remplacement de leur dernier emplacement sur une page. Elle empêche aussi la republication automatique à la restauration. Une photo remplacée sur une page et encore publiée en galerie reste dans la bibliothèque active. L’historique de l’emplacement conserve le remplacement.

## Utilisation

- **Tous** réunit les médias actifs. **Sur les pages** et **Galerie publique** peuvent contenir le même média. **Sans utilisation** regroupe les médias actifs sans emplacement de page et hors galerie. Les références historiques continuent de protéger les fichiers contre la suppression.
- Le nom de la page et l’interrupteur de galerie sont indépendants. « Aucune page » et « En galerie » indiquent une publication uniquement dans la galerie. Un clic sur l’interrupteur est immédiatement enregistré. La case de sélection n’entraîne à elle seule aucune publication.
- Cochez plusieurs vignettes, puis utilisez la barre d’actions. Pour un groupe mixte, le nombre indiqué sur chaque action correspond aux seuls fichiers qui changeront d’état. La sélection est limitée à la page de résultats en cours. Le passage grille/liste la conserve. Changer de page, de filtre, d’onglet ou de tri l’efface.
- **Importer** ouvre le choix des fichiers et la zone de dépôt. La publication est désactivée par défaut à chaque import. Un doublon déjà présent conserve son état.
- Cliquez sur une photo ou son titre pour modifier les informations, voir les pages concernées, les versions et l’historique. **Remplacer le fichier** dans la fiche globale agit sur tous les emplacements de ce même fichier. Pour changer seulement la photo d’une section, utilisez le sélecteur de la page dans **Contenus du site**.
- Un retrait de la galerie ne supprime ni le fichier ni ses autres usages. Il ne rend pas privée une URL Storage publique. Les sélections antérieures explicites restent en place.
- Sur petit écran, le menu de vue regroupe les onglets. **Filtres** donne accès à la catégorie, à la page et à la période.

## Contrôle rapide

1. Dans **Contenus du site**, ouvrez Médiathèque puis **Gérer la sélection publique**. Comparez le compteur au contenu de **Galerie publique**. Utilisez **Voir la galerie** pour ouvrir le site.
2. Importez une photo de test sans cocher la publication. Activez ensuite sa visibilité en galerie, rechargez et vérifiez que le média est absent de **Sans utilisation**. Retirez-le de la galerie et confirmez que le fichier reste disponible.
3. Sur un environnement de test, remplacez l’unique emplacement d’une photo également publiée en galerie. Vérifiez sa présence en galerie et l’historique. Archivez une photo sans utilisation puis restaurez-la. Elle doit rester hors galerie.
4. Pour les contrôles automatisés, utilisez Node 24 et lancez `node --test tests/*.test.ts` puis `npm run build` et `npm run verify:security`. Le scénario SQL `tests/media-lot02.sql` demande une session éditeur authentifiée dans une base de test, et se termine par ROLLBACK.

Pour revenir à l’interface du LOT01, restaurez votre copie des sources et reconstruisez le site. La protection en base reste en place et peut refuser une action proposée par l’ancienne interface. N’effacez aucune donnée pour changer de version.
