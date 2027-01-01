create table public.marketplace_wallet_ledger (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete restrict,
  currency text not null check (currency in ('USD','MGA')),
  amount numeric(18,2) not null check (amount <> 0),
  entry_type text not null check (entry_type in ('deposit_credit','purchase_debit','creator_sale_credit','refund_credit','withdrawal_debit','admin_adjustment')),
  source_reference text,
  idempotency_key text not null unique,
  description text,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  created_by uuid
);
comment on table public.marketplace_wallet_ledger is 'Append-only financial movements for ARLYX user wallets. Positive amounts credit; negative amounts debit. Only trusted server-side operations may write.';
comment on column public.marketplace_wallet_ledger.amount is 'Signed amount in the row currency: positive credit, negative debit.';
create index marketplace_wallet_ledger_user_created_idx on public.marketplace_wallet_ledger(user_id, created_at desc);
create index marketplace_wallet_ledger_source_idx on public.marketplace_wallet_ledger(source_reference) where source_reference is not null;
alter table public.marketplace_wallet_ledger enable row level security;
revoke all on public.marketplace_wallet_ledger from anon, authenticated;
