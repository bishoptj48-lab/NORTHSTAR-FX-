-- ============================================================================
-- NorthStar FX: 005_fixes.sql
-- Security audit fixes + 3-month sample plan support.
-- Written as a new migration so previously applied migrations stay untouched.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. Prevent non-admins from probing other users' subscription status via RPC
-- ----------------------------------------------------------------------------
create or replace function public.has_active_subscription(p_user_id uuid)
returns boolean
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  -- Allow RLS checks for auth.uid(), admins, and service_role (auth.uid() is null)
  if auth.uid() is not null and not public.is_admin() and p_user_id is distinct from auth.uid() then
    return false;
  end if;

  return exists (
    select 1
    from public.profiles p
    join public.subscriptions s on s.user_id = p.id
    where p.id = p_user_id
      and p.status = 'active'
      and s.status = 'active'
      and (s.ends_at is null or s.ends_at > now())
  );
end;
$$;

-- ----------------------------------------------------------------------------
-- 2. Harden SQL Views (Views run as owner by default; enforce checks in WHERE)
-- ----------------------------------------------------------------------------
create or replace view public.student_quiz_questions as
select
  qq.id,
  qq.quiz_id,
  qq.question,
  qq.options,
  qq.sort_order
from public.quiz_questions qq
join public.quizzes q on q.id = qq.quiz_id
join public.lessons l on l.id = q.lesson_id
where public.is_admin()
   or (
     public.is_active_user()
     and l.is_published = true
     and (l.is_free_preview = true or public.has_active_subscription(auth.uid()))
   );

create or replace view public.student_live_sessions as
select
  ls.id,
  ls.title,
  ls.description,
  ls.starts_at,
  ls.duration_minutes,
  ls.status,
  ls.recording_lesson_id,
  ls.created_at
from public.live_sessions ls
where public.is_admin()
   or public.is_active_user();

create or replace view public.public_comment_authors as
select
  p.id,
  p.full_name,
  p.role,
  p.avatar_url
from public.profiles p
where (public.is_admin() or public.is_active_user())
  and exists (
    select 1
    from public.lesson_comments lc
    where lc.user_id = p.id
      and (lc.is_hidden = false or public.is_admin())
  );

grant select on public.student_quiz_questions to authenticated;
grant select on public.student_live_sessions to authenticated;
grant select on public.public_comment_authors to authenticated;

-- ----------------------------------------------------------------------------
-- 3. Align quiz & progress RLS policies with free-preview and expiry rules
-- ----------------------------------------------------------------------------
drop policy if exists "quizzes_select_authorized" on public.quizzes;
create policy "quizzes_select_authorized"
  on public.quizzes for select
  using (
    public.is_admin()
    or (
      public.is_active_user()
      and (
        public.has_active_subscription(auth.uid())
        or exists (
          select 1 from public.lessons l
          where l.id = lesson_id and l.is_published = true and l.is_free_preview = true
        )
      )
    )
  );

drop policy if exists "lesson_progress_update_own" on public.lesson_progress;
create policy "lesson_progress_update_own"
  on public.lesson_progress for update
  using (auth.uid() = user_id and public.is_active_user())
  with check (
    auth.uid() = user_id
    and public.is_active_user()
    and (
      public.has_active_subscription(auth.uid())
      or exists (
        select 1 from public.lessons l
        where l.id = lesson_id and l.is_free_preview = true and l.is_published = true
      )
    )
  );

-- ----------------------------------------------------------------------------
-- 4. Support 3-Month ('quarter') Subscription Plans & Seed Sample Plans
-- ----------------------------------------------------------------------------
alter table public.subscription_plans
  drop constraint if exists subscription_plans_interval_check;

alter table public.subscription_plans
  add constraint subscription_plans_interval_check
  check (interval in ('month', 'quarter', 'year'));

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
  v_caller uuid := coalesce(auth.uid(), p_actor_id);
  v_payment public.payments%rowtype;
  v_plan public.subscription_plans%rowtype;
  v_existing_end timestamptz;
  v_start timestamptz;
  v_end timestamptz;
  v_interval interval;
begin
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

  v_interval := case
    when v_plan.interval = 'year' then interval '1 year'
    when v_plan.interval = 'quarter' then interval '3 months'
    else interval '1 month'
  end;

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

  update public.payments
  set
    status = 'successful',
    confirmed_at = now(),
    confirmed_by = v_caller,
    reject_reason = null
  where id = v_payment.id;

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

-- SAMPLE PRICE: edit in admin (admin/plans.html)
-- Ensure Monthly, 3 Months, and Yearly sample plans exist for owner review.
do $$
begin
  if not exists (select 1 from public.subscription_plans where interval = 'month') then
    insert into public.subscription_plans (name, description, price_cents, currency, interval, features, is_recommended, is_active, sort_order)
    values (
      'Monthly Plan',
      'SAMPLE PRICE: edit in admin. Flexible monthly access to all published forex courses and live Q&A.',
      2900, -- SAMPLE PRICE: edit in admin
      'USD',
      'month',
      '["All 4 core forex courses","Video, audio briefings & PDF study guides","Lesson quizzes & explanations","Moderated lesson discussions","Weekly live educational classes"]'::jsonb,
      false,
      true,
      1
    );
  end if;

  if not exists (select 1 from public.subscription_plans where interval = 'quarter') then
    insert into public.subscription_plans (name, description, price_cents, currency, interval, features, is_recommended, is_active, sort_order)
    values (
      '3-Month Plan',
      'SAMPLE PRICE: edit in admin. Three full months of structured forex study and live instructor sessions.',
      7900, -- SAMPLE PRICE: edit in admin
      'USD',
      'quarter',
      '["Everything in Monthly Plan","3 continuous months of access","Lesson quizzes & explanations","Weekly live educational classes"]'::jsonb,
      true,
      true,
      2
    );
  end if;

  if not exists (select 1 from public.subscription_plans where interval = 'year') then
    insert into public.subscription_plans (name, description, price_cents, currency, interval, features, is_recommended, is_active, sort_order)
    values (
      'Yearly Plan',
      'SAMPLE PRICE: edit in admin. Twelve months of full academy access for long-term study.',
      29000, -- SAMPLE PRICE: edit in admin
      'USD',
      'year',
      '["Everything in 3-Month Plan","12 months full academy access","Course completion certificates","Priority Q&A during live sessions"]'::jsonb,
      false,
      true,
      3
    );
  end if;

  -- Keep Yearly sorted after 3-Month if already seeded in 004_seed.sql
  update public.subscription_plans set sort_order = 3 where interval = 'year' and sort_order = 2;
end $$;

-- ----------------------------------------------------------------------------
-- 5. Harden Lesson Comments, Quiz Publishing Check, and Storage RLS
-- ----------------------------------------------------------------------------
drop policy if exists "comments_select_visible_or_admin" on public.lesson_comments;
create policy "comments_select_visible_or_admin"
  on public.lesson_comments for select
  using (
    public.is_admin()
    or (
      is_hidden = false
      and public.is_active_user()
      and (
        public.has_active_subscription(auth.uid())
        or exists (
          select 1
          from public.lessons l
          join public.modules m on m.id = l.module_id
          join public.courses c on c.id = m.course_id
          where l.id = lesson_id
            and l.is_published = true
            and l.is_free_preview = true
            and c.is_published = true
            and c.deleted_at is null
        )
      )
    )
  );

create or replace function public.enforce_single_level_comment_reply()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_parent public.lesson_comments%rowtype;
begin
  if new.parent_id is not null then
    select * into v_parent from public.lesson_comments where id = new.parent_id;
    if not found then
      raise exception 'Parent comment not found.';
    end if;
    if v_parent.lesson_id <> new.lesson_id then
      raise exception 'Reply must belong to the same lesson.';
    end if;
    if v_parent.parent_id is not null then
      raise exception 'Only one level of replies is supported.';
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists trg_comment_single_level on public.lesson_comments;
create trigger trg_comment_single_level
  before insert on public.lesson_comments
  for each row execute function public.enforce_single_level_comment_reply();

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

  if not public.is_admin() and (
    not v_lesson.is_published
    or (not v_lesson.is_free_preview and not public.has_active_subscription(v_user_id))
  ) then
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

drop policy if exists "lesson_resources_subscriber_read" on storage.objects;
create policy "lesson_resources_subscriber_read"
  on storage.objects for select
  to authenticated
  using (
    bucket_id = 'lesson-resources'
    and public.is_active_user()
    and (
      public.is_admin()
      or public.has_active_subscription(auth.uid())
      or exists (
        select 1 from public.lessons l
        left join public.lesson_resources r on r.lesson_id = l.id
        where l.is_published = true
          and l.is_free_preview = true
          and (l.audio_path = name or r.storage_path = name)
      )
    )
  );

drop policy if exists "payment_proofs_upload_own" on storage.objects;
create policy "payment_proofs_upload_own"
  on storage.objects for insert
  to authenticated
  with check (
    bucket_id = 'payment-proofs'
    and public.is_active_user()
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists "payment_proofs_read_own_or_admin" on storage.objects;
create policy "payment_proofs_read_own_or_admin"
  on storage.objects for select
  to authenticated
  using (
    bucket_id = 'payment-proofs'
    and public.is_active_user()
    and (
      (storage.foldername(name))[1] = auth.uid()::text
      or public.is_admin()
    )
  );

drop policy if exists "avatars_own_manage" on storage.objects;
create policy "avatars_own_manage"
  on storage.objects for all
  to authenticated
  using (
    bucket_id = 'avatars'
    and public.is_active_user()
    and ((storage.foldername(name))[1] = auth.uid()::text or public.is_admin())
  )
  with check (
    bucket_id = 'avatars'
    and public.is_active_user()
    and ((storage.foldername(name))[1] = auth.uid()::text or public.is_admin())
  );
