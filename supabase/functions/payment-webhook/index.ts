// Supabase Edge Function: payment-webhook (Stage B Gateway-Ready Stub)
//
// Purpose:
// 1. Verify webhook signature from the chosen payment provider (Flutterwave, Pesapal, Equity, etc.)
// 2. Enforce idempotency (ignore duplicate provider events)
// 3. Call the shared approve_payment_and_activate_subscription SQL function
//    so subscription activation logic lives in ONE server-side transaction.

import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

function constantTimeEquals(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

Deno.serve(async (req) => {
  if (req.method !== "POST") {
    return new Response(JSON.stringify({ error: "Method not allowed" }), {
      status: 405,
      headers: { "Content-Type": "application/json" },
    });
  }

  try {
    const webhookSecret = Deno.env.get("PAYMENT_WEBHOOK_SECRET") ?? "";
    if (!webhookSecret) {
      return new Response(
        JSON.stringify({ error: "PAYMENT_WEBHOOK_SECRET is not configured yet." }),
        { status: 501, headers: { "Content-Type": "application/json" } }
      );
    }

    const rawBody = await req.text();

    // TODO: Replace header name & HMAC algorithm with your chosen provider's spec.
    // Example (Flutterwave uses `verif-hash`, others use HMAC-SHA256 in `x-signature`):
    const signatureHeader =
      req.headers.get("x-webhook-signature") || req.headers.get("verif-hash") || "";

    if (!signatureHeader || !constantTimeEquals(signatureHeader, webhookSecret)) {
      return new Response(JSON.stringify({ error: "Invalid webhook signature" }), {
        status: 401,
        headers: { "Content-Type": "application/json" },
      });
    }

    const event = JSON.parse(rawBody);

    // TODO: Map your payment provider's payload fields here
    const providerReference: string | undefined = event?.provider_reference;
    const paymentReference: string | undefined = event?.payment_reference;
    const eventStatus: string | undefined = event?.status; // e.g. "successful"

    if (!providerReference && !paymentReference) {
      return new Response(JSON.stringify({ error: "Missing payment reference" }), {
        status: 400,
        headers: { "Content-Type": "application/json" },
      });
    }

    if (eventStatus !== "successful") {
      return new Response(JSON.stringify({ received: true, ignored: true }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    }

    const supabaseUrl = Deno.env.get("SUPABASE_URL") ?? "";
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
    const adminClient = createClient(supabaseUrl, serviceKey);

    // Locate the matching payment row
    let query = adminClient.from("payments").select("id, status").limit(1);
    if (paymentReference) {
      query = query.eq("payment_reference", paymentReference);
    } else if (providerReference) {
      query = query.eq("provider_reference", providerReference);
    }

    const { data: payment, error: findErr } = await query.maybeSingle();
    if (findErr || !payment) {
      return new Response(JSON.stringify({ error: "Payment record not found" }), {
        status: 404,
        headers: { "Content-Type": "application/json" },
      });
    }

    // Idempotency check: ignore duplicate notifications for already-approved payments
    if (payment.status === "successful") {
      return new Response(JSON.stringify({ received: true, idempotent: true }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    }

    // Call the shared server-side activation RPC
    const { data: result, error: rpcErr } = await adminClient.rpc(
      "approve_payment_and_activate_subscription",
      { p_payment_id: payment.id, p_actor_id: null }
    );

    if (rpcErr) {
      return new Response(JSON.stringify({ error: rpcErr.message }), {
        status: 500,
        headers: { "Content-Type": "application/json" },
      });
    }

    return new Response(JSON.stringify({ received: true, activated: result }), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    });
  } catch (err) {
    return new Response(
      JSON.stringify({ error: err instanceof Error ? err.message : "Webhook error" }),
      { status: 500, headers: { "Content-Type": "application/json" } }
    );
  }
});
