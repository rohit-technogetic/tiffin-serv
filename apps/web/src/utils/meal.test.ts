import { describe, expect, it } from "vitest";
import { mealUnits } from "./meal";

describe("mealUnits", () => {
  it("returns 1 for lunch", () => {
    expect(mealUnits("lunch")).toBe(1);
  });

  it("returns 1 for dinner", () => {
    expect(mealUnits("dinner")).toBe(1);
  });

  it("returns 2 for both", () => {
    expect(mealUnits("both")).toBe(2);
  });
});
