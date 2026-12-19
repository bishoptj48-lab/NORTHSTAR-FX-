-- ============================================================================
-- NorthStar FX: 006_grants.sql
-- Explicit least-privilege GRANTs for `anon` and `authenticated` across every
-- table, view, and RPC function, matched strictly to RLS policies.
--
-- Why this file is needed:
-- PostgreSQL checks GRANT permissions BEFORE checking RLS policies. If default
-- privileges on `public` do not auto-grant table access to `anon` and
-- `authenticated` (or after column-level REVOKEs), Supabase returns
-- "permission denied for table ...".
-- ============================================================================

-- Allow `anon` (logged-out visitors) and `authenticated` (logged-in users)
-- to look up tables, views, and functions in the `public` schema.
grant usage on schema public to anon, authenticated;

-- ----------------------------------------------------------------------------
-- 1. Profiles (`public.profiles`)
-- - Logged-out visitors (`anon`): no access at all.
-- - Logged-in users (`authenticated`): can SELECT (RLS limits students to their
--   own row, admins to all rows) and can UPDATE ONLY non-sensitive profile fields.
-- - NEVER grant INSERT, DELETE, or UPDATE on `role` or `status` to normal users.
-- ----------------------------------------------------------------------------
revoke all on public.profiles from public, anon, authenticated;
grant select on public.profiles to authenticated;
grant update (full_name, country, timezone, avatar_url, accepted_terms_at)
  on public.profiles to authenticated;

-- ----------------------------------------------------------------------------
-- 2. Subscription Plans (`public.subscription_plans`)
-- - `anon`: SELECT only (for pricing.html; RLS hides inactive plans).
-- - `authenticated`: SELECT for all users; INSERT/UPDATE/DELETE permitted at
--   the table level only so admins can manage plans (RLS blocks non-admins).
-- ----------------------------------------------------------------------------
revoke all on public.subscription_plans from public, anon, authenticated;
grant select on public.subscription_plans to anon;
grant select, insert, update, delete on public.subscription_plans to authenticated;

-- ----------------------------------------------------------------------------
-- 3. Subscriptions (`public.subscriptions`)
-- - `anon`: no access.
-- - `authenticated`: SELECT (own/admin), INSERT (pending own only), UPDATE/DELETE
--   (admins only via RLS).
-- ----------------------------------------------------------------------------
revoke all on public.subscriptions from public, anon, authenticated;
grant select, insert, update, delete on public.subscriptions to authenticated;

-- ----------------------------------------------------------------------------
-- 4. Payments (`public.payments`)
-- - `anon`: no access.
-- - `authenticated`: SELECT (own/admin), INSERT (pending manual only), UPDATE
--   (admins only via RLS). No DELETE grant because payments are never deleted.
-- ----------------------------------------------------------------------------
revoke all on public.payments from public, anon, authenticated;
grant select, insert, update on public.payments to authenticated;

-- ----------------------------------------------------------------------------
-- 5. Courses & Modules (`public.courses`, `public.modules`)
-- - `anon`: SELECT only (RLS hides unpublished/soft-deleted courses).
-- - `authenticated`: SELECT for all; INSERT/UPDATE/DELETE gated by `is_admin()`.
-- ----------------------------------------------------------------------------
revoke all on public.courses from public, anon, authenticated;
grant select on public.courses to anon;
grant select, insert, update, delete on public.courses to authenticated;

revoke all on public.modules from public, anon, authenticated;
grant select on public.modules to anon;
grant select, insert, update, delete on public.modules to authenticated;

-- ----------------------------------------------------------------------------
-- 6. Lessons & Resources (`public.lessons`, `public.lesson_resources`)
-- - `anon`: NO direct access to `lessons` or `lesson_resources` (prevents
--   exposing paid notes, audio paths, or video IDs). Visitors read only titles
--   and preview flags from the `public_lesson_syllabus` view.
-- - `authenticated`: SELECT/INSERT/UPDATE/DELETE gated strictly by RLS
--   (`lessons_select_authorized` allows paid lessons only for active subscribers
--   or admins; writes are admin-only).
-- ----------------------------------------------------------------------------
revoke all on public.lessons from public, anon, authenticated;
grant select, insert, update, delete on public.lessons to authenticated;

revoke all on public.lesson_resources from public, anon, authenticated;
grant select, insert, update, delete on public.lesson_resources to authenticated;

-- ----------------------------------------------------------------------------
-- 7. Quizzes, Questions & Attempts
-- - `anon`: NO access to quizzes, quiz_questions, or quiz_attempts.
-- - `quizzes`: `authenticated` SELECT (subscribers/free-preview/admins) + admin writes.
-- - `quiz_questions`: contains `correct_index`; RLS `quiz_questions_admin_only`
--   blocks all non-admins so students can NEVER read answers here (students read
--   the `student_quiz_questions` view and grade via `submit_quiz_attempt` RPC).
-- - `quiz_attempts`: `authenticated` gets SELECT (own/admin) and DELETE (admin
--   only via RLS). No INSERT/UPDATE grant so students cannot forge scores.
-- ----------------------------------------------------------------------------
revoke all on public.quizzes from public, anon, authenticated;
grant select, insert, update, delete on public.quizzes to authenticated;

revoke all on public.quiz_questions from public, anon, authenticated;
grant select, insert, update, delete on public.quiz_questions to authenticated;

revoke all on public.quiz_attempts from public, anon, authenticated;
grant select, delete on public.quiz_attempts to authenticated;

-- ----------------------------------------------------------------------------
-- 8. Lesson Progress (`public.lesson_progress`)
-- - `anon`: no access.
-- - `authenticated`: SELECT/INSERT/UPDATE own progress (no DELETE policy/grant).
-- ----------------------------------------------------------------------------
revoke all on public.lesson_progress from public, anon, authenticated;
grant select, insert, update on public.lesson_progress to authenticated;

-- ----------------------------------------------------------------------------
-- 9. Lesson Comments & Reports (`public.lesson_comments`, `public.comment_reports`)
-- - `anon`: no access.
-- - `lesson_comments`: `authenticated` SELECT/INSERT/UPDATE/DELETE per RLS.
-- - `comment_reports`: `authenticated` SELECT/INSERT/UPDATE per RLS (no DELETE).
-- ----------------------------------------------------------------------------
revoke all on public.lesson_comments from public, anon, authenticated;
grant select, insert, update, delete on public.lesson_comments to authenticated;

revoke all on public.comment_reports from public, anon, authenticated;
grant select, insert, update on public.comment_reports to authenticated;

-- ----------------------------------------------------------------------------
-- 10. Live Sessions (`public.live_sessions`)
-- - Contains private `join_url`, so `anon` has no access and RLS blocks all
--   non-admins from direct SELECT/writes. Students read `student_live_sessions`
--   and obtain `join_url` via `get_live_session_join_url()` RPC.
-- ----------------------------------------------------------------------------
revoke all on public.live_sessions from public, anon, authenticated;
grant select, insert, update, delete on public.live_sessions to authenticated;

-- ----------------------------------------------------------------------------
-- 11. Announcements & Certificates (`public.announcements`, `public.certificates`)
-- - `anon`: no access.
-- - `authenticated`: SELECT (active users / own certs) + admin writes via RLS.
-- ----------------------------------------------------------------------------
revoke all on public.announcements from public, anon, authenticated;
grant select, insert, update, delete on public.announcements to authenticated;

revoke all on public.certificates from public, anon, authenticated;
grant select, insert, update, delete on public.certificates to authenticated;

-- ----------------------------------------------------------------------------
-- 12. Support Tickets & Replies (`public.support_tickets`, `public.support_replies`)
-- - `anon`: no access.
-- - `support_tickets`: SELECT/INSERT/UPDATE per RLS (no DELETE policy/grant).
-- - `support_replies`: SELECT/INSERT per RLS (no UPDATE/DELETE policy/grant).
-- ----------------------------------------------------------------------------
revoke all on public.support_tickets from public, anon, authenticated;
grant select, insert, update on public.support_tickets to authenticated;

revoke all on public.support_replies from public, anon, authenticated;
grant select, insert on public.support_replies to authenticated;

-- ----------------------------------------------------------------------------
-- 13. Public Contact Messages (`public.contact_messages`)
-- - `anon`: INSERT ONLY (so visitors can submit the contact form without
--   being able to read, edit, or delete other people's messages).
-- - `authenticated`: INSERT + admin-only SELECT/UPDATE via RLS (no DELETE).
-- ----------------------------------------------------------------------------
revoke all on public.contact_messages from public, anon, authenticated;
grant insert on public.contact_messages to anon;
grant select, insert, update on public.contact_messages to authenticated;

-- ----------------------------------------------------------------------------
-- 14. Site Settings (`public.site_settings`)
-- - `anon`: SELECT only (RLS restricts to safe public keys).
-- - `authenticated`: SELECT public keys + admin-only writes via RLS.
-- ----------------------------------------------------------------------------
revoke all on public.site_settings from public, anon, authenticated;
grant select on public.site_settings to anon;
grant select, insert, update, delete on public.site_settings to authenticated;

-- ----------------------------------------------------------------------------
-- 15. Safe Views (Explicit Read-Only Grants)
-- ----------------------------------------------------------------------------
revoke all on public.public_lesson_syllabus from public, anon, authenticated;
grant select on public.public_lesson_syllabus to anon, authenticated;

revoke all on public.student_quiz_questions from public, anon, authenticated;
grant select on public.student_quiz_questions to authenticated;

revoke all on public.student_live_sessions from public, anon, authenticated;
grant select on public.student_live_sessions to authenticated;

revoke all on public.public_comment_authors from public, anon, authenticated;
grant select on public.public_comment_authors to authenticated;

-- ----------------------------------------------------------------------------
-- 16. RPC & Security Function Execute Grants
-- PostgreSQL grants EXECUTE to PUBLIC (including anon) by default on new
-- functions. Revoke from PUBLIC/anon and grant only to intended roles.
-- ----------------------------------------------------------------------------
revoke all on function public.submit_manual_payment(uuid, text, text, text, text, text) from public, anon;
grant execute on function public.submit_manual_payment(uuid, text, text, text, text, text) to authenticated;

revoke all on function public.approve_payment_and_activate_subscription(uuid, uuid) from public, anon;
grant execute on function public.approve_payment_and_activate_subscription(uuid, uuid) to authenticated, service_role;

revoke all on function public.reject_manual_payment(uuid, text) from public, anon;
grant execute on function public.reject_manual_payment(uuid, text) to authenticated;

revoke all on function public.admin_set_user_status(uuid, text) from public, anon;
grant execute on function public.admin_set_user_status(uuid, text) to authenticated;

revoke all on function public.super_admin_set_user_role(uuid, text) from public, anon;
grant execute on function public.super_admin_set_user_role(uuid, text) to authenticated;

revoke all on function public.submit_quiz_attempt(uuid, jsonb) from public, anon;
grant execute on function public.submit_quiz_attempt(uuid, jsonb) to authenticated;

revoke all on function public.get_live_session_join_url(uuid) from public, anon;
grant execute on function public.get_live_session_join_url(uuid) to authenticated;

revoke all on function public.admin_get_overview_stats() from public, anon;
grant execute on function public.admin_get_overview_stats() to authenticated;

-- Helper functions used in RLS policies / Edge Functions:
-- `is_admin()` is evaluated in `anon` RLS policies (always returns false for anon).
-- `is_active_user()`, `is_super_admin()`, and `has_active_subscription(uuid)` are
-- restricted from `anon` so visitors cannot probe user status or subscriptions.
revoke all on function public.is_admin() from public;
grant execute on function public.is_admin() to anon, authenticated, service_role;

revoke all on function public.is_active_user() from public, anon;
grant execute on function public.is_active_user() to authenticated, service_role;

revoke all on function public.is_super_admin() from public, anon;
grant execute on function public.is_super_admin() to authenticated, service_role;

revoke all on function public.has_active_subscription(uuid) from public, anon;
grant execute on function public.has_active_subscription(uuid) to authenticated, service_role;

-- Trigger functions should never be invoked directly as RPCs by visitors/students
revoke all on function public.set_updated_at() from public, anon, authenticated;
revoke all on function public.handle_new_user() from public, anon, authenticated;
revoke all on function public.guard_profile_sensitive_columns() from public, anon, authenticated;
revoke all on function public.enforce_comment_rate_limit() from public, anon, authenticated;
revoke all on function public.guard_comment_update() from public, anon, authenticated;
revoke all on function public.enforce_single_level_comment_reply() from public, anon, authenticated;
