/**
 * Student support tickets controller.
 */

import { requirePageAccess } from "../guard.js";
import { signOutAndRedirect } from "../auth.js";
import { renderAppChrome } from "../components.js";
import {
  fetchOwnSupportTickets,
  createSupportTicket,
  replyOwnSupportTicket,
} from "../api/student-api.js";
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

const form = qs("#ticket-form");
const btn = qs("#t-btn");
const alertBox = qs("#support-alert");
const listBox = qs("#tickets-list");

let ctx = null;

async function loadTickets() {
  renderLoadingSkeleton(listBox, 3);
  try {
    const tickets = await fetchOwnSupportTickets(ctx.user.id);
    if (tickets.length === 0) {
      renderEmptyState(listBox, "No support tickets", "Open a ticket above if you need assistance.");
      return;
    }

    clearEl(listBox);
    for (const t of tickets) {
      const replies = el("div", { className: "stack-sm" });
      for (const r of t.support_replies || []) {
        replies.append(
          el("div", { className: "card card-compact card-elevated" }, [
            el("div", { className: "text-xs text-muted", textContent: `${r.user_id === ctx.user.id ? "You" : "Support Team"} · ${formatDate(r.created_at)}` }),
            el("div", { className: "text-sm text-silver", textContent: r.body }),
          ])
        );
      }

      const replyInput = el("input", { className: "form-input", type: "text", placeholder: "Add a follow-up..." });
      const replyBtn = el("button", {
        type: "button",
        className: "btn btn-secondary btn-sm",
        textContent: "Reply",
        onClick: async () => {
          if (!replyInput.value.trim()) return;
          await replyOwnSupportTicket({
            ticketId: t.id,
            userId: ctx.user.id,
            body: replyInput.value.trim(),
          });
          loadTickets();
        },
      });

      listBox.append(
        el("article", { className: "card stack-sm" }, [
          el("div", { className: "flex justify-between items-center" }, [
            el("strong", { textContent: t.subject }),
            el("span", { className: "badge badge-blue", textContent: t.status }),
          ]),
          replies,
          el("div", { className: "flex gap-2" }, [replyInput, replyBtn]),
        ])
      );
    }
  } catch (err) {
    renderErrorState(listBox, err.message || "Could not load tickets.", loadTickets);
  }
}

form?.addEventListener("submit", async (e) => {
  e.preventDefault();
  const subject = form.subject.value.trim();
  const body = form.body.value.trim();
  if (!subject || !body) {
    showAlert(alertBox, "Please enter both a subject and message.", "danger");
    return;
  }
  setButtonLoading(btn, true, "Submitting...");
  try {
    await createSupportTicket({ userId: ctx.user.id, subject, body });
    form.reset();
    showAlert(alertBox, "Support ticket submitted.", "success");
    await loadTickets();
  } catch (err) {
    showAlert(alertBox, err.message || "Could not create ticket.", "danger");
  } finally {
    setButtonLoading(btn, false);
  }
});

async function init() {
  ctx = await requirePageAccess({ requiredRole: "student" });
  if (!ctx) return;
  renderAppChrome("student", { profile: ctx.profile, onSignOut: signOutAndRedirect });
  await loadTickets();
}

init();
