/**
 * Admin API helpers (all protected server-side by Supabase RLS and admin RPCs).
 */

import { supabase } from "../supabase-client.js";
import { CONFIG } from "../config.js";

/**
 * Fetch overview metrics, newest signups, and recent comments.
 */
export async function fetchAdminOverview() {
  const [statsRes, signupsRes, commentsRes] = await Promise.all([
    supabase.rpc("admin_get_overview_stats"),
    supabase
      .from("profiles")
      .select("id, full_name, email, role, status, created_at")
      .order("created_at", { ascending: false })
      .limit(6),
    supabase
      .from("lesson_comments")
      .select("id, body, is_hidden, created_at, profiles(full_name, email), lessons(title)")
      .order("created_at", { ascending: false })
      .limit(6),
  ]);

  if (statsRes.error) throw statsRes.error;
  if (signupsRes.error) throw signupsRes.error;
  if (commentsRes.error) throw commentsRes.error;

  return {
    stats: statsRes.data,
    signups: signupsRes.data || [],
    comments: commentsRes.data || [],
  };
}

/**
 * Fetch payments with user profile and plan info.
 */
export async function fetchPayments({ status = "all" } = {}) {
  let query = supabase
    .from("payments")
    .select("*, profiles!payments_user_id_fkey(full_name, email), subscription_plans(name, interval)")
    .order("created_at", { ascending: false });

  if (status && status !== "all") {
    query = query.eq("status", status);
  }

  const { data, error } = await query;
  if (error) throw error;
  return data || [];
}

/**
 * Approve a manual payment via SECURITY DEFINER RPC.
 */
export async function approvePayment(paymentId) {
  const { data, error } = await supabase.rpc("approve_payment_and_activate_subscription", {
    p_payment_id: paymentId,
  });
  if (error) throw error;
  return data;
}

/**
 * Reject a manual payment with a reason via SECURITY DEFINER RPC.
 */
export async function rejectPayment(paymentId, reason) {
  const { data, error } = await supabase.rpc("reject_manual_payment", {
    p_payment_id: paymentId,
    p_reason: reason,
  });
  if (error) throw error;
  return data;
}

/**
 * Generate a temporary signed URL for a private payment proof screenshot.
 */
export async function getPaymentProofUrl(path) {
  const { data, error } = await supabase.storage
    .from(CONFIG.STORAGE_BUCKETS.PAYMENT_PROOFS)
    .createSignedUrl(path, 300);
  if (error) throw error;
  return data.signedUrl;
}

/**
 * Fetch all users (profiles) for admin user management.
 */
export async function fetchAllUsers() {
  const { data, error } = await supabase
    .from("profiles")
    .select("id, full_name, email, role, status, country, timezone, created_at")
    .order("created_at", { ascending: false });
  if (error) throw error;
  return data || [];
}

export async function setUserStatus(userId, status) {
  const { error } = await supabase.rpc("admin_set_user_status", {
    p_user_id: userId,
    p_status: status,
  });
  if (error) throw error;
}

export async function setUserRole(userId, role) {
  const { error } = await supabase.rpc("super_admin_set_user_role", {
    p_user_id: userId,
    p_role: role,
  });
  if (error) throw error;
}

export async function fetchUserBillingHistory(userId) {
  const [subs, pays] = await Promise.all([
    supabase
      .from("subscriptions")
      .select("id, status, starts_at, ends_at, subscription_plans(name, interval)")
      .eq("user_id", userId)
      .order("created_at", { ascending: false }),
    supabase
      .from("payments")
      .select("id, amount_cents, currency, payment_reference, provider_reference, status, created_at")
      .eq("user_id", userId)
      .order("created_at", { ascending: false }),
  ]);
  if (subs.error) throw subs.error;
  if (pays.error) throw pays.error;
  return { subscriptions: subs.data || [], payments: pays.data || [] };
}

/**
 * Courses, Modules, Lessons CRUD
 */
export async function fetchAdminCoursesTree() {
  const [coursesRes, modulesRes, lessonsRes] = await Promise.all([
    supabase
      .from("courses")
      .select("*")
      .is("deleted_at", null)
      .order("sort_order", { ascending: true }),
    supabase.from("modules").select("*").order("sort_order", { ascending: true }),
    supabase
      .from("lessons")
      .select("id, module_id, title, is_free_preview, is_published, sort_order, duration_seconds")
      .order("sort_order", { ascending: true }),
  ]);

  if (coursesRes.error) throw coursesRes.error;
  if (modulesRes.error) throw modulesRes.error;
  if (lessonsRes.error) throw lessonsRes.error;

  const lessons = lessonsRes.data || [];
  const modules = (modulesRes.data || []).map((m) => ({
    ...m,
    lessons: lessons.filter((l) => l.module_id === m.id),
  }));

  return (coursesRes.data || []).map((c) => ({
    ...c,
    modules: modules.filter((m) => m.course_id === c.id),
  }));
}

export async function saveCourse(course) {
  if (course.id) {
    const { data, error } = await supabase
      .from("courses")
      .update({
        title: course.title,
        slug: course.slug,
        description: course.description,
        level: course.level,
        sort_order: course.sort_order,
        is_published: course.is_published,
      })
      .eq("id", course.id)
      .select()
      .single();
    if (error) throw error;
    return data;
  }
  const { data, error } = await supabase
    .from("courses")
    .insert({
      title: course.title,
      slug: course.slug,
      description: course.description,
      level: course.level,
      sort_order: course.sort_order || 0,
      is_published: Boolean(course.is_published),
    })
    .select()
    .single();
  if (error) throw error;
  return data;
}

export async function softDeleteCourse(courseId) {
  const { error } = await supabase
    .from("courses")
    .update({ deleted_at: new Date().toISOString(), is_published: false })
    .eq("id", courseId);
  if (error) throw error;
}

export async function createModule({ courseId, title, sortOrder = 0 }) {
  const { data, error } = await supabase
    .from("modules")
    .insert({ course_id: courseId, title, sort_order: sortOrder })
    .select()
    .single();
  if (error) throw error;
  return data;
}

export async function deleteModule(moduleId) {
  const { error } = await supabase.from("modules").delete().eq("id", moduleId);
  if (error) throw error;
}

export async function createLesson({ moduleId, title, sortOrder = 0 }) {
  const { data, error } = await supabase
    .from("lessons")
    .insert({ module_id: moduleId, title, sort_order: sortOrder })
    .select()
    .single();
  if (error) throw error;
  return data;
}

export async function deleteLesson(lessonId) {
  const { error } = await supabase.from("lessons").delete().eq("id", lessonId);
  if (error) throw error;
}

export async function fetchLessonForEditor(lessonId) {
  const [lessonRes, resRes, quizRes] = await Promise.all([
    supabase.from("lessons").select("*").eq("id", lessonId).maybeSingle(),
    supabase.from("lesson_resources").select("*").eq("lesson_id", lessonId).order("created_at"),
    supabase.from("quizzes").select("*").eq("lesson_id", lessonId).maybeSingle(),
  ]);
  if (lessonRes.error) throw lessonRes.error;
  if (resRes.error) throw resRes.error;
  if (quizRes.error) throw quizRes.error;

  let questions = [];
  if (quizRes.data) {
    const { data: qData, error: qErr } = await supabase
      .from("quiz_questions")
      .select("*")
      .eq("quiz_id", quizRes.data.id)
      .order("sort_order");
    if (qErr) throw qErr;
    questions = qData || [];
  }

  return {
    lesson: lessonRes.data,
    resources: resRes.data || [],
    quiz: quizRes.data,
    questions,
  };
}

export async function updateLesson(lessonId, updates) {
  const { data, error } = await supabase
    .from("lessons")
    .update(updates)
    .eq("id", lessonId)
    .select()
    .single();
  if (error) throw error;
  return data;
}

export async function uploadLessonFile(lessonId, file, folder = "files") {
  const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, "_");
  const path = `${lessonId}/${folder}/${Date.now()}-${safeName}`;
  const { error } = await supabase.storage
    .from(CONFIG.STORAGE_BUCKETS.LESSON_RESOURCES)
    .upload(path, file, { upsert: false });
  if (error) throw error;
  return path;
}

export async function addLessonResource({ lessonId, type, title, storagePath }) {
  const { data, error } = await supabase
    .from("lesson_resources")
    .insert({ lesson_id: lessonId, type, title, storage_path: storagePath })
    .select()
    .single();
  if (error) throw error;
  return data;
}

export async function deleteLessonResource(resourceId) {
  const { error } = await supabase.from("lesson_resources").delete().eq("id", resourceId);
  if (error) throw error;
}

export async function upsertQuiz({ lessonId, title, passMark }) {
  const { data, error } = await supabase
    .from("quizzes")
    .upsert({ lesson_id: lessonId, title, pass_mark: passMark }, { onConflict: "lesson_id" })
    .select()
    .single();
  if (error) throw error;
  return data;
}

export async function addQuizQuestion({ quizId, question, options, correctIndex, explanation, sortOrder = 0 }) {
  const { data, error } = await supabase
    .from("quiz_questions")
    .insert({
      quiz_id: quizId,
      question,
      options,
      correct_index: correctIndex,
      explanation,
      sort_order: sortOrder,
    })
    .select()
    .single();
  if (error) throw error;
  return data;
}

export async function deleteQuizQuestion(questionId) {
  const { error } = await supabase.from("quiz_questions").delete().eq("id", questionId);
  if (error) throw error;
}

/**
 * Subscription Plans & Subscriptions
 */
export async function fetchAllPlans() {
  const { data, error } = await supabase
    .from("subscription_plans")
    .select("*")
    .order("sort_order", { ascending: true });
  if (error) throw error;
  return data || [];
}

export async function savePlan(plan) {
  const payload = {
    name: plan.name,
    description: plan.description,
    price_cents: Number(plan.price_cents),
    currency: plan.currency || "USD",
    interval: plan.interval,
    features: plan.features,
    is_recommended: Boolean(plan.is_recommended),
    is_active: Boolean(plan.is_active),
    sort_order: Number(plan.sort_order || 0),
  };
  if (plan.id) {
    const { data, error } = await supabase
      .from("subscription_plans")
      .update(payload)
      .eq("id", plan.id)
      .select()
      .single();
    if (error) throw error;
    return data;
  }
  const { data, error } = await supabase
    .from("subscription_plans")
    .insert(payload)
    .select()
    .single();
  if (error) throw error;
  return data;
}

export async function fetchAllSubscriptions() {
  const { data, error } = await supabase
    .from("subscriptions")
    .select("*, profiles(full_name, email), subscription_plans(name, interval)")
    .order("created_at", { ascending: false });
  if (error) throw error;
  return data || [];
}

export async function updateSubscription(subId, updates) {
  const { error } = await supabase.from("subscriptions").update(updates).eq("id", subId);
  if (error) throw error;
}

/**
 * Live Sessions, Announcements, Comments, Certificates, Support, Contact, Settings
 */
export async function fetchAdminLiveSessions() {
  const { data, error } = await supabase
    .from("live_sessions")
    .select("*")
    .order("starts_at", { ascending: false });
  if (error) throw error;
  return data || [];
}

export async function saveLiveSession(session) {
  if (session.id) {
    const { error } = await supabase.from("live_sessions").update(session).eq("id", session.id);
    if (error) throw error;
    return;
  }
  const { error } = await supabase.from("live_sessions").insert(session);
  if (error) throw error;
}

export async function fetchAdminAnnouncements() {
  const { data, error } = await supabase
    .from("announcements")
    .select("*, profiles(full_name)")
    .order("published_at", { ascending: false });
  if (error) throw error;
  return data || [];
}

export async function createAnnouncement({ title, body, createdBy }) {
  const { error } = await supabase.from("announcements").insert({
    title,
    body,
    created_by: createdBy,
    published_at: new Date().toISOString(),
  });
  if (error) throw error;
}

export async function deleteAnnouncement(id) {
  const { error } = await supabase.from("announcements").delete().eq("id", id);
  if (error) throw error;
}

export async function fetchCommentsAndReports() {
  const [commentsRes, reportsRes] = await Promise.all([
    supabase
      .from("lesson_comments")
      .select("*, profiles(full_name, email), lessons(title)")
      .order("created_at", { ascending: false })
      .limit(100),
    supabase
      .from("comment_reports")
      .select("*, lesson_comments(id, body, is_hidden), profiles!comment_reports_reporter_id_fkey(full_name, email)")
      .order("created_at", { ascending: false }),
  ]);
  if (commentsRes.error) throw commentsRes.error;
  if (reportsRes.error) throw reportsRes.error;
  return { comments: commentsRes.data || [], reports: reportsRes.data || [] };
}

export async function setCommentHidden(commentId, isHidden) {
  const { error } = await supabase
    .from("lesson_comments")
    .update({ is_hidden: isHidden })
    .eq("id", commentId);
  if (error) throw error;
}

export async function deleteCommentAdmin(commentId) {
  const { error } = await supabase.from("lesson_comments").delete().eq("id", commentId);
  if (error) throw error;
}

export async function updateReportStatus(reportId, status) {
  const { error } = await supabase
    .from("comment_reports")
    .update({ status })
    .eq("id", reportId);
  if (error) throw error;
}

export async function fetchAdminCertificates() {
  const { data, error } = await supabase
    .from("certificates")
    .select("*, profiles(full_name, email), courses(title)")
    .order("issued_at", { ascending: false });
  if (error) throw error;
  return data || [];
}

export async function issueCertificate({ userId, courseId }) {
  const code = `NSFX-${Math.random().toString(36).slice(2, 8).toUpperCase()}`;
  const { error } = await supabase.from("certificates").insert({
    user_id: userId,
    course_id: courseId,
    code,
  });
  if (error) throw error;
}

export async function toggleRevokeCertificate(certId, revoke) {
  const { error } = await supabase
    .from("certificates")
    .update({ revoked_at: revoke ? new Date().toISOString() : null })
    .eq("id", certId);
  if (error) throw error;
}

export async function fetchAdminSupportAndContact() {
  const [ticketsRes, contactRes] = await Promise.all([
    supabase
      .from("support_tickets")
      .select("*, profiles(full_name, email), support_replies(id, body, created_at, profiles(full_name, role))")
      .order("created_at", { ascending: false }),
    supabase.from("contact_messages").select("*").order("created_at", { ascending: false }),
  ]);
  if (ticketsRes.error) throw ticketsRes.error;
  if (contactRes.error) throw contactRes.error;
  return { tickets: ticketsRes.data || [], contacts: contactRes.data || [] };
}

export async function replySupportTicket({ ticketId, userId, body, status }) {
  const { error: repErr } = await supabase
    .from("support_replies")
    .insert({ ticket_id: ticketId, user_id: userId, body });
  if (repErr) throw repErr;
  if (status) {
    const { error: stErr } = await supabase
      .from("support_tickets")
      .update({ status })
      .eq("id", ticketId);
    if (stErr) throw stErr;
  }
}

export async function updateContactStatus(id, status) {
  const { error } = await supabase.from("contact_messages").update({ status }).eq("id", id);
  if (error) throw error;
}

export async function fetchSiteSettings() {
  const { data, error } = await supabase.from("site_settings").select("key, value");
  if (error) throw error;
  const map = {};
  for (const row of data || []) map[row.key] = row.value;
  return map;
}

export async function saveSiteSetting(key, value) {
  const { error } = await supabase
    .from("site_settings")
    .upsert({ key, value }, { onConflict: "key" });
  if (error) throw error;
}
