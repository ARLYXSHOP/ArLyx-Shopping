# Profils publics et messages directs

Cette étape prépare le backend Supabase pour les profils clients/créateurs et le contact privé.

## Profils publics
La vue `public.arlyx_public_profiles` ne retourne que les champs de profil destinés à l'affichage public. Les coordonnées de contact sont renvoyées uniquement lorsque `profiles.contact_public` vaut true. Les champs privés de `profiles` ne sont pas exposés par cette vue.

## Messages directs
La table `public.arlyx_direct_messages` stocke les messages texte entre deux comptes authentifiés. RLS limite la lecture à l'expéditeur et au destinataire. L'expéditeur doit être le compte connecté. Seul le destinataire peut renseigner `read_at`; le contenu et les identifiants ne sont pas modifiables via l'accès client.

## Limite actuelle
Le backend est prêt pour cette structure, mais les pages HTML utilisent encore localStorage et l'authentification de l'interface n'est pas encore connectée. Les messages ne sont donc pas encore transmis entre utilisateurs. Ne pas afficher cette fonctionnalité comme une messagerie active avant le raccordement du client Supabase et des comptes.
