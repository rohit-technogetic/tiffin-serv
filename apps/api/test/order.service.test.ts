import { describe, expect, it } from "vitest";
import { mealUnitsForSlot } from "../src/domain/meal.js";

describe("mealUnitsForSlot", () => {
  it("returns 1 for lunch", () => {
    expect(mealUnitsForSlot("lunch")).toBe(1);
  });

  it("returns 1 for dinner", () => {
    expect(mealUnitsForSlot("dinner")).toBe(1);
  });

  it("returns 2 for both", () => {
    expect(mealUnitsForSlot("both")).toBe(2);
  });
});
