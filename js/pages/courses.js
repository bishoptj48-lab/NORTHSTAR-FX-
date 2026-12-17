/**
 * Courses catalog page controller.
 */

import { fetchPublishedCourses } from "../api/public-api.js";
import {
  qs,
  qsa,
  el,
  clearEl,
  showAlert,
  renderLoadingSkeleton,
  renderEmptyState,
  renderErrorState,
} from "../ui.js";

const grid = qs("#courses-grid");
const notice = qs("#preview-notice");
const filterButtons = qsa("[data-level]");

let allCourses = [];
let activeLevel = "all";

function badgeClassForLevel(level) {
  switch (level) {
    case "beginner": return "badge-green";
    case "intermediate": return "badge-blue";
    case "advanced": return "badge-amber";
    default: return "badge-muted";
  }
}

function formatLevel(level) {
  if (level === "all") return "All levels";
  return level ? level.charAt(0).toUpperCase() + level.slice(1) : "General";
}

function renderCourses() {
  const filtered =
    activeLevel === "all"
      ? allCourses
      : allCourses.filter((c) => c.level === activeLevel || c.level === "all");

  if (filtered.length === 0) {
    renderEmptyState(
      grid,
      "No courses match this filter",
      "Try selecting another skill level or check back soon for new releases."
    );
    return;
  }

  clearEl(grid);
  for (const course of filtered) {
    const card = el("article", { className: "card course-card" }, [
      el("div", { className: "course-card-body" }, [
        el("div", { className: "flex items-center justify-between gap-2" }, [
          el("span", {
            className: `badge ${badgeClassForLevel(course.level)}`,
            textContent: formatLevel(course.level),
          }),
          course.slug === "forex-fundamentals"
            ? el("span", { className: "badge badge-blue", textContent: "Free Preview" })
            : null,
        ]),
        el("h2", { textContent: course.title }),
        el("p", { textContent: course.description || "Structured forex curriculum module." }),
        el("div", { className: "course-card-actions" }, [
          el("a", {
            className: "btn btn-primary btn-sm",
            href: `course.html?slug=${encodeURIComponent(course.slug)}`,
            textContent: "View syllabus",
          }),
        ]),
      ]),
    ]);
    grid.append(card);
  }
}

async function loadCourses() {
  renderLoadingSkeleton(grid, 4);
  try {
    const { data, isPreviewFallback } = await fetchPublishedCourses();
    allCourses = data;
    if (isPreviewFallback) {
      showAlert(
        notice,
        "Showing sample curriculum preview because Supabase keys are not set in js/config.js yet.",
        "info"
      );
    }
    renderCourses();
  } catch (err) {
    renderErrorState(grid, err.message || "Could not load courses.", loadCourses);
  }
}

filterButtons.forEach((btn) => {
  btn.addEventListener("click", () => {
    activeLevel = btn.dataset.level || "all";
    filterButtons.forEach((b) => {
      const selected = b === btn;
      b.className = selected ? "btn btn-primary btn-sm" : "btn btn-secondary btn-sm";
    });
    renderCourses();
  });
});

loadCourses();
