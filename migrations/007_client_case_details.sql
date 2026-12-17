alter table clients
  add column if not exists signup_intent text not null default 'account';

alter table clients
  add column if not exists case_details_completed boolean not null default true;

alter table clients
  add column if not exists case_amount_lost text not null default '';

alter table clients
  add column if not exists case_approximate_dates text not null default '';

alter table clients
  add column if not exists case_company_names text not null default '';

alter table clients
  add column if not exists case_person_names text not null default '';

alter table clients
  add column if not exists case_bank_names text not null default '';

alter table clients
  add column if not exists case_crypto_exchanges text not null default '';

-- Existing clients keep account intent and are not forced through case intake.
update clients
set signup_intent = coalesce(nullif(signup_intent, ''), 'account'),
    case_details_completed = true
where true;
