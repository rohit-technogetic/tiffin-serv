import createHttpError from "http-errors";
import type { MealSlot } from "@tiffin/contracts";
import { supabaseAdmin } from "../lib/supabase.js";
import { mealUnitsForSlot } from "../domain/meal.js";

export async function placeOrderWithDeduction(input: {
  userId: string;
  subscriptionId: string;
  orderDate: string;
  slot: MealSlot;
  clientRequestId?: string;
}) {
  const mealUnits = mealUnitsForSlot(input.slot);

  const { data, error } = await supabaseAdmin.rpc("place_order_atomic", {
    p_user_id: input.userId,
    p_subscription_id: input.subscriptionId,
    p_order_date: input.orderDate,
    p_slot: input.slot,
    p_meal_units: mealUnits,
    p_client_request_id: input.clientRequestId ?? null
  });
  if (error) {
    throw createHttpError(500, error.message);
  }

  const result = Array.isArray(data) ? data[0] : data;
  const reason = result?.reason as string | null | undefined;

  if (!result) {
    throw createHttpError(500, "Atomic order placement returned empty result");
  }
  if (reason === "SUBSCRIPTION_NOT_FOUND") {
    throw createHttpError(404, "Subscription not found");
  }
  if (reason === "SUBSCRIPTION_INACTIVE") {
    throw createHttpError(400, "Subscription is not active");
  }
  if (reason === "INSUFFICIENT_MEALS") {
    throw createHttpError(400, "Insufficient meals left");
  }
  if (reason === "INVALID_MEAL_UNITS") {
    throw createHttpError(400, "Invalid meal units");
  }
  if (reason === "DUPLICATE_REQUEST") {
    return {
      mealUnits,
      idempotent: true,
      orderId: result.order_id as string | null,
      mealsLeft: result.meals_left as number | null
    };
  }

  return {
    mealUnits,
    idempotent: !Boolean(result.processed),
    orderId: result.order_id as string | null,
    mealsLeft: result.meals_left as number | null
  };
}
