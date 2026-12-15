create table if not exists clients (
  id text primary key,
  email text not null unique,
  password_hash text not null,
  first_name text not null default '',
  middle_name text not null default '',
  last_name text not null default '',
  phone text not null default '',
  country text not null default '',
  age integer,
  profile_completed boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_clients_created_at on clients(created_at);

create table if not exists client_sessions (
  id text primary key,
  client_id text not null references clients(id) on delete cascade,
  token_hash text not null unique,
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);

create index if not exists idx_client_sessions_client_id on client_sessions(client_id);

create table if not exists auth_attempts (
  id bigserial primary key,
  email_hash text not null,
  action text not null check (action in ('login', 'register')),
  created_at timestamptz not null default now()
);

create index if not exists idx_auth_attempts_lookup on auth_attempts(email_hash, action, created_at);

create table if not exists client_account_details (
  client_id text primary key references clients(id) on delete cascade,
  asset_id text,
  asset_symbol text,
  amount numeric(24, 8) check (amount is null or amount > 0),
  wallet_address text,
  client_note text,
  updated_at timestamptz not null default now()
);
