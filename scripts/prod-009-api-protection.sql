-- Database online: interruttore degli accessi esterni e registro del loro uso. Da applicare dopo prod-008-change-source.sql.
-- Uso e comandi in docs/api/protezioni.md. Una transazione: tutto o niente.
begin;

-- Una sola riga. La cambia solo chi amministra il database: l'API la legge.
create table koollector.api_settings (
  id boolean primary key default true check (id),
  credentials_suspended boolean not null default false
);
insert into koollector.api_settings default values;

-- Una riga per credenziale, ora, operazione ed esito: anche un abuso continuo occupa poche righe.
create table koollector.api_access_log (
  token_id uuid not null references koollector.api_tokens (id) on delete cascade,
  hour timestamptz not null,
  operation text not null,
  outcome text not null,
  count int not null default 1,
  last_at timestamptz not null default now(),
  primary key (token_id, hour, operation, outcome)
);

grant select on koollector.api_settings to koollector_api;
-- Nessun DELETE.
grant select, insert, update (count, last_at) on koollector.api_access_log to koollector_api;

commit;
