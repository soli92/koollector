-- Migration 007 — permesso di scrittura per le credenziali. Dopo migrate-006-api-tokens.sql. Ripetibile.
-- Quelle gia' create restano in sola lettura; il permesso non si puo' cambiare dopo la creazione.
alter table api_tokens add column if not exists can_write boolean not null default false;
