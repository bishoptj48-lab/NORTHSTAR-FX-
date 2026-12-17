# NorthStar FX — Beginner Setup Guide

Follow these steps in order to connect your local copy of NorthStar FX to Supabase and run it in VS Code.

---

## 1. Create a Supabase Project
1. Go to [https://supabase.com](https://supabase.com) and sign in (or create a free account).
2. Click **New Project**, choose a name (e.g. `northstar-fx`), pick a region close to your learners, and save a strong database password.
3. Wait 1–2 minutes for the database to finish starting.

---

## 2. Run the Database Migrations
1. In your Supabase Dashboard, click **SQL Editor** in the left sidebar.
2. Open each migration file in `supabase/migrations/` in exact numeric order, copy its contents, paste into the SQL Editor, and click **Run**:
   1. `supabase/migrations/001_schema.sql`
   2. `supabase/migrations/002_rls.sql`
   3. `supabase/migrations/003_functions.sql`
   4. `supabase/migrations/004_seed.sql`

> **Tip:** Run them one by one so you see "Success" after each file.

---

## 3. Create Storage Buckets
1. In Supabase Dashboard, click **Storage** → **New bucket**.
2. Create these three buckets:
   - `lesson-resources` → **Private** (uncheck Public bucket)
   - `payment-proofs` → **Private** (uncheck Public bucket)
   - `avatars` → **Public** (optional, for profile avatars)
3. The Storage RLS policies in `002_rls.sql` already restrict `lesson-resources` to active subscribers/free-preview lessons and `payment-proofs` to the student who uploaded them + admins.

---

## 4. Paste Public Keys into `js/config.js`
1. In Supabase Dashboard, go to **Project Settings** → **API**.
2. Copy your **Project URL** and **anon public** key.
3. Open `js/config.js` in VS Code and replace:
   - `YOUR_SUPABASE_URL` with your Project URL (e.g. `https://xyzcompany.supabase.co`)
   - `YOUR_SUPABASE_ANON_KEY` with your anon public key

> **Security Warning:** Never put your `service_role` key anywhere in `js/`.

---

## 5. Run Locally with VS Code Live Server
1. Install the **Live Server** extension in VS Code (by Ritwick Dey).
2. Open the `northstar-fx/` folder in VS Code.
3. Right-click `index.html` and click **Open with Live Server**.
4. In Supabase Dashboard → **Authentication** → **URL Configuration**, add your local URL (for example `http://127.0.0.1:5500`) to **Redirect URLs** so email confirmation and password reset links work locally.

---

## 6. Create Your First Admin (Super Admin)
There is intentionally **no public signup button** to become an admin.
1. Open the local site and register a normal account on `register.html` using your owner email.
2. Confirm your email (or in Supabase Dashboard → **Authentication** → **Users**, verify the user).
3. Open Supabase **SQL Editor** and run (replacing your email):
   ```sql
   update public.profiles
   set role = 'super_admin'
   where email = 'YOUR_OWNER_EMAIL@example.com';
   ```
4. Log in on `login.html` — you will be redirected straight to `admin/index.html`.
5. Update your mobile money and bank payment details inside `admin/settings.html`.

---

## 7. Set Up Cloudflare Stream & Edge Function Secrets (Video Protection)
1. Upload a course video in your **Cloudflare Stream** dashboard.
2. In the video's settings, enable **Require Signed URLs**, and add your site domain under **Allowed Origins**.
3. Create a Stream **Signing Key** in Cloudflare Stream (`Key ID` + `JWK/PEM private key`).
4. Install the Supabase CLI and deploy the Edge Function:
   ```bash
   supabase login
   supabase link --project-ref YOUR_PROJECT_REF
   supabase secrets set CLOUDFLARE_STREAM_KEY_ID=your_key_id CLOUDFLARE_STREAM_PRIVATE_KEY="your_jwk_or_pem"
   supabase functions deploy get-lesson-playback
   ```
5. Copy the video's **Video UID** from Cloudflare Stream and paste it into `admin/lesson-edit.html`.

> If Cloudflare Stream is not configured yet, lessons automatically show **"Video coming soon"** without breaking the page.
