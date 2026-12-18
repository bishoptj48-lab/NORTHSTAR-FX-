# NorthStar FX — Security & Access Control Audit + Manual Verification Guide

This document summarizes the server-side security audit completed on the database schema, Row Level Security (RLS), SQL functions, Edge Functions, and frontend guards, followed by **step-by-step tests** you can run yourself using two browser profiles.

---

## What Was Audited & Fixed (`005_fixes.sql` & Edge Function)

1. **`has_active_subscription(p_user_id)` privacy fix:** Restricted non-admins from passing another student's UUID to check whether that user is subscribed.
2. **SQL View hardening (`student_quiz_questions`, `student_live_sessions`, `public_comment_authors`):** Views in PostgreSQL execute with owner privileges by default; added explicit `is_active_user()`, `is_admin()`, and `has_active_subscription(auth.uid())` / `is_free_preview` filters inside the view definitions so inactive, suspended, or unsubscribed callers cannot read paid quiz questions or private rows through views.
3. **Quiz & Progress alignment:** Allowed `quizzes` SELECT and `submit_quiz_attempt` RPC for published free-preview lessons as well as active subscribers, while strictly blocking unpublished lessons (`is_published = false`) and keeping `quiz_questions.correct_index` hidden from students until grading.
4. **Comment visibility & 1-level reply enforcement:** Restricted reading comments on paid lessons to active subscribers/admins (while keeping free-preview lesson comments readable by active students), and added a trigger (`enforce_single_level_comment_reply`) ensuring replies attach only to top-level comments in the same lesson.
5. **Storage RLS tightening:** Added `public.is_active_user()` checks to `lesson-resources`, `payment-proofs`, and `avatars` bucket policies so a suspended user cannot generate signed download URLs even for free-preview files.
6. **Edge Function `get-lesson-playback` course publish check:** Added validation that the lesson's parent course has `is_published = true` and `deleted_at IS NULL` before issuing a Cloudflare Stream playback token, and removed `stream_video_id` from the frontend `lessons` query so raw Video UIDs never reach the student browser.
7. **Admin UI anti-flash & approval integrity:** `body.guard-pending .app-shell { display: none; }` prevents any admin markup from showing before `guard.js` finishes verifying role from the database; `approve_payment_and_activate_subscription` forces `confirmed_by = auth.uid()` for authenticated callers.

---

## Manual Two-Profile Test Plan (Run Before Launch)

Prepare **two separate browser profiles** (for example Chrome Profile A and an Incognito window / Firefox):
- **Profile A (Admin):** Logged in with your `super_admin` owner account.
- **Profile B (Student):** Logged in with a normal `student` account (initially with **no** subscription).
- **Incognito / Logged Out:** No user logged in.

### Test 1: Logged-Out Visitor Cannot Reach `app/` or `admin/`
1. Open a logged-out browser window.
2. Visit `http://127.0.0.1:5500/app/dashboard.html` and `http://127.0.0.1:5500/admin/index.html`.
3. **Expected result:** Immediately redirected to `login.html?next=...`. No dashboard or admin UI appears.
4. On `index.html`, `about.html`, `courses.html`, confirm **no** "Admin Panel" link exists anywhere in the page or footer.

### Test 2: Student Cannot Open `admin/` URLs Directly
1. In **Profile B (Student)**, paste `http://127.0.0.1:5500/admin/index.html` and `http://127.0.0.1:5500/admin/payments.html` directly into the address bar.
2. **Expected result:** Page stays hidden while checking role (no flash of admin tables or buttons) and redirects to `app/dashboard.html`.
3. Confirm the public homepage header shows `My Courses`, `Dashboard`, and `Log out` — **never** `Admin Panel`.

### Test 3: Student Cannot Read Other Users' Data or Escalate Privileges via Direct API Calls
1. In **Profile B (Student)**, open `app/dashboard.html`, open Browser DevTools (`F12`) → **Console**, and run the following snippets (paste your real `SUPABASE_URL` and `SUPABASE_ANON_KEY` if testing raw `fetch`, or use the browser's active session token from Application/LocalStorage):
   - **Read all profiles:** Query `/rest/v1/profiles?select=id,email,role` with the student's `Authorization: Bearer <access_token>` header.
     **Expected result:** Returns **only** the student's own profile row (1 row).
   - **Escalate own role:** `PATCH /rest/v1/profiles?id=eq.<student_uuid>` with `{"role":"super_admin"}`.
     **Expected result:** Rejected by PostgreSQL column privilege revocation (`permission denied for table profiles` or trigger error).
   - **Activate own subscription:** `POST /rest/v1/subscriptions` with `{"user_id":"<student_uuid>","plan_id":"<plan_uuid>","status":"active"}`.
     **Expected result:** Rejected by RLS (`new row violates row-level security policy for table "subscriptions"`).
   - **Read quiz answers:** `GET /rest/v1/quiz_questions?select=*`.
     **Expected result:** Returns `[]` (empty array) — `correct_index` is never exposed.

### Test 4: Non-Subscriber Cannot Access Paid Lesson Content (UI + Network Response)
1. In **Profile A (Admin)**, create or edit a second published lesson (mark `is_published = true`, `is_free_preview = false`, add sample notes and a resource).
2. In **Profile B (Student — unsubscribed)**, open `app/lesson.html?id=<paid_lesson_uuid>`.
3. Open **DevTools → Network** before refreshing.
4. **Expected result:**
   - UI shows the **Subscribers Only** locked screen with a **Subscribe now** button.
   - In the Network tab, the request to `/rest/v1/lessons?id=eq.<paid_lesson_uuid>` returns `[]` (or `null`) — **no** `notes_markdown`, **no** `audio_path`, **no** `stream_video_id`, and **no** call to `get-lesson-playback` succeeds.
5. Also test the free-preview lesson (`What Is the Foreign Exchange Market?`):
   - **Expected result:** Profile B **can** open and read the free-preview lesson and take its quiz.

### Test 5: Manual Payment Flow & Approval Unlock
1. In **Profile B (Student)**, open `pricing.html`, click **Subscribe**, submit a manual payment with a test transaction ID (e.g. `TEST-TX-001`) on `app/checkout.html`.
2. **Expected result:** `app/billing.html` shows status `Under review`. Paid lesson from Test 4 is **still locked**.
3. Try submitting `TEST-TX-001` a second time. **Expected result:** Blocked with `"This transaction ID has already been submitted."`
4. In **Profile A (Admin)**, open `admin/payments.html` and click **Approve** on `TEST-TX-001`.
5. Refresh **Profile B (Student)** on `app/billing.html` and `app/lesson.html?id=<paid_lesson_uuid>`.
6. **Expected result:** Subscription status is **Active**, expiry date matches the plan interval (1 month, 3 months, or 1 year), and the paid lesson notes/resources/comments unlock.

### Test 6: Expired Subscriber Loses Access Automatically
1. In **Profile A (Admin)**, open `admin/subscriptions.html` (or Supabase Table Editor `subscriptions`) and set the student's `ends_at` to a past timestamp (e.g. yesterday).
2. Refresh **Profile B (Student)** on the paid lesson (`app/lesson.html?id=<paid_lesson_uuid>`).
3. **Expected result:** Paid lesson immediately shows **Subscribers Only** locked screen, and direct REST query to `/rest/v1/lessons` excludes all paid lessons.

### Test 7: Suspended User Is Blocked Everywhere
1. In **Profile A (Admin)**, open `admin/users.html` and click **Suspend** on Profile B's student account.
2. Refresh **Profile B (Student)** or try to log in again.
3. **Expected result:** Student is signed out and redirected to `login.html?error=suspended`, and cannot log back in until an admin clicks **Unsuspend**.
