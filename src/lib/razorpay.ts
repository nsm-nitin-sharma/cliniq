import "server-only";
import crypto from "node:crypto";

export interface RazorpayGatewayOrder {
  orderId: string;
  amountPaise: number;
  currency: string;
  keyId: string | null;
  checkoutMode: "RAZORPAY_LIVE" | "TEST_SANDBOX";
}

export function isRazorpayConfigured(): boolean {
  return Boolean(
    process.env.RAZORPAY_KEY_ID?.trim() &&
      process.env.RAZORPAY_KEY_SECRET?.trim()
  );
}

export function allowBookingSandboxFallback(): boolean {
  return process.env.NODE_ENV !== "production" && !isRazorpayConfigured();
}

/**
 * Creates a Razorpay Direct Order (with optional pre-built Razorpay Route transfer
 * structure if `routeAccountId` is provided in future phases).
 * Falls back cleanly to TEST_SANDBOX in local development when Razorpay keys are absent.
 */
export async function createPlatformBookingOrder(params: {
  amountPaise: number;
  receipt: string;
  notes: Record<string, string>;
  routeAccountId?: string | null;
  clinicTransferPaise?: number;
}): Promise<RazorpayGatewayOrder> {
  const keyId = process.env.RAZORPAY_KEY_ID?.trim();
  const keySecret = process.env.RAZORPAY_KEY_SECRET?.trim();

  if (!keyId || !keySecret) {
    if (process.env.NODE_ENV === "production") {
      throw new Error(
        "Razorpay payment keys are not configured on this production environment."
      );
    }
    return {
      orderId: `order_test_${crypto.randomBytes(8).toString("hex")}`,
      amountPaise: params.amountPaise,
      currency: "INR",
      keyId: null,
      checkoutMode: "TEST_SANDBOX",
    };
  }

  const authHeader = Buffer.from(`${keyId}:${keySecret}`).toString("base64");
  const payload: Record<string, unknown> = {
    amount: params.amountPaise,
    currency: "INR",
    receipt: params.receipt.slice(0, 40),
    payment_capture: 1,
    notes: params.notes,
  };

  if (
    params.routeAccountId &&
    params.clinicTransferPaise &&
    params.clinicTransferPaise > 0 &&
    params.clinicTransferPaise <= params.amountPaise
  ) {
    payload.transfers = [
      {
        account: params.routeAccountId,
        amount: params.clinicTransferPaise,
        currency: "INR",
        notes: { clinicId: params.notes.clinicId ?? "" },
      },
    ];
  }

  const response = await fetch("https://api.razorpay.com/v1/orders", {
    method: "POST",
    headers: {
      Authorization: `Basic ${authHeader}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(payload),
  });

  if (!response.ok) {
    const errText = await response.text().catch(() => "Gateway error");
    throw new Error(`Unable to initialize payment order: ${errText.slice(0, 140)}`);
  }

  const data = (await response.json()) as {
    id: string;
    amount: number;
    currency: string;
  };

  return {
    orderId: data.id,
    amountPaise: data.amount,
    currency: data.currency ?? "INR",
    keyId,
    checkoutMode: "RAZORPAY_LIVE",
  };
}

/**
 * Constant-time HMAC-SHA256 verification for Razorpay Checkout payment callbacks.
 */
export function verifyRazorpayPaymentSignature(params: {
  razorpayOrderId: string;
  razorpayPaymentId: string;
  razorpaySignature: string;
}): boolean {
  const keySecret = process.env.RAZORPAY_KEY_SECRET?.trim();
  if (!keySecret) return false;

  const expectedHex = crypto
    .createHmac("sha256", keySecret)
    .update(`${params.razorpayOrderId}|${params.razorpayPaymentId}`)
    .digest("hex");

  const a = Buffer.from(expectedHex, "utf8");
  const b = Buffer.from(params.razorpaySignature.trim(), "utf8");
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

/**
 * Constant-time HMAC-SHA256 verification for Razorpay Webhooks (`X-Razorpay-Signature`).
 */
export function verifyRazorpayWebhookSignature(
  rawBody: string,
  signatureHeader: string | null
): boolean {
  const webhookSecret = process.env.RAZORPAY_WEBHOOK_SECRET?.trim();
  if (!webhookSecret || !signatureHeader) return false;

  const expectedHex = crypto
    .createHmac("sha256", webhookSecret)
    .update(rawBody)
    .digest("hex");

  const a = Buffer.from(expectedHex, "utf8");
  const b = Buffer.from(signatureHeader.trim(), "utf8");
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}
