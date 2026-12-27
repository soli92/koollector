-- Database online: permesso di leggere i mazzi per le credenziali. Da applicare dopo prod-009-api-protection.sql.
-- Quelle gia' create continuano a non vederli; il permesso non si puo' cambiare dopo la creazione.
alter table koollector.api_tokens add column can_read_decks boolean not null default false;
