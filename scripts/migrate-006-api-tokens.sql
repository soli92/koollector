-- Migration 006 — credenziali in sola lettura per applicativi e agenti
-- Da applicare dopo migrate-005-delete-account.sql. Ripetibile.
-- `token_hash`: il valore della credenziale non si conserva.
create table if not exists api_tokens (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references users (id),
  collection_id uuid not null,
  name text not null,
  token_hash text not null unique,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  last_used_at timestamptz,
  revoked_at timestamptz,
  -- Richieste nel minuto e nel giorno (UTC) di last_used_at.
  minute_count int not null default 0,
  day_count int not null default 0
);

create index if not exists idx_api_tokens_owner on api_tokens (owner_id);

create or replace function delete_account(account uuid) returns boolean
language plpgsql security definer
set search_path from current
as $$
declare
  owned uuid[];
begin
  -- Il blocco ferma le scritture dello stesso account ancora in corso (mazzi e nuove collezioni).
  perform 1 from users where id = account for update;
  if not found then return false; end if;

  delete from deck_shares where owner_id = account or member_id = account;
  delete from decks where owner_id = account;
  delete from api_tokens where owner_id = account;

  select coalesce(array_agg(collection_id), '{}') into owned
    from collection_members where user_id = account and role = 'owner';
  delete from collection_members where user_id = account or collection_id = any(owned);
  delete from changes where collection_id = any(owned);
  delete from sync_events where actor_user_id = account or collection_id = any(owned);
  delete from collections where id = any(owned);
  update collections set created_by_user_id = null where created_by_user_id = account;

  delete from users where id = account;
  return true;
end
$$;
