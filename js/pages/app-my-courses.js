/**
 * Student My Courses page controller.
 */

import { requirePageAccess } from "../guard.js";
import { signOutAndRedirect } from "../auth.js";
import { renderAppChrome } from "../components.js";
import { fetchStudentCoursesWithProgress } from "../api/student-api.js";
import {
  qs,
  el,
  clearEl,
  renderLoadingSkeleton,
  renderEmptyState,
  renderErrorState,
} from "../ui.js";

const grid = qs("#my-courses-grid");
let courses = [];

function renderList(search = "") {
  const q = search.trim().toLowerCase();
  const filtered = q
    ? courses.filter((c) => `${c.title} ${c.description}`.toLowerCase().includes(q))
    : courses;

  if (filtered.length === 0) {
    renderEmptyState(grid, "No courses found", "Try adjusting your search query.");
    return;
  }

  clearEl(grid);
  for (const c of filtered) {
    const startHref = c.nextLesson
      ? `lesson.html?id=${encodeURIComponent(c.nextLesson.id)}`
      : `../course.html?slug=${encodeURIComponent(c.slug)}`;

    grid.append(
      el("article", { className: "card course-card" }, [
        el("div", { className: "course-card-body" }, [
          el("div", { className: "flex items-center justify-between gap-2" }, [
            el("span", { className: "badge badge-blue", textContent: c.level }),
            el("span", { className: "text-xs text-muted", textContent: `${c.completedCount}/${c.totalCount} lessons` }),
          ]),
          el("h2", { className: "mb-0", textContent: c.title }),
          el("p", { className: "text-sm", textContent: c.description }),
          el("div", { className: "progress" }, [
            el("div", { className: "progress-bar", style: `width: ${c.percent}%` }),
          ]),
          el("div", { className: "course-card-actions flex justify-between items-center" }, [
            el("span", { className: "text-xs text-muted", textContent: `${c.percent}% complete` }),
            el("a", {
              className: "btn btn-primary btn-sm",
              href: startHref,
              textContent: c.completedCount > 0 ? "Continue" : "Start",
            }),
          ]),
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
    onSearch: renderList,
  });

  renderLoadingSkeleton(grid, 4);
  try {
    courses = await fetchStudentCoursesWithProgress(ctx.user.id);
    renderList("");
  } catch (err) {
    renderErrorState(grid, err.message || "Could not load courses.", () => window.location.reload());
  }
}

init();
