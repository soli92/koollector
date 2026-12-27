-- Database online: da quale evento viene ogni modifica, e quindi chi l'ha fatta (sync_events.device_id).
-- Da applicare dopo prod-007-api-tokens-write.sql. Le modifiche gia' presenti restano senza origine.
alter table koollector.changes add column source_event_id uuid;
