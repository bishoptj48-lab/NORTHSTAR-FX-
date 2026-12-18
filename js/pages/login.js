/**
 * Login page controller.
 */

import { loginWithEmail } from "../auth.js";
import { supabase } from "../supabase-client.js";
import {
  qs,
  getQueryParam,
  setButtonLoading,
  showAlert,
  setFieldError,
  clearFormErrors,
} from "../ui.js";

const form = qs("#login-form");
const statusBox = qs("#auth-status");
const submitBtn = qs("#login-submit");

let submitting = false;

// Show contextual messages if redirected from guard or registration
const errParam = getQueryParam("error");
if (errParam === "suspended") {
  showAlert(statusBox, "Your account is suspended. Please contact support for help.", "danger");
}

// Redirect away if already logged in
(async () => {
  if (!supabase) return;
  const { data } = await supabase.auth.getSession();
  if (data?.session?.user) {
    const { data: profile } = await supabase
      .from("profiles")
      .select("role, status")
      .eq("id", data.session.user.id)
      .maybeSingle();

    if (profile?.status === "active") {
      const next = getQueryParam("next");
      if (next && !next.startsWith("//") && !next.includes(":") && /^[a-zA-Z0-9_./?=&%-]+$/.test(next)) {
        window.location.replace(next);
      } else {
        window.location.replace(
          profile.role === "admin" || profile.role === "super_admin"
            ? "admin/index.html"
            : "app/dashboard.html"
        );
      }
    }
  }
})();

form?.addEventListener("submit", async (e) => {
  e.preventDefault();
  if (submitting) return;

  clearFormErrors(form);
  showAlert(statusBox, "");

  const email = form.email.value.trim();
  const password = form.password.value;

  let valid = true;
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    setFieldError(form.email, "Enter a valid email address.");
    valid = false;
  }
  if (!password) {
    setFieldError(form.password, "Enter your password.");
    valid = false;
  }
  if (!valid) return;

  submitting = true;
  setButtonLoading(submitBtn, true, "Logging in...");

  try {
    const { profile } = await loginWithEmail({ email, password });
    const next = getQueryParam("next");
    if (next && !next.startsWith("//") && !next.includes(":") && /^[a-zA-Z0-9_./?=&%-]+$/.test(next)) {
      window.location.replace(next);
      return;
    }
    const isAdmin = profile?.role === "admin" || profile?.role === "super_admin";
    window.location.replace(isAdmin ? "admin/index.html" : "app/dashboard.html");
  } catch (err) {
    showAlert(statusBox, err.message || "Invalid email or password.", "danger");
  } finally {
    submitting = false;
    setButtonLoading(submitBtn, false);
  }
});
