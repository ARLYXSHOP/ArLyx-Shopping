# Profils et messagerie ARLYX — connexion Supabase

## Ajouts
- `arlyx_member_profiles` stocke les profils client et créateur, le nom public, le nom d'utilisateur, la biographie, le pays, les contacts facultatifs et la visibilité.
- RLS activée : chaque membre peut lire son profil et modifier uniquement sa propre ligne. Les profils marqués publics sont lisibles par les autres utilisateurs authentifiés.
- Bucket public `arlyx-avatars` pour les photos de profil. Les écritures et suppressions sont limitées au dossier UUID du propriétaire ; taille maximale 5 Mo et formats image usuels.
- `pages/profile.html` charge et enregistre les informations dans Supabase et téléverse la photo.
- `pages/developer-profile.html` charge les données publiques du membre connecté.
- `pages/messages.html` utilise `arlyx_direct_messages` pour envoyer, afficher et marquer comme lus les messages directs.
- `pages/settings.html` synchronise le type de profil, la visibilité du profil et la déconnexion.

## Limites connues
- La lecture des profils publics et l'envoi de messages nécessitent actuellement une session authentifiée. La consultation publique anonyme n'est pas activée.
- Les publications multi-images et les galeries de créations restent encore sur localStorage.
- Les préférences générales (langue, devise, apparence et notifications) restent locales.
- La vérification bout en bout nécessite deux comptes réels et les liens de confirmation e-mail autorisés dans Supabase Auth.
- Ne jamais placer une clé secret/service_role dans le navigateur. Le client utilise uniquement la clé publishable.

## Vérification
La table `public.arlyx_member_profiles` existe, RLS est activée et le bucket `arlyx-avatars` est configuré. Les avertissements de sécurité existants concernant des fonctions d'administration et des tables internes n'ont pas été modifiés dans ce lot.
