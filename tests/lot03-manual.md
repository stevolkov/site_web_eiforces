# LOT03 · Recette sur le projet de test

Utiliser une base et un bucket de test, des profils de test distincts et aucune donnée personnelle réelle. Consulter d’abord `docs/admin/LOT03.md`. Marquer les essais comme validés uniquement après observation du résultat.

- [ ] Avant et après la migration finale, le contrôle du relais termine sans erreur. Sur une page publique, les photos de couverture, les photos d’articles, les valeurs par défaut, les PDF et les vidéos fonctionnent.
- [ ] Après la migration finale, une ancienne URL Storage publique, vérifiée avec une nouvelle requête sans cache, ne donne plus accès à un fichier interne. Une requête du relais pour un média privé ou archivé ne renvoie aucun lien. Les fichiers déjà téléchargés et les caches externes restent à traiter séparément.
- [ ] Un compte sans rôle ne peut pas ouvrir la gestion. Un mot de passe seul ne déverrouille aucune opération réservée. Vérifier l’enrôlement TOTP, un code erroné, un code valide, la reconnexion et la récupération encadrée d’un compte.
- [ ] Si le hook de limitation est activé, cinq erreurs sur un compte de test sont suivies d’un refus même avec le bon mot de passe. Vérifier la fin du délai. Ne pas faire cet essai sur le dernier administrateur.
- [ ] Après trente minutes sans interaction, une modification est refusée et un rechargement demande une nouvelle connexion. Révoquer le compte éditeur depuis une autre session. Vérifier le refus immédiat en base puis le retour à la connexion dans l’interface. Contrôler le journal de l’administrateur.
- [ ] Vérifier que l’éditeur ne voit aucune commande de suppression définitive ni de réinitialisation. Confirmer les refus serveur avec le banc SQL. Vérifier que le changement de rôle d’un autre compte fonctionne pour l’administrateur et invalide ses anciennes sessions.
- [ ] Importer deux photos. Laisser la première sans sélection et publier la seconde. Recharger la galerie et tester les filtres. Ajouter puis retirer les deux photos en groupe. Vérifier que l’image utilisée sur l’accueil s’y affiche toujours. Contrôler l’archivage, la restauration et l’historique des versions.
- [ ] Tester un fichier valide de chaque type autorisé, un fichier mal nommé et un dépassement de taille. Interrompre le scanner de recette. Le transfert doit être refusé sans créer d’objet. Rétablir le scanner et contrôler l’import. Vérifier la mise à jour de ses signatures.
- [ ] Publier une revue PDF avec couverture, vérifier son téléchargement puis la dépublier. Vérifier que le relais cesse de signer son URL et que l’aperçu éditeur reste disponible. Contrôler les autres buckets sans les modifier.
- [ ] Envoyer un contact, un signalement et une inscription. Vérifier la réception, le refus d’un doublon rapproché et l’absence de fausse confirmation. Confirmer que l’éditeur peut marquer un message comme lu.
- [ ] Tester la suppression par un administrateur uniquement avec une fiche de test sans usage. Vérifier le blocage pour une fiche encore publiée, utilisée ou liée à l’historique. Contrôler les éventuels fichiers privés restés sans fiche. Aucun nettoyage automatique en masse.

