/**
 * Admin courses, modules, and lessons management controller.
 */

import { requirePageAccess } from "../guard.js";
import { signOutAndRedirect } from "../auth.js";
import { renderAppChrome } from "../components.js";
import {
  fetchAdminCoursesTree,
  saveCourse,
  softDeleteCourse,
  createModule,
  deleteModule,
  createLesson,
  deleteLesson,
} from "../api/admin-api.js";
import {
  qs,
  el,
  clearEl,
  showAlert,
  setButtonLoading,
  renderLoadingSkeleton,
  renderEmptyState,
  renderErrorState,
} from "../ui.js";

const form = qs("#course-form");
const saveBtn = qs("#course-save-btn");
const resetBtn = qs("#course-reset-btn");
const alertBox = qs("#courses-alert");
const treeBox = qs("#courses-tree");

let saving = false;

function fillCourseForm(course) {
  form.id.value = course?.id || "";
  form.title.value = course?.title || "";
  form.slug.value = course?.slug || "";
  form.level.value = course?.level || "beginner";
  form.sort_order.value = course?.sort_order ?? 0;
  form.description.value = course?.description || "";
  form.is_published.checked = Boolean(course?.is_published);
  form.scrollIntoView({ behavior: "smooth" });
}

async function loadTree() {
  renderLoadingSkeleton(treeBox, 4);
  try {
    const courses = await fetchAdminCoursesTree();
    if (courses.length === 0) {
      renderEmptyState(treeBox, "No courses yet", "Use the form above to create your first course.");
      return;
    }

    clearEl(treeBox);
    for (const c of courses) {
      const modulesWrap = el("div", { className: "stack-sm mt-4" });

      for (const m of c.modules || []) {
        const lessonRows = el("div", { className: "stack-sm mt-2" });
        for (const l of m.lessons || []) {
          lessonRows.append(
            el("div", {
              className: "flex flex-wrap items-center justify-between gap-2",
              style: "padding: 0.45rem 0.65rem; background: var(--ns-black); border: 1px solid var(--ns-line); border-radius: var(--ns-radius-sm);",
            }, [
              el("div", { className: "flex flex-wrap items-center gap-2" }, [
                el("span", { className: "text-silver text-sm", textContent: l.title }),
                l.is_free_preview ? el("span", { className: "badge badge-blue", textContent: "Free preview" }) : null,
                el("span", {
                  className: `badge ${l.is_published ? "badge-green" : "badge-muted"}`,
                  textContent: l.is_published ? "Published" : "Draft",
                }),
              ]),
              el("div", { className: "flex gap-2" }, [
                el("a", {
                  className: "btn btn-secondary btn-sm",
                  href: `lesson-edit.html?id=${encodeURIComponent(l.id)}`,
                  textContent: "Edit lesson",
                }),
                el("button", {
                  type: "button",
                  className: "btn btn-danger btn-sm",
                  textContent: "Delete",
                  onClick: async () => {
                    if (!window.confirm(`Delete lesson "${l.title}"?`)) return;
                    await deleteLesson(l.id);
                    loadTree();
                  },
                }),
              ]),
            ])
          );
        }

        const modCard = el("div", {
          className: "card card-compact card-elevated stack-sm",
        }, [
          el("div", { className: "flex flex-wrap items-center justify-between gap-2" }, [
            el("strong", { textContent: m.title }),
            el("div", { className: "flex gap-2" }, [
              el("button", {
                type: "button",
                className: "btn btn-primary btn-sm",
                textContent: "+ Add lesson",
                onClick: async () => {
                  const title = window.prompt("New lesson title:");
                  if (!title?.trim()) return;
                  const created = await createLesson({
                    moduleId: m.id,
                    title: title.trim(),
                    sortOrder: (m.lessons?.length || 0) + 1,
                  });
                  window.location.href = `lesson-edit.html?id=${encodeURIComponent(created.id)}`;
                },
              }),
              el("button", {
                type: "button",
                className: "btn btn-ghost btn-sm",
                textContent: "Remove module",
                onClick: async () => {
                  if (!window.confirm(`Delete module "${m.title}" and its lessons?`)) return;
                  await deleteModule(m.id);
                  loadTree();
                },
              }),
            ]),
          ]),
          lessonRows,
        ]);
        modulesWrap.append(modCard);
      }

      const courseCard = el("article", { className: "card stack-sm" }, [
        el("div", { className: "flex flex-wrap items-center justify-between gap-3" }, [
          el("div", {}, [
            el("div", { className: "flex items-center gap-2" }, [
              el("h3", { className: "mb-0", textContent: c.title }),
              el("span", {
                className: `badge ${c.is_published ? "badge-green" : "badge-muted"}`,
                textContent: c.is_published ? "Published" : "Unpublished",
              }),
              el("span", { className: "badge badge-blue", textContent: c.level }),
            ]),
            el("div", { className: "text-xs text-muted", textContent: `Slug: ${c.slug} · Order: ${c.sort_order}` }),
          ]),
          el("div", { className: "flex flex-wrap gap-2" }, [
            el("button", {
              type: "button",
              className: "btn btn-secondary btn-sm",
              textContent: "Edit course",
              onClick: () => fillCourseForm(c),
            }),
            el("button", {
              type: "button",
              className: "btn btn-primary btn-sm",
              textContent: "+ Add module",
              onClick: async () => {
                const title = window.prompt("New module title:");
                if (!title?.trim()) return;
                await createModule({
                  courseId: c.id,
                  title: title.trim(),
                  sortOrder: (c.modules?.length || 0) + 1,
                });
                loadTree();
              },
            }),
            el("button", {
              type: "button",
              className: "btn btn-danger btn-sm",
              textContent: "Soft delete",
              onClick: async () => {
                if (!window.confirm(`Soft-delete "${c.title}"?`)) return;
                await softDeleteCourse(c.id);
                loadTree();
              },
            }),
          ]),
        ]),
        modulesWrap,
      ]);

      treeBox.append(courseCard);
    }
  } catch (err) {
    renderErrorState(treeBox, err.message || "Could not load courses.", loadTree);
  }
}

form?.addEventListener("submit", async (e) => {
  e.preventDefault();
  if (saving) return;

  const title = form.title.value.trim();
  const slug = form.slug.value.trim().toLowerCase().replace(/[^a-z0-9-]+/g, "-");
  if (!title || !slug) {
    showAlert(alertBox, "Course title and URL slug are required.", "danger");
    return;
  }

  saving = true;
  setButtonLoading(saveBtn, true, "Saving...");
  try {
    await saveCourse({
      id: form.id.value || null,
      title,
      slug,
      level: form.level.value,
      sort_order: Number(form.sort_order.value || 0),
      description: form.description.value.trim(),
      is_published: form.is_published.checked,
    });
    fillCourseForm(null);
    showAlert(alertBox, "Course saved.", "success");
    await loadTree();
  } catch (err) {
    showAlert(alertBox, err.message || "Failed to save course.", "danger");
  } finally {
    saving = false;
    setButtonLoading(saveBtn, false);
  }
});

resetBtn?.addEventListener("click", () => fillCourseForm(null));

async function init() {
  const ctx = await requirePageAccess({ requiredRole: "admin" });
  if (!ctx) return;
  renderAppChrome("admin", { profile: ctx.profile, onSignOut: signOutAndRedirect });
  await loadTree();
}

init();
