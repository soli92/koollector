-- Migration 003 — mazzi
-- Da applicare dopo db-init.sql. Ripetibile.
-- `data` e' il mazzo cosi' come lo salva l'app; null: rimosso, da togliere anche dagli altri dispositivi.
-- json e non jsonb: l'app riconosce un mazzo identico confrontando il testo, e jsonb riordina i campi.
CREATE SEQUENCE IF NOT EXISTS decks_version_seq;

CREATE TABLE IF NOT EXISTS decks (
  owner_id uuid NOT NULL REFERENCES users (id),
  id text NOT NULL,
  data json,
  updated_at timestamptz NOT NULL, -- quando e' cambiato sul dispositivo: vince il piu' recente
  version bigint NOT NULL DEFAULT nextval('decks_version_seq'), -- ordine di arrivo sul server
  PRIMARY KEY (owner_id, id)
);

CREATE INDEX IF NOT EXISTS idx_decks_owner_version ON decks (owner_id, version);
