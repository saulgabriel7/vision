-- ============================================================================
-- Vision — Migration: Metas de Vida, Hábitos/Contadores, Marcos e Wishlist
-- File: supabase/migrations/20261229_multitype_goals.sql
-- Author: saulgabriel
--
-- Script idempotente e retrocompatível para execução no SQL Editor do Supabase.
-- Metas existentes permanecem intactas como goal_type = 'financeiro'.
-- ============================================================================

-- 1. Novos campos em public.vision_goals
alter table public.vision_goals
  add column if not exists goal_type text not null default 'financeiro',
  add column if not exists target_count int4 not null default 1,
  add column if not exists current_count int4 not null default 0,
  add column if not exists unit_label text,
  add column if not exists completed_at timestamptz,
  add column if not exists checklist_items jsonb not null default '[]'::jsonb;

-- 2. Constraints de integridade para os novos campos (idempotentes)
do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.vision_goals'::regclass
      and conname = 'vision_goals_goal_type_check'
  ) then
    alter table public.vision_goals
      add constraint vision_goals_goal_type_check
      check (goal_type in ('financeiro', 'contador', 'marco'));
  end if;

  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.vision_goals'::regclass
      and conname = 'vision_goals_target_count_check'
  ) then
    alter table public.vision_goals
      add constraint vision_goals_target_count_check
      check (target_count >= 1);
  end if;

  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.vision_goals'::regclass
      and conname = 'vision_goals_current_count_check'
  ) then
    alter table public.vision_goals
      add constraint vision_goals_current_count_check
      check (current_count >= 0);
  end if;
end;
$$;

-- 3. Ampliar constraint de category para incluir saúde, espiritualidade, negócios e wishlist
do $$
declare
  v_conname text;
begin
  for v_conname in
    select c.conname
    from pg_constraint c
    join pg_attribute a
      on a.attrelid = c.conrelid
     and a.attnum = any(c.conkey)
    where c.conrelid = 'public.vision_goals'::regclass
      and c.contype = 'c'
      and a.attname = 'category'
  loop
    execute format('alter table public.vision_goals drop constraint if exists %I', v_conname);
  end loop;

  alter table public.vision_goals
    add constraint vision_goals_category_check
    check (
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
    );
end;
$$;

-- 4. Blindagem financeira na RPC create_transaction_atomic
-- Garante que aportes financeiros só sejam vinculados a metas do tipo 'financeiro'
-- com target_amount_cents > 0 (bloqueando contadores, marcos e wishlist sem preço).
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

revoke all on function public.create_transaction_atomic(text, int8, date, text, text, uuid) from public, anon;
grant execute on function public.create_transaction_atomic(text, int8, date, text, text, uuid) to authenticated;

-- 5. Recarregar cache de schema do PostgREST imediatamente
notify pgrst, 'reload schema';
