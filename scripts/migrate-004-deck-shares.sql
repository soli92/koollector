-- Migration 004 — condivisione dei mazzi in sola lettura
-- Da applicare dopo migrate-003-decks.sql. Ripetibile.
-- Una riga e' un invito finche' member_id e' null, poi l'accesso di quella persona.
CREATE TABLE IF NOT EXISTS deck_shares (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL,
  deck_id text NOT NULL,
  token_hash text NOT NULL UNIQUE, -- il segreto del link non si conserva
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL, -- vale per accettare: l'accesso gia' dato non scade
  member_id uuid REFERENCES users (id),
  accepted_at timestamptz,
  revoked_at timestamptz,
  FOREIGN KEY (owner_id, deck_id) REFERENCES decks (owner_id, id),
  CHECK (member_id <> owner_id)
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_deck_shares_member
  ON deck_shares (member_id, owner_id, deck_id) WHERE revoked_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_deck_shares_deck ON deck_shares (owner_id, deck_id);
