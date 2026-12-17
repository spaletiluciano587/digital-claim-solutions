-- Remove Georgia from stored client profiles so it no longer appears in admin.
update clients
set country = '',
    updated_at = now()
where lower(trim(country)) in ('georgia', 'ge');
