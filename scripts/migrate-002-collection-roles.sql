-- Migration 002 — ruoli delle collezioni
-- Da applicare dopo migrate-001-auth.sql. Ripetibile.
--   owner  = legge e scrive, ha creato la collezione
--   member = legge e scrive
--   viewer = legge soltanto

-- Le collezioni create prima di questa migrazione possono non avere il creatore tra i membri.
INSERT INTO collection_members (collection_id, user_id, role)
SELECT id, created_by_user_id, 'owner'
FROM collections
WHERE created_by_user_id IS NOT NULL
ON CONFLICT (collection_id, user_id) DO UPDATE SET role = 'owner';

ALTER TABLE collection_members DROP CONSTRAINT IF EXISTS collection_members_role_check;
ALTER TABLE collection_members
  ADD CONSTRAINT collection_members_role_check CHECK (role IN ('owner', 'member', 'viewer'));
