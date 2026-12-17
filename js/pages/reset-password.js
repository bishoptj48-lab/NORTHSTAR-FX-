/**
 * Reset password page controller.
 */

import { updateUserPassword } from "../auth.js";
import {
  qs,
  setButtonLoading,
  showAlert,
  setFieldError,
  clearFormErrors,
} from "../ui.js";

const form = qs("#reset-form");
const statusBox = qs("#auth-status");
const submitBtn = qs("#reset-submit");

let submitting = false;

form?.addEventListener("submit", async (e) => {
  e.preventDefault();
  if (submitting) return;

  clearFormErrors(form);
  showAlert(statusBox, "");

  const password = form.password.value;
  const confirm = form.confirmPassword.value;

  let valid = true;
  if (password.length < 8) {
    setFieldError(form.password, "Password must be at least 8 characters.");
    valid = false;
  }
  if (confirm !== password) {
    setFieldError(form.confirmPassword, "Passwords do not match.");
    valid = false;
  }
  if (!valid) return;

  submitting = true;
  setButtonLoading(submitBtn, true, "Updating...");

  try {
    await updateUserPassword(password);
    form.reset();
    showAlert(statusBox, "Password updated! Redirecting to login...", "success");
    setTimeout(() => {
      window.location.replace("login.html");
    }, 1500);
  } catch (err) {
    showAlert(statusBox, err.message || "Could not update password. Open the reset link from your email again.", "danger");
  } finally {
    submitting = false;
    setButtonLoading(submitBtn, false);
  }
});
