-- Database online (Supabase): tabelle in uno schema privato, non esposto dalla Data API,
-- e un ruolo dedicato con i soli permessi che servono all'accesso.
-- Dopo: ALTER ROLE koollector_api PASSWORD '...' (la password non va versionata).
create schema if not exists koollector;

create table koollector.users (
  id uuid primary key,
  display_name text not null default 'User',
  email text,
  provider text,
  provider_id text,
  created_at timestamptz default now()
);

create unique index idx_users_provider_id
  on koollector.users (provider, provider_id)
  where provider is not null;

create role koollector_api login;
alter role koollector_api set search_path = koollector;
grant usage on schema koollector to koollector_api;
grant select, insert, update on koollector.users to koollector_api;
