-- Database online: mazzi. Da applicare dopo prod-setup.sql.
-- Stessa struttura di migrate-003-decks.sql, nello schema privato.
create sequence koollector.decks_version_seq;

create table koollector.decks (
  owner_id uuid not null references koollector.users (id),
  id text not null,
  data json,
  updated_at timestamptz not null,
  version bigint not null default nextval('koollector.decks_version_seq'),
  primary key (owner_id, id)
);

create index idx_decks_owner_version on koollector.decks (owner_id, version);

-- Nessun DELETE: una rimozione svuota `data` e resta visibile agli altri dispositivi.
-- Proprietario e ID non si possono cambiare.
grant select, insert, update (data, updated_at, version) on koollector.decks to koollector_api;
grant usage on sequence koollector.decks_version_seq to koollector_api;
