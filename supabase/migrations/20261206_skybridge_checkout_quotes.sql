create table public.skybridge_checkout_quotes (
  reference text primary key check (reference ~ '^SB-(E-)?[A-F0-9]{12}$'),
  kind text not null check (kind in ('business','visa','experience')),
  amount_fils integer not null check (amount_fils between 200 and 100000000),
  stripe_account text not null check (stripe_account ~ '^acct_[A-Za-z0-9]+$'),
  created_by uuid not null,
  created_at timestamptz not null default clock_timestamp(),
  session_id text unique check (session_id is null or session_id ~ '^cs_live_[A-Za-z0-9]+$')
);
alter table public.skybridge_checkout_quotes enable row level security;
revoke all on public.skybridge_checkout_quotes from public, anon, authenticated;
grant select, insert, update(session_id) on public.skybridge_checkout_quotes to service_role;
