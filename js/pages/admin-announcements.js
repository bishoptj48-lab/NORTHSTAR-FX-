/**
 * Admin announcements controller.
 */

import { requirePageAccess } from "../guard.js";
import { signOutAndRedirect } from "../auth.js";
import { renderAppChrome } from "../components.js";
import { fetchAdminAnnouncements, createAnnouncement, deleteAnnouncement } from "../api/admin-api.js";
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

const form = qs("#ann-form");
const btn = qs("#ann-btn");
const alertBox = qs("#ann-alert");
const listBox = qs("#ann-list");
let adminId = null;

async function loadList() {
  renderLoadingSkeleton(listBox, 3);
  try {
    const rows = await fetchAdminAnnouncements();
    if (rows.length === 0) {
      renderEmptyState(listBox, "No announcements yet", "Publish your first announcement above.");
      return;
    }
    clearEl(listBox);
    const stack = el("div", { className: "stack" });
    for (const a of rows) {
      stack.append(
        el("div", { className: "card stack-sm" }, [
          el("div", { className: "flex items-center justify-between gap-2" }, [
            el("strong", { textContent: a.title }),
            el("button", {
              type: "button",
              className: "btn btn-danger btn-sm",
              textContent: "Delete",
              onClick: async () => {
                await deleteAnnouncement(a.id);
                loadList();
              },
            }),
          ]),
          el("p", { className: "mb-0", textContent: a.body }),
          el("div", { className: "text-xs text-muted", textContent: formatDate(a.published_at) }),
        ])
      );
    }
    listBox.append(stack);
  } catch (err) {
    renderErrorState(listBox, err.message || "Failed to load announcements.", loadList);
  }
}

form?.addEventListener("submit", async (e) => {
  e.preventDefault();
  setButtonLoading(btn, true, "Publishing...");
  try {
    await createAnnouncement({
      title: form.title.value.trim(),
      body: form.body.value.trim(),
      createdBy: adminId,
    });
    form.reset();
    showAlert(alertBox, "Announcement published.", "success");
    await loadList();
  } catch (err) {
    showAlert(alertBox, err.message || "Failed to publish.", "danger");
  } finally {
    setButtonLoading(btn, false);
  }
});

async function init() {
  const ctx = await requirePageAccess({ requiredRole: "admin" });
  if (!ctx) return;
  adminId = ctx.profile.id;
  renderAppChrome("admin", { profile: ctx.profile, onSignOut: signOutAndRedirect });
  await loadList();
}

init();
