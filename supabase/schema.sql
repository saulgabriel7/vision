-- ============================================================================
-- Vision — Vision Board Financeiro 2027
-- Author: saulgabriel
--
-- Cole e execute este script inteiro no SQL Editor do seu projeto Supabase.
-- Antes de usar em produção, desative public sign-ups em:
--   Authentication > Sign In / Providers > Allow new users to sign up = OFF
-- e crie sua conta pessoal única manualmente em Authentication > Users.
-- ============================================================================

-- Extensão para geração de UUID
create extension if not exists pgcrypto;

-- ----------------------------------------------------------------------------
-- 1. Trigger helper para manter updated_at sempre sincronizado
-- ----------------------------------------------------------------------------
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- ----------------------------------------------------------------------------
-- 2. Tabela: vision_goals (metas do Vision Board)
-- Todos os valores financeiros armazenados em centavos inteiros (int8).
-- Suporta 3 modos: 'financeiro', 'contador' e 'marco' (+ wishlist opcional).
-- ----------------------------------------------------------------------------
create table if not exists public.vision_goals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade default auth.uid(),
  title text not null check (char_length(trim(title)) > 0),
  goal_type text not null default 'financeiro' check (
    goal_type in ('financeiro', 'contador', 'marco')
  ),
  category text not null default 'outro' check (
    category in (
      'patrimonio',
      'reserva',
      'moradia',
      'viagem',
      'educacao',
      'mobilidade',
      'experiencia',
      'saude',
      'espiritualidade',
      'negocios',
      'wishlist',
      'outro'
    )
  ),
  priority text not null default 'media' check (priority in ('alta', 'media', 'baixa')),
  target_amount_cents int8 not null default 0 check (target_amount_cents >= 0),
  current_amount_cents int8 not null default 0 check (current_amount_cents >= 0),
  target_count int4 not null default 1 check (target_count >= 1),
  current_count int4 not null default 0 check (current_count >= 0),
  unit_label text,
  completed_at timestamptz,
  checklist_items jsonb not null default '[]'::jsonb,
  target_date text not null check (target_date ~ '^\d{4}-(0[1-9]|1[0-2])$'),
  cover_image_path text,
  motivation_note text,
  milestones jsonb not null default '[25, 50, 75, 100]'::jsonb,
  archived boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists vision_goals_user_idx
  on public.vision_goals (user_id, archived, created_at);

create index if not exists vision_goals_target_date_idx
  on public.vision_goals (user_id, target_date);

drop trigger if exists trg_vision_goals_updated_at on public.vision_goals;
create trigger trg_vision_goals_updated_at
  before update on public.vision_goals
  for each row
  execute function public.set_updated_at();

-- ----------------------------------------------------------------------------
-- 3. Tabela: financial_transactions (fluxo de caixa & aportes)
-- ----------------------------------------------------------------------------
create table if not exists public.financial_transactions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade default auth.uid(),
  type text not null check (
    type in ('entrada', 'saida_fixa', 'saida_variavel', 'aporte_meta')
  ),
  amount_cents int8 not null check (amount_cents > 0),
  date date not null,
  description text not null check (char_length(trim(description)) > 0),
  category text not null default 'geral',
  goal_id uuid references public.vision_goals(id) on delete set null,
  created_at timestamptz not null default now()
);

create index if not exists financial_transactions_user_date_idx
  on public.financial_transactions (user_id, date desc);

create index if not exists financial_transactions_user_goal_idx
  on public.financial_transactions (user_id, goal_id)
  where goal_id is not null;

-- ----------------------------------------------------------------------------
-- 4. Permissões SQL + Row Level Security (RLS) — auth.uid() = user_id
-- ----------------------------------------------------------------------------
grant usage on schema public to authenticated;

revoke all on table public.vision_goals from public, anon;
revoke all on table public.financial_transactions from public, anon;

grant select, insert, update, delete on table public.vision_goals to authenticated;
grant select, insert, update, delete on table public.financial_transactions to authenticated;

alter table public.vision_goals enable row level security;
alter table public.financial_transactions enable row level security;

-- Políticas para vision_goals
drop policy if exists "vision_goals_select_own" on public.vision_goals;
create policy "vision_goals_select_own"
  on public.vision_goals
  for select
  to authenticated
  using (auth.uid() = user_id);

drop policy if exists "vision_goals_insert_own" on public.vision_goals;
create policy "vision_goals_insert_own"
  on public.vision_goals
  for insert
  to authenticated
  with check (auth.uid() = user_id);

drop policy if exists "vision_goals_update_own" on public.vision_goals;
create policy "vision_goals_update_own"
  on public.vision_goals
  for update
  to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "vision_goals_delete_own" on public.vision_goals;
create policy "vision_goals_delete_own"
  on public.vision_goals
  for delete
  to authenticated
  using (auth.uid() = user_id);

-- Políticas para financial_transactions
drop policy if exists "financial_transactions_select_own" on public.financial_transactions;
create policy "financial_transactions_select_own"
  on public.financial_transactions
  for select
  to authenticated
  using (auth.uid() = user_id);

drop policy if exists "financial_transactions_insert_own" on public.financial_transactions;
create policy "financial_transactions_insert_own"
  on public.financial_transactions
  for insert
  to authenticated
  with check (auth.uid() = user_id);

drop policy if exists "financial_transactions_update_own" on public.financial_transactions;
create policy "financial_transactions_update_own"
  on public.financial_transactions
  for update
  to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "financial_transactions_delete_own" on public.financial_transactions;
create policy "financial_transactions_delete_own"
  on public.financial_transactions
  for delete
  to authenticated
  using (auth.uid() = user_id);

-- ----------------------------------------------------------------------------
-- 5. Funções RPC atômicas (security invoker: respeitam integralmente o RLS)
-- Garantem atualização consistente de current_amount_cents em aporte_meta.
-- ----------------------------------------------------------------------------
create or replace function public.create_transaction_atomic(
  p_type text,
  p_amount_cents int8,
  p_date date,
  p_description text,
  p_category text,
  p_goal_id uuid default null
)
returns public.financial_transactions
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_tx public.financial_transactions;
  v_goal_id uuid := case when p_type = 'aporte_meta' then p_goal_id else null end;
  v_goal_type text;
  v_goal_target_cents int8;
begin
  if v_uid is null then
    raise exception 'Usuário não autenticado.';
  end if;

  if p_amount_cents <= 0 then
    raise exception 'O valor deve ser maior que zero centavos.';
  end if;

  if nullif(trim(p_description), '') is null then
    raise exception 'A descrição do lançamento é obrigatória.';
  end if;

  if p_type = 'aporte_meta' and v_goal_id is not null then
    select goal_type, target_amount_cents
      into v_goal_type, v_goal_target_cents
    from public.vision_goals
    where id = v_goal_id
      and user_id = v_uid;

    if not found then
      raise exception 'Meta vinculada não encontrada.';
    end if;

    if v_goal_type <> 'financeiro' or coalesce(v_goal_target_cents, 0) <= 0 then
      raise exception 'Aportes só podem ser vinculados a metas financeiras com valor alvo.';
    end if;
  end if;

  insert into public.financial_transactions (
    user_id, type, amount_cents, date, description, category, goal_id
  ) values (
    v_uid, p_type, p_amount_cents, p_date, trim(p_description), trim(p_category), v_goal_id
  )
  returning * into v_tx;

  if p_type = 'aporte_meta' and v_goal_id is not null then
    update public.vision_goals
      set current_amount_cents = greatest(0, current_amount_cents + p_amount_cents)
    where id = v_goal_id
      and user_id = v_uid
      and goal_type = 'financeiro';
  end if;

  return v_tx;
end;
$$;

create or replace function public.delete_transaction_atomic(
  p_transaction_id uuid
)
returns boolean
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_tx public.financial_transactions;
begin
  if v_uid is null then
    raise exception 'Usuário não autenticado.';
  end if;

  delete from public.financial_transactions
  where id = p_transaction_id
    and user_id = v_uid
  returning * into v_tx;

  if not found then
    return false;
  end if;

  if v_tx.type = 'aporte_meta' and v_tx.goal_id is not null then
    update public.vision_goals
      set current_amount_cents = greatest(0, current_amount_cents - v_tx.amount_cents)
    where id = v_tx.goal_id
      and user_id = v_uid;
  end if;

  return true;
end;
$$;

revoke all on function public.create_transaction_atomic(text, int8, date, text, text, uuid) from public, anon;
grant execute on function public.create_transaction_atomic(text, int8, date, text, text, uuid) to authenticated;

revoke all on function public.delete_transaction_atomic(uuid) from public, anon;
grant execute on function public.delete_transaction_atomic(uuid) to authenticated;

-- ----------------------------------------------------------------------------
-- 6. Storage: bucket privado "goal-covers" com RLS por pasta do usuário
-- Caminho esperado: goal-covers/{userId}/{goalId}.webp
-- ----------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'goal-covers',
  'goal-covers',
  false,
  5242880, -- 5 MB
  array['image/webp', 'image/jpeg', 'image/png']
)
on conflict (id) do update
  set public = false,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "goal_covers_select_own" on storage.objects;
create policy "goal_covers_select_own"
  on storage.objects
  for select
  to authenticated
  using (
    bucket_id = 'goal-covers'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists "goal_covers_insert_own" on storage.objects;
create policy "goal_covers_insert_own"
  on storage.objects
  for insert
  to authenticated
  with check (
    bucket_id = 'goal-covers'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists "goal_covers_update_own" on storage.objects;
create policy "goal_covers_update_own"
  on storage.objects
  for update
  to authenticated
  using (
    bucket_id = 'goal-covers'
    and (storage.foldername(name))[1] = auth.uid()::text
  )
  with check (
    bucket_id = 'goal-covers'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists "goal_covers_delete_own" on storage.objects;
create policy "goal_covers_delete_own"
  on storage.objects
  for delete
  to authenticated
  using (
    bucket_id = 'goal-covers'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

-- ----------------------------------------------------------------------------
-- 7. Supabase Realtime (postgres_changes)
-- ----------------------------------------------------------------------------
do $$
begin
  if not exists (
    select 1
    from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'vision_goals'
  ) then
    alter publication supabase_realtime add table public.vision_goals;
  end if;

  if not exists (
    select 1
    from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'financial_transactions'
  ) then
    alter publication supabase_realtime add table public.financial_transactions;
  end if;
end;
$$;
