/**
 * Public configuration for NorthStar FX.
 *
 * SECURITY RULE:
 * Only put PUBLIC values here (Supabase Project URL and Anon/Public key).
 * NEVER put a Supabase service_role key, Cloudflare API token, or payment
 * secret in any file inside the frontend folder.
 */

export const CONFIG = {
  // Replace these two values with your own Supabase project credentials.
  // Find them in Supabase Dashboard -> Project Settings -> API.
  SUPABASE_URL: "YOUR_SUPABASE_URL",
  SUPABASE_ANON_KEY: "YOUR_SUPABASE_ANON_KEY",

  SITE_NAME: "NorthStar FX",
  SITE_TAGLINE: "Learn forex. Trade smarter.",

  // Storage bucket names created in Supabase Storage
  STORAGE_BUCKETS: {
    LESSON_RESOURCES: "lesson-resources",
    PAYMENT_PROOFS: "payment-proofs",
    AVATARS: "avatars",
  },
};
