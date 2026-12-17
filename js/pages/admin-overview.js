/**
 * Admin overview dashboard controller.
 */

import { requirePageAccess } from "../guard.js";
import { signOutAndRedirect } from "../auth.js";
import { renderAppChrome } from "../components.js";
import { fetchAdminOverview } from "../api/admin-api.js";
import {
  qs,
  el,
  clearEl,
  formatMoney,
  formatShortDate,
  renderLoadingSkeleton,
  renderEmptyState,
  renderErrorState,
} from "../ui.js";

const statsBox = qs("#overview-stats");
const signupsBox = qs("#newest-signups");
const commentsBox = qs("#recent-comments");

async function loadOverview() {
  renderLoadingSkeleton(statsBox, 4);
  renderLoadingSkeleton(signupsBox, 3);
  renderLoadingSkeleton(commentsBox, 3);

  try {
    const { stats, signups, comments } = await fetchAdminOverview();

    clearEl(statsBox);
    const items = [
      { label: "Total Students", value: String(stats.total_students ?? 0) },
      { label: "Active Subscribers", value: String(stats.active_subscribers ?? 0) },
      { label: "Revenue This Month", value: formatMoney(stats.revenue_month_cents || 0, "USD") },
      { label: "Pending Payments", value: String(stats.pending_payments ?? 0) },
    ];
    for (const item of items) {
      statsBox.append(
        el("div", { className: "stat-card" }, [
          el("div", { className: "stat-label", textContent: item.label }),
          el("div", { className: "stat-value", textContent: item.value }),
        ])
      );
    }

    clearEl(signupsBox);
    if (signups.length === 0) {
      renderEmptyState(signupsBox, "No users yet", "Registered students will appear here.");
    } else {
      for (const u of signups) {
        signupsBox.append(
          el("div", {
            className: "flex items-center justify-between gap-2",
            style: "padding: 0.5rem 0; border-bottom: 1px solid var(--ns-line);",
          }, [
            el("div", {}, [
              el("div", { className: "text-silver text-sm", textContent: u.full_name || "Unnamed" }),
              el("div", { className: "text-xs text-muted", textContent: u.email }),
            ]),
            el("span", { className: "text-xs text-muted", textContent: formatShortDate(u.created_at) }),
          ])
        );
      }
    }

    clearEl(commentsBox);
    if (comments.length === 0) {
      renderEmptyState(commentsBox, "No comments yet", "Lesson discussions will appear here.");
    } else {
      for (const c of comments) {
        commentsBox.append(
          el("div", {
            className: "stack-sm",
            style: "padding: 0.5rem 0; border-bottom: 1px solid var(--ns-line);",
          }, [
            el("div", { className: "flex justify-between text-xs text-muted" }, [
              el("span", { textContent: c.profiles?.full_name || c.profiles?.email || "Student" }),
              el("span", { textContent: c.lessons?.title || "Lesson" }),
            ]),
            el("div", { className: "text-sm text-silver", textContent: c.body.slice(0, 140) }),
          ])
        );
      }
    }
  } catch (err) {
    renderErrorState(statsBox, err.message || "Failed to load admin overview.", loadOverview);
  }
}

async function init() {
  const ctx = await requirePageAccess({ requiredRole: "admin" });
  if (!ctx) return;
  renderAppChrome("admin", { profile: ctx.profile, onSignOut: signOutAndRedirect });
  await loadOverview();
}

init();
