/**
 * Admin support tickets & contact messages controller.
 */

import { requirePageAccess } from "../guard.js";
import { signOutAndRedirect } from "../auth.js";
import { renderAppChrome } from "../components.js";
import {
  fetchAdminSupportAndContact,
  replySupportTicket,
  updateContactStatus,
} from "../api/admin-api.js";
import {
  qs,
  el,
  clearEl,
  showAlert,
  formatDate,
  renderLoadingSkeleton,
  renderEmptyState,
  renderErrorState,
} from "../ui.js";

const ticketsBox = qs("#tickets-list");
const contactBox = qs("#contact-list");
const alertBox = qs("#support-alert");
let adminId = null;

async function loadSupport() {
  renderLoadingSkeleton(ticketsBox, 3);
  renderLoadingSkeleton(contactBox, 3);
  try {
    const { tickets, contacts } = await fetchAdminSupportAndContact();

    if (tickets.length === 0) {
      renderEmptyState(ticketsBox, "No support tickets", "Student support tickets appear here.");
    } else {
      clearEl(ticketsBox);
      const wrap = el("div", { className: "stack" });
      for (const t of tickets) {
        const repliesWrap = el("div", { className: "stack-sm" });
        for (const r of t.support_replies || []) {
          repliesWrap.append(
            el("div", { className: "card card-compact card-elevated" }, [
              el("div", { className: "text-xs text-muted", textContent: `${r.profiles?.full_name || "User"} (${r.profiles?.role || ""}) · ${formatDate(r.created_at)}` }),
              el("div", { className: "text-sm text-silver", textContent: r.body }),
            ])
          );
        }

        const replyInput = el("input", { className: "form-input", type: "text", placeholder: "Write a reply..." });
        const replyBtn = el("button", {
          type: "button",
          className: "btn btn-primary btn-sm",
          textContent: "Send reply",
          onClick: async () => {
            if (!replyInput.value.trim()) return;
            await replySupportTicket({
              ticketId: t.id,
              userId: adminId,
              body: replyInput.value.trim(),
              status: "resolved",
            });
            showAlert(alertBox, "Reply sent.", "success");
            loadSupport();
          },
        });

        wrap.append(
          el("div", { className: "card stack-sm" }, [
            el("div", { className: "flex justify-between items-center gap-2" }, [
              el("strong", { textContent: t.subject }),
              el("span", { className: "badge badge-blue", textContent: t.status }),
            ]),
            el("div", { className: "text-xs text-muted", textContent: `${t.profiles?.full_name || ""} (${t.profiles?.email || ""})` }),
            repliesWrap,
            el("div", { className: "flex gap-2" }, [replyInput, replyBtn]),
          ])
        );
      }
      ticketsBox.append(wrap);
    }

    if (contacts.length === 0) {
      renderEmptyState(contactBox, "No contact messages", "Messages submitted via contact.html appear here.");
    } else {
      clearEl(contactBox);
      const wrap = el("div", { className: "stack-sm" });
      for (const c of contacts) {
        wrap.append(
          el("div", { className: "card card-compact stack-sm" }, [
            el("div", { className: "flex justify-between items-center gap-2" }, [
              el("strong", { textContent: c.subject }),
              el("span", { className: "badge badge-muted", textContent: c.status }),
            ]),
            el("div", { className: "text-xs text-muted", textContent: `${c.name} <${c.email}> · ${formatDate(c.created_at)}` }),
            el("p", { className: "mb-0 text-silver", textContent: c.message }),
            el("div", { className: "flex gap-2" }, [
              el("button", {
                type: "button",
                className: "btn btn-secondary btn-sm",
                textContent: "Mark replied",
                onClick: async () => {
                  await updateContactStatus(c.id, "replied");
                  loadSupport();
                },
              }),
            ]),
          ])
        );
      }
      contactBox.append(wrap);
    }
  } catch (err) {
    renderErrorState(ticketsBox, err.message || "Could not load support data.", loadSupport);
  }
}

async function init() {
  const ctx = await requirePageAccess({ requiredRole: "admin" });
  if (!ctx) return;
  adminId = ctx.profile.id;
  renderAppChrome("admin", { profile: ctx.profile, onSignOut: signOutAndRedirect });
  await loadSupport();
}

init();
