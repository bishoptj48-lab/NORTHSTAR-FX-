/**
 * Admin live sessions controller.
 */

import { requirePageAccess } from "../guard.js";
import { signOutAndRedirect } from "../auth.js";
import { renderAppChrome } from "../components.js";
import { fetchAdminLiveSessions, saveLiveSession } from "../api/admin-api.js";
import {
  qs,
  el,
  clearEl,
  showAlert,
  formatDate,
  setButtonLoading,
  renderLoadingSkeleton,
  renderEmptyState,
  renderErrorState,
} from "../ui.js";

const form = qs("#live-form");
const saveBtn = qs("#live-save-btn");
const alertBox = qs("#live-alert");
const listBox = qs("#live-list");

async function loadSessions() {
  renderLoadingSkeleton(listBox, 3);
  try {
    const rows = await fetchAdminLiveSessions();
    if (rows.length === 0) {
      renderEmptyState(listBox, "No live sessions scheduled", "Use the form above to schedule a class.");
      return;
    }

    clearEl(listBox);
    const stack = el("div", { className: "stack" });
    for (const s of rows) {
      stack.append(
        el("div", { className: "card flex flex-wrap items-center justify-between gap-3" }, [
          el("div", {}, [
            el("div", { className: "flex items-center gap-2" }, [
              el("strong", { textContent: s.title }),
              el("span", { className: "badge badge-blue", textContent: s.status }),
            ]),
            el("div", { className: "text-xs text-muted", textContent: `${formatDate(s.starts_at)} · ${s.duration_minutes} mins` }),
          ]),
          el("button", {
            type: "button",
            className: "btn btn-secondary btn-sm",
            textContent: "Edit",
            onClick: () => {
              form.id.value = s.id;
              form.title.value = s.title;
              form.starts_at.value = new Date(s.starts_at).toISOString().slice(0, 16);
              form.duration_minutes.value = s.duration_minutes;
              form.status.value = s.status;
              form.join_url.value = s.join_url;
              form.description.value = s.description || "";
            },
          }),
        ])
      );
    }
    listBox.append(stack);
  } catch (err) {
    renderErrorState(listBox, err.message || "Could not load sessions.", loadSessions);
  }
}

form?.addEventListener("submit", async (e) => {
  e.preventDefault();
  setButtonLoading(saveBtn, true, "Saving...");
  try {
    const startsIso = new Date(form.starts_at.value).toISOString();
    await saveLiveSession({
      id: form.id.value || undefined,
      title: form.title.value.trim(),
      starts_at: startsIso,
      duration_minutes: Number(form.duration_minutes.value || 60),
      status: form.status.value,
      join_url: form.join_url.value.trim(),
      description: form.description.value.trim(),
    });
    form.reset();
    form.id.value = "";
    showAlert(alertBox, "Live session saved.", "success");
    await loadSessions();
  } catch (err) {
    showAlert(alertBox, err.message || "Failed to save session.", "danger");
  } finally {
    setButtonLoading(saveBtn, false);
  }
});

async function init() {
  const ctx = await requirePageAccess({ requiredRole: "admin" });
  if (!ctx) return;
  renderAppChrome("admin", { profile: ctx.profile, onSignOut: signOutAndRedirect });
  await loadSessions();
}

init();
