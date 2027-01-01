# Conservation et optimisation des médias ARLYX

## Règles appliquées
- Les messages texte de projet ne sont jamais concernés par le nettoyage des médias.
- Les fichiers officiels de livraison restent dans le bucket privé `arlyx-project-files`.
- Les images et vidéos de conversation doivent être envoyées dans le bucket séparé `arlyx-message-media`.
- À l'approbation définitive d'un projet, un trigger ajoute ses pièces jointes temporaires à `arlyx_media_cleanup_queue`.
- Le bucket des pièces jointes est privé et limité à 20 Mio par fichier; seuls les types image/vidéo autorisés sont acceptés.

## Nettoyage effectif
La base de données crée la file de nettoyage, mais ne supprime pas directement les objets Storage (cela évite de modifier directement les tables internes de Storage). Un worker Edge sécurisé utilisant la clé service-role doit traiter la file via l'API Storage, puis marquer les lignes comme supprimées/traitées. Ce worker et son ordonnanceur ne sont pas activés dans cette étape: aucun secret de service ni secret cron n'a été injecté dans le dépôt. Tant que le worker n'est pas déployé, les médias restent présents dans Storage même s'ils sont en file d'attente.

## Compression
`assets/js/arlyx-image-optimizer.js` fournit `ARLYXMedia.optimizeImage(file)`: redimensionnement maximum 1920 px et conversion WebP à qualité 0,82 lorsque le résultat est réellement plus petit. GIF animés et SVG sont laissés intacts. Le script est un composant réutilisable; les formulaires d'upload publics devront l'appeler avant l'envoi. Il ne peut pas compresser rétroactivement les images statiques déjà versionnées dans GitHub Pages. Les fichiers de livraison ne doivent jamais être optimisés par ce helper.

## Worker de suppression
La fonction Edge `cleanup-approved-message-media` est déployée et active avec vérification JWT. Elle traite jusqu'à 100 éléments en attente par appel, supprime les objets du bucket `arlyx-message-media`, puis marque les métadonnées comme supprimées et les tâches comme traitées. Elle exige un jeton service-role en Bearer et ne doit jamais être appelée depuis le navigateur.

**Planification non activée:** aucun secret service-role n'est stocké dans Vault/cron par cette intervention. Pour éviter d'exposer une clé privilégiée, aucun appel automatique récurrent n'a été configuré. La fonction est prête, mais un ordonnanceur serveur sécurisé doit encore l'appeler périodiquement.

## Formulaires raccordés
- `pages/developer.html`: icône et captures d'écran sont compressées avant d'être utilisées par le formulaire. Le fichier de l'application et la preuve de création ne sont pas touchés.
- `pages/profile.html`: photo de profil compressée avant son aperçu local.
- Les pages de conversation et de partage de fichiers restent des prototypes localStorage / sélection locale. Elles ne téléversent pas encore d'images ou de vidéos vers le nouveau bucket; leur raccordement exige une authentification Supabase réelle et un flux de partage serveur.
