/**
 * Lightweight script for public pages to render shared header/footer
 * and adapt the header CTA if a session already exists.
 */

import { renderPublicHeader, renderPublicFooter } from "./components.js";
import { supabase } from "./supabase-client.js";

async function initPublicChrome() {
  // Render immediately so navigation is usable right away
  renderPublicHeader();
  renderPublicFooter();

  if (!supabase) return;

  try {
    const { data } = await supabase.auth.getSession();
    const user = data?.session?.user || null;
    if (!user) return;

    const { data: profile } = await supabase
      .from("profiles")
      .select("role")
      .eq("id", user.id)
      .maybeSingle();

    renderPublicHeader({ user, profile });
  } catch {
    // Public pages remain usable even if auth check fails
  }
}

initPublicChrome();
