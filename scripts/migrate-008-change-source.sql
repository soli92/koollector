-- Migration 008 — da quale evento viene ogni modifica. Dopo migrate-007-api-tokens-write.sql. Ripetibile.
-- Le modifiche gia' presenti restano senza origine.
alter table changes add column if not exists source_event_id uuid;
