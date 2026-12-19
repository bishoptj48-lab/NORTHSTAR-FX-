# NorthStar FX — Assumptions & Roadmap Notes

## Reasonable Assumptions Made
1. **Starter Files Missing in Empty Workspace:** At initial project creation the workspace was empty, so `css/styles.css`, `images/logo-icon.svg`, `images/favicon.svg`, `index.html`, and `style-guide.html` were created from scratch following the design tokens, typography, compliance rules, and layout rules specified in the brief.
2. **Background Pattern:** `images/bg-pattern.svg` was created as a lightweight (< 3 KB) non-promissory dark fintech vector background (soft blue radial glow, grid, faint candlesticks, north star, zero text) to match the required aesthetic without using any prohibited slogans.
3. **Static Header/Footer + Progressive Enhancement:** Every public page embeds plain HTML for `#site-header` and `#site-footer` directly so navigation never disappears if JavaScript fails, while `js/public-nav.js` handles the mobile Menu dropdown and upgrades the auth buttons once the Supabase session and database `profiles.role` are checked.
4. **Preview Mode Fallback:** When `js/config.js` still has placeholder `YOUR_SUPABASE_URL` values, public pages (`courses.html`, `course.html`, `pricing.html`, `login.html`, `register.html`, `contact.html`) show `"Supabase is not connected yet. See docs/SETUP.md."` instead of crashing. Protected `app/` and `admin/` pages always redirect unauthenticated visitors to `login.html`.
5. **Sample Pricing Plans:** Seeded sample plans (Monthly `$29`, 3-Month `$79`, Yearly `$290`) include `"SAMPLE PRICE: edit in admin"` comments in `supabase/migrations/005_fixes.sql` and can be edited, deactivated, or reordered in `admin/plans.html`.
6. **Comment Rate Limiting & Threading:** Enforced at the PostgreSQL trigger level (`enforce_comment_rate_limit` max 10 comments per 10 mins per user; `enforce_single_level_comment_reply` restricts replies to 1 level within the same lesson).
7. **Live Session & Quiz Security:** `student_live_sessions` omits `join_url` (fetched via `get_live_session_join_url()` RPC within 15 minutes of start for active subscribers), and `student_quiz_questions` omits `correct_index` (graded server-side via `submit_quiz_attempt()` RPC).

---

## What Requires Owner Configuration Before Launch
- Run migrations (`001_schema.sql` through `006_grants.sql`) and create the 3 Storage buckets (`lesson-resources`, `payment-proofs`, `avatars`).
- Paste your real Supabase Project URL and `anon` key in `js/config.js`.
- Promote your owner account to `super_admin` in Supabase SQL Editor (`docs/SETUP.md`).
- Replace sample prices in `admin/plans.html` and add real Mobile Money / Equity Bank instructions + expected waiting time in `admin/settings.html`.
- Review legal draft pages (`terms.html`, `privacy.html`, `refund.html`, `risk.html`) with legal counsel.
- Add your deployed site URL to Supabase **Authentication → URL Configuration** (`docs/DEPLOY.md`).
- *(Optional for video)* Enable Cloudflare Stream, deploy `get-lesson-playback`, and set signing secrets (`docs/VIDEO-SETUP.md`).

---

## Unfinished / Future Enhancements (Tier 3 Polish)
- Automated payment gateway integration (Flutterwave / Pesapal / Equity Bank) inside `supabase/functions/payment-webhook/index.ts`.
- Direct Cloudflare Stream video upload from `admin/lesson-edit.html`.
- Real-time comment updates and reply email notifications.
- Automated course completion certificate issuance upon completing 100% of lessons + quizzes (currently issued manually by admin in `admin/certificates.html`).
