-- Private, idempotent delivery ledger. No browser access.
create table public.skybridge_visa_receipt_email (
  reference text primary key references public.skybridge_checkout_quotes(reference),
  created_at timestamptz not null default clock_timestamp(),
  recipient text check (recipient is null or (length(recipient) between 3 and 320 and recipient ~ '^[^[:space:]@]+@[^[:space:]@]+$')),
  message_id text,
  sent_at timestamptz,
  check ((sent_at is null and message_id is null and recipient is not null) or
         (sent_at is not null and message_id is not null and recipient is null))
);
alter table public.skybridge_visa_receipt_email enable row level security;
revoke all on public.skybridge_visa_receipt_email from public, anon, authenticated;
grant select,insert,update(recipient,message_id,sent_at) on public.skybridge_visa_receipt_email to service_role;
