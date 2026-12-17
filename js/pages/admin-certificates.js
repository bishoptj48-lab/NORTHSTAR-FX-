/**
 * Admin certificates controller.
 */

import { requirePageAccess } from "../guard.js";
import { signOutAndRedirect } from "../auth.js";
import { renderAppChrome } from "../components.js";
import {
  fetchAdminCertificates,
  fetchAllUsers,
  fetchAdminCoursesTree,
  issueCertificate,
  toggleRevokeCertificate,
} from "../api/admin-api.js";
import {
  qs,
  el,
  clearEl,
  showAlert,
  formatShortDate,
  setButtonLoading,
  renderLoadingSkeleton,
  renderEmptyState,
  renderErrorState,
} from "../ui.js";

const form = qs("#cert-form");
const userSel = qs("#cert-user");
const courseSel = qs("#cert-course");
const btn = qs("#cert-btn");
const alertBox = qs("#cert-alert");
const listBox = qs("#cert-list");

async function loadData() {
  renderLoadingSkeleton(listBox, 3);
  try {
    const [certs, users, courses] = await Promise.all([
      fetchAdminCertificates(),
      fetchAllUsers(),
      fetchAdminCoursesTree(),
    ]);

    clearEl(userSel);
    for (const u of users) {
      userSel.append(el("option", { value: u.id, textContent: `${u.full_name || "Student"} (${u.email})` }));
    }

    clearEl(courseSel);
    for (const c of courses) {
      courseSel.append(el("option", { value: c.id, textContent: c.title }));
    }

    if (certs.length === 0) {
      renderEmptyState(listBox, "No certificates issued", "Issue a certificate using the form above.");
      return;
    }

    const tbody = el("tbody");
    for (const cert of certs) {
      tbody.append(
        el("tr", {}, [
          el("td", { textContent: cert.profiles?.full_name || cert.profiles?.email || "Student" }),
          el("td", { textContent: cert.courses?.title || "Course" }),
          el("td", {}, [el("code", { textContent: cert.code })]),
          el("td", { textContent: formatShortDate(cert.issued_at) }),
          el("td", {}, [
            el("span", {
              className: `badge ${cert.revoked_at ? "badge-red" : "badge-green"}`,
              textContent: cert.revoked_at ? "Revoked" : "Valid",
            }),
          ]),
          el("td", {}, [
            el("button", {
              type: "button",
              className: "btn btn-secondary btn-sm",
              textContent: cert.revoked_at ? "Restore" : "Revoke",
              onClick: async () => {
                await toggleRevokeCertificate(cert.id, !cert.revoked_at);
                loadData();
              },
            }),
          ]),
        ])
      );
    }

    clearEl(listBox);
    listBox.append(
      el("div", { className: "table-wrap" }, [
        el("table", { className: "table" }, [
          el("thead", {}, [
            el("tr", {}, [
              el("th", { textContent: "Student" }),
              el("th", { textContent: "Course" }),
              el("th", { textContent: "Code" }),
              el("th", { textContent: "Issued" }),
              el("th", { textContent: "Status" }),
              el("th", { textContent: "Action" }),
            ]),
          ]),
          tbody,
        ]),
      ])
    );
  } catch (err) {
    renderErrorState(listBox, err.message || "Could not load certificates.", loadData);
  }
}

form?.addEventListener("submit", async (e) => {
  e.preventDefault();
  setButtonLoading(btn, true, "Issuing...");
  try {
    await issueCertificate({ userId: userSel.value, courseId: courseSel.value });
    showAlert(alertBox, "Certificate issued.", "success");
    await loadData();
  } catch (err) {
    showAlert(alertBox, err.message || "Failed to issue certificate.", "danger");
  } finally {
    setButtonLoading(btn, false);
  }
});

async function init() {
  const ctx = await requirePageAccess({ requiredRole: "admin" });
  if (!ctx) return;
  renderAppChrome("admin", { profile: ctx.profile, onSignOut: signOutAndRedirect });
  await loadData();
}

init();
