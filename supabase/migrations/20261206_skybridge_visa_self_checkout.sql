-- Charge each application at most once across customer and manual checkout.
alter table public.skybridge_checkout_quotes add column currency text not null default 'aed'
  check (currency='aed' or (currency='usd' and kind='visa'));
alter table public.skybridge_checkout_quotes add column terms_version text
  check (terms_version is null or (kind='visa' and currency='usd' and terms_version='visa-2026-12-06-v1'));
create table public.skybridge_visa_checkout_config (
  stripe_account text primary key check (stripe_account ~ '^acct_[A-Za-z0-9]+$'),
  created_at timestamptz not null default clock_timestamp(),
  webhook_id text unique check (webhook_id is null or webhook_id ~ '^we_[A-Za-z0-9]+$'),
  webhook_secret text check (webhook_secret is null or webhook_secret ~ '^whsec_[A-Za-z0-9]+$'),
  check ((webhook_id is null) = (webhook_secret is null))
);
alter table public.skybridge_visa_checkout_config enable row level security;
revoke all on public.skybridge_visa_checkout_config from public, anon, authenticated;
grant select,insert,update(webhook_id,webhook_secret) on public.skybridge_visa_checkout_config to service_role;
-- Bound checkout creation from one verified customer, including concurrent requests.
create index skybridge_visa_quote_owner_recent on public.skybridge_checkout_quotes (created_by, created_at)
  where currency='usd';
create function public.skybridge_limit_visa_checkout_creation() returns trigger
language plpgsql security invoker set search_path = '' as $$
begin
  if new.currency='usd' then
    perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(new.created_by::text, 54322));
    if not exists(select 1 from public.skybridge_checkout_quotes where reference=new.reference)
       and (select count(*) from public.skybridge_checkout_quotes
          where created_by=new.created_by and currency='usd' and created_at>now()-interval '1 hour')>=6 then
      raise exception 'Customer visa checkout limit reached' using errcode='P0001';
    end if;
  end if;
  return new;
end;
$$;
revoke all on function public.skybridge_limit_visa_checkout_creation() from public,anon,authenticated;
grant execute on function public.skybridge_limit_visa_checkout_creation() to service_role;
create trigger skybridge_limit_new_visa_checkouts before insert on public.skybridge_checkout_quotes
for each row execute function public.skybridge_limit_visa_checkout_creation();
