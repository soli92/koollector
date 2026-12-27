-- Database online: permesso di scrittura per le credenziali. Da applicare dopo prod-006-api-tokens.sql.
-- Quelle gia' create restano in sola lettura; il permesso non si puo' cambiare dopo la creazione.
alter table koollector.api_tokens add column can_write boolean not null default false;
