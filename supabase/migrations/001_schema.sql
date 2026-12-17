-- ============================================================================
-- NorthStar FX: 001_schema.sql
-- Core tables, constraints, indexes, safe public views, and updated_at trigger.
-- ============================================================================

create extension if not exists "pgcrypto";

-- Shared trigger function to automatically maintain updated_at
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
-- 1. Profiles (linked 1:1 with auth.users)
-- ----------------------------------------------------------------------------
create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null default '',
  email text not null,
  role text not null default 'student' check (role in ('student', 'admin', 'super_admin')),
  status text not null default 'active' check (status in ('active', 'suspended')),
  country text not null default '',
  timezone text not null default 'UTC',
  avatar_url text,
  accepted_terms_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index idx_profiles_email on public.profiles (email);
create index idx_profiles_role on public.profiles (role);

create trigger trg_profiles_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at();

-- ----------------------------------------------------------------------------
-- 2. Subscription Plans, Subscriptions & Payments
-- ----------------------------------------------------------------------------
create table public.subscription_plans (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  description text not null default '',
  price_cents integer not null check (price_cents >= 0),
  currency text not null default 'USD',
  interval text not null check (interval in ('month', 'year')),
  features jsonb not null default '[]'::jsonb,
  is_recommended boolean not null default false,
  is_active boolean not null default true,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger trg_subscription_plans_updated_at
  before update on public.subscription_plans
  for each row execute function public.set_updated_at();

create table public.subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  plan_id uuid not null references public.subscription_plans(id) on delete restrict,
  status text not null default 'pending' check (status in ('pending', 'active', 'expired', 'cancelled')),
  starts_at timestamptz,
  ends_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index idx_subscriptions_user_status on public.subscriptions (user_id, status, ends_at);

create trigger trg_subscriptions_updated_at
  before update on public.subscriptions
  for each row execute function public.set_updated_at();

create table public.payments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  plan_id uuid not null references public.subscription_plans(id) on delete restrict,
  subscription_id uuid references public.subscriptions(id) on delete set null,
  amount_cents integer not null check (amount_cents > 0),
  currency text not null default 'USD',
  method text not null default 'manual_transfer',
  provider text not null default 'manual',
  provider_reference text unique,
  payment_reference text not null unique,
  proof_path text,
  note text,
  status text not null default 'pending' check (status in ('pending', 'successful', 'failed', 'refunded')),
  reject_reason text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  confirmed_at timestamptz,
  confirmed_by uuid references public.profiles(id) on delete set null
);

create index idx_payments_user on public.payments (user_id, created_at desc);
create index idx_payments_status on public.payments (status, created_at desc);

create trigger trg_payments_updated_at
  before update on public.payments
  for each row execute function public.set_updated_at();

-- ----------------------------------------------------------------------------
-- 3. Courses, Modules, Lessons & Resources
-- ----------------------------------------------------------------------------
create table public.courses (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  slug text not null unique,
  description text not null default '',
  level text not null default 'beginner' check (level in ('beginner', 'intermediate', 'advanced', 'all')),
  thumbnail_url text,
  is_published boolean not null default false,
  sort_order integer not null default 0,
  deleted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index idx_courses_published on public.courses (is_published, deleted_at, sort_order);

create trigger trg_courses_updated_at
  before update on public.courses
  for each row execute function public.set_updated_at();

create table public.modules (
  id uuid primary key default gen_random_uuid(),
  course_id uuid not null references public.courses(id) on delete cascade,
  title text not null,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index idx_modules_course on public.modules (course_id, sort_order);

create trigger trg_modules_updated_at
  before update on public.modules
  for each row execute function public.set_updated_at();

create table public.lessons (
  id uuid primary key default gen_random_uuid(),
  module_id uuid not null references public.modules(id) on delete cascade,
  title text not null,
  description text not null default '',
  stream_video_id text,
  duration_seconds integer not null default 0 check (duration_seconds >= 0),
  notes_markdown text not null default '',
  audio_path text,
  is_free_preview boolean not null default false,
  is_published boolean not null default false,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index idx_lessons_module on public.lessons (module_id, sort_order);

create trigger trg_lessons_updated_at
  before update on public.lessons
  for each row execute function public.set_updated_at();

create table public.lesson_resources (
  id uuid primary key default gen_random_uuid(),
  lesson_id uuid not null references public.lessons(id) on delete cascade,
  type text not null default 'pdf' check (type in ('pdf', 'audio', 'worksheet', 'other')),
  title text not null,
  storage_path text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index idx_lesson_resources_lesson on public.lesson_resources (lesson_id);

create trigger trg_lesson_resources_updated_at
  before update on public.lesson_resources
  for each row execute function public.set_updated_at();

-- Safe public syllabus view: exposes ONLY titles, duration, preview and publish
-- status for published courses. NEVER exposes stream_video_id, notes, or audio_path.
create or replace view public.public_lesson_syllabus as
select
  l.id,
  l.module_id,
  l.title,
  l.duration_seconds,
  l.is_free_preview,
  l.is_published,
  l.sort_order
from public.lessons l
join public.modules m on m.id = l.module_id
join public.courses c on c.id = m.course_id
where c.is_published = true
  and c.deleted_at is null;

-- ----------------------------------------------------------------------------
-- 4. Quizzes & Student Progress
-- ----------------------------------------------------------------------------
create table public.quizzes (
  id uuid primary key default gen_random_uuid(),
  lesson_id uuid not null unique references public.lessons(id) on delete cascade,
  title text not null,
  pass_mark integer not null default 70 check (pass_mark between 1 and 100),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger trg_quizzes_updated_at
  before update on public.quizzes
  for each row execute function public.set_updated_at();

create table public.quiz_questions (
  id uuid primary key default gen_random_uuid(),
  quiz_id uuid not null references public.quizzes(id) on delete cascade,
  question text not null,
  options jsonb not null,
  correct_index integer not null check (correct_index >= 0),
  explanation text not null default '',
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index idx_quiz_questions_quiz on public.quiz_questions (quiz_id, sort_order);

create trigger trg_quiz_questions_updated_at
  before update on public.quiz_questions
  for each row execute function public.set_updated_at();

-- Safe quiz questions view for students: hides correct_index and explanation
-- so answers cannot be inspected in browser DevTools before submission.
create or replace view public.student_quiz_questions as
select
  qq.id,
  qq.quiz_id,
  qq.question,
  qq.options,
  qq.sort_order
from public.quiz_questions qq;

create table public.quiz_attempts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  quiz_id uuid not null references public.quizzes(id) on delete cascade,
  score integer not null check (score between 0 and 100),
  passed boolean not null,
  answers jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index idx_quiz_attempts_user_quiz on public.quiz_attempts (user_id, quiz_id, created_at desc);

create trigger trg_quiz_attempts_updated_at
  before update on public.quiz_attempts
  for each row execute function public.set_updated_at();

create table public.lesson_progress (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  lesson_id uuid not null references public.lessons(id) on delete cascade,
  completed boolean not null default false,
  last_position_seconds integer not null default 0 check (last_position_seconds >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, lesson_id)
);

create index idx_lesson_progress_user on public.lesson_progress (user_id);

create trigger trg_lesson_progress_updated_at
  before update on public.lesson_progress
  for each row execute function public.set_updated_at();

-- ----------------------------------------------------------------------------
-- 5. Lesson Discussions & Moderation Reports
-- ----------------------------------------------------------------------------
create table public.lesson_comments (
  id uuid primary key default gen_random_uuid(),
  lesson_id uuid not null references public.lessons(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  parent_id uuid references public.lesson_comments(id) on delete cascade,
  body text not null check (char_length(trim(body)) between 1 and 2000),
  is_hidden boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index idx_lesson_comments_lesson on public.lesson_comments (lesson_id, created_at);
create index idx_lesson_comments_user_time on public.lesson_comments (user_id, created_at desc);

create trigger trg_lesson_comments_updated_at
  before update on public.lesson_comments
  for each row execute function public.set_updated_at();

create table public.comment_reports (
  id uuid primary key default gen_random_uuid(),
  comment_id uuid not null references public.lesson_comments(id) on delete cascade,
  reporter_id uuid not null references public.profiles(id) on delete cascade,
  reason text not null check (char_length(trim(reason)) between 3 and 500),
  status text not null default 'open' check (status in ('open', 'reviewed', 'dismissed')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index idx_comment_reports_status on public.comment_reports (status, created_at desc);

create trigger trg_comment_reports_updated_at
  before update on public.comment_reports
  for each row execute function public.set_updated_at();

-- ----------------------------------------------------------------------------
-- 6. Live Sessions, Announcements, Certificates, Support, Contact, Settings
-- ----------------------------------------------------------------------------
create table public.live_sessions (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  description text not null default '',
  starts_at timestamptz not null,
  duration_minutes integer not null default 60 check (duration_minutes > 0),
  join_url text not null,
  status text not null default 'scheduled' check (status in ('scheduled', 'live', 'completed', 'cancelled')),
  recording_lesson_id uuid references public.lessons(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index idx_live_sessions_starts on public.live_sessions (starts_at);

create trigger trg_live_sessions_updated_at
  before update on public.live_sessions
  for each row execute function public.set_updated_at();

-- Safe view for live sessions: omits join_url until active subscriber requests
-- it within 15 minutes of start via RPC get_live_session_join_url().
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
from public.live_sessions ls;

create table public.announcements (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  body text not null,
  created_by uuid references public.profiles(id) on delete set null,
  published_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index idx_announcements_published on public.announcements (published_at desc);

create trigger trg_announcements_updated_at
  before update on public.announcements
  for each row execute function public.set_updated_at();

create table public.certificates (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  course_id uuid not null references public.courses(id) on delete cascade,
  code text not null unique,
  issued_at timestamptz not null default now(),
  revoked_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index idx_certificates_user on public.certificates (user_id);

create trigger trg_certificates_updated_at
  before update on public.certificates
  for each row execute function public.set_updated_at();

create table public.support_tickets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  subject text not null,
  status text not null default 'open' check (status in ('open', 'in_progress', 'resolved', 'closed')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index idx_support_tickets_user on public.support_tickets (user_id, created_at desc);

create trigger trg_support_tickets_updated_at
  before update on public.support_tickets
  for each row execute function public.set_updated_at();

create table public.support_replies (
  id uuid primary key default gen_random_uuid(),
  ticket_id uuid not null references public.support_tickets(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  body text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index idx_support_replies_ticket on public.support_replies (ticket_id, created_at);

create trigger trg_support_replies_updated_at
  before update on public.support_replies
  for each row execute function public.set_updated_at();

create table public.contact_messages (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  email text not null,
  subject text not null,
  message text not null,
  status text not null default 'new' check (status in ('new', 'read', 'replied')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger trg_contact_messages_updated_at
  before update on public.contact_messages
  for each row execute function public.set_updated_at();

create table public.site_settings (
  id uuid primary key default gen_random_uuid(),
  key text not null unique,
  value jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger trg_site_settings_updated_at
  before update on public.site_settings
  for each row execute function public.set_updated_at();
