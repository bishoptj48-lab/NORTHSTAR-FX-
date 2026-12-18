# NorthStar FX — Video Setup Guide (Cloudflare Stream)

NorthStar FX uses **Cloudflare Stream** with short-lived signed playback tokens so paid course videos cannot simply be copied and shared publicly.

> **Important:** If you have **not** set up Cloudflare Stream yet, the lesson page (`app/lesson.html`) automatically degrades gracefully and displays **"Video coming soon"** without errors. You can launch the site with written notes, PDFs, audio, and quizzes first, then turn on Stream videos anytime.

---

## Billing Note (Payment Method Requirement)
- Creating a free Cloudflare account does **not** require a card.
- **Enabling Cloudflare Stream** (uploading and streaming videos) **requires adding a payment method** on your Cloudflare account (Stream is pay-as-you-go: billed per minutes stored and minutes delivered).
- Setting Supabase Edge Function secrets and deploying `get-lesson-playback` does **not** require a Cloudflare payment method by itself, though you need a Stream account to get real videos and signing keys.

---

## Step-by-Step Setup

### 1. Create a Cloudflare Account & Enable Stream
1. Sign up or log in at [https://dash.cloudflare.com](https://dash.cloudflare.com).
2. In the left sidebar, click **Stream**.
3. Follow the prompts to enable Cloudflare Stream (add your billing/payment method when prompted).
4. Copy your **Cloudflare Account ID** from the right sidebar of the Cloudflare Dashboard overview or Stream page.

### 2. Upload a Video & Turn On Signed URLs
1. In **Stream → Videos**, click **Upload** and upload a lesson video (MP4 works best).
2. Wait for processing to finish, then click the video to open its settings.
3. Turn ON **Require Signed URLs** (this ensures nobody can watch the video without a temporary token from your backend).
4. Under **Allowed Origins**, enter your site domains (without `https://`):
   - For local testing: `127.0.0.1:5500` and `localhost:5500`
   - For GitHub Pages: `YOUR_USERNAME.github.io`
   - For your custom domain later: `academy.yourdomain.com`
5. Copy the **Video ID (UID)** (a long string like `5d5bc37ffcf54a9b8e1f...`).

### 3. Create a Stream Signing Key
1. In Cloudflare Dashboard → **Stream** → **API** / **Signing Keys** (or via Cloudflare API `POST /accounts/{account_id}/stream/keys`).
2. Create a signing key and save **both** values immediately (the private key is only shown once):
   - **Key ID (`id`)** → goes into `CLOUDFLARE_STREAM_KEY_ID`
   - **Private Key (`jwk` base64 string or `pem`)** → goes into `CLOUDFLARE_STREAM_PRIVATE_KEY`

### 4. Store Secrets & Deploy `get-lesson-playback` in Supabase
Run these commands inside your `northstar-fx/` folder (requires Supabase CLI linked as shown in `docs/SETUP.md`):

```bash
supabase secrets set \
  CLOUDFLARE_STREAM_KEY_ID="paste-key-id-here" \
  CLOUDFLARE_STREAM_PRIVATE_KEY="paste-base64-jwk-or-pem-here" \
  CLOUDFLARE_ACCOUNT_ID="paste-cloudflare-account-id-here"

supabase functions deploy get-lesson-playback
```

*(Note: `CLOUDFLARE_ACCOUNT_ID` tells the player to use your customer-specific `customer-<id>.cloudflarestream.com` embed domain, which is recommended by Cloudflare.)*

### 5. Paste the Video UID into Admin Lesson Editor
1. Log in as Admin and open `admin/courses.html`.
2. Click **Edit lesson** on the lesson you want to update.
3. Paste the **Cloudflare Stream Video UID** into the **Cloudflare Stream Video UID** box, check **Published**, and click **Save lesson details**.
4. Open that lesson as an active subscriber (or on a free-preview lesson) in `app/lesson.html` to confirm the video loads with your moving email watermark.
