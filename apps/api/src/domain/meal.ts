export type MealSlot = "lunch" | "dinner" | "both";

export function mealUnitsForSlot(slot: MealSlot): number {
  return slot === "both" ? 2 : 1;
}
