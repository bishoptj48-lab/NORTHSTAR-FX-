/**
 * Admin users management controller.
 */

import { requirePageAccess } from "../guard.js";
import { signOutAndRedirect } from "../auth.js";
import { renderAppChrome } from "../components.js";
import {
  fetchAllUsers,
  setUserStatus,
  setUserRole,
  fetchUserBillingHistory,
} from "../api/admin-api.js";
import {
  qs,
  el,
  clearEl,
  showAlert,
  formatMoney,
  formatShortDate,
  renderLoadingSkeleton,
  renderEmptyState,
  renderErrorState,
} from "../ui.js";

const tableBox = qs("#users-table");
const alertBox = qs("#users-alert");
const historyPanel = qs("#user-history-panel");
const searchInput = qs("#user-search");
const roleFilter = qs("#user-role-filter");

let currentAdmin = null;
let users = [];

async function showUserHistory(user) {
  renderLoadingSkeleton(historyPanel, 2);
  try {
    const { subscriptions, payments } = await fetchUserBillingHistory(user.id);
    clearEl(historyPanel);

    const subList = el("ul", { className: "stack-sm" });
    if (subscriptions.length === 0) {
      subList.append(el("li", { textContent: "No subscriptions." }));
    } else {
      for (const s of subscriptions) {
        subList.append(
          el("li", {
            textContent: `${s.subscription_plans?.name || "Plan"} — ${s.status} (Ends: ${formatShortDate(s.ends_at)})`,
          })
        );
      }
    }

    const payList = el("ul", { className: "stack-sm" });
    if (payments.length === 0) {
      payList.append(el("li", { textContent: "No payments submitted." }));
    } else {
      for (const p of payments) {
        payList.append(
          el("li", {
            textContent: `${p.payment_reference} — ${formatMoney(p.amount_cents, p.currency)} (${p.status})`,
          })
        );
      }
    }

    historyPanel.append(
      el("section", { className: "card stack" }, [
        el("div", { className: "card-header" }, [
          el("h2", { className: "card-title", textContent: `Billing History: ${user.full_name || user.email}` }),
          el("button", {
            type: "button",
            className: "btn btn-ghost btn-sm",
            textContent: "Close",
            onClick: () => clearEl(historyPanel),
          }),
        ]),
        el("div", { className: "grid grid-2" }, [
          el("div", {}, [el("h3", { textContent: "Subscriptions" }), subList]),
          el("div", {}, [el("h3", { textContent: "Payments" }), payList]),
        ]),
      ])
    );
  } catch (err) {
    renderErrorState(historyPanel, err.message || "Could not load history.");
  }
}

function renderUsers() {
  const q = searchInput.value.trim().toLowerCase();
  const role = roleFilter.value;

  const filtered = users.filter((u) => {
    if (role !== "all" && u.role !== role) return false;
    if (!q) return true;
    return `${u.full_name} ${u.email}`.toLowerCase().includes(q);
  });

  if (filtered.length === 0) {
    renderEmptyState(tableBox, "No matching users", "Adjust your search or role filter.");
    return;
  }

  const tbody = el("tbody");
  const isSuper = currentAdmin?.role === "super_admin";

  for (const u of filtered) {
    const actions = el("td", { className: "flex flex-wrap gap-2" }, [
      el("button", {
        type: "button",
        className: "btn btn-secondary btn-sm",
        textContent: "History",
        onClick: () => showUserHistory(u),
      }),
    ]);

    if (u.id !== currentAdmin.id) {
      const nextStatus = u.status === "suspended" ? "active" : "suspended";
      actions.append(
        el("button", {
          type: "button",
          className: `btn btn-sm ${u.status === "suspended" ? "btn-success" : "btn-danger"}`,
          textContent: u.status === "suspended" ? "Unsuspend" : "Suspend",
          onClick: async () => {
            try {
              await setUserStatus(u.id, nextStatus);
              showAlert(alertBox, `Updated ${u.email} status to ${nextStatus}.`, "success");
              await loadUsers();
            } catch (err) {
              showAlert(alertBox, err.message || "Failed to update status.", "danger");
            }
          },
        })
      );

      if (isSuper) {
        const roleSelect = el("select", {
          className: "form-select",
          style: "width: auto; padding: 0.25rem 0.5rem;",
          "aria-label": `Change role for ${u.email}`,
          onChange: async (e) => {
            try {
              await setUserRole(u.id, e.target.value);
              showAlert(alertBox, `Updated ${u.email} role to ${e.target.value}.`, "success");
              await loadUsers();
            } catch (err) {
              showAlert(alertBox, err.message || "Failed to change role.", "danger");
            }
          },
        }, [
          el("option", { value: "student", textContent: "student", selected: u.role === "student" }),
          el("option", { value: "admin", textContent: "admin", selected: u.role === "admin" }),
          el("option", { value: "super_admin", textContent: "super_admin", selected: u.role === "super_admin" }),
        ]);
        actions.append(roleSelect);
      }
    }

    tbody.append(
      el("tr", {}, [
        el("td", {}, [
          el("div", { className: "text-silver", textContent: u.full_name || "Unnamed" }),
          el("div", { className: "text-xs text-muted", textContent: u.email }),
        ]),
        el("td", {}, [el("span", { className: "badge badge-blue", textContent: u.role })]),
        el("td", {}, [
          el("span", {
            className: `badge ${u.status === "active" ? "badge-green" : "badge-red"}`,
            textContent: u.status,
          }),
        ]),
        el("td", { className: "text-xs text-muted", textContent: formatShortDate(u.created_at) }),
        actions,
      ])
    );
  }

  clearEl(tableBox);
  tableBox.append(
    el("div", { className: "table-wrap" }, [
      el("table", { className: "table" }, [
        el("thead", {}, [
          el("tr", {}, [
            el("th", { textContent: "User" }),
            el("th", { textContent: "Role" }),
            el("th", { textContent: "Status" }),
            el("th", { textContent: "Joined" }),
            el("th", { textContent: "Actions" }),
          ]),
        ]),
        tbody,
      ]),
    ])
  );
}

async function loadUsers() {
  renderLoadingSkeleton(tableBox, 4);
  try {
    users = await fetchAllUsers();
    renderUsers();
  } catch (err) {
    renderErrorState(tableBox, err.message || "Could not load users.", loadUsers);
  }
}

searchInput?.addEventListener("input", renderUsers);
roleFilter?.addEventListener("change", renderUsers);

async function init() {
  const ctx = await requirePageAccess({ requiredRole: "admin" });
  if (!ctx) return;
  currentAdmin = ctx.profile;
  renderAppChrome("admin", { profile: ctx.profile, onSignOut: signOutAndRedirect });
  await loadUsers();
}

init();
