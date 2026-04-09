import crypto from "node:crypto";
import express from "express";
import {
  checkoutRequestSchema,
  createOrderRequestSchema,
  profileUpdateSchema
} from "@tiffin/contracts";
import { requireAdmin, requireAuth } from "../middleware/auth.js";
import { razorpay } from "../lib/razorpay.js";
import { supabaseAdmin } from "../lib/supabase.js";
import { env } from "../config/env.js";
import { placeOrderWithDeduction } from "../services/order.service.js";

const router = express.Router();

router.get("/health", (_req, res) => {
  res.json({ ok: true });
});

router.get("/plans", requireAuth, async (_req, res, next) => {
  const { data, error } = await supabaseAdmin
    .from("plans")
    .select("id, plan_type, display_name, plan_pricing(price_inr, meal_count, duration_days)")
    .eq("is_active", true);
  if (error) return next(error);
  res.json({ plans: data });
});

router.post("/subscriptions/checkout", requireAuth, async (req, res, next) => {
  const parsed = checkoutRequestSchema.safeParse(req.body);
  if (!parsed.success) return next(parsed.error);

  const { data: pricing, error: pricingError } = await supabaseAdmin
    .from("plan_pricing")
    .select("id, price_inr")
    .eq("is_active", true)
    .eq("plan_type", parsed.data.planType)
    .single();
  if (pricingError || !pricing) return next(pricingError ?? new Error("Pricing missing"));

  const order = await razorpay.orders.create({
    amount: Number(pricing.price_inr) * 100,
    currency: "INR",
    receipt: `plan_${parsed.data.planType}_${Date.now()}`,
    notes: {
      user_id: req.auth!.userId,
      plan_type: parsed.data.planType
    }
  });

  await supabaseAdmin.from("payments").insert({
    user_id: req.auth!.userId,
    plan_pricing_id: pricing.id,
    razorpay_order_id: order.id,
    amount_inr: pricing.price_inr,
    status: "created"
  });

  res.status(201).json({
    orderId: order.id,
    amount: order.amount,
    currency: order.currency,
    razorpayKey: env.RAZORPAY_KEY_ID
  });
});

router.post("/orders", requireAuth, async (req, res, next) => {
  const parsed = createOrderRequestSchema.safeParse(req.body);
  if (!parsed.success) return next(parsed.error);

  try {
    const result = await placeOrderWithDeduction({
      userId: req.auth!.userId,
      subscriptionId: parsed.data.subscriptionId,
      orderDate: parsed.data.orderDate,
      slot: parsed.data.slot,
      clientRequestId: parsed.data.clientRequestId
    });
    res.status(result.idempotent ? 200 : 201).json({
      message: result.idempotent ? "Duplicate request ignored" : "Order placed",
      mealUnits: result.mealUnits,
      orderId: result.orderId,
      mealsLeft: result.mealsLeft,
      idempotent: result.idempotent
    });
  } catch (error) {
    next(error);
  }
});

router.get("/orders/me", requireAuth, async (req, res, next) => {
  const { data, error } = await supabaseAdmin
    .from("orders")
    .select("*")
    .eq("user_id", req.auth!.userId)
    .order("created_at", { ascending: false });
  if (error) return next(error);
  res.json({ orders: data });
});

router.get("/subscriptions/me", requireAuth, async (req, res, next) => {
  const { data, error } = await supabaseAdmin
    .from("subscriptions")
    .select("*")
    .eq("user_id", req.auth!.userId)
    .order("created_at", { ascending: false });
  if (error) return next(error);
  res.json({ subscriptions: data });
});

router.get("/profile/me", requireAuth, async (req, res, next) => {
  const { data, error } = await supabaseAdmin.from("profiles").select("*").eq("id", req.auth!.userId).single();
  if (error) return next(error);
  res.json({ profile: data });
});

router.put("/profile/me", requireAuth, async (req, res, next) => {
  const parsed = profileUpdateSchema.safeParse(req.body);
  if (!parsed.success) return next(parsed.error);
  const { error } = await supabaseAdmin
    .from("profiles")
    .update(parsed.data)
    .eq("id", req.auth!.userId);
  if (error) return next(error);
  res.json({ message: "Profile updated" });
});

router.post("/webhooks/razorpay", express.raw({ type: "application/json" }), async (req, res, next) => {
  const signature = req.header("x-razorpay-signature") ?? "";
  const body = req.body as Buffer;
  const expected = crypto.createHmac("sha256", env.RAZORPAY_WEBHOOK_SECRET).update(body).digest("hex");

  const actualBuffer = Buffer.from(signature, "utf8");
  const expectedBuffer = Buffer.from(expected, "utf8");
  if (
    !signature ||
    actualBuffer.length !== expectedBuffer.length ||
    !crypto.timingSafeEqual(actualBuffer, expectedBuffer)
  ) {
    return next(new Error("Invalid Razorpay signature"));
  }

  const payload = JSON.parse(body.toString("utf8"));
  const eventType = payload?.event as string | undefined;
  if (eventType !== "payment.captured") {
    return res.json({ ok: true, ignored: true });
  }

  const eventId = payload?.payload?.payment?.entity?.id
    ? `${eventType}:${String(payload.payload.payment.entity.id)}`
    : `${eventType}:${String(payload?.created_at ?? Date.now())}`;
  const orderId = payload?.payload?.payment?.entity?.order_id as string | undefined;
  const razorpayPaymentId = payload?.payload?.payment?.entity?.id as string | undefined;
  const capturedAtUnix = payload?.payload?.payment?.entity?.created_at as number | undefined;

  if (!orderId || !razorpayPaymentId) {
    return next(new Error("Missing order_id or payment_id in webhook payload"));
  }

  const capturedAtIso = capturedAtUnix ? new Date(capturedAtUnix * 1000).toISOString() : new Date().toISOString();

  const { data, error } = await supabaseAdmin.rpc("capture_payment_and_create_subscription", {
    p_event_id: eventId,
    p_event_type: eventType,
    p_razorpay_order_id: orderId,
    p_razorpay_payment_id: razorpayPaymentId,
    p_captured_at: capturedAtIso
  });
  if (error) return next(error);

  const result = Array.isArray(data) ? data[0] : data;
  res.json({
    ok: true,
    processed: Boolean(result?.processed),
    paymentId: result?.payment_id ?? null,
    subscriptionId: result?.subscription_id ?? null
  });
});

router.get("/admin/users", requireAuth, requireAdmin, async (_req, res, next) => {
  const { data, error } = await supabaseAdmin.from("profiles").select("*");
  if (error) return next(error);
  res.json({ users: data });
});

router.get("/admin/payments", requireAuth, requireAdmin, async (_req, res, next) => {
  const { data, error } = await supabaseAdmin.from("payments").select("*").order("created_at", { ascending: false });
  if (error) return next(error);
  res.json({ payments: data });
});

router.get("/admin/metrics/overview", requireAuth, requireAdmin, async (_req, res, next) => {
  const [{ count: users }, { count: subscriptions }, { count: payments }] = await Promise.all([
    supabaseAdmin.from("profiles").select("*", { count: "exact", head: true }),
    supabaseAdmin.from("subscriptions").select("*", { count: "exact", head: true }).eq("status", "active"),
    supabaseAdmin.from("payments").select("*", { count: "exact", head: true }).eq("status", "captured")
  ]);
  if (users === null || subscriptions === null || payments === null) return next(new Error("Metrics query failed"));
  res.json({ users, activeSubscriptions: subscriptions, capturedPayments: payments });
});

router.post("/admin/roles/grant", requireAuth, requireAdmin, async (req, res, next) => {
  const { userId, adminRoleId } = req.body as { userId?: string; adminRoleId?: string };
  if (!userId || !adminRoleId) return next(new Error("userId and adminRoleId are required"));
  const { error } = await supabaseAdmin.from("admin_user_roles").insert({ user_id: userId, admin_role_id: adminRoleId });
  if (error) return next(error);
  await supabaseAdmin.from("audit_logs").insert({
    actor_user_id: req.auth!.userId,
    action: "grant_admin_role",
    meta: { userId, adminRoleId }
  });
  res.status(201).json({ message: "Role granted" });
});

export default router;
