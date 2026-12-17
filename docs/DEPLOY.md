# NorthStar FX — Deployment Guide

Because NorthStar FX uses plain HTML, CSS, and ES modules with no build step, hosting is fast and free on Cloudflare Pages or Netlify.

---

## 1. Pre-Deployment Checklist
- [ ] All 4 SQL migrations (`001_schema.sql` through `004_seed.sql`) executed on your production Supabase project.
- [ ] Storage buckets (`lesson-resources`, `payment-proofs`, `avatars`) created.
- [ ] `js/config.js` updated with your **production** Supabase URL and `anon` key.
- [ ] `admin/settings.html` updated with your real payment details and contact email.
- [ ] Draft legal pages (`terms.html`, `privacy.html`, `refund.html`, `risk.html`) reviewed and customized.
- [ ] Edge Function `get-lesson-playback` deployed with Cloudflare Stream secrets (if using video).

---

## 2. Option A: Deploy to Cloudflare Pages
1. Push your `northstar-fx/` folder to a GitHub repository.
2. Log in to [Cloudflare Dashboard](https://dash.cloudflare.com) → **Workers & Pages** → **Create** → **Pages** → **Connect to Git**.
3. Select your repository and configure:
   - **Framework preset:** `None`
   - **Build command:** *(leave blank)*
   - **Build output directory:** `/` *(or `northstar-fx` if your repo contains it as a subfolder)*
4. Click **Save and Deploy**. Cloudflare automatically provisions HTTPS on `*.pages.dev`.
5. Under **Custom domains**, connect your domain (e.g. `academy.yourdomain.com`) and wait for SSL activation.

---

## 3. Option B: Deploy to Netlify
1. Log in to [Netlify](https://app.netlify.com) → **Add new site** → **Import an existing project**.
2. Connect your GitHub repository:
   - **Build command:** *(leave blank)*
   - **Publish directory:** `.` *(or `northstar-fx` if inside a subfolder)*
3. Click **Deploy site**.
4. Go to **Domain management** to add your custom domain and verify **HTTPS** is enabled.

---

## 4. Final Production Auth Settings in Supabase
1. In Supabase Dashboard → **Authentication** → **URL Configuration**:
   - Set **Site URL** to your live HTTPS domain (e.g. `https://academy.yourdomain.com`).
   - Add `https://academy.yourdomain.com/**` to **Redirect URLs**.
2. In **Cloudflare Stream** (per-video or account settings), ensure **Allowed Origins** includes your production domain so signed videos cannot be embedded on third-party sites.
