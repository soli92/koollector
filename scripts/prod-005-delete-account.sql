-- Database online: eliminazione dell'account. Da applicare dopo prod-004-deck-shares.sql.
-- L'API continua a non avere DELETE: puo' solo chiamare questa funzione, che cancella un account intero.
create function koollector.delete_account(account uuid) returns boolean
language plpgsql security definer
set search_path = koollector, pg_temp
as $$
declare
  owned uuid[];
begin
  -- Il blocco ferma le scritture dello stesso account ancora in corso (mazzi e nuove collezioni).
  perform 1 from users where id = account for update;
  if not found then return false; end if;

  delete from deck_shares where owner_id = account or member_id = account;
  delete from decks where owner_id = account;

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

revoke all on function koollector.delete_account(uuid) from public;
grant execute on function koollector.delete_account(uuid) to koollector_api;
