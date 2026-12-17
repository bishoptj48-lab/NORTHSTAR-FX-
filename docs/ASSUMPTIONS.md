# NorthStar FX — Assumptions & Roadmap Notes

## Reasonable Assumptions Made
1. **Starter Files Missing in Empty Workspace:** The workspace was empty at startup, so `css/styles.css`, `images/logo-icon.svg`, `images/favicon.svg`, `index.html`, and `style-guide.html` were created from scratch following the exact design tokens, typography, compliance rules, and layout specifications in Sections 1, 3, and 4.
2. **Preview Mode Fallback:** When `js/config.js` still has placeholder `YOUR_SUPABASE_URL` values, public pages (`courses.html`, `course.html`, `pricing.html`) display a non-blocking read-only preview of the seeded catalog and plans so the UI can be reviewed before connecting Supabase. Protected `app/` and `admin/` pages still strictly redirect to `login.html` when unauthenticated.
3. **Currency & Pricing Seed:** Initial seeded plans use USD (`$29/month` and `$290/year`) so global learners see clear pricing; admins can edit prices, currency codes, and intervals anytime in `admin/plans.html`.
4. **Shared Header/Footer Injection:** `index.html` retains full static header/footer markup, while `js/components.js` dynamically injects the identical header, footer (with `.risk-notice`), and app/admin sidebars across all pages so navigation changes only need to be edited in one file.
5. **Comment Rate Limiting:** Implemented at the PostgreSQL trigger level (`enforce_comment_rate_limit` in `003_functions.sql`, max 10 comments per 10 minutes per user) so it cannot be bypassed by calling the Supabase REST API directly.
6. **Live Session Join Security:** `student_live_sessions` omits `join_url`; students fetch the URL via `get_live_session_join_url()` RPC, which enforces active subscription and the 15-minute pre-start window server-side.
7. **Quiz Answer Security:** `quiz_questions` is admin-only via RLS. Students read from `student_quiz_questions` (which hides `correct_index` and `explanation`) and submit answers to `submit_quiz_attempt()` RPC for server-side grading.

---

## What Requires Owner Configuration Before Launch
- Paste real Supabase URL & Anon Key in `js/config.js`.
- Run the 4 SQL migrations (`001_schema.sql` to `004_seed.sql`) and create Storage buckets (`lesson-resources`, `payment-proofs`, `avatars`).
- Promote your owner account to `super_admin` in SQL Editor (`docs/SETUP.md`).
- Enter real Mobile Money / Equity Bank details in `admin/settings.html`.
- Review legal draft pages (`terms.html`, `privacy.html`, `refund.html`, `risk.html`) with legal counsel.
- Upload course videos to Cloudflare Stream, set signing key secrets, and deploy `get-lesson-playback`.

---

## Unfinished / Future Enhancements (Tier 3 Polish)
- Automated payment gateway integration (Flutterwave / Pesapal / Equity Bank) inside `supabase/functions/payment-webhook/index.ts`.
- Direct Cloudflare Stream video upload from `admin/lesson-edit.html` (currently admin pastes Video UID after uploading in Cloudflare dashboard).
- Real-time comment updates and reply email notifications.
- Automated course completion certificate issuance upon completing 100% of lessons + quizzes (currently issued manually by admin in `admin/certificates.html`).
- Light/dark theme toggle (currently locked to dark fintech theme per Section 3).
