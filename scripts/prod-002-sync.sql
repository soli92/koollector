-- Database online: tabelle della sincronizzazione. Da applicare dopo prod-setup.sql.
-- Stessa struttura di db-init.sql + migrate-002-collection-roles.sql, nello schema privato.
create table koollector.collections (
  id uuid primary key,
  name text not null,
  created_by_user_id uuid,
  created_at timestamptz default now()
);

create table koollector.collection_members (
  collection_id uuid not null,
  user_id uuid not null,
  role text not null default 'member'
    constraint collection_members_role_check check (role in ('owner', 'member', 'viewer')),
  primary key (collection_id, user_id)
);

create table koollector.sync_events (
  event_id uuid primary key,
  device_id uuid not null,
  actor_user_id uuid not null,
  collection_id uuid not null,
  received_at timestamptz default now()
);

create table koollector.changes (
  cursor bigserial primary key,
  collection_id uuid not null,
  entity_type text not null,
  entity_id uuid not null,
  op text not null,
  payload jsonb,
  server_ts timestamptz default now()
);

create index idx_changes_collection_cursor on koollector.changes (collection_id, cursor);

-- L'API aggiunge e legge: non puo' cancellare nulla ne' riscrivere la storia delle modifiche.
grant select, insert on
  koollector.collections, koollector.collection_members, koollector.sync_events, koollector.changes
  to koollector_api;
-- Serve a SELECT ... FOR SHARE, con cui pushEvents blocca le appartenenze durante la scrittura.
grant update (role) on koollector.collection_members to koollector_api;
grant usage on sequence koollector.changes_cursor_seq to koollector_api;
