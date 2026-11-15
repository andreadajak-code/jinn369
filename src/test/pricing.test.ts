import { describe, it, expect } from "vitest";
import { grossProfit, marginPct, priceForMargin } from "@/lib/pricing";

describe("pricing", () => {
  it("profit is retail minus Printful cost", () => expect(grossProfit(29.99, 10.75)).toBe(19.24));
  it("margin is profit over retail", () => expect(marginPct(20, 10)).toBe(50));
  it("margin is 0 for a free item", () => expect(marginPct(0, 5)).toBe(0));
  it("price for 50% margin on 10.75 rounds to 21.99", () => expect(priceForMargin(10.75, 50)).toBe(21.99));
});
