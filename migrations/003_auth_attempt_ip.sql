alter table auth_attempts
  add column if not exists ip_hash text;

create index if not exists idx_auth_attempts_ip_action
  on auth_attempts(ip_hash, action, created_at);
