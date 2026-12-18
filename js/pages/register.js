/**
 * Registration page controller.
 */

import { registerStudent } from "../auth.js";
import {
  qs,
  getQueryParam,
  setButtonLoading,
  showAlert,
  setFieldError,
  clearFormErrors,
} from "../ui.js";

const form = qs("#register-form");
const statusBox = qs("#auth-status");
const submitBtn = qs("#register-submit");

let submitting = false;

form?.addEventListener("submit", async (e) => {
  e.preventDefault();
  if (submitting) return;

  clearFormErrors(form);
  showAlert(statusBox, "");

  const fullName = form.fullName.value.trim();
  const email = form.email.value.trim();
  const password = form.password.value;
  const accepted = form.acceptTerms.checked;

  let valid = true;
  if (fullName.length < 2) {
    setFieldError(form.fullName, "Please enter your full name.");
    valid = false;
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    setFieldError(form.email, "Please enter a valid email address.");
    valid = false;
  }
  if (password.length < 8) {
    setFieldError(form.password, "Password must be at least 8 characters.");
    valid = false;
  }
  if (!accepted) {
    setFieldError(
      form.acceptTerms,
      "You must accept the Terms, Privacy Policy, and Risk Disclosure to register."
    );
    valid = false;
  }

  if (!valid) return;

  submitting = true;
  setButtonLoading(submitBtn, true, "Creating account...");

  try {
    const data = await registerStudent({ fullName, email, password });
    if (data.session) {
      let next = getQueryParam("next");
      if (!next || next.startsWith("//") || next.includes(":") || !/^[a-zA-Z0-9_./?=&%-]+$/.test(next)) {
        next = null;
      }
      window.location.replace(next || "app/dashboard.html");
      return;
    }
    form.reset();
    showAlert(
      statusBox,
      "Account created! Please check your email inbox to confirm your email address, then log in.",
      "success"
    );
  } catch (err) {
    showAlert(statusBox, err.message || "Registration failed. Please try again.", "danger");
  } finally {
    submitting = false;
    setButtonLoading(submitBtn, false);
  }
});
