/**
 * Pricing page controller.
 * Loads subscription_plans from Supabase and renders monthly/yearly toggle.
 */

import { fetchActivePlans } from "../api/public-api.js";
import { supabase } from "../supabase-client.js";
import {
  qs,
  el,
  clearEl,
  formatMoney,
  showAlert,
  renderLoadingSkeleton,
  renderEmptyState,
  renderErrorState,
} from "../ui.js";

const grid = qs("#plans-grid");
const notice = qs("#pricing-notice");
const btnAll = qs("#toggle-all");
const btnMonth = qs("#toggle-month");
const btnYear = qs("#toggle-year");

let plans = [];
let selectedInterval = "all";
let isLoggedIn = false;

function setToggleState(interval) {
  selectedInterval = interval;
  btnAll.setAttribute("aria-pressed", String(interval === "all"));
  btnMonth.setAttribute("aria-pressed", String(interval === "month"));
  btnYear.setAttribute("aria-pressed", String(interval === "year"));
  renderPlans();
}

function renderPlans() {
  const visible =
    selectedInterval === "all"
      ? plans
      : plans.filter((p) => p.interval === selectedInterval);

  if (visible.length === 0) {
    renderEmptyState(grid, "No plans available", "Check back shortly for membership options.");
    return;
  }

  clearEl(grid);
  for (const plan of visible) {
    const isRecommended = plan.interval === "year" || plan.is_recommended;
    const features = Array.isArray(plan.features) ? plan.features : [];
    const checkoutUrl = `app/checkout.html?plan=${encodeURIComponent(plan.id)}`;
    const ctaHref = isLoggedIn
      ? checkoutUrl
      : `register.html?next=${encodeURIComponent(checkoutUrl)}`;

    const featureUl = el("ul", { className: "feature-list" });
    for (const feat of features) {
      featureUl.append(el("li", { textContent: String(feat) }));
    }

    const card = el("article", {
      className: `card pricing-card ${isRecommended ? "featured" : ""}`,
    }, [
      el("div", { className: "flex items-center justify-between gap-2 mb-4" }, [
        el("h2", { className: "mb-0", textContent: plan.name }),
        isRecommended ? el("span", { className: "badge badge-blue", textContent: "Best Value" }) : null,
      ]),
      el("div", { className: "mb-4" }, [
        el("span", { className: "price-amount", textContent: formatMoney(plan.price_cents, plan.currency) }),
        el("span", { className: "price-period", textContent: ` / ${plan.interval}` }),
      ]),
      el("p", { textContent: plan.description || "" }),
      featureUl,
      el("div", { style: "margin-top: auto;" }, [
        el("a", {
          className: `btn btn-block ${isRecommended ? "btn-primary" : "btn-secondary"}`,
          href: ctaHref,
          textContent: "Subscribe",
        }),
      ]),
    ]);
    grid.append(card);
  }
}

async function initPricing() {
  renderLoadingSkeleton(grid, 2);

  if (supabase) {
    try {
      const { data } = await supabase.auth.getSession();
      isLoggedIn = Boolean(data?.session?.user);
    } catch {
      isLoggedIn = false;
    }
  }

  try {
    const { data, isPreviewFallback } = await fetchActivePlans();
    plans = data;
    if (isPreviewFallback) {
      showAlert(
        notice,
        "Showing sample plans because Supabase is not configured yet in js/config.js.",
        "info"
      );
    }
    renderPlans();
  } catch (err) {
    renderErrorState(grid, err.message || "Could not load pricing plans.", initPricing);
  }
}

btnAll.addEventListener("click", () => setToggleState("all"));
btnMonth.addEventListener("click", () => setToggleState("month"));
btnYear.addEventListener("click", () => setToggleState("year"));

initPricing();
