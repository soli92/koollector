-- Migration 010 — permesso di leggere i mazzi per le credenziali. Dopo migrate-009-api-protection.sql. Ripetibile.
-- Quelle gia' create continuano a non vederli; il permesso non si puo' cambiare dopo la creazione.
alter table api_tokens add column if not exists can_read_decks boolean not null default false;
