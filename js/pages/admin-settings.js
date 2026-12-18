/**
 * Admin site settings controller.
 */

import { requirePageAccess } from "../guard.js";
import { signOutAndRedirect } from "../auth.js";
import { renderAppChrome } from "../components.js";
import { fetchSiteSettings, saveSiteSetting } from "../api/admin-api.js";
import { qs, showAlert, setButtonLoading } from "../ui.js";

const form = qs("#settings-form");
const saveBtn = qs("#settings-save-btn");
const alertBox = qs("#settings-alert");

async function loadSettings() {
  try {
    const s = await fetchSiteSettings();
    form.site_name.value = s.site_name || "NorthStar FX";
    form.contact_email.value = s.contact_email || "";
    form.maintenance_mode.checked = Boolean(s.maintenance_mode);

    const pay = s.payment_instructions || {};
    form.pay_headline.value = pay.headline || "";
    form.pay_instructions.value = pay.instructions || "";
    form.mobile_money.value = pay.mobile_money || "";
    form.bank_details.value = pay.bank_details || "";
    form.approval_window.value = pay.approval_window || "Payments are verified manually within 24 hours.";
  } catch (err) {
    showAlert(alertBox, err.message || "Could not load settings.", "danger");
  }
}

form?.addEventListener("submit", async (e) => {
  e.preventDefault();
  setButtonLoading(saveBtn, true, "Saving...");
  try {
    await Promise.all([
      saveSiteSetting("site_name", form.site_name.value.trim()),
      saveSiteSetting("contact_email", form.contact_email.value.trim()),
      saveSiteSetting("maintenance_mode", form.maintenance_mode.checked),
      saveSiteSetting("payment_instructions", {
        headline: form.pay_headline.value.trim(),
        instructions: form.pay_instructions.value.trim(),
        mobile_money: form.mobile_money.value.trim(),
        bank_details: form.bank_details.value.trim(),
        approval_window: form.approval_window.value.trim() || "Payments are verified manually within 24 hours.",
      }),
    ]);
    showAlert(alertBox, "Settings saved.", "success");
  } catch (err) {
    showAlert(alertBox, err.message || "Failed to save settings.", "danger");
  } finally {
    setButtonLoading(saveBtn, false);
  }
});

async function init() {
  const ctx = await requirePageAccess({ requiredRole: "admin" });
  if (!ctx) return;
  renderAppChrome("admin", { profile: ctx.profile, onSignOut: signOutAndRedirect });
  await loadSettings();
}

init();
