/**
 * Student certificates page controller.
 */

import { requirePageAccess } from "../guard.js";
import { signOutAndRedirect } from "../auth.js";
import { renderAppChrome } from "../components.js";
import { fetchStudentCertificates } from "../api/student-api.js";
import {
  qs,
  el,
  clearEl,
  formatShortDate,
  renderLoadingSkeleton,
  renderEmptyState,
  renderErrorState,
} from "../ui.js";

const listBox = qs("#certificates-list");
const printBtn = qs("#print-btn");

printBtn?.addEventListener("click", () => window.print());

async function init() {
  const ctx = await requirePageAccess({ requiredRole: "student" });
  if (!ctx) return;
  renderAppChrome("student", { profile: ctx.profile, onSignOut: signOutAndRedirect });

  renderLoadingSkeleton(listBox, 2);
  try {
    const certs = await fetchStudentCertificates(ctx.user.id);
    if (certs.length === 0) {
      renderEmptyState(
        listBox,
        "No certificates issued yet",
        "Complete your courses and quizzes to earn a completion certificate."
      );
      return;
    }

    printBtn.classList.remove("hidden");
    clearEl(listBox);

    for (const c of certs) {
      listBox.append(
        el("article", { className: "certificate-sheet stack" }, [
          el("img", { src: "../images/logo-icon.svg", alt: "", width: "48", height: "48", style: "margin-inline: auto;" }),
          el("div", { className: "text-xs text-muted", textContent: "NORTHSTAR FX ACADEMY — CERTIFICATE OF COMPLETION" }),
          el("h2", { style: "font-size: 2rem;", textContent: ctx.profile.full_name || ctx.profile.email }),
          el("p", { className: "mb-0", textContent: "has successfully completed the educational curriculum for" }),
          el("h3", { style: "color: var(--ns-blue);", textContent: c.courses?.title || "Forex Course" }),
          el("div", { className: "flex flex-wrap justify-between gap-4 mt-4 text-xs text-muted" }, [
            el("span", { textContent: `Issued: ${formatShortDate(c.issued_at)}` }),
            el("span", { textContent: `Verification Code: ${c.code}` }),
          ]),
        ])
      );
    }
  } catch (err) {
    renderErrorState(listBox, err.message || "Could not load certificates.", () => window.location.reload());
  }
}

init();
