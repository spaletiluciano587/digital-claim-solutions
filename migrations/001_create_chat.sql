create table if not exists chat_sessions (
  id text primary key,
  short_code text not null unique,
  token_hash text not null unique,
  visitor_name text not null default 'Visitor',
  visitor_email text not null default '',
  source_page text not null default 'home',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists chat_messages (
  id bigserial primary key,
  session_id text not null references chat_sessions(id) on delete cascade,
  sender text not null check (sender in ('visitor', 'support')),
  sender_name text not null default '',
  body text not null,
  telegram_message_id bigint,
  created_at timestamptz not null default now()
);

create index if not exists idx_chat_messages_session_id
  on chat_messages(session_id, id);

create index if not exists idx_chat_messages_tg_id
  on chat_messages(telegram_message_id)
  where telegram_message_id is not null;

create table if not exists telegram_sync_state (
  id integer primary key check (id = 1),
  last_update_id bigint not null default 0,
  last_synced_at timestamptz not null default '1970-01-01T00:00:00Z'
);

insert into telegram_sync_state (id, last_update_id, last_synced_at)
values (1, 0, '1970-01-01T00:00:00Z')
on conflict (id) do nothing;
