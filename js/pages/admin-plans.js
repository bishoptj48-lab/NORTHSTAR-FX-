/**
 * Admin plans management controller.
 */

import { requirePageAccess } from "../guard.js";
import { signOutAndRedirect } from "../auth.js";
import { renderAppChrome } from "../components.js";
import { fetchAllPlans, savePlan } from "../api/admin-api.js";
import {
  qs,
  el,
  clearEl,
  showAlert,
  formatMoney,
  setButtonLoading,
  renderLoadingSkeleton,
  renderErrorState,
} from "../ui.js";

const form = qs("#plan-form");
const saveBtn = qs("#plan-save-btn");
const resetBtn = qs("#plan-reset-btn");
const alertBox = qs("#plans-alert");
const listBox = qs("#plans-list");

function fillForm(plan) {
  form.id.value = plan?.id || "";
  form.name.value = plan?.name || "";
  form.price_cents.value = plan?.price_cents ?? "";
  form.currency.value = plan?.currency || "USD";
  form.interval.value = plan?.interval || "month";
  form.description.value = plan?.description || "";
  form.features.value = Array.isArray(plan?.features) ? plan.features.join("\n") : "";
  form.is_recommended.checked = Boolean(plan?.is_recommended);
  form.is_active.checked = plan ? Boolean(plan.is_active) : true;
}

async function loadPlans() {
  renderLoadingSkeleton(listBox, 3);
  try {
    const plans = await fetchAllPlans();
    clearEl(listBox);
    const grid = el("div", { className: "grid grid-2" });
    for (const p of plans) {
      grid.append(
        el("div", { className: "card stack-sm" }, [
          el("div", { className: "flex items-center justify-between" }, [
            el("h3", { className: "mb-0", textContent: p.name }),
            el("span", {
              className: `badge ${p.is_active ? "badge-green" : "badge-muted"}`,
              textContent: p.is_active ? "Active" : "Hidden",
            }),
          ]),
          el("div", { className: "text-silver", textContent: `${formatMoney(p.price_cents, p.currency)} / ${p.interval}` }),
          el("p", { className: "text-sm mb-0", textContent: p.description }),
          el("button", {
            type: "button",
            className: "btn btn-secondary btn-sm",
            textContent: "Edit plan",
            onClick: () => fillForm(p),
          }),
        ])
      );
    }
    listBox.append(grid);
  } catch (err) {
    renderErrorState(listBox, err.message || "Could not load plans.", loadPlans);
  }
}

form?.addEventListener("submit", async (e) => {
  e.preventDefault();
  setButtonLoading(saveBtn, true, "Saving...");
  try {
    const features = form.features.value
      .split(/\r?\n/)
      .map((s) => s.trim())
      .filter(Boolean);

    await savePlan({
      id: form.id.value || null,
      name: form.name.value.trim(),
      price_cents: Number(form.price_cents.value),
      currency: form.currency.value.trim().toUpperCase(),
      interval: form.interval.value,
      description: form.description.value.trim(),
      features,
      is_recommended: form.is_recommended.checked,
      is_active: form.is_active.checked,
    });

    fillForm(null);
    showAlert(alertBox, "Subscription plan saved.", "success");
    await loadPlans();
  } catch (err) {
    showAlert(alertBox, err.message || "Could not save plan.", "danger");
  } finally {
    setButtonLoading(saveBtn, false);
  }
});

resetBtn?.addEventListener("click", () => fillForm(null));

async function init() {
  const ctx = await requirePageAccess({ requiredRole: "admin" });
  if (!ctx) return;
  renderAppChrome("admin", { profile: ctx.profile, onSignOut: signOutAndRedirect });
  await loadPlans();
}

init();
