/**
 * Student billing & payment history controller.
 */

import { requirePageAccess } from "../guard.js";
import { signOutAndRedirect } from "../auth.js";
import { renderAppChrome } from "../components.js";
import { fetchBillingOverview } from "../api/student-api.js";
import {
  qs,
  el,
  clearEl,
  formatMoney,
  formatDate,
  formatShortDate,
  renderLoadingSkeleton,
  renderEmptyState,
  renderErrorState,
} from "../ui.js";

const content = qs("#billing-content");

async function init() {
  const ctx = await requirePageAccess({ requiredRole: "student" });
  if (!ctx) return;

  renderAppChrome("student", { profile: ctx.profile, onSignOut: signOutAndRedirect });
  renderLoadingSkeleton(content, 4);

  try {
    const { subscriptions, payments } = await fetchBillingOverview(ctx.user.id);
    clearEl(content);

    const active = ctx.activeSubscription;
    const planCard = el("section", { className: "card flex flex-wrap items-center justify-between gap-4" }, [
      el("div", {}, [
        el("div", { className: "text-xs text-muted", textContent: "Current Membership" }),
        el("h2", { className: "mb-0", textContent: active?.subscription_plans?.name || "No active subscription" }),
        el("div", {
          className: "text-sm text-muted mt-2",
          textContent: active
            ? `Active from ${formatShortDate(active.starts_at)} until ${formatShortDate(active.ends_at)}`
            : "Subscribe to unlock all paid courses, quizzes, and live classes.",
        }),
      ]),
      el("a", {
        className: "btn btn-primary",
        href: "checkout.html",
        textContent: active ? "Renew / Extend" : "Choose a plan",
      }),
    ]);

    content.append(planCard);

    if (subscriptions.some((s) => s.status === "pending")) {
      content.append(
        el("div", {
          className: "alert alert-info",
          textContent: "You have a payment under review. Your subscription activates automatically once approved.",
        })
      );
    }

    const paySection = el("section", { className: "stack" }, [
      el("h2", { textContent: "Payment History" }),
    ]);

    if (payments.length === 0) {
      renderEmptyState(paySection, "No payments yet", "Submitted manual payments will appear here.");
    } else {
      const tbody = el("tbody");
      for (const p of payments) {
        tbody.append(
          el("tr", {}, [
            el("td", {}, [el("code", { textContent: p.payment_reference })]),
            el("td", { textContent: p.subscription_plans?.name || "Plan" }),
            el("td", { textContent: formatMoney(p.amount_cents, p.currency) }),
            el("td", {}, [
              el("span", {
                className: `badge ${
                  p.status === "successful" ? "badge-green" : p.status === "failed" ? "badge-red" : "badge-amber"
                }`,
                textContent: p.status === "pending" ? "Under review" : p.status,
              }),
              p.reject_reason ? el("div", { className: "text-xs text-red", textContent: p.reject_reason }) : null,
            ]),
            el("td", { className: "text-xs text-muted", textContent: formatDate(p.created_at) }),
          ])
        );
      }

      paySection.append(
        el("div", { className: "table-wrap" }, [
          el("table", { className: "table" }, [
            el("thead", {}, [
              el("tr", {}, [
                el("th", { textContent: "Reference" }),
                el("th", { textContent: "Plan" }),
                el("th", { textContent: "Amount" }),
                el("th", { textContent: "Status" }),
                el("th", { textContent: "Submitted" }),
              ]),
            ]),
            tbody,
          ]),
        ])
      );
    }

    content.append(paySection);
  } catch (err) {
    renderErrorState(content, err.message || "Could not load billing details.", () => window.location.reload());
  }
}

init();
