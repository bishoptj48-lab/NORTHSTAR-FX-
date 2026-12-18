/**
 * Public API queries for unauthenticated visitors:
 * - Published courses
 * - Single course + syllabus (titles & preview flags only, NEVER paid notes/video IDs)
 * - Active subscription plans
 * - Contact form submission
 */

import { supabase, isSupabaseConfigured } from "../supabase-client.js";

// Read-only catalog preview used ONLY when js/config.js has placeholder keys
// so the public UI can be inspected locally before Supabase is connected.
const PREVIEW_COURSES = [
  {
    id: "preview-1",
    slug: "forex-fundamentals",
    title: "Forex Fundamentals",
    level: "beginner",
    description: "Learn how currency markets work, how currency pairs are quoted, and how pips, lots, and spreads operate.",
    modules: [
      {
        id: "m1",
        title: "Introduction to Forex",
        sort_order: 1,
        lessons: [
          { id: "l1", title: "What Is the Foreign Exchange Market?", is_free_preview: true, is_published: true, duration_seconds: 420 },
          { id: "l2", title: "Coming soon: Market Sessions and Liquidity", is_free_preview: false, is_published: false, duration_seconds: 0 },
        ],
      },
      {
        id: "m2",
        title: "Currency Pairs",
        sort_order: 2,
        lessons: [
          { id: "l3", title: "Coming soon: Major, Minor, and Exotic Pairs", is_free_preview: false, is_published: false, duration_seconds: 0 },
          { id: "l4", title: "Coming soon: Base vs Quote Currency", is_free_preview: false, is_published: false, duration_seconds: 0 },
        ],
      },
      {
        id: "m3",
        title: "Pips and Spreads",
        sort_order: 3,
        lessons: [
          { id: "l5", title: "Coming soon: Calculating Pips and Position Size", is_free_preview: false, is_published: false, duration_seconds: 0 },
          { id: "l6", title: "Coming soon: Understanding Bid, Ask, and Spread", is_free_preview: false, is_published: false, duration_seconds: 0 },
        ],
      },
    ],
  },
  {
    id: "preview-2",
    slug: "technical-analysis",
    title: "Technical Analysis",
    level: "intermediate",
    description: "Read candlestick charts, map support and resistance levels, and interpret common technical indicators responsibly.",
    modules: [
      { id: "m4", title: "Reading Charts", sort_order: 1, lessons: [{ id: "l7", title: "Coming soon: Candlestick Anatomy", is_free_preview: false, is_published: false }] },
      { id: "m5", title: "Support and Resistance", sort_order: 2, lessons: [{ id: "l8", title: "Coming soon: Key Market Zones", is_free_preview: false, is_published: false }] },
      { id: "m6", title: "Indicators", sort_order: 3, lessons: [{ id: "l9", title: "Coming soon: Moving Averages and RSI", is_free_preview: false, is_published: false }] },
    ],
  },
  {
    id: "preview-3",
    slug: "trading-strategies",
    title: "Trading Strategies",
    level: "advanced",
    description: "Understand how structured, rule-based trading plans are researched, journaled, and reviewed.",
    modules: [
      { id: "m7", title: "Building Strategies", sort_order: 1, lessons: [{ id: "l10", title: "Coming soon: Defining Entry and Exit Rules", is_free_preview: false, is_published: false }] },
      { id: "m8", title: "Market Analysis", sort_order: 2, lessons: [{ id: "l11", title: "Coming soon: Multi-Timeframe Context", is_free_preview: false, is_published: false }] },
    ],
  },
  {
    id: "preview-4",
    slug: "trading-psychology-and-risk",
    title: "Trading Psychology and Risk",
    level: "all",
    description: "Build emotional discipline, realistic expectations, and strict risk-per-position habits.",
    modules: [
      { id: "m9", title: "Discipline", sort_order: 1, lessons: [{ id: "l12", title: "Coming soon: Following Your Written Plan", is_free_preview: false, is_published: false }] },
      { id: "m10", title: "Emotional Control", sort_order: 2, lessons: [{ id: "l13", title: "Coming soon: Handling Losses Calmly", is_free_preview: false, is_published: false }] },
      { id: "m11", title: "Risk Management", sort_order: 3, lessons: [{ id: "l14", title: "Coming soon: The 1% Risk Framework", is_free_preview: false, is_published: false }] },
    ],
  },
];

const PREVIEW_PLANS = [
  {
    id: "plan-monthly",
    name: "Monthly Plan",
    description: "Sample plan (editable in admin). Flexible month-to-month access to all forex courses and live Q&A.",
    price_cents: 2900,
    currency: "USD",
    interval: "month",
    is_recommended: false,
    features: [
      "All 4 core forex courses",
      "Video, audio briefings & PDF guides",
      "Lesson quizzes & discussions",
      "Weekly live educational classes",
    ],
  },
  {
    id: "plan-quarter",
    name: "3-Month Plan",
    description: "Sample plan (editable in admin). Three continuous months of structured forex study.",
    price_cents: 7900,
    currency: "USD",
    interval: "quarter",
    is_recommended: true,
    features: [
      "Everything in Monthly Plan",
      "3 continuous months of access",
      "Lesson quizzes & explanations",
      "Weekly live educational classes",
    ],
  },
  {
    id: "plan-yearly",
    name: "Yearly Plan",
    description: "Sample plan (editable in admin). Twelve full months of academy membership.",
    price_cents: 29000,
    currency: "USD",
    interval: "year",
    is_recommended: false,
    features: [
      "Everything in 3-Month Plan",
      "12 months full academy access",
      "Course completion certificates",
      "Priority Q&A in live classes",
    ],
  },
];

/**
 * Fetch all published, non-deleted courses ordered by sort_order.
 */
export async function fetchPublishedCourses() {
  if (!isSupabaseConfigured()) {
    return { data: PREVIEW_COURSES, isPreviewFallback: true };
  }
  const { data, error } = await supabase
    .from("courses")
    .select("id, title, slug, description, level, thumbnail_url, sort_order")
    .eq("is_published", true)
    .is("deleted_at", null)
    .order("sort_order", { ascending: true });

  if (error) throw error;
  return { data: data || [], isPreviewFallback: false };
}

/**
 * Fetch a single published course and its syllabus using the safe public
 * lesson_catalog view (which only exposes lesson titles, durations, and preview flag).
 * @param {string} slug
 */
export async function fetchCourseSyllabusBySlug(slug) {
  if (!isSupabaseConfigured()) {
    const found = PREVIEW_COURSES.find((c) => c.slug === slug) || null;
    return { data: found, isPreviewFallback: true };
  }

  const { data: course, error: courseError } = await supabase
    .from("courses")
    .select("id, title, slug, description, level, thumbnail_url")
    .eq("slug", slug)
    .eq("is_published", true)
    .is("deleted_at", null)
    .maybeSingle();

  if (courseError) throw courseError;
  if (!course) return { data: null, isPreviewFallback: false };

  const { data: modules, error: modError } = await supabase
    .from("modules")
    .select("id, title, sort_order")
    .eq("course_id", course.id)
    .order("sort_order", { ascending: true });

  if (modError) throw modError;

  const moduleIds = (modules || []).map((m) => m.id);
  let lessons = [];
  if (moduleIds.length > 0) {
    // Public view/table exposes only safe syllabus fields (no stream_video_id or notes)
    const { data: lessonRows, error: lessonError } = await supabase
      .from("public_lesson_syllabus")
      .select("id, module_id, title, duration_seconds, is_free_preview, is_published, sort_order")
      .in("module_id", moduleIds)
      .order("sort_order", { ascending: true });

    if (lessonError) throw lessonError;
    lessons = lessonRows || [];
  }

  const modulesWithLessons = (modules || []).map((mod) => ({
    ...mod,
    lessons: lessons.filter((l) => l.module_id === mod.id),
  }));

  return {
    data: { ...course, modules: modulesWithLessons },
    isPreviewFallback: false,
  };
}

/**
 * Fetch active subscription plans ordered by sort_order.
 */
export async function fetchActivePlans() {
  if (!isSupabaseConfigured()) {
    return { data: PREVIEW_PLANS, isPreviewFallback: true };
  }

  const { data, error } = await supabase
    .from("subscription_plans")
    .select("id, name, description, price_cents, currency, interval, features, is_recommended, sort_order")
    .eq("is_active", true)
    .order("sort_order", { ascending: true });

  if (error) throw error;
  return { data: data || [], isPreviewFallback: false };
}

/**
 * Save a public contact form submission to contact_messages.
 * @param {{ name: string, email: string, subject: string, message: string }} payload
 */
export async function submitContactMessage(payload) {
  if (!isSupabaseConfigured()) {
    throw new Error("Supabase is not configured yet. Add your project URL and anon key in js/config.js.");
  }

  const { error } = await supabase.from("contact_messages").insert({
    name: payload.name,
    email: payload.email,
    subject: payload.subject,
    message: payload.message,
  });

  if (error) throw error;
}
