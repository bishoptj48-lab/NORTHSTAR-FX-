/**
 * Shared layout components:
 * - Public header & footer (with mandatory .risk-notice)
 * - Student academy sidebar & topbar
 * - Admin sidebar & topbar
 * Keeping these in one module means navigation updates happen in one place.
 */

import { qs, el, clearEl } from "./ui.js";

/**
 * Determine path prefix back to the site root ("", "../").
 * @returns {string}
 */
export function getBasePrefix() {
  const path = window.location.pathname.replace(/\\/g, "/");
  if (path.includes("/app/") || path.includes("/admin/")) {
    return "../";
  }
  return "";
}

/**
 * Return the current filename (e.g. "courses.html").
 * @returns {string}
 */
function getCurrentPage() {
  const clean = window.location.pathname.replace(/\\/g, "/").split("/").pop();
  return clean || "index.html";
}

/**
 * Build and inject the shared public header and wire mobile menu toggle.
 * @param {object} [options]
 * @param {object|null} [options.user]
 * @param {object|null} [options.profile]
 */
export function renderPublicHeader(options = {}) {
  const header = qs("#site-header");
  if (!header) return;
  const prefix = getBasePrefix();
  const current = getCurrentPage();
  const { user = null, profile = null } = options;

  const navItems = [
    { href: `${prefix}index.html`, label: "Home", page: "index.html" },
    { href: `${prefix}courses.html`, label: "Courses", page: "courses.html" },
    { href: `${prefix}pricing.html`, label: "Pricing", page: "pricing.html" },
    { href: `${prefix}about.html`, label: "About", page: "about.html" },
    { href: `${prefix}faq.html`, label: "FAQ", page: "faq.html" },
    { href: `${prefix}contact.html`, label: "Contact", page: "contact.html" },
  ];

  const brand = el("a", { className: "brand", href: `${prefix}index.html` }, [
    el("img", { src: `${prefix}images/logo-icon.svg`, alt: "", width: "34", height: "34" }),
    el("span", { textContent: "NorthStar FX" }),
  ]);

  const navList = el("ul", { className: "nav-links" });
  const mobileList = el("ul");

  for (const item of navItems) {
    const isCurrent = current === item.page ? "page" : null;
    navList.append(
      el("li", {}, [
        el("a", { href: item.href, textContent: item.label, "aria-current": isCurrent }),
      ])
    );
    mobileList.append(
      el("li", {}, [
        el("a", { href: item.href, textContent: item.label, "aria-current": isCurrent }),
      ])
    );
  }

  const desktopActions = el("div", { className: "nav-actions" });
  const mobileActions = el("div", { className: "mobile-menu-actions" });

  const buildAuthButtons = (isMobile) => {
    const cls = isMobile ? "btn btn-block" : "btn btn-sm";
    if (user) {
      const target =
        profile && (profile.role === "admin" || profile.role === "super_admin")
          ? `${prefix}admin/index.html`
          : `${prefix}app/dashboard.html`;
      return [
        el("a", {
          className: `${cls} btn-primary`,
          href: target,
          textContent: "Go to Academy",
        }),
      ];
    }
    return [
      el("a", { className: `${cls} btn-ghost`, href: `${prefix}login.html`, textContent: "Log in" }),
      el("a", { className: `${cls} btn-primary`, href: `${prefix}register.html`, textContent: "Start learning" }),
    ];
  };

  desktopActions.append(...buildAuthButtons(false));
  mobileActions.append(...buildAuthButtons(true));

  const mobileMenu = el("div", { id: "mobile-menu", className: "mobile-menu" }, [
    mobileList,
    mobileActions,
  ]);

  const toggleBtn = el("button", {
    className: "nav-toggle",
    type: "button",
    "aria-expanded": "false",
    "aria-controls": "mobile-menu",
    "aria-label": "Toggle navigation menu",
    textContent: "☰",
    onClick: () => {
      const open = mobileMenu.classList.toggle("is-open");
      toggleBtn.setAttribute("aria-expanded", String(open));
    },
  });

  const inner = el("div", { className: "container header-inner" }, [
    brand,
    el("nav", { "aria-label": "Primary navigation" }, [navList]),
    desktopActions,
    toggleBtn,
  ]);

  clearEl(header);
  header.append(inner, mobileMenu);
}

/**
 * Create the mandatory risk notice node present on EVERY page footer.
 * @returns {HTMLElement}
 */
export function createRiskNoticeElement() {
  return el("div", { className: "risk-notice", role: "note", "aria-label": "Risk Disclosure" }, [
    el("strong", { textContent: "Risk Notice: " }),
    "Foreign exchange (forex) trading carries a high level of risk and may not be suitable for all investors. You could lose part or all of your invested capital. All courses, videos, notes, discussions, and live classes on NorthStar FX are strictly for ",
    el("strong", { textContent: "educational purposes only" }),
    " and do not constitute financial, investment, or trading advice. NorthStar FX is not a broker and does not execute trades or manage funds.",
  ]);
}

/**
 * Build and inject the shared public footer (including mandatory .risk-notice).
 */
export function renderPublicFooter() {
  const footer = qs("#site-footer");
  if (!footer) return;
  const prefix = getBasePrefix();

  const makeCol = (heading, links) => {
    const ul = el("ul", { className: "footer-links" });
    for (const l of links) {
      ul.append(el("li", {}, [el("a", { href: `${prefix}${l.href}`, textContent: l.label })]));
    }
    return el("div", {}, [
      el("div", { className: "footer-heading", textContent: heading }),
      ul,
    ]);
  };

  const brandCol = el("div", {}, [
    el("a", { className: "brand mb-4", href: `${prefix}index.html` }, [
      el("img", { src: `${prefix}images/logo-icon.svg`, alt: "", width: "30", height: "30" }),
      el("span", { textContent: "NorthStar FX" }),
    ]),
    el("p", {
      className: "text-sm mt-2",
      textContent: "Learn forex. Trade smarter. Structured online forex education for learners worldwide.",
    }),
  ]);

  const grid = el("div", { className: "footer-grid" }, [
    brandCol,
    makeCol("Academy", [
      { href: "courses.html", label: "Courses" },
      { href: "pricing.html", label: "Pricing" },
      { href: "about.html", label: "About Us" },
      { href: "faq.html", label: "FAQ" },
    ]),
    makeCol("Support", [
      { href: "contact.html", label: "Contact Us" },
      { href: "login.html", label: "Student Login" },
      { href: "register.html", label: "Create Account" },
    ]),
    makeCol("Legal", [
      { href: "terms.html", label: "Terms of Service" },
      { href: "privacy.html", label: "Privacy Policy" },
      { href: "refund.html", label: "Refund Policy" },
      { href: "risk.html", label: "Risk Disclosure" },
    ]),
  ]);

  const bottom = el("div", { className: "footer-bottom" }, [
    el("span", { textContent: `© ${new Date().getFullYear()} NorthStar FX. All rights reserved.` }),
    el("span", { textContent: "Educational content only. Not financial advice." }),
  ]);

  const container = el("div", { className: "container" }, [
    grid,
    createRiskNoticeElement(),
    bottom,
  ]);

  clearEl(footer);
  footer.append(container);
}

/**
 * Render the compact footer (with mandatory .risk-notice) used inside app/ and admin/.
 */
export function renderAppFooter() {
  const footer = qs("#app-footer");
  if (!footer) return;
  const prefix = getBasePrefix();
  const container = el("div", { className: "container" }, [
    createRiskNoticeElement(),
    el("div", { className: "footer-bottom" }, [
      el("span", { textContent: `© ${new Date().getFullYear()} NorthStar FX — Educational content only. Not financial advice.` }),
      el("span", {}, [
        el("a", { href: `${prefix}about.html`, textContent: "About" }),
        " · ",
        el("a", { href: `${prefix}courses.html`, textContent: "Courses" }),
        " · ",
        el("a", { href: `${prefix}pricing.html`, textContent: "Pricing" }),
        " · ",
        el("a", { href: `${prefix}faq.html`, textContent: "FAQ" }),
        " · ",
        el("a", { href: `${prefix}contact.html`, textContent: "Contact" }),
        " · ",
        el("a", { href: `${prefix}terms.html`, textContent: "Terms" }),
        " · ",
        el("a", { href: `${prefix}privacy.html`, textContent: "Privacy" }),
        " · ",
        el("a", { href: `${prefix}refund.html`, textContent: "Refund" }),
        " · ",
        el("a", { href: `${prefix}risk.html`, textContent: "Risk Disclosure" }),
      ]),
    ]),
  ]);
  clearEl(footer);
  footer.append(container);
}

/**
 * Render Student or Admin sidebar & topbar inside .app-shell.
 * @param {"student"|"admin"} mode
 * @param {object} context
 * @param {object} context.profile
 * @param {Function} context.onSignOut
 * @param {Function} [context.onSearch]
 */
export function renderAppChrome(mode, { profile, onSignOut, onSearch } = {}) {
  const sidebar = qs("#app-sidebar");
  const topbar = qs("#app-topbar");
  const backdrop = qs("#sidebar-backdrop");
  const current = getCurrentPage();
  const prefix = getBasePrefix();

  const studentLinks = [
    { href: "dashboard.html", label: "Dashboard" },
    { href: "my-courses.html", label: "My Courses" },
    { href: "live.html", label: "Live Classes" },
    { href: "certificates.html", label: "Certificates" },
    { href: "billing.html", label: "Billing & Plan" },
    { href: "checkout.html", label: "Checkout" },
    { href: "profile.html", label: "Profile" },
    { href: "support.html", label: "Support" },
  ];

  const adminLinks = [
    { href: "index.html", label: "Overview" },
    { href: "payments.html", label: "Payments" },
    { href: "subscriptions.html", label: "Subscriptions" },
    { href: "courses.html", label: "Courses & Modules" },
    { href: "lesson-edit.html", label: "Lesson Editor" },
    { href: "plans.html", label: "Plans" },
    { href: "users.html", label: "Users" },
    { href: "live.html", label: "Live Sessions" },
    { href: "announcements.html", label: "Announcements" },
    { href: "comments.html", label: "Comments & Reports" },
    { href: "certificates.html", label: "Certificates" },
    { href: "support.html", label: "Support & Contact" },
    { href: "settings.html", label: "Settings" },
  ];

  const links = mode === "admin" ? adminLinks : studentLinks;

  const closeSidebar = () => {
    sidebar?.classList.remove("is-open");
    backdrop?.classList.remove("is-open");
  };

  if (backdrop) {
    backdrop.addEventListener("click", closeSidebar);
  }

  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && sidebar?.classList.contains("is-open")) {
      closeSidebar();
    }
  });

  if (sidebar) {
    clearEl(sidebar);

    const header = el("div", { className: "sidebar-header" }, [
      el("a", { className: "brand", href: `${prefix}index.html` }, [
        el("img", { src: `${prefix}images/logo-icon.svg`, alt: "", width: "28", height: "28" }),
        el("span", { textContent: mode === "admin" ? "NorthStar Admin" : "NorthStar FX" }),
      ]),
      el("button", {
        type: "button",
        className: "btn btn-ghost btn-sm sidebar-close-btn",
        "aria-label": "Close sidebar",
        textContent: "✕",
        onClick: closeSidebar,
      }),
    ]);

    const nav = el("nav", { className: "sidebar-nav", "aria-label": `${mode} navigation` });
    for (const item of links) {
      nav.append(
        el("a", {
          className: "sidebar-link",
          href: item.href,
          "aria-current": current === item.href ? "page" : null,
          textContent: item.label,
        })
      );
    }

    // Add Back to website link and role switch link
    nav.append(el("hr"));
    nav.append(
      el("a", {
        className: "sidebar-link",
        href: `${prefix}index.html`,
        textContent: "← Back to website",
      })
    );

    if (mode === "student" && profile && (profile.role === "admin" || profile.role === "super_admin")) {
      nav.append(
        el("a", {
          className: "sidebar-link",
          href: `${prefix}admin/index.html`,
          textContent: "Admin Console →",
        })
      );
    } else if (mode === "admin") {
      nav.append(
        el("a", {
          className: "sidebar-link",
          href: `${prefix}app/dashboard.html`,
          textContent: "Student View →",
        })
      );
    }

    const footer = el("div", { className: "sidebar-footer stack-sm" }, [
      el("div", { className: "text-sm text-silver", textContent: profile?.full_name || profile?.email || "Account" }),
      el("div", { className: "text-xs text-muted", textContent: profile?.role ? `Role: ${profile.role}` : "" }),
      el("button", {
        type: "button",
        className: "btn btn-ghost btn-sm btn-block",
        textContent: "Log out",
        onClick: () => {
          if (typeof onSignOut === "function") onSignOut();
        },
      }),
    ]);

    sidebar.append(header, nav, footer);
  }

  if (topbar) {
    clearEl(topbar);
    const left = el("div", { className: "flex items-center gap-3", style: "flex: 1; min-width: 0;" }, [
      el("button", {
        type: "button",
        className: "btn btn-secondary btn-sm sidebar-toggle-btn",
        "aria-label": "Open navigation menu",
        textContent: "☰ Menu",
        onClick: () => {
          sidebar?.classList.add("is-open");
          backdrop?.classList.add("is-open");
        },
      }),
    ]);

    if (typeof onSearch === "function") {
      const searchInput = el("input", {
        type: "search",
        className: "form-input",
        placeholder: "Search courses or lessons...",
        "aria-label": "Search courses or lessons",
        style: "max-width: 280px;",
        onInput: (e) => onSearch(e.target.value),
      });
      left.append(searchInput);
    } else {
      left.append(
        el("span", {
          className: "text-sm text-muted",
          textContent: mode === "admin" ? "Admin Workspace" : "Student Academy",
        })
      );
    }

    const right = el("div", { className: "flex items-center gap-2" }, [
      el("a", {
        className: "btn btn-ghost btn-sm",
        href: `${prefix}courses.html`,
        textContent: "Catalog",
      }),
    ]);

    topbar.append(left, right);
  }

  renderAppFooter();
}
