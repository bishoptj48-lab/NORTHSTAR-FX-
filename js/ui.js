/**
 * Shared UI helpers for DOM creation, form validation, loading states,
 * formatting, and safe plain-text / safe-markdown rendering.
 */

/**
 * Shorthand for document.querySelector.
 * @param {string} selector
 * @param {ParentNode} [root=document]
 * @returns {Element|null}
 */
export function qs(selector, root = document) {
  return root.querySelector(selector);
}

/**
 * Shorthand for document.querySelectorAll returning a real Array.
 * @param {string} selector
 * @param {ParentNode} [root=document]
 * @returns {Element[]}
 */
export function qsa(selector, root = document) {
  return Array.from(root.querySelectorAll(selector));
}

/**
 * Create a DOM element safely using textContent (never raw HTML strings).
 * @param {string} tag
 * @param {object} [attrs]
 * @param {Array<Node|string>} [children]
 * @returns {HTMLElement}
 */
export function el(tag, attrs = {}, children = []) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(attrs)) {
    if (value === null || value === undefined || value === false) continue;
    if (key === "className") {
      node.className = value;
    } else if (key === "dataset" && typeof value === "object") {
      for (const [dk, dv] of Object.entries(value)) {
        node.dataset[dk] = dv;
      }
    } else if (key.startsWith("on") && typeof value === "function") {
      node.addEventListener(key.slice(2).toLowerCase(), value);
    } else if (key === "textContent") {
      node.textContent = value;
    } else {
      node.setAttribute(key, String(value));
    }
  }
  for (const child of children) {
    if (child === null || child === undefined) continue;
    node.append(typeof child === "string" ? document.createTextNode(child) : child);
  }
  return node;
}

/**
 * Clear all child nodes from a container element.
 * @param {Element|null} container
 */
export function clearEl(container) {
  if (!container) return;
  while (container.firstChild) {
    container.removeChild(container.firstChild);
  }
}

/**
 * Toggle a button's loading state and protect against double submits.
 * @param {HTMLButtonElement|null} button
 * @param {boolean} isLoading
 * @param {string} [loadingText]
 */
export function setButtonLoading(button, isLoading, loadingText = "Please wait...") {
  if (!button) return;
  if (isLoading) {
    if (!button.dataset.originalText) {
      button.dataset.originalText = button.textContent.trim();
    }
    button.disabled = true;
    button.setAttribute("aria-busy", "true");
    clearEl(button);
    button.append(el("span", { className: "spinner", "aria-hidden": "true" }), " ", loadingText);
  } else {
    button.disabled = false;
    button.removeAttribute("aria-busy");
    button.textContent = button.dataset.originalText || "Submit";
  }
}

/**
 * Display an alert banner inside a target container.
 * @param {Element|null} container
 * @param {string} message
 * @param {"info"|"success"|"warning"|"danger"} [type="info"]
 */
export function showAlert(container, message, type = "info") {
  if (!container) return;
  clearEl(container);
  if (!message) return;
  const alertBox = el("div", {
    className: `alert alert-${type}`,
    role: type === "danger" ? "alert" : "status",
    textContent: message,
  });
  container.append(alertBox);
}

/**
 * Show an inline error under a specific form field.
 * @param {HTMLElement|null} field
 * @param {string} message
 */
export function setFieldError(field, message) {
  if (!field) return;
  const group = field.closest(".form-group") || field.parentElement;
  if (!group) return;
  const existing = group.querySelector(".form-error");
  if (existing) existing.remove();
  if (message) {
    field.setAttribute("aria-invalid", "true");
    group.append(el("div", { className: "form-error", textContent: message }));
  } else {
    field.removeAttribute("aria-invalid");
  }
}

/**
 * Clear all inline errors inside a form.
 * @param {HTMLFormElement} form
 */
export function clearFormErrors(form) {
  if (!form) return;
  qsa(".form-error", form).forEach((node) => node.remove());
  qsa("[aria-invalid]", form).forEach((node) => node.removeAttribute("aria-invalid"));
}

/**
 * Format cents into a currency string (e.g. 2900, "USD" -> "$29.00").
 * @param {number} cents
 * @param {string} [currency="USD"]
 * @returns {string}
 */
export function formatMoney(cents, currency = "USD") {
  const amount = Number(cents || 0) / 100;
  try {
    return new Intl.NumberFormat("en-US", {
      style: "currency",
      currency: currency || "USD",
    }).format(amount);
  } catch {
    return `${currency} ${amount.toFixed(2)}`;
  }
}

/**
 * Format an ISO timestamp in the user's local timezone (or a given timezone).
 * @param {string|Date} iso
 * @param {string} [timeZone]
 * @returns {string}
 */
export function formatDate(iso, timeZone) {
  if (!iso) return "—";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "—";
  const opts = {
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  };
  if (timeZone) opts.timeZone = timeZone;
  try {
    return new Intl.DateTimeFormat(undefined, opts).format(date);
  } catch {
    return date.toLocaleString();
  }
}

/**
 * Format date only (no time).
 * @param {string|Date} iso
 * @returns {string}
 */
export function formatShortDate(iso) {
  if (!iso) return "—";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "—";
  return new Intl.DateTimeFormat(undefined, {
    year: "numeric",
    month: "short",
    day: "numeric",
  }).format(date);
}

/**
 * Format duration in seconds to mm:ss.
 * @param {number} seconds
 * @returns {string}
 */
export function formatDuration(seconds) {
  const s = Math.max(0, Math.floor(Number(seconds || 0)));
  const mins = Math.floor(s / 60);
  const rem = s % 60;
  return `${mins}:${String(rem).padStart(2, "0")}`;
}

/**
 * Render a standard empty state inside a container.
 * @param {Element|null} container
 * @param {string} title
 * @param {string} message
 * @param {HTMLElement} [actionEl]
 */
export function renderEmptyState(container, title, message, actionEl = null) {
  clearEl(container);
  if (!container) return;
  const box = el("div", { className: "empty-state" }, [
    el("h3", { textContent: title }),
    el("p", { textContent: message }),
  ]);
  if (actionEl) box.append(actionEl);
  container.append(box);
}

/**
 * Render a standard error state with optional retry callback.
 * @param {Element|null} container
 * @param {string} message
 * @param {Function} [onRetry]
 */
export function renderErrorState(container, message, onRetry) {
  clearEl(container);
  if (!container) return;
  const box = el("div", { className: "alert alert-danger stack-sm" }, [
    el("div", { textContent: message || "Something went wrong while loading data." }),
  ]);
  if (typeof onRetry === "function") {
    box.append(
      el("button", {
        type: "button",
        className: "btn btn-secondary btn-sm",
        textContent: "Try again",
        onClick: onRetry,
      })
    );
  }
  container.append(box);
}

/**
 * Render skeleton loading placeholders inside a container.
 * @param {Element|null} container
 * @param {number} [rows=3]
 */
export function renderLoadingSkeleton(container, rows = 3) {
  clearEl(container);
  if (!container) return;
  const wrap = el("div", { className: "stack-sm", "aria-busy": "true", "aria-label": "Loading" });
  for (let i = 0; i < rows; i += 1) {
    wrap.append(el("div", { className: "skeleton", style: "height: 44px;" }));
  }
  container.append(wrap);
}

/**
 * Render simple Markdown (headings, paragraphs, lists, blockquotes, bold, code)
 * into safe DOM nodes without ever parsing raw HTML (prevents XSS).
 * @param {Element|null} container
 * @param {string} markdown
 */
export function renderSafeMarkdown(container, markdown) {
  clearEl(container);
  if (!container) return;
  const lines = String(markdown || "").split(/\r?\n/);
  let currentList = null;

  const appendInline = (parent, text) => {
    // Support `inline code` and **bold** safely using text nodes
    const parts = text.split(/(`[^`]+`|\*\*[^*]+\*\*)/g);
    for (const part of parts) {
      if (part.startsWith("`") && part.endsWith("`") && part.length > 2) {
        parent.append(el("code", { textContent: part.slice(1, -1) }));
      } else if (part.startsWith("**") && part.endsWith("**") && part.length > 4) {
        parent.append(el("strong", { textContent: part.slice(2, -2) }));
      } else if (part) {
        parent.append(document.createTextNode(part));
      }
    }
  };

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) {
      currentList = null;
      continue;
    }

    if (line.startsWith("- ") || line.startsWith("* ")) {
      if (!currentList) {
        currentList = el("ul");
        container.append(currentList);
      }
      const li = el("li");
      appendInline(li, line.slice(2));
      currentList.append(li);
      continue;
    }

    currentList = null;

    if (line.startsWith("### ")) {
      container.append(el("h3", { textContent: line.slice(4) }));
    } else if (line.startsWith("## ")) {
      container.append(el("h2", { textContent: line.slice(3) }));
    } else if (line.startsWith("# ")) {
      container.append(el("h2", { textContent: line.slice(2) }));
    } else if (line.startsWith("> ")) {
      const bq = el("blockquote");
      appendInline(bq, line.slice(2));
      container.append(bq);
    } else {
      const p = el("p");
      appendInline(p, line);
      container.append(p);
    }
  }
}

/**
 * Extract a URL search parameter cleanly.
 * @param {string} name
 * @returns {string|null}
 */
export function getQueryParam(name) {
  return new URLSearchParams(window.location.search).get(name);
}
