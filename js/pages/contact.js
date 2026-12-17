/**
 * Contact page form handler.
 * Validates inputs, prevents double-submission, and inserts into contact_messages.
 */

import { submitContactMessage } from "../api/public-api.js";
import {
  qs,
  setButtonLoading,
  showAlert,
  setFieldError,
  clearFormErrors,
} from "../ui.js";

const form = qs("#contact-form");
const statusBox = qs("#contact-status");
const submitBtn = qs("#contact-submit");

let submitting = false;

form?.addEventListener("submit", async (e) => {
  e.preventDefault();
  if (submitting) return;

  clearFormErrors(form);
  showAlert(statusBox, "");

  const name = form.name.value.trim();
  const email = form.email.value.trim();
  const subject = form.subject.value.trim();
  const message = form.message.value.trim();

  let valid = true;
  if (name.length < 2) {
    setFieldError(form.name, "Please enter your name.");
    valid = false;
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    setFieldError(form.email, "Please enter a valid email address.");
    valid = false;
  }
  if (subject.length < 3) {
    setFieldError(form.subject, "Please enter a short subject.");
    valid = false;
  }
  if (message.length < 10) {
    setFieldError(form.message, "Please write at least 10 characters.");
    valid = false;
  }

  if (!valid) return;

  submitting = true;
  setButtonLoading(submitBtn, true, "Sending...");

  try {
    await submitContactMessage({ name, email, subject, message });
    form.reset();
    showAlert(statusBox, "Message sent! Our team will review it and reply to your email.", "success");
  } catch (err) {
    showAlert(statusBox, err.message || "Could not send your message. Please try again.", "danger");
  } finally {
    submitting = false;
    setButtonLoading(submitBtn, false);
  }
});
