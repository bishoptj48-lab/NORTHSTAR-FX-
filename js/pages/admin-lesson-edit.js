/**
 * Admin lesson editor controller:
 * Edit lesson metadata, Cloudflare Stream UID, Markdown notes, audio & PDF uploads, and quiz builder.
 */

import { requirePageAccess } from "../guard.js";
import { signOutAndRedirect } from "../auth.js";
import { renderAppChrome } from "../components.js";
import {
  fetchLessonForEditor,
  updateLesson,
  uploadLessonFile,
  addLessonResource,
  deleteLessonResource,
  upsertQuiz,
  addQuizQuestion,
  deleteQuizQuestion,
} from "../api/admin-api.js";
import {
  qs,
  el,
  clearEl,
  getQueryParam,
  showAlert,
  setButtonLoading,
  renderLoadingSkeleton,
  renderEmptyState,
  renderErrorState,
} from "../ui.js";

const contentBox = qs("#editor-content");
const alertBox = qs("#editor-alert");
const previewLink = qs("#preview-link");

let lessonId = getQueryParam("id");

async function loadLesson() {
  if (!lessonId) {
    renderEmptyState(
      contentBox,
      "Select a lesson to edit",
      "Open Courses & Modules and click 'Edit lesson' on any lesson.",
      el("a", { className: "btn btn-primary btn-sm", href: "courses.html", textContent: "Go to Courses" })
    );
    return;
  }

  renderLoadingSkeleton(contentBox, 5);
  try {
    const { lesson, resources, quiz, questions } = await fetchLessonForEditor(lessonId);
    if (!lesson) {
      renderEmptyState(contentBox, "Lesson not found", "Return to Courses & Modules to select a valid lesson.");
      return;
    }

    previewLink.href = `../app/lesson.html?id=${encodeURIComponent(lesson.id)}`;
    previewLink.classList.remove("hidden");

    clearEl(contentBox);

    // 1. Lesson Details Form
    const detailsForm = el("form", { className: "card stack", novalidate: true });
    const titleInput = el("input", { className: "form-input", type: "text", name: "title", value: lesson.title || "", required: true });
    const descInput = el("textarea", { className: "form-textarea", name: "description", textContent: lesson.description || "" });
    const videoInput = el("input", { className: "form-input", type: "text", name: "stream_video_id", value: lesson.stream_video_id || "", placeholder: "Cloudflare Stream Video UID (e.g. 5d5bc37ffcf5...)" });
    const durationInput = el("input", { className: "form-input", type: "number", name: "duration_seconds", value: String(lesson.duration_seconds || 0), min: "0" });
    const orderInput = el("input", { className: "form-input", type: "number", name: "sort_order", value: String(lesson.sort_order || 0) });
    const notesInput = el("textarea", { className: "form-textarea", style: "min-height: 220px;", name: "notes_markdown", textContent: lesson.notes_markdown || "" });
    const freeCheckbox = el("input", { type: "checkbox", name: "is_free_preview", checked: Boolean(lesson.is_free_preview) });
    const pubCheckbox = el("input", { type: "checkbox", name: "is_published", checked: Boolean(lesson.is_published) });
    const saveBtn = el("button", { type: "submit", className: "btn btn-primary", textContent: "Save lesson details" });

    detailsForm.append(
      el("h2", { className: "card-title", textContent: "Lesson Content & Video" }),
      el("div", { className: "form-group" }, [el("label", { className: "form-label", textContent: "Title" }), titleInput]),
      el("div", { className: "form-group" }, [el("label", { className: "form-label", textContent: "Short description" }), descInput]),
      el("div", { className: "grid grid-3" }, [
        el("div", { className: "form-group" }, [
          el("label", { className: "form-label", textContent: "Cloudflare Stream Video UID" }),
          videoInput,
          el("div", { className: "form-hint", textContent: "Upload video in Cloudflare Stream (require signed URLs) and paste its UID." }),
        ]),
        el("div", { className: "form-group" }, [el("label", { className: "form-label", textContent: "Duration (seconds)" }), durationInput]),
        el("div", { className: "form-group" }, [el("label", { className: "form-label", textContent: "Sort order" }), orderInput]),
      ]),
      el("div", { className: "form-group" }, [
        el("label", { className: "form-label", textContent: "Lesson Notes (Markdown)" }),
        notesInput,
      ]),
      el("div", { className: "flex flex-wrap gap-4" }, [
        el("label", { className: "form-checkbox-wrap" }, [freeCheckbox, el("span", { textContent: "Free preview lesson" })]),
        el("label", { className: "form-checkbox-wrap" }, [pubCheckbox, el("span", { textContent: "Published" })]),
      ]),
      el("div", {}, [saveBtn])
    );

    detailsForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      setButtonLoading(saveBtn, true, "Saving...");
      try {
        await updateLesson(lessonId, {
          title: titleInput.value.trim(),
          description: descInput.value.trim(),
          stream_video_id: videoInput.value.trim() || null,
          duration_seconds: Number(durationInput.value || 0),
          sort_order: Number(orderInput.value || 0),
          notes_markdown: notesInput.value,
          is_free_preview: freeCheckbox.checked,
          is_published: pubCheckbox.checked,
        });
        showAlert(alertBox, "Lesson saved successfully.", "success");
      } catch (err) {
        showAlert(alertBox, err.message || "Failed to save lesson.", "danger");
      } finally {
        setButtonLoading(saveBtn, false);
      }
    });

    // 2. Audio & PDF Uploads Section
    const filesSection = el("section", { className: "card stack" }, [
      el("h2", { className: "card-title", textContent: "Audio & Downloadable PDFs (Private Storage)" }),
      el("p", {
        className: "text-sm mb-0",
        textContent: `Current audio path: ${lesson.audio_path || "None uploaded"}`,
      }),
    ]);

    const audioInput = el("input", { type: "file", accept: "audio/*", className: "form-input" });
    const audioBtn = el("button", {
      type: "button",
      className: "btn btn-secondary btn-sm",
      textContent: "Upload audio",
      onClick: async () => {
        const file = audioInput.files?.[0];
        if (!file) return;
        setButtonLoading(audioBtn, true, "Uploading...");
        try {
          const path = await uploadLessonFile(lessonId, file, "audio");
          await updateLesson(lessonId, { audio_path: path });
          showAlert(alertBox, "Audio uploaded to private storage.", "success");
          loadLesson();
        } catch (err) {
          showAlert(alertBox, err.message || "Audio upload failed.", "danger");
          setButtonLoading(audioBtn, false);
        }
      },
    });

    const pdfTitleInput = el("input", { type: "text", className: "form-input", placeholder: "Resource title (e.g. Pip Sizing Worksheet)" });
    const pdfInput = el("input", { type: "file", accept: "application/pdf", className: "form-input" });
    const pdfBtn = el("button", {
      type: "button",
      className: "btn btn-secondary btn-sm",
      textContent: "Upload PDF",
      onClick: async () => {
        const file = pdfInput.files?.[0];
        if (!file) return;
        setButtonLoading(pdfBtn, true, "Uploading...");
        try {
          const path = await uploadLessonFile(lessonId, file, "pdfs");
          await addLessonResource({
            lessonId,
            type: "pdf",
            title: pdfTitleInput.value.trim() || file.name,
            storagePath: path,
          });
          showAlert(alertBox, "PDF resource attached.", "success");
          loadLesson();
        } catch (err) {
          showAlert(alertBox, err.message || "PDF upload failed.", "danger");
          setButtonLoading(pdfBtn, false);
        }
      },
    });

    const resList = el("div", { className: "stack-sm" });
    for (const r of resources) {
      resList.append(
        el("div", {
          className: "flex items-center justify-between gap-2",
          style: "padding: 0.45rem 0; border-top: 1px solid var(--ns-line);",
        }, [
          el("span", { className: "text-sm text-silver", textContent: `${r.title} (${r.type})` }),
          el("button", {
            type: "button",
            className: "btn btn-danger btn-sm",
            textContent: "Remove",
            onClick: async () => {
              await deleteLessonResource(r.id);
              loadLesson();
            },
          }),
        ])
      );
    }

    filesSection.append(
      el("div", { className: "grid grid-2" }, [
        el("div", { className: "stack-sm" }, [
          el("label", { className: "form-label", textContent: "Upload Lesson Audio" }),
          audioInput,
          audioBtn,
        ]),
        el("div", { className: "stack-sm" }, [
          el("label", { className: "form-label", textContent: "Attach Lesson PDF" }),
          pdfTitleInput,
          pdfInput,
          pdfBtn,
        ]),
      ]),
      resList
    );

    // 3. Quiz Builder Section
    const quizSection = el("section", { className: "card stack" }, [
      el("h2", { className: "card-title", textContent: "Quiz Builder" }),
    ]);

    const quizTitleInput = el("input", { className: "form-input", type: "text", value: quiz?.title || `${lesson.title} Quiz` });
    const passMarkInput = el("input", { className: "form-input", type: "number", min: "1", max: "100", value: String(quiz?.pass_mark ?? 70) });
    const saveQuizBtn = el("button", {
      type: "button",
      className: "btn btn-primary btn-sm",
      textContent: quiz ? "Update quiz settings" : "Create quiz for this lesson",
      onClick: async () => {
        setButtonLoading(saveQuizBtn, true, "Saving...");
        try {
          await upsertQuiz({
            lessonId,
            title: quizTitleInput.value.trim() || "Lesson Quiz",
            passMark: Number(passMarkInput.value || 70),
          });
          showAlert(alertBox, "Quiz settings saved.", "success");
          loadLesson();
        } catch (err) {
          showAlert(alertBox, err.message || "Failed to save quiz.", "danger");
          setButtonLoading(saveQuizBtn, false);
        }
      },
    });

    quizSection.append(
      el("div", { className: "grid grid-2" }, [
        el("div", { className: "form-group" }, [el("label", { className: "form-label", textContent: "Quiz title" }), quizTitleInput]),
        el("div", { className: "form-group" }, [el("label", { className: "form-label", textContent: "Pass mark (%)" }), passMarkInput]),
      ]),
      el("div", {}, [saveQuizBtn])
    );

    if (quiz) {
      const qList = el("div", { className: "stack-sm mt-4" });
      questions.forEach((q, idx) => {
        qList.append(
          el("div", { className: "card card-compact card-elevated flex justify-between items-center gap-3" }, [
            el("div", {}, [
              el("strong", { textContent: `Q${idx + 1}: ${q.question}` }),
              el("div", { className: "text-xs text-muted", textContent: `Correct option index: ${q.correct_index}` }),
            ]),
            el("button", {
              type: "button",
              className: "btn btn-danger btn-sm",
              textContent: "Delete",
              onClick: async () => {
                await deleteQuizQuestion(q.id);
                loadLesson();
              },
            }),
          ])
        );
      });

      const qText = el("input", { className: "form-input", type: "text", placeholder: "Question prompt..." });
      const optInputs = [0, 1, 2, 3].map((i) =>
        el("input", { className: "form-input", type: "text", placeholder: `Option ${i + 1}` })
      );
      const correctSel = el("select", { className: "form-select" }, [
        el("option", { value: "0", textContent: "Option 1 is correct" }),
        el("option", { value: "1", textContent: "Option 2 is correct" }),
        el("option", { value: "2", textContent: "Option 3 is correct" }),
        el("option", { value: "3", textContent: "Option 4 is correct" }),
      ]);
      const expInput = el("input", { className: "form-input", type: "text", placeholder: "Explanation shown after grading..." });
      const addQBtn = el("button", {
        type: "button",
        className: "btn btn-secondary btn-sm",
        textContent: "+ Add question",
        onClick: async () => {
          const options = optInputs.map((i) => i.value.trim()).filter(Boolean);
          if (!qText.value.trim() || options.length < 2) {
            showAlert(alertBox, "Enter a question and at least 2 options.", "danger");
            return;
          }
          await addQuizQuestion({
            quizId: quiz.id,
            question: qText.value.trim(),
            options,
            correctIndex: Number(correctSel.value),
            explanation: expInput.value.trim(),
            sortOrder: questions.length + 1,
          });
          loadLesson();
        },
      });

      quizSection.append(
        qList,
        el("hr"),
        el("h3", { textContent: "Add Multiple-Choice Question" }),
        qText,
        el("div", { className: "grid grid-2" }, optInputs),
        el("div", { className: "grid grid-2" }, [correctSel, expInput]),
        el("div", {}, [addQBtn])
      );
    }

    contentBox.append(detailsForm, filesSection, quizSection);
  } catch (err) {
    renderErrorState(contentBox, err.message || "Could not load lesson editor.", loadLesson);
  }
}

async function init() {
  const ctx = await requirePageAccess({ requiredRole: "admin" });
  if (!ctx) return;
  renderAppChrome("admin", { profile: ctx.profile, onSignOut: signOutAndRedirect });
  await loadLesson();
}

init();
