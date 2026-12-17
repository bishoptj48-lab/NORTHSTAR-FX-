/**
 * Route guard for app/ (students) and admin/ (admins).
 * NOTE: Client-side guards exist for user experience only.
 * Real security is enforced server-side by Supabase Row Level Security (RLS).
 */

import { supabase, isSupabaseConfigured } from "./supabase-client.js";
import { getBasePrefix } from "./components.js";

/**
 * Verify session, active account status, and required role before showing page.
 * Redirects unauthenticated visitors to login.html and non-admins away from admin/.
 * @param {object} [options]
 * @param {"student"|"admin"|"super_admin"} [options.requiredRole="student"]
 * @returns {Promise<{ user: object, profile: object, activeSubscription: object|null, hasActiveSubscription: boolean }|null>}
 */
export async function requirePageAccess({ requiredRole = "student" } = {}) {
  const prefix = getBasePrefix();
  const loginUrl = `${prefix}login.html?next=${encodeURIComponent(window.location.pathname + window.location.search)}`;

  if (!isSupabaseConfigured() || !supabase) {
    window.location.replace(loginUrl);
    return null;
  }

  try {
    const { data: sessionData, error: sessionError } = await supabase.auth.getSession();
    const session = sessionData?.session;
    if (sessionError || !session?.user) {
      window.location.replace(loginUrl);
      return null;
    }

    const user = session.user;
    const { data: profile, error: profError } = await supabase
      .from("profiles")
      .select("id, full_name, email, role, status, country, timezone, avatar_url, accepted_terms_at, created_at")
      .eq("id", user.id)
      .maybeSingle();

    if (profError || !profile) {
      await supabase.auth.signOut();
      window.location.replace(loginUrl);
      return null;
    }

    if (profile.status === "suspended") {
      await supabase.auth.signOut();
      window.location.replace(`${prefix}login.html?error=suspended`);
      return null;
    }

    const isAdmin = profile.role === "admin" || profile.role === "super_admin";
    if (requiredRole === "admin" && !isAdmin) {
      window.location.replace(`${prefix}app/dashboard.html`);
      return null;
    }
    if (requiredRole === "super_admin" && profile.role !== "super_admin") {
      window.location.replace(`${prefix}admin/index.html`);
      return null;
    }

    // Check active unexpired subscription for the student context
    const nowIso = new Date().toISOString();
    const { data: subRows } = await supabase
      .from("subscriptions")
      .select("id, plan_id, status, starts_at, ends_at, subscription_plans(name, interval, price_cents, currency)")
      .eq("user_id", user.id)
      .eq("status", "active")
      .order("ends_at", { ascending: false })
      .limit(5);

    const activeSubscription =
      (subRows || []).find((s) => !s.ends_at || s.ends_at > nowIso) || null;

    // Reveal protected shell once verified
    document.body.classList.remove("guard-pending");

    return {
      user,
      profile,
      activeSubscription,
      hasActiveSubscription: Boolean(activeSubscription) || isAdmin,
    };
  } catch {
    window.location.replace(loginUrl);
    return null;
  }
}
