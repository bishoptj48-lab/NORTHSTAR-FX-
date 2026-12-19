# NorthStar FX — Beginner Setup Guide

Follow these steps in order to connect your local copy of NorthStar FX to Supabase and run it in VS Code.

---

## 1. Create a Supabase Project
1. Go to [https://supabase.com](https://supabase.com) and sign in (or create a free account).
2. Click **New Project**, name it `northstar-fx`, choose a region close to your learners, and create a strong **Database Password**.
   - **Save that Database Password** somewhere safe (e.g. a password manager) — you will need it if you use the Supabase CLI.
3. Wait 1–2 minutes for the database to finish starting.
4. Find your **Project Reference ID (`project-ref`)**:
   - In Supabase Dashboard → **Project Settings** → **General**, look for **Reference ID** (a 20-letter ID like `abcdefghijklmnopqrst`), or look in the browser URL `https://supabase.com/dashboard/project/<YOUR_PROJECT_REF>`.

---

## 2. Run the Database Migrations

Choose **Option A (Recommended)** to push all tables, RLS rules, functions, and seed data with commands, or **Option B** to copy and paste in the browser.

### Option A: Supabase CLI (Push from your computer)
1. **Install the Supabase CLI:**
   - **Windows (PowerShell):** `winget install Supabase.CLI` (or via Scoop: `scoop install supabase`).
   - **macOS (Homebrew):** `brew install supabase/tap/supabase`
   - Confirm it works: open a terminal inside the `northstar-fx/` folder and run `supabase --version`.
2. **Log in to your Supabase account:**
   ```bash
   supabase login
   ```
   Press Enter to open the browser, click authorize, and return to the terminal.
3. **Link this folder to your Supabase project:**
   ```bash
   supabase link --project-ref YOUR_PROJECT_REF
   ```
   When asked, type the **Database Password** you chose in Step 1.
4. **Push all migration files in order:**
   ```bash
   supabase db push
   ```
   This runs `001_schema.sql`, `002_rls.sql`, `003_functions.sql`, `004_seed.sql`, `005_fixes.sql`, and `006_grants.sql` automatically in numeric order.
5. **Deploy the Edge Functions:**
   ```bash
   supabase functions deploy get-lesson-playback
   supabase functions deploy payment-webhook
   ```
6. **Set Edge Function secrets (when ready for Cloudflare Stream video or payment webhooks):**
   ```bash
   supabase secrets set CLOUDFLARE_STREAM_KEY_ID=your_key_id CLOUDFLARE_STREAM_PRIVATE_KEY="your_base64_jwk_or_pem" CLOUDFLARE_ACCOUNT_ID=your_cf_account_id
   ```
   *(Skip Step 6 for now if you have not set up Cloudflare Stream yet — lessons will cleanly show "Video coming soon". See `docs/VIDEO-SETUP.md` when ready.)*

### Option B: Copy and Paste (Supabase SQL Editor)
If you prefer not to install the CLI:
1. In your Supabase Dashboard, click **SQL Editor** in the left sidebar → **New query**.
2. Open each file below in VS Code, copy all of its SQL, paste it into the SQL Editor, and click **Run** in this **exact order**:
   1. `supabase/migrations/001_schema.sql`
   2. `supabase/migrations/002_rls.sql`
   3. `supabase/migrations/003_functions.sql`
   4. `supabase/migrations/004_seed.sql`
   5. `supabase/migrations/005_fixes.sql`
   6. `supabase/migrations/006_grants.sql`

> Wait for **"Success"** after each file before moving to the next one.

---

## 3. Create Storage Buckets
1. In Supabase Dashboard, click **Storage** → **New bucket**.
2. Create these three buckets with the exact names:
   - `lesson-resources` → **Private** (make sure "Public bucket" is **unchecked**)
   - `payment-proofs` → **Private** (make sure "Public bucket" is **unchecked**)
   - `avatars` → **Public** (optional, for profile avatars)
3. The Storage RLS policies in `002_rls.sql` and `005_fixes.sql` already protect private files so only active subscribers (or free-preview viewers) can download lesson PDFs/audio, and only the uploader + admins can view payment screenshots.

---

## 4. Paste Public Keys into `js/config.js`
1. In Supabase Dashboard, go to **Project Settings** → **API** (or **Data API** / **API Keys**).
2. Copy your **Project URL** and **anon public** key.
3. Open `js/config.js` in VS Code and replace:
   - `YOUR_SUPABASE_URL` → your Project URL (e.g. `https://xyzcompany.supabase.co`)
   - `YOUR_SUPABASE_ANON_KEY` → your `anon` public key

> **Security Rule:** NEVER put your `service_role` key anywhere inside `js/` or any frontend file.

---

## 5. Run Locally with VS Code Live Server
1. Install the **Live Server** extension in VS Code (by Ritwick Dey).
2. Open the `northstar-fx/` folder in VS Code.
3. Right-click `index.html` and click **Open with Live Server** (usually opens `http://127.0.0.1:5500`).
4. In Supabase Dashboard → **Authentication** → **URL Configuration**:
   - Set **Site URL** to `http://127.0.0.1:5500` (while testing locally; change to your live URL after deploying).
   - Add `http://127.0.0.1:5500/**` under **Redirect URLs**.

---

## 6. Create Your First Admin (`super_admin`)
There is intentionally **no public signup option** to become an admin.
1. Open the local site and create a normal account on `register.html` using your owner email.
2. Confirm your email from your inbox (or in Supabase Dashboard → **Authentication** → **Users**, verify the user).
3. Open Supabase **SQL Editor** and run (replacing with your email):
   ```sql
   update public.profiles
   set role = 'super_admin'
   where email = 'YOUR_OWNER_EMAIL@example.com';
   ```
4. Log in on `login.html` — you will see **Admin Panel** in the header and can open `admin/index.html`.
5. Visit `admin/settings.html` to enter your real Mobile Money / bank details and expected confirmation waiting time, and visit `admin/plans.html` to replace the sample plan prices with your real prices.
