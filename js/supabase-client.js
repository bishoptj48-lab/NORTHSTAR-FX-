/**
 * Shared Supabase client loader.
 * Loads the official Supabase JS v2 ESM build directly from jsDelivr CDN
 * so no build tools or bundlers are required.
 */

import { createClient } from "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm";
import { CONFIG } from "./config.js";

/**
 * Check whether the owner has replaced the placeholder Supabase credentials.
 * @returns {boolean}
 */
export function isSupabaseConfigured() {
  return (
    Boolean(CONFIG.SUPABASE_URL) &&
    Boolean(CONFIG.SUPABASE_ANON_KEY) &&
    CONFIG.SUPABASE_URL !== "YOUR_SUPABASE_URL" &&
    CONFIG.SUPABASE_ANON_KEY !== "YOUR_SUPABASE_ANON_KEY" &&
    CONFIG.SUPABASE_URL.startsWith("https://")
  );
}

/**
 * Shared Supabase client instance.
 * Returns null if config.js still contains placeholder values so pages can
 * show a helpful setup message instead of crashing.
 */
export const supabase = isSupabaseConfigured()
  ? createClient(CONFIG.SUPABASE_URL, CONFIG.SUPABASE_ANON_KEY, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
      },
    })
  : null;
