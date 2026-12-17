/**
 * Student profile & password update controller.
 */

import { requirePageAccess } from "../guard.js";
import { signOutAndRedirect, updateUserPassword } from "../auth.js";
import { renderAppChrome } from "../components.js";
import { updateOwnProfile } from "../api/student-api.js";
import { qs, showAlert, setButtonLoading } from "../ui.js";

const profileForm = qs("#profile-form");
const pwForm = qs("#password-form");
const alertBox = qs("#profile-alert");
const profBtn = qs("#prof-save-btn");
const pwBtn = qs("#pw-save-btn");

let ctx = null;

async function init() {
  ctx = await requirePageAccess({ requiredRole: "student" });
  if (!ctx) return;

  renderAppChrome("student", { profile: ctx.profile, onSignOut: signOutAndRedirect });

  profileForm.full_name.value = ctx.profile.full_name || "";
  qs("#prof-email").value = ctx.profile.email || "";
  profileForm.country.value = ctx.profile.country || "";
  profileForm.timezone.value =
    ctx.profile.timezone || Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
}

profileForm?.addEventListener("submit", async (e) => {
  e.preventDefault();
  setButtonLoading(profBtn, true, "Saving...");
  try {
    await updateOwnProfile(ctx.user.id, {
      full_name: profileForm.full_name.value.trim(),
      country: profileForm.country.value.trim(),
      timezone: profileForm.timezone.value.trim() || "UTC",
    });
    showAlert(alertBox, "Profile updated.", "success");
  } catch (err) {
    showAlert(alertBox, err.message || "Could not update profile.", "danger");
  } finally {
    setButtonLoading(profBtn, false);
  }
});

pwForm?.addEventListener("submit", async (e) => {
  e.preventDefault();
  const pw = pwForm.password.value;
  const confirm = pwForm.confirm.value;
  if (pw.length < 8) {
    showAlert(alertBox, "Password must be at least 8 characters.", "danger");
    return;
  }
  if (pw !== confirm) {
    showAlert(alertBox, "Passwords do not match.", "danger");
    return;
  }

  setButtonLoading(pwBtn, true, "Updating...");
  try {
    await updateUserPassword(pw);
    pwForm.reset();
    showAlert(alertBox, "Password updated successfully.", "success");
  } catch (err) {
    showAlert(alertBox, err.message || "Could not update password.", "danger");
  } finally {
    setButtonLoading(pwBtn, false);
  }
});

init();
