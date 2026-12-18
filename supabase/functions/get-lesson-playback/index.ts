// Supabase Edge Function: get-lesson-playback
// Verifies session + active subscription (or free preview) and returns a
// short-lived signed Cloudflare Stream playback token (1 hour expiry).

import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

function base64UrlEncode(data: Uint8Array | string): string {
  const bytes = typeof data === "string" ? new TextEncoder().encode(data) : data;
  let binary = "";
  for (const b of bytes) binary += String.fromCharCode(b);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function pemToArrayBuffer(pem: string): ArrayBuffer {
  const clean = pem
    .replace(/-----BEGIN [A-Z ]+-----/g, "")
    .replace(/-----END [A-Z ]+-----/g, "")
    .replace(/\s+/g, "");
  const binary = atob(clean);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes.buffer;
}

async function signCloudflareStreamToken(
  videoUid: string,
  keyId: string,
  jwkOrPem: string
): Promise<string> {
  const now = Math.floor(Date.now() / 1000);
  const header = { alg: "RS256", kid: keyId };
  const payload = {
    sub: videoUid,
    kid: keyId,
    exp: now + 3600, // 1 hour expiry
    accessRules: [{ type: "any", action: "allow" }],
  };

  const signingInput = `${base64UrlEncode(JSON.stringify(header))}.${base64UrlEncode(
    JSON.stringify(payload)
  )}`;

  // Cloudflare Stream signing keys are typically provided as base64-encoded JWK JSON or PEM.
  let cryptoKey: CryptoKey;
  const trimmed = jwkOrPem.trim();
  if (trimmed.startsWith("-----BEGIN")) {
    cryptoKey = await crypto.subtle.importKey(
      "pkcs8",
      pemToArrayBuffer(trimmed),
      { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" },
      false,
      ["sign"]
    );
  } else {
    const jwkJson = trimmed.startsWith("{") ? trimmed : atob(trimmed);
    const jwk = JSON.parse(jwkJson);
    cryptoKey = await crypto.subtle.importKey(
      "jwk",
      jwk,
      { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" },
      false,
      ["sign"]
    );
  }

  const signature = await crypto.subtle.sign(
    "RSASSA-PKCS1-v1_5",
    cryptoKey,
    new TextEncoder().encode(signingInput)
  );

  return `${signingInput}.${base64UrlEncode(new Uint8Array(signature))}`;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    const authHeader = req.headers.get("Authorization");
    if (!authHeader) {
      return new Response(JSON.stringify({ error: "Missing authorization header" }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const supabaseUrl = Deno.env.get("SUPABASE_URL") ?? "";
    const anonKey = Deno.env.get("SUPABASE_ANON_KEY") ?? "";
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";

    // Verify caller identity using their JWT
    const userClient = createClient(supabaseUrl, anonKey, {
      global: { headers: { Authorization: authHeader } },
    });
    const {
      data: { user },
      error: authError,
    } = await userClient.auth.getUser();

    if (authError || !user) {
      return new Response(JSON.stringify({ error: "Unauthorized" }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const body = await req.json().catch(() => ({}));
    const lessonId = body?.lesson_id;
    if (!lessonId) {
      return new Response(JSON.stringify({ error: "lesson_id is required" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const adminClient = createClient(supabaseUrl, serviceKey);

    const { data: profile } = await adminClient
      .from("profiles")
      .select("role, status")
      .eq("id", user.id)
      .maybeSingle();

    if (!profile || profile.status === "suspended") {
      return new Response(JSON.stringify({ error: "Account suspended or missing" }), {
        status: 403,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const { data: lesson } = await adminClient
      .from("lessons")
      .select("id, stream_video_id, is_free_preview, is_published, modules(courses(is_published, deleted_at))")
      .eq("id", lessonId)
      .maybeSingle();

    if (!lesson) {
      return new Response(JSON.stringify({ error: "Lesson not found" }), {
        status: 404,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const course = (lesson as Record<string, unknown>)?.modules as
      | { courses?: { is_published?: boolean; deleted_at?: string | null } }
      | null;
    const coursePublished = Boolean(course?.courses?.is_published) && !course?.courses?.deleted_at;

    const isAdmin = profile.role === "admin" || profile.role === "super_admin";
    const { data: hasSub } = await adminClient.rpc("has_active_subscription", {
      p_user_id: user.id,
    });

    const authorized =
      isAdmin ||
      (coursePublished && lesson.is_published && (lesson.is_free_preview || Boolean(hasSub)));

    if (!authorized) {
      return new Response(JSON.stringify({ error: "Active subscription required" }), {
        status: 403,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const cfKeyId = Deno.env.get("CLOUDFLARE_STREAM_KEY_ID");
    const cfPrivateKey = Deno.env.get("CLOUDFLARE_STREAM_PRIVATE_KEY");
    const cfAccountId = Deno.env.get("CLOUDFLARE_ACCOUNT_ID") ?? null;

    if (!lesson.stream_video_id || !cfKeyId || !cfPrivateKey) {
      return new Response(
        JSON.stringify({
          token: null,
          message: "Video coming soon (Cloudflare Stream is not configured for this lesson yet).",
        }),
        { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const token = await signCloudflareStreamToken(lesson.stream_video_id, cfKeyId, cfPrivateKey);

    return new Response(JSON.stringify({ token, account_id: cfAccountId }), {
      status: 200,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (err) {
    return new Response(
      JSON.stringify({ error: err instanceof Error ? err.message : "Internal error" }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
});
