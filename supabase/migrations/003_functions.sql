-- ============================================================================
-- NorthStar FX: 003_functions.sql
-- Triggers, rate limits, and SECURITY DEFINER RPCs.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. Auto-create Profile on Signup (always defaults role to 'student')
-- ----------------------------------------------------------------------------
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_full_name text;
  v_accepted_at timestamptz;
begin
  v_full_name := coalesce(new.raw_user_meta_data ->> 'full_name', '');
  begin
    v_accepted_at := (new.raw_user_meta_data ->> 'accepted_terms_at')::timestamptz;
  exception when others then
    v_accepted_at := now();
  end;

  insert into public.profiles (id, full_name, email, role, status, accepted_terms_at)
  values (
    new.id,
    v_full_name,
    coalesce(new.email, ''),
    'student',
    'active',
    coalesce(v_accepted_at, now())
  )
  on conflict (id) do nothing;

  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ----------------------------------------------------------------------------
-- 2. Defense-in-depth Trigger on Profiles (role & status protection)
-- ----------------------------------------------------------------------------
create or replace function public.guard_profile_sensitive_columns()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  -- Allow direct SQL / service_role migrations when auth.uid() is null
  if auth.uid() is null then
    return new;
  end if;

  if new.role is distinct from old.role and not public.is_super_admin() then
    raise exception 'Only a super_admin can change user roles.';
  end if;

  if new.status is distinct from old.status and not public.is_admin() then
    raise exception 'Only an admin can change account status.';
  end if;

  return new;
end;
$$;

drop trigger if exists trg_guard_profile_sensitive on public.profiles;
create trigger trg_guard_profile_sensitive
  before update on public.profiles
  for each row execute function public.guard_profile_sensitive_columns();

-- ----------------------------------------------------------------------------
-- 3. Lesson Comments Rate Limit & Update Guard
-- ----------------------------------------------------------------------------
create or replace function public.enforce_comment_rate_limit()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_recent_count integer;
begin
  -- Limit: max 10 comments per 10 minutes per user
  select count(*) into v_recent_count
  from public.lesson_comments
  where user_id = new.user_id
    and created_at > now() - interval '10 minutes';

  if v_recent_count >= 10 then
    raise exception 'Rate limit reached: please wait a few minutes before posting more comments.';
  end if;

  return new;
end;
$$;

drop trigger if exists trg_comment_rate_limit on public.lesson_comments;
create trigger trg_comment_rate_limit
  before insert on public.lesson_comments
  for each row execute function public.enforce_comment_rate_limit();

create or replace function public.guard_comment_update()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is not null and not public.is_admin() then
    if new.is_hidden is distinct from old.is_hidden then
      raise exception 'Only admins can hide or unhide comments.';
    end if;
    if new.user_id is distinct from old.user_id or new.lesson_id is distinct from old.lesson_id then
      raise exception 'Cannot reassign comment ownership or lesson.';
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists trg_guard_comment_update on public.lesson_comments;
create trigger trg_guard_comment_update
  before update on public.lesson_comments
  for each row execute function public.guard_comment_update();

-- ----------------------------------------------------------------------------
-- 4. Student Manual Payment Submission RPC
-- ----------------------------------------------------------------------------
create or replace function public.submit_manual_payment(
  p_plan_id uuid,
  p_provider_reference text,
  p_payment_reference text,
  p_method text default 'manual_transfer',
  p_note text default null,
  p_proof_path text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid := auth.uid();
  v_plan public.subscription_plans%rowtype;
  v_sub_id uuid;
  v_payment_id uuid;
  v_tx_ref text := trim(coalesce(p_provider_reference, ''));
  v_pay_ref text := trim(coalesce(p_payment_reference, ''));
begin
  if v_user_id is null or not public.is_active_user() then
    raise exception 'Authentication required.';
  end if;

  if char_length(v_tx_ref) < 3 then
    raise exception 'Please provide a valid transaction ID or reference.';
  end if;

  if char_length(v_pay_ref) < 4 then
    v_pay_ref := 'NSFX-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 6));
  end if;

  select * into v_plan
  from public.subscription_plans
  where id = p_plan_id and is_active = true;

  if not found then
    raise exception 'Selected subscription plan is not available.';
  end if;

  if exists (select 1 from public.payments where provider_reference = v_tx_ref) then
    raise exception 'This transaction ID has already been submitted.';
  end if;

  insert into public.subscriptions (user_id, plan_id, status)
  values (v_user_id, v_plan.id, 'pending')
  returning id into v_sub_id;

  insert into public.payments (
    user_id,
    plan_id,
    subscription_id,
    amount_cents,
    currency,
    method,
    provider,
    provider_reference,
    payment_reference,
    proof_path,
    note,
    status
  ) values (
    v_user_id,
    v_plan.id,
    v_sub_id,
    v_plan.price_cents,
    v_plan.currency,
    coalesce(nullif(trim(p_method), ''), 'manual_transfer'),
    'manual',
    v_tx_ref,
    v_pay_ref,
    nullif(trim(coalesce(p_proof_path, '')), ''),
    nullif(trim(coalesce(p_note, '')), ''),
    'pending'
  )
  returning id into v_payment_id;

  return jsonb_build_object(
    'payment_id', v_payment_id,
    'subscription_id', v_sub_id,
    'payment_reference', v_pay_ref,
    'status', 'pending'
  );
end;
$$;

grant execute on function public.submit_manual_payment(uuid, text, text, text, text, text) to authenticated;

-- ----------------------------------------------------------------------------
-- 5. Shared Payment Approval & Subscription Activation RPC (Admin or Webhook)
-- ----------------------------------------------------------------------------
create or replace function public.approve_payment_and_activate_subscription(
  p_payment_id uuid,
  p_actor_id uuid default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_caller uuid := coalesce(p_actor_id, auth.uid());
  v_payment public.payments%rowtype;
  v_plan public.subscription_plans%rowtype;
  v_existing_end timestamptz;
  v_start timestamptz;
  v_end timestamptz;
  v_interval interval;
begin
  -- Enforce admin when called from a user session (auth.uid() is set)
  if auth.uid() is not null and not public.is_admin() then
    raise exception 'Only admins can approve payments.';
  end if;

  select * into v_payment
  from public.payments
  where id = p_payment_id
  for update;

  if not found then
    raise exception 'Payment record not found.';
  end if;

  -- Idempotency: if already successful, return existing state cleanly
  if v_payment.status = 'successful' then
    return jsonb_build_object(
      'payment_id', v_payment.id,
      'subscription_id', v_payment.subscription_id,
      'status', 'successful',
      'idempotent', true
    );
  end if;

  if v_payment.status <> 'pending' then
    raise exception 'Only pending payments can be approved (current status: %).', v_payment.status;
  end if;

  select * into v_plan
  from public.subscription_plans
  where id = v_payment.plan_id;

  if not found then
    raise exception 'Associated subscription plan not found.';
  end if;

  v_interval := case when v_plan.interval = 'year' then interval '1 year' else interval '1 month' end;

  -- Check if user has an existing active unexpired subscription to extend
  select max(ends_at) into v_existing_end
  from public.subscriptions
  where user_id = v_payment.user_id
    and status = 'active'
    and ends_at > now();

  if v_existing_end is not null then
    v_start := v_existing_end;
    v_end := v_existing_end + v_interval;
  else
    v_start := now();
    v_end := now() + v_interval;
  end if;

  -- Mark payment successful
  update public.payments
  set
    status = 'successful',
    confirmed_at = now(),
    confirmed_by = v_caller,
    reject_reason = null
  where id = v_payment.id;

  -- Expire any older active rows if superseded, or activate the linked subscription
  if v_payment.subscription_id is not null then
    update public.subscriptions
    set
      status = 'active',
      starts_at = v_start,
      ends_at = v_end
    where id = v_payment.subscription_id;
  else
    insert into public.subscriptions (user_id, plan_id, status, starts_at, ends_at)
    values (v_payment.user_id, v_payment.plan_id, 'active', v_start, v_end)
    returning id into v_payment.subscription_id;

    update public.payments
    set subscription_id = v_payment.subscription_id
    where id = v_payment.id;
  end if;

  return jsonb_build_object(
    'payment_id', v_payment.id,
    'subscription_id', v_payment.subscription_id,
    'status', 'successful',
    'starts_at', v_start,
    'ends_at', v_end
  );
end;
$$;

grant execute on function public.approve_payment_and_activate_subscription(uuid, uuid) to authenticated;

-- ----------------------------------------------------------------------------
-- 6. Reject Manual Payment RPC (Admin-only)
-- ----------------------------------------------------------------------------
create or replace function public.reject_manual_payment(
  p_payment_id uuid,
  p_reason text
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_payment public.payments%rowtype;
  v_reason text := trim(coalesce(p_reason, ''));
begin
  if not public.is_admin() then
    raise exception 'Only admins can reject payments.';
  end if;

  if char_length(v_reason) < 3 then
    raise exception 'Please provide a rejection reason for the student.';
  end if;

  select * into v_payment
  from public.payments
  where id = p_payment_id
  for update;

  if not found then
    raise exception 'Payment not found.';
  end if;

  if v_payment.status <> 'pending' then
    raise exception 'Only pending payments can be rejected.';
  end if;

  update public.payments
  set
    status = 'failed',
    reject_reason = v_reason,
    confirmed_at = now(),
    confirmed_by = auth.uid()
  where id = v_payment.id;

  if v_payment.subscription_id is not null then
    update public.subscriptions
    set status = 'cancelled'
    where id = v_payment.subscription_id and status = 'pending';
  end if;

  return jsonb_build_object('payment_id', v_payment.id, 'status', 'failed');
end;
$$;

grant execute on function public.reject_manual_payment(uuid, text) to authenticated;

-- ----------------------------------------------------------------------------
-- 7. Admin User & Subscription Management RPCs
-- ----------------------------------------------------------------------------
create or replace function public.admin_set_user_status(
  p_user_id uuid,
  p_status text
)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.is_admin() then
    raise exception 'Admin access required.';
  end if;
  if p_status not in ('active', 'suspended') then
    raise exception 'Invalid status value.';
  end if;
  if p_user_id = auth.uid() then
    raise exception 'You cannot suspend your own account.';
  end if;

  update public.profiles
  set status = p_status
  where id = p_user_id;
end;
$$;

grant execute on function public.admin_set_user_status(uuid, text) to authenticated;

create or replace function public.super_admin_set_user_role(
  p_user_id uuid,
  p_role text
)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.is_super_admin() then
    raise exception 'Only super_admin can change user roles.';
  end if;
  if p_role not in ('student', 'admin', 'super_admin') then
    raise exception 'Invalid role value.';
  end if;
  if p_user_id = auth.uid() then
    raise exception 'You cannot demote your own role.';
  end if;

  update public.profiles
  set role = p_role
  where id = p_user_id;
end;
$$;

grant execute on function public.super_admin_set_user_role(uuid, text) to authenticated;

-- ----------------------------------------------------------------------------
-- 8. Server-Side Quiz Grading RPC (never leaks correct_index before submit)
-- ----------------------------------------------------------------------------
create or replace function public.submit_quiz_attempt(
  p_quiz_id uuid,
  p_answers jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid := auth.uid();
  v_quiz public.quizzes%rowtype;
  v_lesson public.lessons%rowtype;
  v_q record;
  v_total integer := 0;
  v_correct integer := 0;
  v_score integer := 0;
  v_passed boolean := false;
  v_user_idx integer;
  v_feedback jsonb := '[]'::jsonb;
begin
  if v_user_id is null or not public.is_active_user() then
    raise exception 'Authentication required.';
  end if;

  select * into v_quiz from public.quizzes where id = p_quiz_id;
  if not found then
    raise exception 'Quiz not found.';
  end if;

  select * into v_lesson from public.lessons where id = v_quiz.lesson_id;
  if not found then
    raise exception 'Lesson not found.';
  end if;

  if not public.is_admin() and not v_lesson.is_free_preview and not public.has_active_subscription(v_user_id) then
    raise exception 'Active subscription required to take this quiz.';
  end if;

  for v_q in
    select id, question, options, correct_index, explanation
    from public.quiz_questions
    where quiz_id = p_quiz_id
    order by sort_order asc, created_at asc
  loop
    v_total := v_total + 1;
    v_user_idx := (p_answers ->> v_q.id::text)::integer;

    if v_user_idx is not null and v_user_idx = v_q.correct_index then
      v_correct := v_correct + 1;
    end if;

    v_feedback := v_feedback || jsonb_build_object(
      'question_id', v_q.id,
      'selected_index', v_user_idx,
      'correct_index', v_q.correct_index,
      'is_correct', (v_user_idx is not null and v_user_idx = v_q.correct_index),
      'explanation', v_q.explanation
    );
  end loop;

  if v_total = 0 then
    raise exception 'This quiz has no questions yet.';
  end if;

  v_score := round((v_correct::numeric / v_total::numeric) * 100)::integer;
  v_passed := v_score >= v_quiz.pass_mark;

  insert into public.quiz_attempts (user_id, quiz_id, score, passed, answers)
  values (v_user_id, p_quiz_id, v_score, v_passed, coalesce(p_answers, '{}'::jsonb));

  return jsonb_build_object(
    'score', v_score,
    'correct_count', v_correct,
    'total_questions', v_total,
    'pass_mark', v_quiz.pass_mark,
    'passed', v_passed,
    'results', v_feedback
  );
end;
$$;

grant execute on function public.submit_quiz_attempt(uuid, jsonb) to authenticated;

-- ----------------------------------------------------------------------------
-- 9. Live Session Join URL Gate (15 minutes before start + active subscriber)
-- ----------------------------------------------------------------------------
create or replace function public.get_live_session_join_url(p_session_id uuid)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid := auth.uid();
  v_session public.live_sessions%rowtype;
begin
  if v_user_id is null or not public.is_active_user() then
    raise exception 'Authentication required.';
  end if;

  if not public.is_admin() and not public.has_active_subscription(v_user_id) then
    raise exception 'An active subscription is required to join live classes.';
  end if;

  select * into v_session from public.live_sessions where id = p_session_id;
  if not found then
    raise exception 'Live session not found.';
  end if;

  if v_session.status = 'cancelled' then
    raise exception 'This live session was cancelled.';
  end if;

  if not public.is_admin() and now() < (v_session.starts_at - interval '15 minutes') then
    raise exception 'The Join button opens 15 minutes before the session starts.';
  end if;

  return v_session.join_url;
end;
$$;

grant execute on function public.get_live_session_join_url(uuid) to authenticated;

-- ----------------------------------------------------------------------------
-- 10. Admin Overview Stats RPC
-- ----------------------------------------------------------------------------
create or replace function public.admin_get_overview_stats()
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_total_students integer;
  v_active_subs integer;
  v_pending_payments integer;
  v_revenue_month_cents bigint;
begin
  if not public.is_admin() then
    raise exception 'Admin access required.';
  end if;

  select count(*) into v_total_students
  from public.profiles
  where role = 'student';

  select count(distinct user_id) into v_active_subs
  from public.subscriptions
  where status = 'active' and (ends_at is null or ends_at > now());

  select count(*) into v_pending_payments
  from public.payments
  where status = 'pending';

  select coalesce(sum(amount_cents), 0) into v_revenue_month_cents
  from public.payments
  where status = 'successful'
    and confirmed_at >= date_trunc('month', now());

  return jsonb_build_object(
    'total_students', v_total_students,
    'active_subscribers', v_active_subs,
    'pending_payments', v_pending_payments,
    'revenue_month_cents', v_revenue_month_cents
  );
end;
$$;

grant execute on function public.admin_get_overview_stats() to authenticated;
