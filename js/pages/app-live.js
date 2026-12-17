/**
 * Student Live Classes controller.
 * Displays times in student's local timezone and enables Join 15 mins before start
 * for active subscribers via get_live_session_join_url RPC.
 */

import { requirePageAccess } from "../guard.js";
import { signOutAndRedirect } from "../auth.js";
import { renderAppChrome } from "../components.js";
import { fetchStudentLiveSessions, fetchLiveJoinUrl } from "../api/student-api.js";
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

const listBox = qs("#live-sessions-list");
const alertBox = qs("#live-alert");

async function init() {
  const ctx = await requirePageAccess({ requiredRole: "student" });
  if (!ctx) return;

  renderAppChrome("student", { profile: ctx.profile, onSignOut: signOutAndRedirect });

  const tz = ctx.profile.timezone && ctx.profile.timezone !== "UTC"
    ? ctx.profile.timezone
    : Intl.DateTimeFormat().resolvedOptions().timeZone;
  qs("#tz-note").textContent = `Times shown in your timezone (${tz}). Join opens 15 minutes before start for active subscribers.`;

  renderLoadingSkeleton(listBox, 3);
  try {
    const sessions = await fetchStudentLiveSessions();
    if (sessions.length === 0) {
      renderEmptyState(listBox, "No live classes scheduled", "New weekly Q&A sessions will appear here.");
      return;
    }

    clearEl(listBox);
    const now = Date.now();

    for (const s of sessions) {
      const startMs = new Date(s.starts_at).getTime();
      const endMs = startMs + (s.duration_minutes || 60) * 60 * 1000;
      const joinWindowOpen = now >= startMs - 15 * 60 * 1000 && now <= endMs + 30 * 60 * 1000;
      const canJoin = ctx.hasActiveSubscription && s.status !== "cancelled" && (joinWindowOpen || s.status === "live");

      const actionArea = el("div", { className: "flex gap-2" });

      if (!ctx.hasActiveSubscription) {
        actionArea.append(
          el("a", { className: "btn btn-secondary btn-sm", href: "../pricing.html", textContent: "Subscribe to join" })
        );
      } else if (canJoin) {
        const joinBtn = el("button", {
          type: "button",
          className: "btn btn-primary btn-sm",
          textContent: "Join live class",
          onClick: async () => {
            setButtonLoading(joinBtn, true, "Opening...");
            try {
              const url = await fetchLiveJoinUrl(s.id);
              window.open(url, "_blank", "noopener");
            } catch (err) {
              showAlert(alertBox, err.message || "Unable to open session link.", "danger");
            } finally {
              setButtonLoading(joinBtn, false);
            }
          },
        });
        actionArea.append(joinBtn);
      } else if (s.recording_lesson_id && s.status === "completed") {
        actionArea.append(
          el("a", {
            className: "btn btn-secondary btn-sm",
            href: `lesson.html?id=${encodeURIComponent(s.recording_lesson_id)}`,
            textContent: "Watch recording",
          })
        );
      } else {
        actionArea.append(
          el("span", {
            className: "badge badge-muted",
            textContent: s.status === "completed" ? "Ended" : "Opens 15 mins before start",
          })
        );
      }

      listBox.append(
        el("article", { className: "card flex flex-wrap items-center justify-between gap-4" }, [
          el("div", { className: "stack-sm" }, [
            el("div", { className: "flex items-center gap-2" }, [
              el("h2", { className: "card-title", textContent: s.title }),
              el("span", { className: "badge badge-blue", textContent: s.status }),
            ]),
            el("div", { className: "text-sm text-silver", textContent: `${formatDate(s.starts_at, tz)} (${s.duration_minutes} mins)` }),
            s.description ? el("p", { className: "text-sm mb-0", textContent: s.description }) : null,
          ]),
          actionArea,
        ])
      );
    }
  } catch (err) {
    renderErrorState(listBox, err.message || "Could not load live sessions.", () => window.location.reload());
  }
}

init();
