import { z } from "zod";

export const planTypeSchema = z.enum(["starter", "regular", "family", "one_time"]);
export type PlanType = z.infer<typeof planTypeSchema>;

export const mealSlotSchema = z.enum(["lunch", "dinner", "both"]);
export type MealSlot = z.infer<typeof mealSlotSchema>;

export const checkoutRequestSchema = z.object({
  planType: planTypeSchema
});

export const createOrderRequestSchema = z.object({
  subscriptionId: z.string().uuid(),
  orderDate: z.string().date(),
  slot: mealSlotSchema,
  clientRequestId: z.string().uuid().optional()
});

export const profileUpdateSchema = z.object({
  fullName: z.string().min(2),
  addressLine: z.string().min(5),
  city: z.string().min(2),
  state: z.string().min(2),
  pincode: z.string().min(4)
});
