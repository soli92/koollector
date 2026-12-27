-- Migration 009 — interruttore degli accessi esterni e registro del loro uso
-- Da applicare dopo migrate-008-change-source.sql. Ripetibile.
create table if not exists api_settings (
  id boolean primary key default true check (id),
  credentials_suspended boolean not null default false
);
insert into api_settings default values on conflict do nothing;

create table if not exists api_access_log (
  token_id uuid not null references api_tokens (id) on delete cascade,
  hour timestamptz not null,
  operation text not null,
  outcome text not null,
  count int not null default 1,
  last_at timestamptz not null default now(),
  primary key (token_id, hour, operation, outcome)
);
