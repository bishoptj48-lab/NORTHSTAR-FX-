/**
 * Authentication helper functions wrapping Supabase Auth.
 */

import { supabase, isSupabaseConfigured } from "./supabase-client.js";
import { getBasePrefix } from "./components.js";

/**
 * Ensure Supabase is configured before attempting auth calls.
 */
function requireClient() {
  if (!isSupabaseConfigured() || !supabase) {
    throw new Error("Supabase is not configured yet. Add your project URL and anon key in js/config.js.");
  }
  return supabase;
}

/**
 * Register a new student account and store accepted_terms_at timestamp.
 * @param {{ fullName: string, email: string, password: string }} params
 */
export async function registerStudent({ fullName, email, password }) {
  const client = requireClient();
  const acceptedAt = new Date().toISOString();
  const redirectTo = new URL(`${getBasePrefix()}login.html`, window.location.href).href;

  const { data, error } = await client.auth.signUp({
    email,
    password,
    options: {
      emailRedirectTo: redirectTo,
      data: {
        full_name: fullName,
        accepted_terms_at: acceptedAt,
      },
    },
  });

  if (error) throw error;
  return data;
}

/**
 * Log in with email and password, verifying the account is not suspended.
 * @param {{ email: string, password: string }} params
 */
export async function loginWithEmail({ email, password }) {
  const client = requireClient();
  const { data, error } = await client.auth.signInWithPassword({ email, password });
  if (error) throw error;

  const user = data.user;
  if (!user) throw new Error("Login failed. Please try again.");

  const { data: profile, error: profError } = await client
    .from("profiles")
    .select("id, role, status, full_name")
    .eq("id", user.id)
    .maybeSingle();

  if (profError) throw profError;

  if (profile?.status === "suspended") {
    await client.auth.signOut();
    throw new Error("Your account has been suspended. Please contact support for assistance.");
  }

  return { user, profile };
}

/**
 * Request a password reset email.
 * @param {string} email
 */
export async function sendPasswordReset(email) {
  const client = requireClient();
  const redirectTo = new URL(`${getBasePrefix()}reset-password.html`, window.location.href).href;
  const { error } = await client.auth.resetPasswordForEmail(email, { redirectTo });
  if (error) throw error;
}

/**
 * Complete password reset after user lands from reset email link.
 * @param {string} newPassword
 */
export async function updateUserPassword(newPassword) {
  const client = requireClient();
  const { error } = await client.auth.updateUser({ password: newPassword });
  if (error) throw error;
}

/**
 * Sign out and redirect to login.
 */
export async function signOutAndRedirect() {
  const prefix = getBasePrefix();
  if (supabase) {
    try {
      await supabase.auth.signOut();
    } catch {
      // Ignore signout errors and still redirect
    }
  }
  window.location.replace(`${prefix}login.html`);
}
