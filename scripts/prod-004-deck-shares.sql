-- Database online: condivisione dei mazzi. Da applicare dopo prod-003-decks.sql.
-- Stessa struttura di migrate-004-deck-shares.sql, nello schema privato.
create table koollector.deck_shares (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null,
  deck_id text not null,
  token_hash text not null unique,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  member_id uuid references koollector.users (id),
  accepted_at timestamptz,
  revoked_at timestamptz,
  foreign key (owner_id, deck_id) references koollector.decks (owner_id, id),
  check (member_id <> owner_id)
);

create unique index idx_deck_shares_member
  on koollector.deck_shares (member_id, owner_id, deck_id) where revoked_at is null;
create index idx_deck_shares_deck on koollector.deck_shares (owner_id, deck_id);

-- Nessun DELETE. Mazzo, proprietario, segreto e scadenza non si possono cambiare.
grant select, insert, update (member_id, accepted_at, revoked_at)
  on koollector.deck_shares to koollector_api;
