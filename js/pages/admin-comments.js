/**
 * Admin comment moderation & reports controller.
 */

import { requirePageAccess } from "../guard.js";
import { signOutAndRedirect } from "../auth.js";
import { renderAppChrome } from "../components.js";
import {
  fetchCommentsAndReports,
  setCommentHidden,
  deleteCommentAdmin,
  updateReportStatus,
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

const reportsBox = qs("#reports-list");
const commentsBox = qs("#comments-list");
const alertBox = qs("#mod-alert");

async function loadModeration() {
  renderLoadingSkeleton(reportsBox, 2);
  renderLoadingSkeleton(commentsBox, 4);
  try {
    const { comments, reports } = await fetchCommentsAndReports();

    if (reports.length === 0) {
      renderEmptyState(reportsBox, "No reports", "Reported comments will appear here.");
    } else {
      clearEl(reportsBox);
      const wrap = el("div", { className: "stack-sm" });
      for (const r of reports) {
        wrap.append(
          el("div", { className: "card card-compact stack-sm" }, [
            el("div", { className: "flex justify-between items-center gap-2" }, [
              el("span", { className: "badge badge-amber", textContent: r.status }),
              el("span", { className: "text-xs text-muted", textContent: formatDate(r.created_at) }),
            ]),
            el("div", { className: "text-sm", textContent: `Reason: ${r.reason}` }),
            el("div", { className: "text-sm text-silver", textContent: `Comment: "${r.lesson_comments?.body || "(deleted)"}"` }),
            el("div", { className: "flex flex-wrap gap-2" }, [
              r.lesson_comments
                ? el("button", {
                    type: "button",
                    className: "btn btn-secondary btn-sm",
                    textContent: r.lesson_comments.is_hidden ? "Unhide comment" : "Hide comment",
                    onClick: async () => {
                      await setCommentHidden(r.lesson_comments.id, !r.lesson_comments.is_hidden);
                      await updateReportStatus(r.id, "reviewed");
                      showAlert(alertBox, "Updated comment visibility and marked report reviewed.", "success");
                      loadModeration();
                    },
                  })
                : null,
              el("button", {
                type: "button",
                className: "btn btn-ghost btn-sm",
                textContent: "Dismiss report",
                onClick: async () => {
                  await updateReportStatus(r.id, "dismissed");
                  loadModeration();
                },
              }),
            ]),
          ])
        );
      }
      reportsBox.append(wrap);
    }

    if (comments.length === 0) {
      renderEmptyState(commentsBox, "No comments yet", "Student lesson comments appear here.");
    } else {
      clearEl(commentsBox);
      const wrap = el("div", { className: "stack-sm" });
      for (const c of comments) {
        wrap.append(
          el("div", { className: "card card-compact stack-sm" }, [
            el("div", { className: "flex flex-wrap justify-between items-center gap-2" }, [
              el("span", {
                className: "text-xs text-muted",
                textContent: `${c.profiles?.full_name || c.profiles?.email || "Student"} · ${c.lessons?.title || "Lesson"} · ${formatDate(c.created_at)}`,
              }),
              c.is_hidden ? el("span", { className: "badge badge-red", textContent: "Hidden" }) : null,
            ]),
            el("p", { className: "mb-0 text-silver", textContent: c.body }),
            el("div", { className: "flex gap-2" }, [
              el("button", {
                type: "button",
                className: "btn btn-secondary btn-sm",
                textContent: c.is_hidden ? "Unhide" : "Hide",
                onClick: async () => {
                  await setCommentHidden(c.id, !c.is_hidden);
                  loadModeration();
                },
              }),
              el("button", {
                type: "button",
                className: "btn btn-danger btn-sm",
                textContent: "Delete",
                onClick: async () => {
                  if (!window.confirm("Permanently delete this comment?")) return;
                  await deleteCommentAdmin(c.id);
                  loadModeration();
                },
              }),
            ]),
          ])
        );
      }
      commentsBox.append(wrap);
    }
  } catch (err) {
    renderErrorState(commentsBox, err.message || "Could not load comments.", loadModeration);
  }
}

async function init() {
  const ctx = await requirePageAccess({ requiredRole: "admin" });
  if (!ctx) return;
  renderAppChrome("admin", { profile: ctx.profile, onSignOut: signOutAndRedirect });
  await loadModeration();
}

init();
