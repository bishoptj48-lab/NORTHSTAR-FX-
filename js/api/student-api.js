/**
 * Student Portal API helpers.
 * All queries rely on Supabase RLS and server-side RPCs/Edge Functions.
 */

import { supabase } from "../supabase-client.js";
import { CONFIG } from "../config.js";

/**
 * Fetch published courses, modules, safe syllabus lessons, and current user's progress.
 */
export async function fetchStudentCoursesWithProgress(userId) {
  const [coursesRes, modulesRes, syllabusRes, progressRes] = await Promise.all([
    supabase
      .from("courses")
      .select("id, title, slug, description, level, sort_order")
      .eq("is_published", true)
      .is("deleted_at", null)
      .order("sort_order", { ascending: true }),
    supabase.from("modules").select("id, course_id, title, sort_order").order("sort_order"),
    supabase
      .from("public_lesson_syllabus")
      .select("id, module_id, title, duration_seconds, is_free_preview, is_published, sort_order")
      .order("sort_order"),
    supabase.from("lesson_progress").select("lesson_id, completed, updated_at").eq("user_id", userId),
  ]);

  if (coursesRes.error) throw coursesRes.error;
  if (modulesRes.error) throw modulesRes.error;
  if (syllabusRes.error) throw syllabusRes.error;
  if (progressRes.error) throw progressRes.error;

  const progressMap = new Map((progressRes.data || []).map((p) => [p.lesson_id, p]));
  const lessons = syllabusRes.data || [];
  const modules = modulesRes.data || [];

  return (coursesRes.data || []).map((course) => {
    const courseModules = modules
      .filter((m) => m.course_id === course.id)
      .map((m) => ({
        ...m,
        lessons: lessons.filter((l) => l.module_id === m.id),
      }));

    const publishedLessons = courseModules.flatMap((m) => m.lessons).filter((l) => l.is_published);
    const completedCount = publishedLessons.filter((l) => progressMap.get(l.id)?.completed).length;
    const totalCount = publishedLessons.length;
    const percent = totalCount > 0 ? Math.round((completedCount / totalCount) * 100) : 0;

    // Pick next incomplete published lesson, or first published lesson
    const nextLesson =
      publishedLessons.find((l) => !progressMap.get(l.id)?.completed) || publishedLessons[0] || null;

    return {
      ...course,
      modules: courseModules,
      completedCount,
      totalCount,
      percent,
      nextLesson,
    };
  });
}

/**
 * Fetch latest announcements and upcoming live sessions for student dashboard.
 */
export async function fetchDashboardExtras(userId) {
  const [annRes, liveRes, payRes] = await Promise.all([
    supabase
      .from("announcements")
      .select("id, title, body, published_at")
      .order("published_at", { ascending: false })
      .limit(4),
    supabase
      .from("student_live_sessions")
      .select("*")
      .in("status", ["scheduled", "live"])
      .order("starts_at", { ascending: true })
      .limit(3),
    supabase
      .from("payments")
      .select("id, status, payment_reference, reject_reason, created_at")
      .eq("user_id", userId)
      .order("created_at", { ascending: false })
      .limit(1),
  ]);

  if (annRes.error) throw annRes.error;
  if (liveRes.error) throw liveRes.error;
  if (payRes.error) throw payRes.error;

  return {
    announcements: annRes.data || [],
    upcomingSessions: liveRes.data || [],
    latestPayment: (payRes.data || [])[0] || null,
  };
}

/**
 * Load full lesson payload if authorized by RLS.
 * Returns { authorized: false, syllabusInfo } if RLS hides paid lesson content.
 */
export async function fetchLessonDetail(lessonId, userId) {
  // Always fetch safe syllabus metadata first so we know the lesson exists & its module
  const { data: syllabusItem, error: sylErr } = await supabase
    .from("public_lesson_syllabus")
    .select("id, module_id, title, duration_seconds, is_free_preview, is_published, sort_order")
    .eq("id", lessonId)
    .maybeSingle();

  if (sylErr) throw sylErr;
  if (!syllabusItem) return { notFound: true };

  // Fetch sibling syllabus lessons for sidebar + prev/next navigation
  const { data: modRow } = await supabase
    .from("modules")
    .select("id, course_id, title")
    .eq("id", syllabusItem.module_id)
    .maybeSingle();

  const { data: allCourseModules } = modRow
    ? await supabase
        .from("modules")
        .select("id, title, sort_order")
        .eq("course_id", modRow.course_id)
        .order("sort_order")
    : { data: [] };

  const modIds = (allCourseModules || []).map((m) => m.id);
  const { data: allSyllabusLessons } =
    modIds.length > 0
      ? await supabase
          .from("public_lesson_syllabus")
          .select("id, module_id, title, duration_seconds, is_free_preview, is_published, sort_order")
          .in("module_id", modIds)
          .order("sort_order")
      : { data: [] };

  // Attempt to read protected lesson row (RLS returns null if unauthorized).
  // Omit stream_video_id so raw Cloudflare Video UIDs never reach the browser.
  const { data: lessonRow, error: lessonErr } = await supabase
    .from("lessons")
    .select("id, module_id, title, description, duration_seconds, notes_markdown, audio_path, is_free_preview, is_published")
    .eq("id", lessonId)
    .maybeSingle();

  if (lessonErr) throw lessonErr;

  if (!lessonRow) {
    return {
      notFound: false,
      authorized: false,
      syllabusItem,
      courseModules: allCourseModules || [],
      courseLessons: allSyllabusLessons || [],
    };
  }

  const [resRows, progressRow, quizRow] = await Promise.all([
    supabase.from("lesson_resources").select("id, type, title, storage_path").eq("lesson_id", lessonId),
    supabase
      .from("lesson_progress")
      .select("completed, last_position_seconds")
      .eq("user_id", userId)
      .eq("lesson_id", lessonId)
      .maybeSingle(),
    supabase.from("quizzes").select("id, title, pass_mark").eq("lesson_id", lessonId).maybeSingle(),
  ]);

  return {
    notFound: false,
    authorized: true,
    lesson: lessonRow,
    resources: resRows.data || [],
    progress: progressRow.data || { completed: false, last_position_seconds: 0 },
    quiz: quizRow.data || null,
    courseModules: allCourseModules || [],
    courseLessons: allSyllabusLessons || [],
  };
}

/**
 * Request a short-lived Cloudflare Stream playback token from the Edge Function.
 */
export async function requestLessonPlaybackToken(lessonId) {
  const { data, error } = await supabase.functions.invoke("get-lesson-playback", {
    body: { lesson_id: lessonId },
  });
  if (error) throw error;
  return data;
}

/**
 * Get a short-lived signed URL for a private lesson resource (PDF or audio).
 */
export async function getLessonResourceSignedUrl(storagePath) {
  const { data, error } = await supabase.storage
    .from(CONFIG.STORAGE_BUCKETS.LESSON_RESOURCES)
    .createSignedUrl(storagePath, 300);
  if (error) throw error;
  return data.signedUrl;
}

/**
 * Mark or unmark a lesson as completed.
 */
export async function setLessonCompleted(userId, lessonId, completed) {
  const { error } = await supabase.from("lesson_progress").upsert(
    {
      user_id: userId,
      lesson_id: lessonId,
      completed,
    },
    { onConflict: "user_id,lesson_id" }
  );
  if (error) throw error;
}

/**
 * Lesson Comments (Discussions)
 */
export async function fetchLessonComments(lessonId) {
  const { data: comments, error } = await supabase
    .from("lesson_comments")
    .select("id, lesson_id, user_id, parent_id, body, created_at, updated_at")
    .eq("lesson_id", lessonId)
    .eq("is_hidden", false)
    .order("created_at", { ascending: true });

  if (error) throw error;
  const rows = comments || [];
  const userIds = [...new Set(rows.map((c) => c.user_id))];

  let authorMap = new Map();
  if (userIds.length > 0) {
    const { data: authors } = await supabase
      .from("public_comment_authors")
      .select("id, full_name, role, avatar_url")
      .in("id", userIds);
    authorMap = new Map((authors || []).map((a) => [a.id, a]));
  }

  return rows.map((c) => ({
    ...c,
    author: authorMap.get(c.user_id) || { full_name: "Student", role: "student" },
  }));
}

export async function postLessonComment({ lessonId, userId, parentId = null, body }) {
  const { data, error } = await supabase
    .from("lesson_comments")
    .insert({
      lesson_id: lessonId,
      user_id: userId,
      parent_id: parentId,
      body,
    })
    .select()
    .single();
  if (error) throw error;
  return data;
}

export async function editLessonComment(commentId, body) {
  const { error } = await supabase
    .from("lesson_comments")
    .update({ body })
    .eq("id", commentId);
  if (error) throw error;
}

export async function deleteLessonComment(commentId) {
  const { error } = await supabase.from("lesson_comments").delete().eq("id", commentId);
  if (error) throw error;
}

export async function reportLessonComment({ commentId, reporterId, reason }) {
  const { error } = await supabase.from("comment_reports").insert({
    comment_id: commentId,
    reporter_id: reporterId,
    reason,
  });
  if (error) throw error;
}

/**
 * Quizzes
 */
export async function fetchQuizForStudent(quizId, userId) {
  const [quizRes, questionsRes, attemptsRes] = await Promise.all([
    supabase.from("quizzes").select("id, lesson_id, title, pass_mark").eq("id", quizId).maybeSingle(),
    supabase
      .from("student_quiz_questions")
      .select("id, quiz_id, question, options, sort_order")
      .eq("quiz_id", quizId)
      .order("sort_order"),
    supabase
      .from("quiz_attempts")
      .select("id, score, passed, created_at")
      .eq("user_id", userId)
      .eq("quiz_id", quizId)
      .order("created_at", { ascending: false })
      .limit(5),
  ]);

  if (quizRes.error) throw quizRes.error;
  if (questionsRes.error) throw questionsRes.error;
  if (attemptsRes.error) throw attemptsRes.error;

  return {
    quiz: quizRes.data,
    questions: questionsRes.data || [],
    attempts: attemptsRes.data || [],
  };
}

export async function submitQuizAttempt(quizId, answersObj) {
  const { data, error } = await supabase.rpc("submit_quiz_attempt", {
    p_quiz_id: quizId,
    p_answers: answersObj,
  });
  if (error) throw error;
  return data;
}

/**
 * Billing & Manual Checkout
 */
export async function fetchBillingOverview(userId) {
  const [subsRes, paysRes, plansRes] = await Promise.all([
    supabase
      .from("subscriptions")
      .select("*, subscription_plans(name, price_cents, currency, interval)")
      .eq("user_id", userId)
      .order("created_at", { ascending: false }),
    supabase
      .from("payments")
      .select("*, subscription_plans(name)")
      .eq("user_id", userId)
      .order("created_at", { ascending: false }),
    supabase
      .from("subscription_plans")
      .select("*")
      .eq("is_active", true)
      .order("sort_order"),
  ]);

  if (subsRes.error) throw subsRes.error;
  if (paysRes.error) throw paysRes.error;
  if (plansRes.error) throw plansRes.error;

  return {
    subscriptions: subsRes.data || [],
    payments: paysRes.data || [],
    plans: plansRes.data || [],
  };
}

export async function fetchPaymentInstructions() {
  const { data, error } = await supabase
    .from("site_settings")
    .select("value")
    .eq("key", "payment_instructions")
    .maybeSingle();
  if (error) throw error;
  return data?.value || {};
}

export async function uploadPaymentProof(userId, file) {
  const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, "_");
  const path = `${userId}/${Date.now()}-${safeName}`;
  const { error } = await supabase.storage
    .from(CONFIG.STORAGE_BUCKETS.PAYMENT_PROOFS)
    .upload(path, file, { upsert: false });
  if (error) throw error;
  return path;
}

export async function submitManualPayment({ planId, txReference, paymentReference, method, note, proofPath }) {
  const { data, error } = await supabase.rpc("submit_manual_payment", {
    p_plan_id: planId,
    p_provider_reference: txReference,
    p_payment_reference: paymentReference,
    p_method: method,
    p_note: note,
    p_proof_path: proofPath,
  });
  if (error) throw error;
  return data;
}

/**
 * Live Classes, Certificates, Profile, Support
 */
export async function fetchStudentLiveSessions() {
  const { data, error } = await supabase
    .from("student_live_sessions")
    .select("*")
    .order("starts_at", { ascending: true });
  if (error) throw error;
  return data || [];
}

export async function fetchLiveJoinUrl(sessionId) {
  const { data, error } = await supabase.rpc("get_live_session_join_url", {
    p_session_id: sessionId,
  });
  if (error) throw error;
  return data;
}

export async function fetchStudentCertificates(userId) {
  const { data, error } = await supabase
    .from("certificates")
    .select("*, courses(title)")
    .eq("user_id", userId)
    .is("revoked_at", null)
    .order("issued_at", { ascending: false });
  if (error) throw error;
  return data || [];
}

export async function updateOwnProfile(userId, updates) {
  const { error } = await supabase
    .from("profiles")
    .update({
      full_name: updates.full_name,
      country: updates.country,
      timezone: updates.timezone,
    })
    .eq("id", userId);
  if (error) throw error;
}

export async function fetchOwnSupportTickets(userId) {
  const { data, error } = await supabase
    .from("support_tickets")
    .select("*, support_replies(id, body, created_at, user_id)")
    .eq("user_id", userId)
    .order("created_at", { ascending: false });
  if (error) throw error;
  return data || [];
}

export async function createSupportTicket({ userId, subject, body }) {
  const { data: ticket, error: tErr } = await supabase
    .from("support_tickets")
    .insert({ user_id: userId, subject })
    .select()
    .single();
  if (tErr) throw tErr;

  const { error: rErr } = await supabase
    .from("support_replies")
    .insert({ ticket_id: ticket.id, user_id: userId, body });
  if (rErr) throw rErr;

  return ticket;
}

export async function replyOwnSupportTicket({ ticketId, userId, body }) {
  const { error } = await supabase
    .from("support_replies")
    .insert({ ticket_id: ticketId, user_id: userId, body });
  if (error) throw error;
}
