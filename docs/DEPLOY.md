# NorthStar FX — Hosting & Deployment Guide

Because NorthStar FX is plain HTML, CSS, and ES modules with no build step, you can host it **free** on GitHub Pages, Cloudflare Pages, or Netlify. Every internal path in this project is relative (with a `.nojekyll` file included), so it works even on subfolder URLs like `https://username.github.io/northstar-fx/`.

---

## Option A: Deploy Free on GitHub Pages (Recommended to Start)

### 1. Create a GitHub Repository
1. Sign in at [https://github.com](https://github.com) and click **New repository**.
2. Name it `northstar-fx` (keep it **Public** for free GitHub Pages on a free account, or Private if you are on GitHub Pro).
3. Do **not** add a README or `.gitignore` (this folder already has `.gitignore` and `.nojekyll`).
4. Copy the repository URL (e.g. `https://github.com/YOUR_USERNAME/northstar-fx.git`).

### 2. Push Your Code from VS Code Terminal
Before pushing, confirm you ran `docs/SETUP.md` so `js/config.js` contains your Supabase URL and `anon` public key (and verify **no** `service_role` key or Cloudflare secret is anywhere in the repo).

```bash
cd northstar-fx
git status
git remote add origin https://github.com/YOUR_USERNAME/northstar-fx.git
git branch -M main
git push -u origin main
```

*(If `origin` already exists, run `git remote set-url origin https://github.com/YOUR_USERNAME/northstar-fx.git`.)*

### 3. Turn On GitHub Pages
1. On GitHub, open your repository → **Settings** → **Pages** (in the left sidebar).
2. Under **Build and deployment → Source**, choose **Deploy from a branch**.
3. Under **Branch**, select `main` and folder `/ (root)` (or `/northstar-fx` if you pushed a parent folder). Click **Save**.
4. Wait 1–3 minutes, then refresh the **Pages** screen. GitHub will show your live URL:
   `https://YOUR_USERNAME.github.io/northstar-fx/`
5. Open that URL in your browser and test Home, About, Courses, Pricing, Login, Student Dashboard, and Admin.

### 4. Critical Step: Add Your Deployed URL to Supabase Auth
If you skip this step, confirmation emails and password reset links will fail or bounce to `localhost`!
1. Open your Supabase Dashboard → **Authentication** → **URL Configuration**.
2. Set **Site URL** to your live URL (e.g. `https://YOUR_USERNAME.github.io/northstar-fx/`).
3. Under **Redirect URLs**, add:
   - `https://YOUR_USERNAME.github.io/northstar-fx/**`
   - Keep `http://127.0.0.1:5500/**` if you still test locally with Live Server.
4. Click **Save**.

### 5. Adding a Custom Domain & HTTPS Later
1. Buy a domain (e.g. `northstarfx.com`) from a registrar like Cloudflare Registrar or Namecheap.
2. In your GitHub repo → **Settings → Pages → Custom domain**, type `academy.yourdomain.com` and click **Save**.
3. At your DNS provider, create a `CNAME` record pointing `academy` → `YOUR_USERNAME.github.io`.
4. Wait for DNS to propagate, then tick **Enforce HTTPS** in GitHub Pages settings.
5. Update **Site URL** and **Redirect URLs** in Supabase Authentication → URL Configuration to `https://academy.yourdomain.com/**`, and add the domain to Cloudflare Stream **Allowed Origins**.

### 6. Updating the Site After Making Changes
Whenever you edit files in VS Code:
```bash
git add .
git commit -m "Describe your update"
git push
```
GitHub Pages automatically rebuilds and updates your live site within 1–2 minutes.

---

## Hosting Comparison: GitHub Pages vs Cloudflare Pages vs Netlify

| Feature | GitHub Pages | Cloudflare Pages | Netlify |
|---|---|---|---|
| Cost for static sites | Free | Free (unlimited bandwidth on free tier) | Free (100 GB/month bandwidth) |
| Custom domain + HTTPS | Yes (free) | Yes (free, very fast DNS/SSL) | Yes (free) |
| Subfolder URL (`/repo/`) | Default unless custom domain is set | Root domain (`*.pages.dev`) by default | Root domain (`*.netlify.app`) by default |
| Setup effort | Zero extra accounts if code is already on GitHub | Connect GitHub repo in Cloudflare dashboard | Connect GitHub repo in Netlify dashboard |
| Best fit for NorthStar FX | Easiest first launch for a beginner | Best long-term match if also using Cloudflare Stream & DNS | Great alternative if you prefer Netlify forms/previews |

**Recommendation:** Start on **GitHub Pages** this week because it takes 2 minutes using the same GitHub repository you already push to. Once you buy a custom domain and enable Cloudflare Stream, migrating to **Cloudflare Pages** keeps your DNS, static hosting, and video streaming under one dashboard.

---

## Alternative Quick Steps: Cloudflare Pages or Netlify
- **Cloudflare Pages:** Dashboard → **Workers & Pages → Create → Pages → Connect to Git** → select repo, leave Build command blank, output directory `/`, deploy, then add your `*.pages.dev` URL to Supabase **Redirect URLs**.
- **Netlify:** Dashboard → **Add new site → Import an existing project** → select repo, leave Build command blank, publish directory `.`, deploy, then add your `*.netlify.app` URL to Supabase **Redirect URLs**.
