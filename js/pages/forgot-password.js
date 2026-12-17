/**
 * Forgot password page controller.
 */

import { sendPasswordReset } from "../auth.js";
import {
  qs,
  setButtonLoading,
  showAlert,
  setFieldError,
  clearFormErrors,
} from "../ui.js";

const form = qs("#forgot-form");
const statusBox = qs("#auth-status");
const submitBtn = qs("#forgot-submit");

let submitting = false;

form?.addEventListener("submit", async (e) => {
  e.preventDefault();
  if (submitting) return;

  clearFormErrors(form);
  showAlert(statusBox, "");

  const email = form.email.value.trim();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    setFieldError(form.email, "Enter a valid email address.");
    return;
  }

  submitting = true;
  setButtonLoading(submitBtn, true, "Sending...");

  try {
    await sendPasswordReset(email);
    form.reset();
    showAlert(
      statusBox,
      "If an account exists for that email, a password reset link has been sent.",
      "success"
    );
  } catch (err) {
    showAlert(statusBox, err.message || "Could not send reset link.", "danger");
  } finally {
    submitting = false;
    setButtonLoading(submitBtn, false);
  }
});
