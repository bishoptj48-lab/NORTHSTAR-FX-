/**
 * Core Lesson Page Controller:
 * - Protected Cloudflare Stream video playback via get-lesson-playback Edge Function
 * - Graceful "Video coming soon" fallback if Cloudflare is not configured
 * - Locked state for non-subscribers on paid lessons (never exposes video UID)
 * - Safe Markdown notes rendering (no innerHTML with user/DB text)
 * - Private signed URLs for audio and PDF downloads
 * - Mark complete + Previous / Next lesson navigation
 * - Threaded lesson discussions (1 level of replies, Instructor badge, edit/delete own, report, plain-text XSS protection)
 */

import { requirePageAccess } from "../guard.js";
import { signOutAndRedirect } from "../auth.js";
import { renderAppChrome } from "../components.js";
import {
  fetchLessonDetail,
  requestLessonPlaybackToken,
  getLessonResourceSignedUrl,
  setLessonCompleted,
  fetchLessonComments,
  postLessonComment,
  editLessonComment,
  deleteLessonComment,
  reportLessonComment,
} from "../api/student-api.js";
import {
  qs,
  el,
  clearEl,
  getQueryParam,
  showAlert,
  formatDate,
  setButtonLoading,
  renderSafeMarkdown,
  renderLoadingSkeleton,
  renderEmptyState,
  renderErrorState,
} from "../ui.js";

const container = qs("#lesson-container");
const alertBox = qs("#lesson-alert");

let ctx = null;
let lessonId = getQueryParam("id");

/**
 * Render the lesson sidebar showing modules and lessons in the same course.
 */
function buildLessonSidebar(modules, allLessons, currentId) {
  const aside = el("aside", { className: "card stack-sm", "aria-label": "Course lessons" }, [
    el("h2", { className: "card-title", textContent: "Course Lessons" }),
  ]);

  for (const mod of modules) {
    aside.append(el("div", { className: "text-xs text-muted mt-2", textContent: mod.title }));
    const modLessons = allLessons.filter((l) => l.module_id === mod.id);
    for (const l of modLessons) {
      const isCurrent = l.id === currentId;
      aside.append(
        el("a", {
          className: `sidebar-link ${isCurrent ? "" : ""}`,
          href: `lesson.html?id=${encodeURIComponent(l.id)}`,
          "aria-current": isCurrent ? "page" : null,
          textContent: `${l.is_free_preview ? "▶ " : ""}${l.title}`,
        })
      );
    }
  }
  return aside;
}

/**
 * Render the threaded lesson discussion section safely using textContent.
 */
async function renderDiscussion(sectionEl, lessonIdVal) {
  clearEl(sectionEl);
  sectionEl.append(el("h2", { textContent: "Lesson Discussion" }));

  const statusSlot = el("div");
  const listSlot = el("div", { className: "stack-sm" });
  sectionEl.append(statusSlot);

  // Composer (only active subscribers or admins can post)
  if (ctx.hasActiveSubscription) {
    const bodyInput = el("textarea", {
      className: "form-textarea",
      maxLength: 2000,
      placeholder: "Ask a question or share a takeaway (max 2000 characters)...",
      "aria-label": "Write a lesson comment",
    });
    const postBtn = el("button", {
      type: "submit",
      className: "btn btn-primary btn-sm",
      textContent: "Post comment",
    });
    const form = el("form", { className: "stack-sm mb-4" }, [
      bodyInput,
      el("div", { className: "flex justify-between items-center" }, [
        el("span", { className: "text-xs text-muted", textContent: "Plain text only. Be respectful." }),
        postBtn,
      ]),
    ]);

    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      const text = bodyInput.value.trim();
      if (!text) return;
      setButtonLoading(postBtn, true, "Posting...");
      try {
        await postLessonComment({ lessonId: lessonIdVal, userId: ctx.user.id, body: text });
        bodyInput.value = "";
        showAlert(statusSlot, "Comment posted.", "success");
        await loadCommentsList();
      } catch (err) {
        showAlert(statusSlot, err.message || "Could not post comment.", "danger");
      } finally {
        setButtonLoading(postBtn, false);
      }
    });

    sectionEl.append(form);
  } else {
    sectionEl.append(
      el("div", { className: "alert alert-info mb-4" }, [
        "Only active subscribers can post comments. ",
        el("a", { href: "../pricing.html", textContent: "View plans" }),
      ])
    );
  }

  sectionEl.append(listSlot);

  async function loadCommentsList() {
    renderLoadingSkeleton(listSlot, 2);
    try {
      const comments = await fetchLessonComments(lessonIdVal);
      if (comments.length === 0) {
        renderEmptyState(listSlot, "No comments yet", "Be the first subscriber to start a discussion on this lesson.");
        return;
      }

      const parents = comments.filter((c) => !c.parent_id);
      const repliesByParent = new Map();
      for (const c of comments) {
        if (c.parent_id) {
          if (!repliesByParent.has(c.parent_id)) repliesByParent.set(c.parent_id, []);
          repliesByParent.get(c.parent_id).push(c);
        }
      }

      const renderSingleComment = (c, isReply = false) => {
        const isInstructor = c.author?.role === "admin" || c.author?.role === "super_admin";
        const isOwn = c.user_id === ctx.user.id;

        const bodyEl = el("p", { className: "mb-0 text-silver mt-2", textContent: c.body });
        const actions = el("div", { className: "flex flex-wrap gap-2 mt-2" });

        if (!isReply && ctx.hasActiveSubscription) {
          actions.append(
            el("button", {
              type: "button",
              className: "btn btn-ghost btn-sm",
              textContent: "Reply",
              onClick: () => {
                const replyText = window.prompt("Write your reply:");
                if (!replyText || !replyText.trim()) return;
                postLessonComment({
                  lessonId: lessonIdVal,
                  userId: ctx.user.id,
                  parentId: c.id,
                  body: replyText.trim(),
                })
                  .then(loadCommentsList)
                  .catch((err) => showAlert(statusSlot, err.message, "danger"));
              },
            })
          );
        }

        if (isOwn) {
          actions.append(
            el("button", {
              type: "button",
              className: "btn btn-ghost btn-sm",
              textContent: "Edit",
              onClick: () => {
                const next = window.prompt("Edit your comment:", c.body);
                if (!next || !next.trim()) return;
                editLessonComment(c.id, next.trim())
                  .then(loadCommentsList)
                  .catch((err) => showAlert(statusSlot, err.message, "danger"));
              },
            }),
            el("button", {
              type: "button",
              className: "btn btn-ghost btn-sm",
              textContent: "Delete",
              onClick: () => {
                if (!window.confirm("Delete this comment?")) return;
                deleteLessonComment(c.id)
                  .then(loadCommentsList)
                  .catch((err) => showAlert(statusSlot, err.message, "danger"));
              },
            })
          );
        } else {
          actions.append(
            el("button", {
              type: "button",
              className: "btn btn-ghost btn-sm",
              textContent: "Report",
              onClick: () => {
                const reason = window.prompt("Why are you reporting this comment?");
                if (!reason || reason.trim().length < 3) return;
                reportLessonComment({
                  commentId: c.id,
                  reporterId: ctx.user.id,
                  reason: reason.trim(),
                })
                  .then(() => showAlert(statusSlot, "Comment reported to moderators.", "info"))
                  .catch((err) => showAlert(statusSlot, err.message, "danger"));
              },
            })
          );
        }

        return el("article", { className: "comment-item" }, [
          el("div", { className: "flex flex-wrap items-center justify-between gap-2" }, [
            el("div", { className: "flex items-center gap-2" }, [
              el("strong", { className: "text-sm", textContent: c.author?.full_name || "Student" }),
              isInstructor ? el("span", { className: "badge badge-instructor", textContent: "Instructor" }) : null,
            ]),
            el("span", { className: "text-xs text-muted", textContent: formatDate(c.created_at) }),
          ]),
          bodyEl,
          actions,
        ]);
      };

      clearEl(listSlot);
      for (const p of parents) {
        const card = renderSingleComment(p, false);
        const replies = repliesByParent.get(p.id) || [];
        if (replies.length > 0) {
          const repliesWrap = el("div", { className: "comment-replies" });
          for (const r of replies) {
            repliesWrap.append(renderSingleComment(r, true));
          }
          card.append(repliesWrap);
        }
        listSlot.append(card);
      }
    } catch (err) {
      renderErrorState(listSlot, err.message || "Could not load comments.", loadCommentsList);
    }
  }

  await loadCommentsList();
}

/**
 * Mount Cloudflare Stream signed player or degrade gracefully if unconfigured.
 */
async function mountVideoPlayer(playerWrap, lesson) {
  clearEl(playerWrap);

  if (!lesson.stream_video_id) {
    playerWrap.append(
      el("div", { className: "player-placeholder" }, [
        el("h3", { textContent: "Video coming soon" }),
        el("p", {
          className: "mb-0",
          textContent: "Written notes and study resources below are ready for you.",
        }),
      ])
    );
    return;
  }

  playerWrap.append(el("span", { className: "spinner" }));

  try {
    const res = await requestLessonPlaybackToken(lesson.id);
    if (!res?.token) {
      clearEl(playerWrap);
      playerWrap.append(
        el("div", { className: "player-placeholder" }, [
          el("h3", { textContent: "Video coming soon" }),
          el("p", {
            className: "mb-0",
            textContent: res?.message || "Cloudflare Stream signing keys are not configured yet.",
          }),
        ])
      );
      return;
    }

    clearEl(playerWrap);
    const iframe = el("iframe", {
      src: `https://iframe.videodelivery.net/${encodeURIComponent(res.token)}`,
      allow: "accelerometer; gyroscope; autoplay; encrypted-media; picture-in-picture;",
      allowfullscreen: "true",
      title: lesson.title,
    });
    const watermark = el("div", {
      className: "player-watermark",
      "aria-hidden": "true",
      textContent: ctx.profile.email,
    });
    playerWrap.append(iframe, watermark);
  } catch {
    clearEl(playerWrap);
    playerWrap.append(
      el("div", { className: "player-placeholder" }, [
        el("h3", { textContent: "Video coming soon" }),
        el("p", {
          className: "mb-0",
          textContent: "Video playback service is not active yet. Please study the written notes below.",
        }),
      ])
    );
  }
}

async function loadLesson() {
  if (!lessonId) {
    renderEmptyState(
      container,
      "No lesson selected",
      "Choose a course from My Courses to begin.",
      el("a", { className: "btn btn-primary btn-sm", href: "my-courses.html", textContent: "Go to My Courses" })
    );
    return;
  }

  renderLoadingSkeleton(container, 5);
  try {
    const data = await fetchLessonDetail(lessonId, ctx.user.id);
    if (data.notFound) {
      renderEmptyState(
        container,
        "Lesson not found",
        "This lesson does not exist or its course is unpublished.",
        el("a", { className: "btn btn-primary btn-sm", href: "my-courses.html", textContent: "My Courses" })
      );
      return;
    }

    const sidebarEl = buildLessonSidebar(data.courseModules, data.courseLessons, lessonId);

    // Determine prev/next lessons in published syllabus
    const publishedSeq = data.courseLessons.filter((l) => l.is_published);
    const idx = publishedSeq.findIndex((l) => l.id === lessonId);
    const prevLesson = idx > 0 ? publishedSeq[idx - 1] : null;
    const nextLesson = idx >= 0 && idx < publishedSeq.length - 1 ? publishedSeq[idx + 1] : null;

    clearEl(container);

    // Locked state: non-subscriber trying to open a paid lesson
    if (!data.authorized) {
      const lockedMain = el("div", { className: "stack" }, [
        el("div", { className: "player-wrap" }, [
          el("div", { className: "player-locked stack-sm" }, [
            el("span", { className: "badge badge-amber", textContent: "Subscribers Only" }),
            el("h1", { style: "font-size: 1.5rem;", textContent: data.syllabusItem.title }),
            el("p", {
              textContent:
                "Subscribe to unlock full video lessons, audio briefings, downloadable PDFs, quizzes, and lesson discussions.",
            }),
            el("div", { className: "flex flex-wrap gap-3", style: "justify-content: center;" }, [
              el("a", { className: "btn btn-primary", href: "../pricing.html", textContent: "Subscribe now" }),
              el("a", { className: "btn btn-secondary", href: "my-courses.html", textContent: "Back to courses" }),
            ]),
          ]),
        ]),
      ]);
      container.append(lockedMain, sidebarEl);
      return;
    }

    const { lesson, resources, progress, quiz } = data;
    document.title = `${lesson.title} — NorthStar FX`;

    const mainCol = el("div", { className: "stack-lg" });

    // Top lesson header & compliance reminder
    mainCol.append(
      el("div", { className: "stack-sm" }, [
        el("div", { className: "flex flex-wrap items-center gap-2" }, [
          lesson.is_free_preview ? el("span", { className: "badge badge-green", textContent: "Free Preview" }) : null,
          el("span", { className: "badge badge-muted", textContent: "Educational content only. Not financial advice." }),
        ]),
        el("h1", { className: "mb-0", textContent: lesson.title }),
        lesson.description ? el("p", { className: "mb-0", textContent: lesson.description }) : null,
      ])
    );

    // Video player
    const playerWrap = el("div", { className: "player-wrap" });
    mainCol.append(playerWrap);
    mountVideoPlayer(playerWrap, lesson);

    // Mark Complete & Prev/Next controls
    let isCompleted = Boolean(progress?.completed);
    const completeBtn = el("button", {
      type: "button",
      className: `btn btn-sm ${isCompleted ? "btn-success" : "btn-primary"}`,
      textContent: isCompleted ? "✓ Completed" : "Mark as complete",
      onClick: async () => {
        setButtonLoading(completeBtn, true, "Saving...");
        try {
          isCompleted = !isCompleted;
          await setLessonCompleted(ctx.user.id, lesson.id, isCompleted);
          completeBtn.className = `btn btn-sm ${isCompleted ? "btn-success" : "btn-primary"}`;
          completeBtn.textContent = isCompleted ? "✓ Completed" : "Mark as complete";
          completeBtn.disabled = false;
          completeBtn.removeAttribute("aria-busy");
        } catch (err) {
          showAlert(alertBox, err.message || "Could not update progress.", "danger");
          setButtonLoading(completeBtn, false);
        }
      },
    });

    const navBar = el("div", { className: "card card-compact flex flex-wrap items-center justify-between gap-3" }, [
      el("div", { className: "flex gap-2" }, [
        prevLesson
          ? el("a", {
              className: "btn btn-secondary btn-sm",
              href: `lesson.html?id=${encodeURIComponent(prevLesson.id)}`,
              textContent: "← Previous",
            })
          : null,
        nextLesson
          ? el("a", {
              className: "btn btn-secondary btn-sm",
              href: `lesson.html?id=${encodeURIComponent(nextLesson.id)}`,
              textContent: "Next →",
            })
          : null,
      ]),
      el("div", { className: "flex flex-wrap gap-2" }, [
        quiz
          ? el("a", {
              className: "btn btn-secondary btn-sm",
              href: `quiz.html?id=${encodeURIComponent(quiz.id)}`,
              textContent: `Take Quiz: ${quiz.title}`,
            })
          : null,
        completeBtn,
      ]),
    ]);
    mainCol.append(navBar);

    // Audio player (signed URL from private bucket)
    if (lesson.audio_path) {
      const audioCard = el("section", { className: "card stack-sm" }, [
        el("h2", { className: "card-title", textContent: "Audio Briefing" }),
      ]);
      const audioBtn = el("button", {
        type: "button",
        className: "btn btn-secondary btn-sm",
        textContent: "Load audio player",
        onClick: async () => {
          setButtonLoading(audioBtn, true, "Loading...");
          try {
            const signedUrl = await getLessonResourceSignedUrl(lesson.audio_path);
            audioBtn.replaceWith(el("audio", { controls: true, src: signedUrl, style: "width: 100%;" }));
          } catch (err) {
            showAlert(alertBox, err.message || "Could not load audio.", "danger");
            setButtonLoading(audioBtn, false);
          }
        },
      });
      audioCard.append(audioBtn);
      mainCol.append(audioCard);
    }

    // Downloadable PDFs (signed URLs from private bucket)
    if (resources.length > 0) {
      const resCard = el("section", { className: "card stack-sm" }, [
        el("h2", { className: "card-title", textContent: "Downloadable Study Resources" }),
      ]);
      for (const r of resources) {
        const dlBtn = el("button", {
          type: "button",
          className: "btn btn-secondary btn-sm",
          textContent: `Download ${r.title}`,
          onClick: async () => {
            try {
              const url = await getLessonResourceSignedUrl(r.storage_path);
              window.open(url, "_blank", "noopener");
            } catch (err) {
              showAlert(alertBox, err.message || "Could not generate download link.", "danger");
            }
          },
        });
        resCard.append(el("div", {}, [dlBtn]));
      }
      mainCol.append(resCard);
    }

    // Lesson Notes (Safe Markdown -> DOM)
    if (lesson.notes_markdown) {
      const notesBody = el("div", { className: "lesson-notes" });
      renderSafeMarkdown(notesBody, lesson.notes_markdown);
      mainCol.append(
        el("section", { className: "card stack-sm" }, [
          el("h2", { className: "card-title", textContent: "Lesson Notes" }),
          notesBody,
        ])
      );
    }

    // Discussion Section
    const discussionSection = el("section", { className: "card stack" });
    mainCol.append(discussionSection);

    container.append(mainCol, sidebarEl);
    await renderDiscussion(discussionSection, lesson.id);
  } catch (err) {
    renderErrorState(container, err.message || "Could not load lesson.", loadLesson);
  }
}

async function init() {
  ctx = await requirePageAccess({ requiredRole: "student" });
  if (!ctx) return;
  renderAppChrome("student", { profile: ctx.profile, onSignOut: signOutAndRedirect });
  await loadLesson();
}

init();
