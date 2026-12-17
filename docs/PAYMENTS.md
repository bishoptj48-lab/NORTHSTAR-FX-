# NorthStar FX — Payments Guide

## Stage A: Manual Payment with Admin Approval (Live Now)

1. A student visits `pricing.html`, chooses a monthly or yearly plan, and clicks **Subscribe** (taking them to `app/checkout.html`).
2. `app/checkout.html` loads payment instructions from `site_settings` (`payment_instructions`), displays the exact plan amount, and generates a unique reference such as `NSFX-8KQ2M9`.
3. The student sends funds via bank transfer or mobile money, enters their transaction ID, optionally uploads a receipt image to the private `payment-proofs` bucket, and submits.
4. The `submit_manual_payment` PostgreSQL RPC validates that the transaction ID has not been used before (`provider_reference` unique constraint) and creates:
   - a `subscriptions` row with `status = 'pending'`
   - a `payments` row with `status = 'pending'`
5. An admin opens `admin/payments.html`, inspects the reference and receipt screenshot, and clicks **Approve** or **Reject**:
   - **Approve** runs `approve_payment_and_activate_subscription(payment_id)` (`SECURITY DEFINER`, admin-only): in one database transaction it marks the payment `successful`, activates the subscription, and calculates `starts_at` and `ends_at` (extending from the existing `ends_at` if the student already has an unexpired active subscription).
   - **Reject** runs `reject_manual_payment(payment_id, reason)`, marking the payment `failed` and displaying the reason to the student on `app/billing.html`.

> **Security Rule:** Subscription activation only ever happens server-side inside PostgreSQL RPCs. Browser code cannot set a subscription to `active`.

---

## Stage B: Automated Payment Gateway Readiness

The database and Edge Function layer already include Stage B scaffolding:
- `payments.provider` and `payments.provider_reference` columns
- `supabase/functions/payment-webhook/index.ts`, which verifies a webhook signature, checks idempotency, and calls the exact same `approve_payment_and_activate_subscription` RPC.

### What You Must Obtain Before Integrating a Provider (Flutterwave, Pesapal, Equity Bank, etc.)
1. **Merchant account & KYB approval** in your target countries.
2. **Test (sandbox) & live API keys**: Public Key, Secret Key, and Webhook Secret / Verification Hash.
3. **Webhook URL**: Deploy `payment-webhook` and register `https://YOUR_PROJECT_REF.supabase.co/functions/v1/payment-webhook` in your provider's dashboard.
4. **Supported countries & currencies**: Confirm whether USD, UGX, KES, NGN, or card/mobile money channels are enabled and whether currency conversion applies.
5. **Transaction fees & settlement times**: Check percentage + fixed fees per payment rail and payout schedule to your bank account.
6. **Official signature verification specification**: Update the `TODO` lines in `supabase/functions/payment-webhook/index.ts` to match your chosen provider's exact header and HMAC algorithm.
