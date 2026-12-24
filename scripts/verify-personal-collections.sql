-- Verifica: ogni collezione personale (ID uguale a quello del suo utente) e' del suo titolare.
-- Sola lettura e solo conteggi. Atteso: anomalie = 0.
with personal as (
  select c.id,
    c.created_by_user_id = c.id as created_by_owner,
    exists (select 1 from koollector.collection_members m
            where m.collection_id = c.id and m.user_id = c.id and m.role = 'owner') as has_owner,
    exists (select 1 from koollector.collection_members m
            where m.collection_id = c.id and m.user_id <> c.id and m.role = 'owner') as has_stranger
  from koollector.collections c
  join koollector.users u on u.id = c.id
)
select count(*) as collezioni_personali,
  count(*) filter (where created_by_owner is not true or not has_owner or has_stranger) as anomalie
from personal;
