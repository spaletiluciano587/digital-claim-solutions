alter table auth_attempts
  drop constraint if exists auth_attempts_action_check;

alter table auth_attempts
  add constraint auth_attempts_action_check
  check (action in ('login', 'register', 'chat_session'));
