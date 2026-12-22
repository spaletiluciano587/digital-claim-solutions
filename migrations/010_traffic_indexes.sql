create index if not exists idx_auth_attempts_created_at
  on auth_attempts(created_at);

create index if not exists idx_client_sessions_expires_at
  on client_sessions(expires_at);

create index if not exists idx_chat_sessions_created_at
  on chat_sessions(created_at);
