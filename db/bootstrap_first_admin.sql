-- =============================================================================
-- FACTURE PRO — Création du PREMIER administrateur
-- À exécuter dans Neon → SQL Editor, avec le rôle propriétaire (neondb_owner).
-- Le serveur de l'application n'a PAS le droit d'exécuter ces fonctions :
-- personne ne peut devenir admin depuis l'application.
-- =============================================================================

-- Prérequis : le compte existe déjà (inscription par e-mail ou Google) et s'est
-- connecté au moins une fois à l'application.
select app.bootstrap_first_admin('ton.email@exemple.com');

-- Ensuite, sur /admin : scanner le QR code avec Google Authenticator,
-- puis saisir le code à 6 chiffres. La 2FA est obligatoire pour l'admin.

-- -----------------------------------------------------------------------------
-- Opérations de maintenance (propriétaire uniquement)
-- -----------------------------------------------------------------------------
-- Ajouter un autre administrateur :
--   select app.grant_admin('autre.admin@exemple.com');
-- Retirer le rôle admin (impossible pour le dernier admin actif) :
--   select app.grant_admin('autre.admin@exemple.com', false);
-- Téléphone perdu : réinitialiser la 2FA d'un admin (nouvel enrôlement demandé) :
--   select app.reset_admin_2fa('ton.email@exemple.com');
-- Vérifier les administrateurs :
--   select email, role, account_status from app.users where role = 'admin';
