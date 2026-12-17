/**
 * Course detail & syllabus page controller.
 * Displays modules and lesson titles. Paid lesson videos/notes remain locked.
 */

import { fetchCourseSyllabusBySlug } from "../api/public-api.js";
import {
  qs,
  el,
  clearEl,
  getQueryParam,
  formatDuration,
  renderLoadingSkeleton,
  renderEmptyState,
  renderErrorState,
} from "../ui.js";

const container = qs("#course-detail");

async function loadCourse() {
  const slug = getQueryParam("slug");
  if (!slug) {
    renderEmptyState(
      container,
      "No course selected",
      "Choose a course from our catalog to inspect its syllabus.",
      el("a", { className: "btn btn-primary btn-sm", href: "courses.html", textContent: "Browse courses" })
    );
    return;
  }

  renderLoadingSkeleton(container, 4);

  try {
    const { data: course, isPreviewFallback } = await fetchCourseSyllabusBySlug(slug);
    if (!course) {
      renderEmptyState(
        container,
        "Course not found",
        "This course may be unpublished or moved.",
        el("a", { className: "btn btn-primary btn-sm", href: "courses.html", textContent: "Back to courses" })
      );
      return;
    }

    document.title = `${course.title} — NorthStar FX`;
    clearEl(container);

    const headerCard = el("section", { className: "card stack" }, [
      el("div", { className: "flex flex-wrap items-center gap-2" }, [
        el("span", { className: "badge badge-blue", textContent: course.level || "Course" }),
        el("span", { className: "badge badge-muted", textContent: "Educational content only. Not financial advice." }),
      ]),
      el("h1", { textContent: course.title }),
      el("p", { textContent: course.description || "" }),
      el("div", { className: "flex flex-wrap gap-3" }, [
        el("a", { className: "btn btn-primary", href: "pricing.html", textContent: "Subscribe for full access" }),
        el("a", { className: "btn btn-secondary", href: "register.html", textContent: "Create free account" }),
      ]),
    ]);

    if (isPreviewFallback) {
      container.append(
        el("div", {
          className: "alert alert-info",
          textContent: "Preview mode: Connect Supabase in js/config.js to load live courses and open free-preview lessons.",
        })
      );
    }

    container.append(headerCard);

    const syllabusWrap = el("section", { className: "stack" }, [
      el("h2", { textContent: "Course Syllabus" }),
    ]);

    if (!course.modules || course.modules.length === 0) {
      renderEmptyState(syllabusWrap, "Syllabus coming soon", "Modules for this course are being prepared.");
    } else {
      for (const mod of course.modules) {
        const lessonList = el("div", { className: "stack-sm" });
        if (!mod.lessons || mod.lessons.length === 0) {
          lessonList.append(el("p", { className: "text-sm mb-0", textContent: "Lessons coming soon." }));
        } else {
          for (const lesson of mod.lessons) {
            const isFree = Boolean(lesson.is_free_preview && lesson.is_published);
            const rightSide = isFree
              ? el("a", {
                  className: "btn btn-primary btn-sm",
                  href: `app/lesson.html?id=${encodeURIComponent(lesson.id)}`,
                  textContent: "Watch free preview",
                })
              : el("span", {
                  className: "badge badge-muted",
                  textContent: lesson.is_published ? "🔒 Subscribers only" : "Coming soon",
                });

            const metaText = lesson.duration_seconds
              ? ` · ${formatDuration(lesson.duration_seconds)}`
              : "";

            lessonList.append(
              el("div", {
                className: "flex flex-wrap items-center justify-between gap-3",
                style: "padding: 0.65rem 0; border-top: 1px solid var(--ns-line);",
              }, [
                el("div", {}, [
                  el("div", { className: "text-silver", textContent: lesson.title }),
                  metaText ? el("div", { className: "text-xs text-muted", textContent: `Lesson${metaText}` }) : null,
                ]),
                rightSide,
              ])
            );
          }
        }

        syllabusWrap.append(
          el("div", { className: "card stack-sm" }, [
            el("h3", { className: "mb-0", textContent: mod.title }),
            lessonList,
          ])
        );
      }
    }

    container.append(syllabusWrap);
  } catch (err) {
    renderErrorState(container, err.message || "Unable to load syllabus.", loadCourse);
  }
}

loadCourse();
