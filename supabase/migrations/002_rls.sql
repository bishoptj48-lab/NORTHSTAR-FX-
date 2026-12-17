-- ============================================================================
-- NorthStar FX: 002_rls.sql
-- Helper security functions, view grants, and Row Level Security on ALL tables.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. Core Security Helper Functions
-- ----------------------------------------------------------------------------

create or replace function public.is_active_user()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.profiles
    where id = auth.uid()
      and status = 'active'
  );
$$;

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.profiles
    where id = auth.uid()
      and role in ('admin', 'super_admin')
      and status = 'active'
  );
$$;

create or replace function public.is_super_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.profiles
    where id = auth.uid()
      and role = 'super_admin'
      and status = 'active'
  );
$$;

create or replace function public.has_active_subscription(p_user_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.profiles p
    join public.subscriptions s on s.user_id = p.id
    where p.id = p_user_id
      and p.status = 'active'
      and s.status = 'active'
      and (s.ends_at is null or s.ends_at > now())
  );
$$;

-- Safe view for lesson discussion author names & Instructor badge
create or replace view public.public_comment_authors as
select
  p.id,
  p.full_name,
  p.role,
  p.avatar_url
from public.profiles p;

grant select on public.public_lesson_syllabus to anon, authenticated;
grant select on public.student_quiz_questions to authenticated;
grant select on public.student_live_sessions to authenticated;
grant select on public.public_comment_authors to authenticated;

-- ----------------------------------------------------------------------------
-- 2. Enable RLS on Every Table
-- ----------------------------------------------------------------------------
alter table public.profiles enable row level security;
alter table public.subscription_plans enable row level security;
alter table public.subscriptions enable row level security;
alter table public.payments enable row level security;
alter table public.courses enable row level security;
alter table public.modules enable row level security;
alter table public.lessons enable row level security;
alter table public.lesson_resources enable row level security;
alter table public.quizzes enable row level security;
alter table public.quiz_questions enable row level security;
alter table public.quiz_attempts enable row level security;
alter table public.lesson_progress enable row level security;
alter table public.lesson_comments enable row level security;
alter table public.comment_reports enable row level security;
alter table public.live_sessions enable row level security;
alter table public.announcements enable row level security;
alter table public.certificates enable row level security;
alter table public.support_tickets enable row level security;
alter table public.support_replies enable row level security;
alter table public.contact_messages enable row level security;
alter table public.site_settings enable row level security;

-- ----------------------------------------------------------------------------
-- 3. Profiles Policies (plus column-level protection)
-- ----------------------------------------------------------------------------
create policy "profiles_select_own_or_admin"
  on public.profiles for select
  using (auth.uid() = id or public.is_admin());

create policy "profiles_update_own_or_admin"
  on public.profiles for update
  using (auth.uid() = id or public.is_admin())
  with check (auth.uid() = id or public.is_admin());

-- Restrict direct column updates for standard authenticated users;
-- admins use admin RPCs for role/status changes.
revoke update on public.profiles from authenticated;
grant update (full_name, country, timezone, avatar_url, accepted_terms_at)
  on public.profiles to authenticated;

-- ----------------------------------------------------------------------------
-- 4. Subscription Plans, Subscriptions & Payments
-- ----------------------------------------------------------------------------
create policy "plans_select_active_or_admin"
  on public.subscription_plans for select
  using (is_active = true or public.is_admin());

create policy "plans_admin_all"
  on public.subscription_plans for all
  using (public.is_admin())
  with check (public.is_admin());

create policy "subscriptions_select_own_or_admin"
  on public.subscriptions for select
  using (auth.uid() = user_id or public.is_admin());

create policy "subscriptions_insert_pending_own"
  on public.subscriptions for insert
  with check (
    auth.uid() = user_id
    and public.is_active_user()
    and status = 'pending'
    and starts_at is null
    and ends_at is null
  );

create policy "subscriptions_admin_update_delete"
  on public.subscriptions for update
  using (public.is_admin())
  with check (public.is_admin());

create policy "subscriptions_admin_delete"
  on public.subscriptions for delete
  using (public.is_admin());

create policy "payments_select_own_or_admin"
  on public.payments for select
  using (auth.uid() = user_id or public.is_admin());

create policy "payments_insert_pending_own"
  on public.payments for insert
  with check (
    auth.uid() = user_id
    and public.is_active_user()
    and status = 'pending'
    and provider = 'manual'
    and confirmed_at is null
    and confirmed_by is null
  );

create policy "payments_admin_update"
  on public.payments for update
  using (public.is_admin())
  with check (public.is_admin());

-- ----------------------------------------------------------------------------
-- 5. Courses, Modules, Lessons & Resources
-- ----------------------------------------------------------------------------
create policy "courses_select_published_or_admin"
  on public.courses for select
  using ((is_published = true and deleted_at is null) or public.is_admin());

create policy "courses_admin_all"
  on public.courses for all
  using (public.is_admin())
  with check (public.is_admin());

create policy "modules_select_published_or_admin"
  on public.modules for select
  using (
    public.is_admin()
    or exists (
      select 1 from public.courses c
      where c.id = course_id and c.is_published = true and c.deleted_at is null
    )
  );

create policy "modules_admin_all"
  on public.modules for all
  using (public.is_admin())
  with check (public.is_admin());

-- Strict protection on paid lesson content (video ID, notes, audio)
create policy "lessons_select_authorized"
  on public.lessons for select
  using (
    public.is_admin()
    or (
      is_published = true
      and public.is_active_user()
      and (
        is_free_preview = true
        or public.has_active_subscription(auth.uid())
      )
      and exists (
        select 1 from public.modules m
        join public.courses c on c.id = m.course_id
        where m.id = module_id and c.is_published = true and c.deleted_at is null
      )
    )
  );

create policy "lessons_admin_all"
  on public.lessons for all
  using (public.is_admin())
  with check (public.is_admin());

create policy "lesson_resources_select_authorized"
  on public.lesson_resources for select
  using (
    public.is_admin()
    or exists (
      select 1 from public.lessons l
      where l.id = lesson_id
        and l.is_published = true
        and public.is_active_user()
        and (l.is_free_preview = true or public.has_active_subscription(auth.uid()))
    )
  );

create policy "lesson_resources_admin_all"
  on public.lesson_resources for all
  using (public.is_admin())
  with check (public.is_admin());

-- ----------------------------------------------------------------------------
-- 6. Quizzes, Attempts & Progress
-- ----------------------------------------------------------------------------
create policy "quizzes_select_authorized"
  on public.quizzes for select
  using (
    public.is_admin()
    or (public.is_active_user() and public.has_active_subscription(auth.uid()))
  );

create policy "quizzes_admin_all"
  on public.quizzes for all
  using (public.is_admin())
  with check (public.is_admin());

-- Never allow students to select quiz_questions directly (contains correct_index)
create policy "quiz_questions_admin_only"
  on public.quiz_questions for all
  using (public.is_admin())
  with check (public.is_admin());

create policy "quiz_attempts_select_own_or_admin"
  on public.quiz_attempts for select
  using (auth.uid() = user_id or public.is_admin());

create policy "quiz_attempts_admin_delete"
  on public.quiz_attempts for delete
  using (public.is_admin());

create policy "lesson_progress_select_own_or_admin"
  on public.lesson_progress for select
  using (auth.uid() = user_id or public.is_admin());

create policy "lesson_progress_insert_own"
  on public.lesson_progress for insert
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

create policy "lesson_progress_update_own"
  on public.lesson_progress for update
  using (auth.uid() = user_id and public.is_active_user())
  with check (auth.uid() = user_id and public.is_active_user());

-- ----------------------------------------------------------------------------
-- 7. Lesson Comments & Reports
-- ----------------------------------------------------------------------------
create policy "comments_select_visible_or_admin"
  on public.lesson_comments for select
  using (
    public.is_admin()
    or (is_hidden = false and public.is_active_user())
  );

create policy "comments_insert_active_subscriber"
  on public.lesson_comments for insert
  with check (
    auth.uid() = user_id
    and public.is_active_user()
    and (public.has_active_subscription(auth.uid()) or public.is_admin())
    and is_hidden = false
  );

create policy "comments_update_own_or_admin"
  on public.lesson_comments for update
  using ((auth.uid() = user_id and public.is_active_user()) or public.is_admin())
  with check ((auth.uid() = user_id and public.is_active_user()) or public.is_admin());

create policy "comments_delete_own_or_admin"
  on public.lesson_comments for delete
  using ((auth.uid() = user_id and public.is_active_user()) or public.is_admin());

create policy "comment_reports_insert_own"
  on public.comment_reports for insert
  with check (auth.uid() = reporter_id and public.is_active_user() and status = 'open');

create policy "comment_reports_select_own_or_admin"
  on public.comment_reports for select
  using (auth.uid() = reporter_id or public.is_admin());

create policy "comment_reports_admin_update"
  on public.comment_reports for update
  using (public.is_admin())
  with check (public.is_admin());

-- ----------------------------------------------------------------------------
-- 8. Live Sessions, Announcements, Certificates, Support, Contact, Settings
-- ----------------------------------------------------------------------------
-- Direct access to live_sessions (which includes join_url) is admin-only.
-- Active students read student_live_sessions view and fetch join_url via RPC.
create policy "live_sessions_admin_all"
  on public.live_sessions for all
  using (public.is_admin())
  with check (public.is_admin());

create policy "announcements_select_active_users"
  on public.announcements for select
  using (public.is_active_user() or public.is_admin());

create policy "announcements_admin_all"
  on public.announcements for all
  using (public.is_admin())
  with check (public.is_admin());

create policy "certificates_select_own_or_admin"
  on public.certificates for select
  using (auth.uid() = user_id or public.is_admin());

create policy "certificates_admin_all"
  on public.certificates for all
  using (public.is_admin())
  with check (public.is_admin());

create policy "support_tickets_select_own_or_admin"
  on public.support_tickets for select
  using (auth.uid() = user_id or public.is_admin());

create policy "support_tickets_insert_own"
  on public.support_tickets for insert
  with check (auth.uid() = user_id and public.is_active_user());

create policy "support_tickets_admin_update"
  on public.support_tickets for update
  using (public.is_admin())
  with check (public.is_admin());

create policy "support_replies_select_own_ticket_or_admin"
  on public.support_replies for select
  using (
    public.is_admin()
    or exists (
      select 1 from public.support_tickets t
      where t.id = ticket_id and t.user_id = auth.uid()
    )
  );

create policy "support_replies_insert_own_ticket_or_admin"
  on public.support_replies for insert
  with check (
    auth.uid() = user_id
    and public.is_active_user()
    and (
      public.is_admin()
      or exists (
        select 1 from public.support_tickets t
        where t.id = ticket_id and t.user_id = auth.uid()
      )
    )
  );

create policy "contact_messages_insert_public"
  on public.contact_messages for insert
  with check (true);

create policy "contact_messages_admin_select_update"
  on public.contact_messages for select
  using (public.is_admin());

create policy "contact_messages_admin_update"
  on public.contact_messages for update
  using (public.is_admin())
  with check (public.is_admin());

create policy "site_settings_select_public_keys"
  on public.site_settings for select
  using (
    public.is_admin()
    or key in ('site_name', 'contact_email', 'payment_instructions', 'social_links', 'maintenance_mode')
  );

create policy "site_settings_admin_all"
  on public.site_settings for all
  using (public.is_admin())
  with check (public.is_admin());

-- ----------------------------------------------------------------------------
-- 9. Storage Bucket RLS Policies (run after creating buckets in Dashboard)
-- Buckets: lesson-resources (private), payment-proofs (private), avatars (public/auth)
-- ----------------------------------------------------------------------------
drop policy if exists "payment_proofs_upload_own" on storage.objects;
create policy "payment_proofs_upload_own"
  on storage.objects for insert
  to authenticated
  with check (
    bucket_id = 'payment-proofs'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists "payment_proofs_read_own_or_admin" on storage.objects;
create policy "payment_proofs_read_own_or_admin"
  on storage.objects for select
  to authenticated
  using (
    bucket_id = 'payment-proofs'
    and (
      (storage.foldername(name))[1] = auth.uid()::text
      or public.is_admin()
    )
  );

drop policy if exists "lesson_resources_admin_manage" on storage.objects;
create policy "lesson_resources_admin_manage"
  on storage.objects for all
  to authenticated
  using (bucket_id = 'lesson-resources' and public.is_admin())
  with check (bucket_id = 'lesson-resources' and public.is_admin());

drop policy if exists "lesson_resources_subscriber_read" on storage.objects;
create policy "lesson_resources_subscriber_read"
  on storage.objects for select
  to authenticated
  using (
    bucket_id = 'lesson-resources'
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

drop policy if exists "avatars_own_manage" on storage.objects;
create policy "avatars_own_manage"
  on storage.objects for all
  to authenticated
  using (
    bucket_id = 'avatars'
    and ((storage.foldername(name))[1] = auth.uid()::text or public.is_admin())
  )
  with check (
    bucket_id = 'avatars'
    and ((storage.foldername(name))[1] = auth.uid()::text or public.is_admin())
  );
