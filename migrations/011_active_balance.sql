alter table client_account_details
  add column if not exists active_balance text;
