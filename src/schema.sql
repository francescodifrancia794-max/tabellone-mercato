create table if not exists settings (k text primary key, v text not null);
create table if not exists users (
  id bigserial primary key, email text unique not null, nome text not null, password_hash text not null,
  ruolo text not null default 'utente' check (ruolo in ('utente','admin')), attivo boolean not null default true,
  preferenze jsonb not null default '{}', creato timestamptz not null default now());
create table if not exists sessions (token_hash text primary key, user_id bigint not null references users on delete cascade, scade timestamptz not null);
create table if not exists teams (
  id text primary key, wikidata text, nome text not null, campionato text not null, colori jsonb not null, motivo text not null,
  alias jsonb not null default '[]', principale boolean not null default false, allenatore text, allenatore_dal date, api_id int, rosa_aggiornata timestamptz, logo text);
create table if not exists players (
  id text primary key, nome text not null, nome_ricerca text not null, nato date, nazionalita text, ruolo text, team_id text references teams, numero text,
  completo text, altezza int, capitano boolean not null default false, squadra_nome text, pagina text, cognome text,
  in_prestito boolean not null default false, prestito_da text, prestito_fine date, foto text, foto_fonte text, valore text, valore_fonte text, valore_data date,
  contratto_fino date, contratto_fonte text, svincolato boolean not null default false, fonte_dati text not null, api_id int, aggiornato timestamptz not null default now(), bloccato boolean not null default false);
create index if not exists players_team on players(team_id);
create table if not exists career (
  id bigserial primary key, player_id text not null references players on delete cascade, ordine int not null, squadra text not null, team_id text references teams,
  anni text, prestito boolean not null default false, presenze int, gol int, fonte text not null);
create index if not exists career_player on career(player_id);
create table if not exists sources (
  id text primary key, nome text not null, tipo text not null check (tipo in ('rss','youtube')), url text, sito text not null,
  categoria text not null check (categoria in ('testata','giornalista','club','competizione')), team_id text references teams, lingua text not null default 'it',
  solo_calcio boolean not null default true, minuti int not null default 10, attiva boolean not null default true, nota text,
  etag text, modificato text, ultimo_controllo timestamptz, ultimo_successo timestamptz, ultimo_errore text, errori int not null default 0);
create table if not exists news (
  id bigserial primary key, source_id text not null references sources, guid text not null, url text not null, titolo text not null, sommario text, immagine text,
  pubblicata timestamptz not null, raccolta timestamptz not null default now(), aggiornata timestamptz not null default now(),
  mercato boolean not null default false, stato text, tipo text, formula text, categoria text not null default 'calcio', affidabilita text not null, breaking boolean not null default false,
  gruppo bigint, letture int not null default 0, nascosta boolean not null default false, corretta boolean not null default false, unique (source_id, guid));
create index if not exists news_data on news(pubblicata desc);
create index if not exists news_gruppo on news(gruppo);
create table if not exists news_teams (news_id bigint references news on delete cascade, team_id text references teams, nel_titolo boolean not null default true, primary key (news_id, team_id));
create index if not exists news_teams_team on news_teams(team_id);
create table if not exists news_players (news_id bigint references news on delete cascade, player_id text references players on delete cascade, nel_titolo boolean not null default true, primary key (news_id, player_id));
create index if not exists news_players_player on news_players(player_id);
create table if not exists news_updates (id bigserial primary key, news_id bigint not null references news on delete cascade, quando timestamptz not null default now(), campo text not null, prima text, dopo text, autore text not null default 'automatico');
create table if not exists transactions (
  id bigserial primary key, chiave text unique not null, player_id text references players on delete set null, giocatore text not null,
  da_team text references teams, da_nome text, a_team text references teams, a_nome text,
  tipo text not null check (tipo in ('acquisto','prestito','rinnovo','svincolo','allenatore')), stato text not null check (stato in ('ufficiale','avanzata','corso','rumor','sfumata')),
  affidabilita text not null, creata timestamptz not null, aggiornata timestamptz not null, news_id bigint references news on delete set null,
  automatica boolean not null default true, bloccata boolean not null default false, nascosta boolean not null default false);
create index if not exists transactions_data on transactions(aggiornata desc);
create table if not exists transaction_history (
  id bigserial primary key, transaction_id bigint not null references transactions on delete cascade, quando timestamptz not null, stato_prima text, stato_dopo text not null,
  news_id bigint references news on delete set null, source_id text references sources, nota text, autore text not null default 'automatico');
create table if not exists transaction_news (transaction_id bigint references transactions on delete cascade, news_id bigint references news on delete cascade, primary key (transaction_id, news_id));
create table if not exists transfers (transaction_id bigint primary key references transactions on delete cascade, costo text, contratto text, annuncio date, link_ufficiale text);
create table if not exists loans (transaction_id bigint primary key references transactions on delete cascade, formula text, costo text, fine date, rientrato boolean not null default false);
alter table transactions add column if not exists sessione text;
alter table transactions add column if not exists ricerca text not null default '';
alter table news add column if not exists ricerca text not null default '';
create table if not exists rumors (id bigserial primary key, transaction_id bigint not null references transactions on delete cascade, news_id bigint unique references news on delete cascade, source_id text not null references sources, data timestamptz not null, stato text not null, verificato boolean not null default false);
create table if not exists favorites (user_id bigint references users on delete cascade, tipo text not null check (tipo in ('team','player','news')), rif text not null, creato timestamptz not null default now(), primary key (user_id, tipo, rif));
create table if not exists notifications (id bigserial primary key, user_id bigint not null references users on delete cascade, tipo text not null, titolo text not null, testo text not null, url text not null, creata timestamptz not null default now(), letta boolean not null default false);
create index if not exists notifications_user on notifications(user_id, creata desc);
create table if not exists push_subscriptions (endpoint text primary key, user_id bigint not null references users on delete cascade, dati jsonb not null, creata timestamptz not null default now());
create table if not exists fetch_log (id bigserial primary key, source_id text references sources, quando timestamptz not null default now(), ok boolean not null, nuove int not null default 0, aggiornate int not null default 0, ms int, errore text);

create table if not exists fanta (user_id bigint references users on delete cascade, player_id text references players on delete cascade, team_id text references teams, creato timestamptz not null default now(), primary key (user_id, player_id));
