/**
 * Admin payments controller:
 * Filter, search, view proof screenshot, approve (atomic RPC), reject, and CSV export.
 */

import { requirePageAccess } from "../guard.js";
import { signOutAndRedirect } from "../auth.js";
import { renderAppChrome } from "../components.js";
import {
  fetchPayments,
  approvePayment,
  rejectPayment,
  getPaymentProofUrl,
} from "../api/admin-api.js";
import {
  qs,
  qsa,
  el,
  clearEl,
  showAlert,
  formatMoney,
  formatDate,
  setButtonLoading,
  renderLoadingSkeleton,
  renderEmptyState,
  renderErrorState,
} from "../ui.js";

const listBox = qs("#payments-list");
const alertBox = qs("#payments-alert");
const searchInput = qs("#payment-search");
const exportBtn = qs("#export-csv-btn");
const filterBtns = qsa("[data-status]");

let currentStatus = "pending";
let paymentsData = [];

function badgeForStatus(status) {
  switch (status) {
    case "successful": return "badge-green";
    case "failed": return "badge-red";
    case "refunded": return "badge-muted";
    default: return "badge-amber";
  }
}

function getFilteredPayments() {
  const q = searchInput.value.trim().toLowerCase();
  if (!q) return paymentsData;
  return paymentsData.filter((p) => {
    const haystack = [
      p.payment_reference,
      p.provider_reference,
      p.profiles?.email,
      p.profiles?.full_name,
      p.method,
    ]
      .filter(Boolean)
      .join(" ")
      .toLowerCase();
    return haystack.includes(q);
  });
}

function renderTable() {
  const rows = getFilteredPayments();
  if (rows.length === 0) {
    renderEmptyState(listBox, "No payments found", "Try changing the status filter or search query.");
    return;
  }

  const tbody = el("tbody");
  for (const p of rows) {
    const actionsCell = el("td", { className: "flex flex-wrap gap-2" });

    if (p.proof_path) {
      actionsCell.append(
        el("button", {
          type: "button",
          className: "btn btn-ghost btn-sm",
          textContent: "View proof",
          onClick: async () => {
            try {
              const url = await getPaymentProofUrl(p.proof_path);
              window.open(url, "_blank", "noopener");
            } catch (err) {
              showAlert(alertBox, err.message || "Could not open proof file.", "danger");
            }
          },
        })
      );
    }

    if (p.status === "pending") {
      const approveBtn = el("button", {
        type: "button",
        className: "btn btn-success btn-sm",
        textContent: "Approve",
        onClick: async () => {
          setButtonLoading(approveBtn, true, "Approving...");
          try {
            await approvePayment(p.id);
            showAlert(alertBox, `Approved payment ${p.payment_reference} and activated subscription.`, "success");
            await loadPayments();
          } catch (err) {
            showAlert(alertBox, err.message || "Failed to approve payment.", "danger");
            setButtonLoading(approveBtn, false);
          }
        },
      });

      const rejectBtn = el("button", {
        type: "button",
        className: "btn btn-danger btn-sm",
        textContent: "Reject",
        onClick: async () => {
          const reason = window.prompt("Enter rejection reason shown to the student:");
          if (!reason || reason.trim().length < 3) return;
          setButtonLoading(rejectBtn, true, "Rejecting...");
          try {
            await rejectPayment(p.id, reason.trim());
            showAlert(alertBox, `Rejected payment ${p.payment_reference}.`, "warning");
            await loadPayments();
          } catch (err) {
            showAlert(alertBox, err.message || "Failed to reject payment.", "danger");
            setButtonLoading(rejectBtn, false);
          }
        },
      });

      actionsCell.append(approveBtn, rejectBtn);
    }

    tbody.append(
      el("tr", {}, [
        el("td", {}, [
          el("div", { className: "text-silver", textContent: p.profiles?.full_name || "Student" }),
          el("div", { className: "text-xs text-muted", textContent: p.profiles?.email || "" }),
        ]),
        el("td", {}, [
          el("code", { textContent: p.payment_reference }),
          el("div", { className: "text-xs text-muted", textContent: `Tx: ${p.provider_reference || "—"}` }),
        ]),
        el("td", { textContent: `${p.subscription_plans?.name || "Plan"} (${formatMoney(p.amount_cents, p.currency)})` }),
        el("td", { textContent: p.method }),
        el("td", {}, [
          el("span", { className: `badge ${badgeForStatus(p.status)}`, textContent: p.status }),
          p.reject_reason ? el("div", { className: "text-xs text-red", textContent: p.reject_reason }) : null,
        ]),
        el("td", { className: "text-xs text-muted", textContent: formatDate(p.created_at) }),
        actionsCell,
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
            el("th", { textContent: "Reference" }),
            el("th", { textContent: "Plan & Amount" }),
            el("th", { textContent: "Method" }),
            el("th", { textContent: "Status" }),
            el("th", { textContent: "Submitted" }),
            el("th", { textContent: "Actions" }),
          ]),
        ]),
        tbody,
      ]),
    ])
  );
}

async function loadPayments() {
  renderLoadingSkeleton(listBox, 4);
  try {
    paymentsData = await fetchPayments({ status: currentStatus });
    renderTable();
  } catch (err) {
    renderErrorState(listBox, err.message || "Could not load payments.", loadPayments);
  }
}

function exportCsv() {
  const rows = getFilteredPayments();
  const header = ["payment_reference", "transaction_id", "student_name", "student_email", "plan", "amount_cents", "currency", "method", "status", "created_at"];
  const escape = (v) => `"${String(v ?? "").replace(/"/g, '""')}"`;
  const lines = [
    header.join(","),
    ...rows.map((p) =>
      [
        p.payment_reference,
        p.provider_reference,
        p.profiles?.full_name,
        p.profiles?.email,
        p.subscription_plans?.name,
        p.amount_cents,
        p.currency,
        p.method,
        p.status,
        p.created_at,
      ]
        .map(escape)
        .join(",")
    ),
  ];
  const blob = new Blob([lines.join("\n")], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `northstar-payments-${currentStatus}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

filterBtns.forEach((btn) => {
  btn.addEventListener("click", () => {
    currentStatus = btn.dataset.status || "pending";
    filterBtns.forEach((b) => {
      b.className = b === btn ? "btn btn-primary btn-sm" : "btn btn-secondary btn-sm";
    });
    loadPayments();
  });
});

searchInput?.addEventListener("input", renderTable);
exportBtn?.addEventListener("click", exportCsv);

async function init() {
  const ctx = await requirePageAccess({ requiredRole: "admin" });
  if (!ctx) return;
  renderAppChrome("admin", { profile: ctx.profile, onSignOut: signOutAndRedirect });
  await loadPayments();
}

init();
