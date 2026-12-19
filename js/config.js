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
 SUPABASE_URL: "https://zmamiflvlmbnjigjbnza.supabase.co",
 SUPABASE_ANON_KEY: "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InptYW1pZmx2bG1ibmppZ2pibnphIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTc1ODM1MTIsImV4cCI6MjExMzE1OTUxMn0.99GlRP_k6u5MMpgBU9fxWIz9neZTOcqy06RFCqRdBng",

  SITE_NAME: "NorthStar FX",
  SITE_TAGLINE: "Learn forex. Trade smarter.",

  // Storage bucket names created in Supabase Storage
  STORAGE_BUCKETS: {
    LESSON_RESOURCES: "lesson-resources",
    PAYMENT_PROOFS: "payment-proofs",
    AVATARS: "avatars",
  },
};
