alter table client_account_details
  add column if not exists amount_aud numeric(24, 2);

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'client_account_details_amount_aud_check'
  ) then
    alter table client_account_details
      add constraint client_account_details_amount_aud_check
      check (amount_aud is null or amount_aud >= 0);
  end if;
end $$;
