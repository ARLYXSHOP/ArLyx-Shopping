# Contrôle des archives de produits

Les archives ZIP des créateurs restent dans le bucket privé `marketplace-private`.

Lorsqu'un créateur soumet un produit, le portail appelle l'Edge Function
`screen-product-archive`. Cette fonction exige une session authentifiée et vérifie
que l'utilisateur est le propriétaire du produit ou un administrateur.

## Contrôles automatiques actuels

- Vérification de la structure ZIP et du répertoire central.
- Refus des chemins absolus, des chemins contenant `..`, des liens symboliques,
  des archives chiffrées et des archives multi-volumes.
- Refus des méthodes de compression non prises en charge, des archives ZIP64
  dans cette version et des archives contenant trop d'entrées.
- Limites de taille décompressée et de ratio de compression pour réduire les
  risques d'archives bombes.
- Signalement/refus des extensions exécutables courantes.
- Calcul et enregistrement de l'empreinte SHA-256.

L'administration affiche le résultat du contrôle et ne peut pas approuver un
produit tant que le statut n'est pas `passed`, avec une empreinte et une date
de contrôle enregistrées.

## Limite importante

Ce contrôle est une **inspection structurelle**, pas un antivirus. Il ne décompresse
pas les fichiers pour analyser leur contenu et ne garantit donc pas l'absence de
malware. Les archives qui passent restent soumises à la modération humaine.
Une intégration antivirus dédiée sera nécessaire avant de présenter le système
comme une analyse antivirus complète.

## Déploiement

- Edge Function : `supabase/functions/screen-product-archive/index.ts`
- Fonction : `screen-product-archive`
- JWT obligatoire : activé
- Bucket d'archives : `marketplace-private` (privé, 100 MiB maximum)
