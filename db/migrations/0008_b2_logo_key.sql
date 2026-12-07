-- Switch logo storage from Cloudinary to Backblaze B2
ALTER TABLE fp.profiles DROP COLUMN IF EXISTS logo_public_id;
ALTER TABLE fp.profiles DROP COLUMN IF EXISTS logo_version;
ALTER TABLE fp.profiles ADD COLUMN IF NOT EXISTS logo_key text;
