# NorthStar FX — Setup Checklist

Tick each box in order from start to finish.

## Part 1: Supabase Project & Database
- [ ] **Create Supabase project** at [https://supabase.com](https://supabase.com) and save your **Database Password**.
- [ ] **Copy your Project Ref** (`Project Settings -> General -> Reference ID`) for CLI commands.
- [ ] **Run all 6 database migrations in order** (either via `supabase db push` or manually in SQL Editor):
  - [ ] `supabase/migrations/001_schema.sql`
  - [ ] `supabase/migrations/002_rls.sql`
  - [ ] `supabase/migrations/003_functions.sql`
  - [ ] `supabase/migrations/004_seed.sql`
  - [ ] `supabase/migrations/005_fixes.sql`
  - [ ] `supabase/migrations/006_grants.sql`
- [ ] **Create 3 Storage buckets** in **Storage -> New bucket**:
  - [ ] `lesson-resources` (**Private** — Public unchecked)
  - [ ] `payment-proofs` (**Private** — Public unchecked)
  - [ ] `avatars` (**Public** — optional)

## Part 2: Connect Frontend Config
- [ ] **Find your Project URL and Anon Public Key** in Supabase **Project Settings -> API**.
- [ ] **Paste them into `js/config.js`**:
  - [ ] `SUPABASE_URL` = your `https://<ref>.supabase.co` URL
  - [ ] `SUPABASE_ANON_KEY` = your public `anon` key (NEVER paste `service_role`)
- [ ] **Open `index.html` with VS Code Live Server** and confirm the "Supabase is not connected yet" banner is gone.

## Part 3: Auth URLs & First Admin
- [ ] **Configure local Auth URLs** in Supabase **Authentication -> URL Configuration**:
  - [ ] **Site URL**: `http://127.0.0.1:5500`
  - [ ] **Redirect URLs**: add `http://127.0.0.1:5500/**`
- [ ] **Register your owner account** on `register.html` and confirm your email.
- [ ] **Promote your account to `super_admin`** in Supabase **SQL Editor**:
  ```sql
  update public.profiles
  set role = 'super_admin'
  where email = 'YOUR_OWNER_EMAIL@example.com';
  ```
- [ ] **Log in at `login.html`** and confirm **Admin Panel** opens `admin/index.html`.
- [ ] **Edit sample pricing & payment details**:
  - [ ] Open `admin/plans.html` and update sample Monthly / 3-Month / Yearly prices.
  - [ ] Open `admin/settings.html` and enter your real Mobile Money / Equity Bank instructions and expected waiting time.

## Part 4: Video & Hosting Launch
- [ ] *(Optional for video)* Deploy `get-lesson-playback` and set Cloudflare Stream secrets (`docs/VIDEO-SETUP.md`).
- [ ] **Deploy site** to GitHub Pages (or Cloudflare Pages / Netlify) (`docs/DEPLOY.md`).
- [ ] **Add deployed live URL to Supabase Authentication -> URL Configuration**:
  - [ ] Update **Site URL** to your live HTTPS URL (e.g. `https://username.github.io/northstar-fx/`).
  - [ ] Add `https://username.github.io/northstar-fx/**` to **Redirect URLs**.
- [ ] **Run the manual security checks** in `docs/SECURITY-CHECK.md` using two browser profiles (Student and Admin).
