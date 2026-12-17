/**
 * Student quiz player controller.
 * Fetches questions from student_quiz_questions (never exposes correct_index).
 * Submits answers to submit_quiz_attempt RPC for server-side grading.
 */

import { requirePageAccess } from "../guard.js";
import { signOutAndRedirect } from "../auth.js";
import { renderAppChrome } from "../components.js";
import { fetchQuizForStudent, submitQuizAttempt } from "../api/student-api.js";
import {
  qs,
  el,
  clearEl,
  getQueryParam,
  showAlert,
  formatDate,
  setButtonLoading,
  renderLoadingSkeleton,
  renderEmptyState,
  renderErrorState,
} from "../ui.js";

const container = qs("#quiz-container");
const alertBox = qs("#quiz-alert");

let ctx = null;
const quizId = getQueryParam("id");

async function loadQuiz() {
  if (!quizId) {
    renderEmptyState(
      container,
      "No quiz selected",
      "Open a lesson and click 'Take Quiz' to test your knowledge.",
      el("a", { className: "btn btn-primary btn-sm", href: "my-courses.html", textContent: "My Courses" })
    );
    return;
  }

  renderLoadingSkeleton(container, 4);
  try {
    const { quiz, questions, attempts } = await fetchQuizForStudent(quizId, ctx.user.id);
    if (!quiz) {
      renderEmptyState(container, "Quiz not available", "This quiz could not be loaded or requires an active subscription.");
      return;
    }

    document.title = `${quiz.title} — NorthStar FX`;
    clearEl(container);

    const header = el("div", { className: "stack-sm" }, [
      el("a", { className: "text-sm", href: `lesson.html?id=${encodeURIComponent(quiz.lesson_id)}`, textContent: "← Back to lesson" }),
      el("h1", { className: "mb-0", textContent: quiz.title }),
      el("p", { className: "mb-0", textContent: `Passing score: ${quiz.pass_mark}% · ${questions.length} questions` }),
    ]);

    const form = el("form", { className: "stack" });
    const resultBox = el("div");

    questions.forEach((q, qIdx) => {
      const opts = Array.isArray(q.options) ? q.options : [];
      const optsWrap = el("div", { className: "stack-sm mt-2" });

      opts.forEach((optText, oIdx) => {
        const radio = el("input", {
          type: "radio",
          name: `q_${q.id}`,
          value: String(oIdx),
          required: true,
        });
        optsWrap.append(
          el("label", {
            className: "form-checkbox-wrap card card-compact",
            style: "background: var(--ns-black);",
          }, [radio, el("span", { className: "text-silver", textContent: String(optText) })])
        );
      });

      form.append(
        el("fieldset", { className: "card stack-sm", style: "margin: 0;" }, [
          el("legend", { className: "text-silver", style: "font-weight: 600;", textContent: `${qIdx + 1}. ${q.question}` }),
          optsWrap,
        ])
      );
    });

    const submitBtn = el("button", { type: "submit", className: "btn btn-primary", textContent: "Submit quiz" });
    if (questions.length > 0) {
      form.append(el("div", {}, [submitBtn]));
    } else {
      form.append(el("div", { className: "alert alert-info", textContent: "Questions are being added to this quiz." }));
    }

    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      const answers = {};
      for (const q of questions) {
        const checked = form.querySelector(`input[name="q_${q.id}"]:checked`);
        if (!checked) {
          showAlert(alertBox, "Please answer every question before submitting.", "warning");
          return;
        }
        answers[q.id] = Number(checked.value);
      }

      showAlert(alertBox, "");
      setButtonLoading(submitBtn, true, "Grading...");
      try {
        const res = await submitQuizAttempt(quiz.id, answers);
        clearEl(resultBox);

        const banner = el("div", {
          className: `alert ${res.passed ? "alert-success" : "alert-warning"}`,
          textContent: `Score: ${res.score}% (${res.correct_count}/${res.total_questions} correct). ${
            res.passed ? "Passed!" : `Pass mark is ${res.pass_mark}%. Review the explanations and try again.`
          }`,
        });

        const breakdown = el("div", { className: "stack-sm mt-4" });
        (res.results || []).forEach((r, idx) => {
          breakdown.append(
            el("div", { className: "card card-compact stack-sm" }, [
              el("div", { className: "flex justify-between items-center" }, [
                el("strong", { textContent: `Question ${idx + 1}` }),
                el("span", {
                  className: `badge ${r.is_correct ? "badge-green" : "badge-red"}`,
                  textContent: r.is_correct ? "Correct" : "Incorrect",
                }),
              ]),
              r.explanation ? el("p", { className: "text-sm mb-0", textContent: r.explanation }) : null,
            ])
          );
        });

        const retryBtn = el("button", {
          type: "button",
          className: "btn btn-secondary btn-sm mt-4",
          textContent: "Retry quiz",
          onClick: () => loadQuiz(),
        });

        resultBox.append(banner, breakdown, retryBtn);
        resultBox.scrollIntoView({ behavior: "smooth" });
      } catch (err) {
        showAlert(alertBox, err.message || "Could not submit quiz.", "danger");
      } finally {
        setButtonLoading(submitBtn, false);
      }
    });

    const attemptsSection = el("section", { className: "card stack-sm" }, [
      el("h2", { className: "card-title", textContent: "Recent Attempts" }),
    ]);
    if (attempts.length === 0) {
      attemptsSection.append(el("p", { className: "text-sm mb-0", textContent: "No attempts yet." }));
    } else {
      for (const a of attempts) {
        attemptsSection.append(
          el("div", { className: "flex justify-between text-sm" }, [
            el("span", { textContent: `${a.score}% — ${a.passed ? "Passed" : "Did not pass"}` }),
            el("span", { className: "text-muted", textContent: formatDate(a.created_at) }),
          ])
        );
      }
    }

    container.append(header, resultBox, form, attemptsSection);
  } catch (err) {
    renderErrorState(container, err.message || "Failed to load quiz.", loadQuiz);
  }
}

async function init() {
  ctx = await requirePageAccess({ requiredRole: "student" });
  if (!ctx) return;
  renderAppChrome("student", { profile: ctx.profile, onSignOut: signOutAndRedirect });
  await loadQuiz();
}

init();
