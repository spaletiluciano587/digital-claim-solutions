alter table client_account_details
  add column if not exists amount_eur numeric(24, 2),
  add column if not exists amount_usd numeric(24, 2),
  add column if not exists amount_cad numeric(24, 2),
  add column if not exists amount_gbp numeric(24, 2),
  add column if not exists amount_btc numeric(24, 8),
  add column if not exists amount_eth numeric(24, 8),
  add column if not exists amount_usdt numeric(24, 8),
  add column if not exists amount_sol numeric(24, 8);

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'client_account_details_amount_eur_check'
  ) then
    alter table client_account_details
      add constraint client_account_details_amount_eur_check
      check (amount_eur is null or amount_eur >= 0);
  end if;

  if not exists (
    select 1
    from pg_constraint
    where conname = 'client_account_details_amount_usd_check'
  ) then
    alter table client_account_details
      add constraint client_account_details_amount_usd_check
      check (amount_usd is null or amount_usd >= 0);
  end if;

  if not exists (
    select 1
    from pg_constraint
    where conname = 'client_account_details_amount_cad_check'
  ) then
    alter table client_account_details
      add constraint client_account_details_amount_cad_check
      check (amount_cad is null or amount_cad >= 0);
  end if;

  if not exists (
    select 1
    from pg_constraint
    where conname = 'client_account_details_amount_gbp_check'
  ) then
    alter table client_account_details
      add constraint client_account_details_amount_gbp_check
      check (amount_gbp is null or amount_gbp >= 0);
  end if;

  if not exists (
    select 1
    from pg_constraint
    where conname = 'client_account_details_amount_btc_check'
  ) then
    alter table client_account_details
      add constraint client_account_details_amount_btc_check
      check (amount_btc is null or amount_btc >= 0);
  end if;

  if not exists (
    select 1
    from pg_constraint
    where conname = 'client_account_details_amount_eth_check'
  ) then
    alter table client_account_details
      add constraint client_account_details_amount_eth_check
      check (amount_eth is null or amount_eth >= 0);
  end if;

  if not exists (
    select 1
    from pg_constraint
    where conname = 'client_account_details_amount_usdt_check'
  ) then
    alter table client_account_details
      add constraint client_account_details_amount_usdt_check
      check (amount_usdt is null or amount_usdt >= 0);
  end if;

  if not exists (
    select 1
    from pg_constraint
    where conname = 'client_account_details_amount_sol_check'
  ) then
    alter table client_account_details
      add constraint client_account_details_amount_sol_check
      check (amount_sol is null or amount_sol >= 0);
  end if;
end $$;
