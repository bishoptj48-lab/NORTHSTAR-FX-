/**
 * Student dashboard controller.
 */

import { requirePageAccess } from "../guard.js";
import { signOutAndRedirect } from "../auth.js";
import { renderAppChrome } from "../components.js";
import {
  fetchStudentCoursesWithProgress,
  fetchDashboardExtras,
} from "../api/student-api.js";
import {
  qs,
  el,
  clearEl,
  formatDate,
  formatShortDate,
  renderLoadingSkeleton,
  renderEmptyState,
  renderErrorState,
} from "../ui.js";

const welcomeBox = qs("#welcome-header");
const liveBannerSlot = qs("#live-banner-slot");
const subSlot = qs("#sub-status-slot");
const continueGrid = qs("#continue-grid");
const annSlot = qs("#announcements-slot");
const liveSlot = qs("#live-slot");

let allCourses = [];

function renderCoursesSubset(filterText = "") {
  const q = filterText.trim().toLowerCase();
  const list = q
    ? allCourses.filter((c) => `${c.title} ${c.description}`.toLowerCase().includes(q))
    : allCourses;

  if (list.length === 0) {
    renderEmptyState(continueGrid, "No matching courses", "Try clearing your search or browse the catalog.");
    return;
  }

  clearEl(continueGrid);
  for (const c of list) {
    const lessonLink = c.nextLesson
      ? `lesson.html?id=${encodeURIComponent(c.nextLesson.id)}`
      : `../course.html?slug=${encodeURIComponent(c.slug)}`;

    continueGrid.append(
      el("article", { className: "card stack-sm" }, [
        el("div", { className: "flex items-center justify-between gap-2" }, [
          el("span", { className: "badge badge-blue", textContent: c.level }),
          el("span", { className: "text-xs text-muted", textContent: `${c.completedCount}/${c.totalCount} lessons` }),
        ]),
        el("h3", { className: "mb-0", textContent: c.title }),
        el("div", { className: "progress" }, [
          el("div", { className: "progress-bar", style: `width: ${c.percent}%` }),
        ]),
        el("div", { className: "flex justify-between items-center mt-2" }, [
          el("span", { className: "text-xs text-muted", textContent: `${c.percent}% complete` }),
          el("a", {
            className: "btn btn-primary btn-sm",
            href: lessonLink,
            textContent: c.completedCount > 0 ? "Continue" : "Start",
          }),
        ]),
      ])
    );
  }
}

async function init() {
  const ctx = await requirePageAccess({ requiredRole: "student" });
  if (!ctx) return;

  renderAppChrome("student", {
    profile: ctx.profile,
    onSignOut: signOutAndRedirect,
    onSearch: (q) => renderCoursesSubset(q),
  });

  const name = ctx.profile.full_name || "Learner";
  clearEl(welcomeBox);
  welcomeBox.append(
    el("h1", { className: "mb-0", textContent: `Welcome back, ${name}` }),
    el("p", { className: "mb-0", textContent: "Educational content only. Not financial advice." })
  );

  renderLoadingSkeleton(continueGrid, 2);
  renderLoadingSkeleton(annSlot, 2);
  renderLoadingSkeleton(liveSlot, 2);

  try {
    const [courses, extras] = await Promise.all([
      fetchStudentCoursesWithProgress(ctx.user.id),
      fetchDashboardExtras(ctx.user.id),
    ]);

    allCourses = courses;

    // Overall progress + subscription status cards
    const totalLessons = courses.reduce((sum, c) => sum + c.totalCount, 0);
    const totalDone = courses.reduce((sum, c) => sum + c.completedCount, 0);
    const overallPct = totalLessons > 0 ? Math.round((totalDone / totalLessons) * 100) : 0;

    clearEl(subSlot);
    const subCard = el("div", { className: "card grid grid-3" }, [
      el("div", { className: "stat-card" }, [
        el("div", { className: "stat-label", textContent: "Membership Status" }),
        el("div", { className: "mt-2" }, [
          el("span", {
            className: `badge ${ctx.hasActiveSubscription ? "badge-green" : "badge-amber"}`,
            textContent: ctx.hasActiveSubscription ? "Active Subscriber" : "Free Preview Access",
          }),
        ]),
        el("div", {
          className: "text-xs text-muted mt-2",
          textContent: ctx.activeSubscription?.ends_at
            ? `Renews / expires: ${formatShortDate(ctx.activeSubscription.ends_at)}`
            : ctx.hasActiveSubscription
            ? "Admin / Unlimited access"
            : "Subscribe to unlock all lessons and quizzes.",
        }),
      ]),
      el("div", { className: "stat-card" }, [
        el("div", { className: "stat-label", textContent: "Overall Progress" }),
        el("div", { className: "stat-value", textContent: `${overallPct}%` }),
        el("div", { className: "text-xs text-muted", textContent: `${totalDone} of ${totalLessons} published lessons` }),
      ]),
      el("div", { className: "stat-card flex flex-wrap items-center justify-between gap-2" }, [
        el("div", {}, [
          el("div", { className: "stat-label", textContent: "Plan & Billing" }),
          el("div", {
            className: "text-sm text-silver",
            textContent: ctx.activeSubscription?.subscription_plans?.name || "No active plan",
          }),
        ]),
        el("a", {
          className: "btn btn-secondary btn-sm",
          href: ctx.hasActiveSubscription ? "billing.html" : "../pricing.html",
          textContent: ctx.hasActiveSubscription ? "Manage billing" : "Subscribe",
        }),
      ]),
    ]);
    subSlot.append(subCard);

    if (extras.latestPayment?.status === "pending") {
      subSlot.append(
        el("div", {
          className: "alert alert-info mt-4",
          textContent: `Payment ${extras.latestPayment.payment_reference} is currently under review. Access unlocks automatically once approved.`,
        })
      );
    }

    // Live session banner if one is upcoming
    clearEl(liveBannerSlot);
    const nextLive = extras.upcomingSessions[0];
    if (nextLive) {
      liveBannerSlot.append(
        el("div", { className: "live-banner" }, [
          el("div", {}, [
            el("span", { className: "badge badge-blue", textContent: nextLive.status === "live" ? "LIVE NOW" : "Upcoming Live Class" }),
            el("h3", { className: "mb-0 mt-2", textContent: nextLive.title }),
            el("div", { className: "text-xs text-muted", textContent: formatDate(nextLive.starts_at, ctx.profile.timezone || undefined) }),
          ]),
          el("a", { className: "btn btn-primary btn-sm", href: "live.html", textContent: "View live schedule" }),
        ])
      );
    }

    renderCoursesSubset("");

    clearEl(annSlot);
    if (extras.announcements.length === 0) {
      renderEmptyState(annSlot, "No announcements", "Academy updates will appear here.");
    } else {
      for (const a of extras.announcements) {
        annSlot.append(
          el("div", { className: "stack-sm", style: "padding-bottom: 0.75rem; border-bottom: 1px solid var(--ns-line);" }, [
            el("strong", { className: "text-silver", textContent: a.title }),
            el("p", { className: "text-sm mb-0", textContent: a.body }),
            el("span", { className: "text-xs text-muted", textContent: formatShortDate(a.published_at) }),
          ])
        );
      }
    }

    clearEl(liveSlot);
    if (extras.upcomingSessions.length === 0) {
      renderEmptyState(liveSlot, "No upcoming classes", "Check back soon for new live Q&A sessions.");
    } else {
      for (const s of extras.upcomingSessions) {
        liveSlot.append(
          el("div", { className: "flex justify-between items-center gap-2", style: "padding: 0.5rem 0; border-bottom: 1px solid var(--ns-line);" }, [
            el("div", {}, [
              el("div", { className: "text-silver text-sm", textContent: s.title }),
              el("div", { className: "text-xs text-muted", textContent: formatDate(s.starts_at, ctx.profile.timezone || undefined) }),
            ]),
            el("a", { className: "btn btn-ghost btn-sm", href: "live.html", textContent: "Open" }),
          ])
        );
      }
    }
  } catch (err) {
    renderErrorState(continueGrid, err.message || "Failed to load dashboard.", () => window.location.reload());
  }
}

init();
