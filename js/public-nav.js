/**
 * Progressive enhancement for public pages:
 * 1. Header and footer HTML already live in each page so nothing is ever blank.
 * 2. Wires the mobile "Menu" toggle (opens, closes, and closes after tapping a link).
 * 3. Updates auth buttons based on the live Supabase session and DB profile role:
 *    - Logged out (or Supabase unconfigured): Log in + Start learning
 *    - Logged in student: My Courses + Dashboard + Log out
 *    - Logged in admin: also Admin Panel (checked from DB, never localStorage)
 */

import { supabase, isSupabaseConfigured } from "./supabase-client.js";
import { qs, qsa, el, clearEl } from "./ui.js";

function wireMobileMenu() {
  const toggleBtn = qs(".nav-toggle");
  const mobileMenu = qs("#mobile-menu");
  if (!toggleBtn || !mobileMenu) return;

  const setOpen = (open) => {
    mobileMenu.classList.toggle("is-open", open);
    toggleBtn.setAttribute("aria-expanded", String(open));
  };

  toggleBtn.addEventListener("click", () => {
    const isOpen = mobileMenu.classList.contains("is-open");
    setOpen(!isOpen);
  });

  // Close menu after tapping any navigation link
  qsa("a", mobileMenu).forEach((link) => {
    link.addEventListener("click", () => setOpen(false));
  });

  // Close menu on Escape key
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && mobileMenu.classList.contains("is-open")) {
      setOpen(false);
      toggleBtn.focus();
    }
  });

  // Close menu when tapping outside the header
  document.addEventListener("click", (e) => {
    if (mobileMenu.classList.contains("is-open")) {
      const header = qs("#site-header");
      if (header && !header.contains(e.target)) {
        setOpen(false);
      }
    }
  });
}

function renderAuthButtons(container, { isMobile, isAdmin }) {
  if (!container) return;
  const cls = isMobile ? "btn btn-block" : "btn btn-sm";
  clearEl(container);

  if (isAdmin) {
    container.append(
      el("a", {
        className: `${cls} btn-secondary`,
        href: "admin/index.html",
        textContent: "Admin Panel",
      })
    );
  }

  container.append(
    el("a", {
      className: `${cls} btn-ghost`,
      href: "app/my-courses.html",
      textContent: "My Courses",
    }),
    el("a", {
      className: `${cls} btn-primary`,
      href: "app/dashboard.html",
      textContent: "Dashboard",
    }),
    el("button", {
      type: "button",
      className: `${cls} btn-secondary`,
      textContent: "Log out",
      onClick: async () => {
        if (supabase) {
          await supabase.auth.signOut().catch(() => {});
        }
        window.location.reload();
      },
    })
  );
}

function showUnconfiguredNoticeIfTargetExists() {
  if (isSupabaseConfigured()) return;
  const slot = qs("[data-supabase-notice]");
  if (!slot) return;
  clearEl(slot);
  slot.append(
    el("div", {
      className: "alert alert-info",
      role: "status",
      textContent: "Supabase is not connected yet. See docs/SETUP.md.",
    })
  );
}

async function initPublicNav() {
  wireMobileMenu();
  showUnconfiguredNoticeIfTargetExists();

  // Update footer copyright year if present
  const yearEl = qs("[data-year]");
  if (yearEl) {
    yearEl.textContent = String(new Date().getFullYear());
  }

  if (!isSupabaseConfigured() || !supabase) return;

  try {
    const { data } = await supabase.auth.getSession();
    const user = data?.session?.user;
    if (!user) return;

    const { data: profile } = await supabase
      .from("profiles")
      .select("role, status")
      .eq("id", user.id)
      .maybeSingle();

    if (profile?.status === "suspended") {
      await supabase.auth.signOut().catch(() => {});
      return;
    }

    const isAdmin = profile?.role === "admin" || profile?.role === "super_admin";
    renderAuthButtons(qs("[data-auth-nav]"), { isMobile: false, isAdmin });
    renderAuthButtons(qs("[data-auth-nav-mobile]"), { isMobile: true, isAdmin });
  } catch {
    // Silently keep default logged-out buttons if session lookup fails
  }
}

initPublicNav();
