-- 0015 : Stockage chiffré (AES-256-GCM) du code tant qu'il est actif,
-- pour permettre l'envoi / renvoi par e-mail ou WhatsApp et l'affichage dans l'espace du client assigné.
alter table fp.activation_codes
  add column if not exists code_encrypted text;
