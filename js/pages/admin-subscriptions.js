/**
 * Admin subscriptions management controller.
 */

import { requirePageAccess } from "../guard.js";
import { signOutAndRedirect } from "../auth.js";
import { renderAppChrome } from "../components.js";
import { fetchAllSubscriptions, updateSubscription } from "../api/admin-api.js";
import {
  qs,
  el,
  clearEl,
  showAlert,
  formatShortDate,
  renderLoadingSkeleton,
  renderEmptyState,
  renderErrorState,
} from "../ui.js";

const listBox = qs("#subs-list");
const alertBox = qs("#subs-alert");

async function loadSubs() {
  renderLoadingSkeleton(listBox, 4);
  try {
    const subs = await fetchAllSubscriptions();
    if (subs.length === 0) {
      renderEmptyState(listBox, "No subscriptions yet", "Approved payments create active subscriptions here.");
      return;
    }

    const tbody = el("tbody");
    for (const s of subs) {
      const extendBtn = el("button", {
        type: "button",
        className: "btn btn-secondary btn-sm",
        textContent: "+30 days",
        onClick: async () => {
          const base = s.ends_at && new Date(s.ends_at) > new Date() ? new Date(s.ends_at) : new Date();
          base.setDate(base.getDate() + 30);
          await updateSubscription(s.id, { status: "active", ends_at: base.toISOString() });
          showAlert(alertBox, "Extended subscription by 30 days.", "success");
          loadSubs();
        },
      });

      const cancelBtn = el("button", {
        type: "button",
        className: "btn btn-danger btn-sm",
        textContent: "Cancel",
        onClick: async () => {
          if (!window.confirm("Cancel this subscription?")) return;
          await updateSubscription(s.id, { status: "cancelled" });
          showAlert(alertBox, "Subscription cancelled.", "warning");
          loadSubs();
        },
      });

      tbody.append(
        el("tr", {}, [
          el("td", {}, [
            el("div", { className: "text-silver", textContent: s.profiles?.full_name || "Student" }),
            el("div", { className: "text-xs text-muted", textContent: s.profiles?.email || "" }),
          ]),
          el("td", { textContent: s.subscription_plans?.name || "Plan" }),
          el("td", {}, [
            el("span", {
              className: `badge ${s.status === "active" ? "badge-green" : s.status === "pending" ? "badge-amber" : "badge-muted"}`,
              textContent: s.status,
            }),
          ]),
          el("td", { className: "text-xs text-muted", textContent: formatShortDate(s.starts_at) }),
          el("td", { className: "text-xs text-muted", textContent: formatShortDate(s.ends_at) }),
          el("td", { className: "flex gap-2" }, [extendBtn, s.status === "active" ? cancelBtn : null]),
        ])
      );
    }

    clearEl(listBox);
    listBox.append(
      el("div", { className: "table-wrap" }, [
        el("table", { className: "table" }, [
          el("thead", {}, [
            el("tr", {}, [
              el("th", { textContent: "Student" }),
              el("th", { textContent: "Plan" }),
              el("th", { textContent: "Status" }),
              el("th", { textContent: "Starts" }),
              el("th", { textContent: "Ends" }),
              el("th", { textContent: "Actions" }),
            ]),
          ]),
          tbody,
        ]),
      ])
    );
  } catch (err) {
    renderErrorState(listBox, err.message || "Could not load subscriptions.", loadSubs);
  }
}

async function init() {
  const ctx = await requirePageAccess({ requiredRole: "admin" });
  if (!ctx) return;
  renderAppChrome("admin", { profile: ctx.profile, onSignOut: signOutAndRedirect });
  await loadSubs();
}

init();
