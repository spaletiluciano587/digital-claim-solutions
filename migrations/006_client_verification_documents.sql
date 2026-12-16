alter table clients
  add column if not exists verification_status text not null default 'unverified';

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'clients_verification_status_check'
  ) then
    alter table clients
      add constraint clients_verification_status_check
      check (verification_status in ('unverified', 'pending', 'verified'));
  end if;
end $$;

create table if not exists client_documents (
  id text primary key,
  client_id text not null references clients(id) on delete cascade,
  doc_type text not null check (doc_type in ('government_id', 'additional')),
  file_name text not null,
  mime_type text not null,
  file_size integer not null check (file_size > 0 and file_size <= 10485760),
  content bytea not null,
  created_at timestamptz not null default now()
);

create index if not exists idx_client_documents_client_id
  on client_documents(client_id, created_at desc);
