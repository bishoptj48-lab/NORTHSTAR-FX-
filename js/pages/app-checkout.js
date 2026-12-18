/**
 * Manual checkout controller:
 * Displays plan summary, payment instructions from site_settings, unique reference,
 * optional proof upload to private bucket, and atomic submit_manual_payment RPC.
 */

import { requirePageAccess } from "../guard.js";
import { signOutAndRedirect } from "../auth.js";
import { renderAppChrome } from "../components.js";
import {
  fetchBillingOverview,
  fetchPaymentInstructions,
  uploadPaymentProof,
  submitManualPayment,
} from "../api/student-api.js";
import {
  qs,
  el,
  clearEl,
  getQueryParam,
  showAlert,
  formatMoney,
  setButtonLoading,
  setFieldError,
  clearFormErrors,
  renderLoadingSkeleton,
  renderErrorState,
} from "../ui.js";

const bodyBox = qs("#checkout-body");
const alertBox = qs("#checkout-alert");

function generateReference() {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let code = "";
  for (let i = 0; i < 6; i += 1) {
    code += chars[Math.floor(Math.random() * chars.length)];
  }
  return `NSFX-${code}`;
}

async function init() {
  const ctx = await requirePageAccess({ requiredRole: "student" });
  if (!ctx) return;

  renderAppChrome("student", { profile: ctx.profile, onSignOut: signOutAndRedirect });
  renderLoadingSkeleton(bodyBox, 4);

  try {
    const [{ plans }, instructions] = await Promise.all([
      fetchBillingOverview(ctx.user.id),
      fetchPaymentInstructions(),
    ]);

    const requestedPlanId = getQueryParam("plan");
    let selectedPlan = plans.find((p) => p.id === requestedPlanId) || plans[0];

    if (!selectedPlan) {
      renderErrorState(bodyBox, "No active subscription plans are available right now.");
      return;
    }

    const uniqueRef = generateReference();
    clearEl(bodyBox);

    // Left column: Instructions + Plan Summary
    const planSelect = el("select", { className: "form-select", name: "plan_id" });
    for (const p of plans) {
      planSelect.append(
        el("option", {
          value: p.id,
          selected: p.id === selectedPlan.id,
          textContent: `${p.name} — ${formatMoney(p.price_cents, p.currency)} / ${p.interval}`,
        })
      );
    }

    const amountDisplay = el("div", {
      className: "price-amount",
      textContent: formatMoney(selectedPlan.price_cents, selectedPlan.currency),
    });

    planSelect.addEventListener("change", () => {
      selectedPlan = plans.find((p) => p.id === planSelect.value) || selectedPlan;
      amountDisplay.textContent = formatMoney(selectedPlan.price_cents, selectedPlan.currency);
    });

    const instructionsCard = el("section", { className: "card stack" }, [
      el("h2", { className: "card-title", textContent: instructions.headline || "Manual Payment Instructions" }),
      el("p", { className: "mb-0", textContent: instructions.instructions || "Send the exact amount and enter your transaction ID." }),
      el("div", { className: "stat-card stack-sm" }, [
        el("div", { className: "stat-label", textContent: "Your Unique Payment Reference" }),
        el("div", {}, [el("code", { style: "font-size: 1.2rem; color: var(--ns-silver);", textContent: uniqueRef })]),
        el("div", { className: "text-xs text-muted", textContent: "Include this reference in your transfer note if possible." }),
      ]),
      el("div", { className: "stack-sm text-sm" }, [
        instructions.mobile_money ? el("div", { className: "text-silver", textContent: instructions.mobile_money }) : null,
        instructions.bank_details ? el("div", { className: "text-silver", textContent: instructions.bank_details }) : null,
      ]),
      el("div", { className: "alert alert-info mb-0" }, [
        el("strong", { textContent: "When does access start? " }),
        "Your subscription access starts as soon as your payment is confirmed by an admin. ",
        el("span", {
          textContent: `Expected waiting time: ${instructions.approval_window || "Usually verified within 24 hours."}`,
        }),
      ]),
    ]);

    // Right column: Payment Submission Form
    const txInput = el("input", { className: "form-input", type: "text", name: "tx_ref", required: true, placeholder: "e.g. MP261217.1234.A12345" });
    const methodSelect = el("select", { className: "form-select", name: "method" }, [
      el("option", { value: "mobile_money", textContent: "Mobile Money (MTN / Airtel)" }),
      el("option", { value: "bank_transfer", textContent: "Bank Transfer (Equity / EFT)" }),
      el("option", { value: "other", textContent: "Other manual method" }),
    ]);
    const noteInput = el("textarea", { className: "form-textarea", name: "note", placeholder: "Optional sender name or phone number..." });
    const fileInput = el("input", { className: "form-input", type: "file", accept: "image/*,application/pdf" });
    const submitBtn = el("button", { type: "submit", className: "btn btn-primary btn-block", textContent: "Submit payment for review" });

    const form = el("form", { className: "card stack", novalidate: true }, [
      el("h2", { className: "card-title", textContent: "Confirm Your Transfer" }),
      el("div", { className: "form-group mb-0" }, [el("label", { className: "form-label", textContent: "Selected Plan" }), planSelect]),
      el("div", {}, [el("div", { className: "text-xs text-muted", textContent: "Exact amount due" }), amountDisplay]),
      el("div", { className: "form-group mb-0" }, [el("label", { className: "form-label", textContent: "Payment Method" }), methodSelect]),
      el("div", { className: "form-group mb-0" }, [
        el("label", { className: "form-label", textContent: "Transaction ID / Bank Reference" }),
        txInput,
      ]),
      el("div", { className: "form-group mb-0" }, [
        el("label", { className: "form-label", textContent: "Receipt Screenshot (optional)" }),
        fileInput,
      ]),
      el("div", { className: "form-group mb-0" }, [el("label", { className: "form-label", textContent: "Note (optional)" }), noteInput]),
      submitBtn,
    ]);

    let submitting = false;
    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      if (submitting) return;
      clearFormErrors(form);

      const txRef = txInput.value.trim();
      if (txRef.length < 3) {
        setFieldError(txInput, "Please enter the transaction ID from your payment confirmation.");
        return;
      }

      submitting = true;
      setButtonLoading(submitBtn, true, "Submitting...");

      try {
        let proofPath = null;
        const file = fileInput.files?.[0];
        if (file) {
          proofPath = await uploadPaymentProof(ctx.user.id, file);
        }

        const res = await submitManualPayment({
          planId: selectedPlan.id,
          txReference: txRef,
          paymentReference: uniqueRef,
          method: methodSelect.value,
          note: noteInput.value.trim(),
          proofPath,
        });

        showAlert(
          alertBox,
          `Payment under review (Reference: ${res.payment_reference}). Your access will unlock as soon as an admin approves it.`,
          "success"
        );
        form.reset();
        setTimeout(() => {
          window.location.href = "billing.html";
        }, 1800);
      } catch (err) {
        showAlert(alertBox, err.message || "Could not submit payment.", "danger");
      } finally {
        submitting = false;
        setButtonLoading(submitBtn, false);
      }
    });

    bodyBox.append(instructionsCard, form);
  } catch (err) {
    renderErrorState(bodyBox, err.message || "Could not load checkout.", () => window.location.reload());
  }
}

init();
