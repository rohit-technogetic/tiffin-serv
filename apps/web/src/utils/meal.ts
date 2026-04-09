export type MealSlot = "lunch" | "dinner" | "both";

export function mealUnits(slot: MealSlot): number {
  return slot === "both" ? 2 : 1;
}
