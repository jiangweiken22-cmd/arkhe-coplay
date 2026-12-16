import { describe, expect, it } from "vitest";
import { calculateRevenueShare, canTransitionOrder, nextCreatorAction, ORDER_STATUSES, pointRuleDefinitions, pointsForSource } from "@contracts/economy";

describe("creator revenue share", () => {
  it("uses the default 80/20 split with integer amounts", () => {
    expect(calculateRevenueShare({ grossReceipt: 1000 })).toEqual({ netReceipt: 1000, developerBps: 8000, platformBps: 2000, developerAmount: 800, platformAmount: 200 });
  });
  it("subtracts refunds before applying the rule snapshot", () => {
    expect(calculateRevenueShare({ grossReceipt: 1001, refundAmount: 1, developerBps: 7500 })).toEqual({ netReceipt: 1000, developerBps: 7500, platformBps: 2500, developerAmount: 750, platformAmount: 250 });
  });
  it("floors the developer amount and assigns the remainder to the platform", () => {
    expect(calculateRevenueShare({ grossReceipt: 1 })).toMatchObject({ developerAmount: 0, platformAmount: 1 });
    expect(calculateRevenueShare({ grossReceipt: 3, developerBps: 5000 })).toMatchObject({ developerAmount: 1, platformAmount: 2 });
  });
  it("supports zero, full-developer and full-platform rules", () => {
    expect(calculateRevenueShare({ grossReceipt: 0 })).toMatchObject({ netReceipt: 0, developerAmount: 0, platformAmount: 0 });
    expect(calculateRevenueShare({ grossReceipt: 19, developerBps: 10000 })).toMatchObject({ developerAmount: 19, platformAmount: 0, platformBps: 0 });
    expect(calculateRevenueShare({ grossReceipt: 19, developerBps: 0 })).toMatchObject({ developerAmount: 0, platformAmount: 19, platformBps: 10000 });
    expect(calculateRevenueShare({ grossReceipt: 20, refundAmount: 20 })).toMatchObject({ netReceipt: 0, developerAmount: 0, platformAmount: 0 });
  });
  it("keeps large supported values safe and reconciled", () => {
    const result = calculateRevenueShare({ grossReceipt: 100_000_000, developerBps: 3333 });
    expect(result).toMatchObject({ developerAmount: 33_330_000, platformAmount: 66_670_000 });
    const maximum = calculateRevenueShare({ grossReceipt: Number.MAX_SAFE_INTEGER, developerBps: 8000 });
    expect(Number.isSafeInteger(maximum.developerAmount)).toBe(true);
    expect(maximum.developerAmount + maximum.platformAmount).toBe(Number.MAX_SAFE_INTEGER);
  });
  it("rejects negative, fractional, unsafe and out-of-range inputs", () => {
    expect(() => calculateRevenueShare({ grossReceipt: -1 })).toThrow("非负整数");
    expect(() => calculateRevenueShare({ grossReceipt: 1.5 })).toThrow("非负整数");
    expect(() => calculateRevenueShare({ grossReceipt: Number.NaN })).toThrow("非负整数");
    expect(() => calculateRevenueShare({ grossReceipt: 10, refundAmount: -1 })).toThrow("非负整数");
    expect(() => calculateRevenueShare({ grossReceipt: 10, developerBps: 10001 })).toThrow("0 到 10000");
    expect(() => calculateRevenueShare({ grossReceipt: 10, developerBps: 1.5 })).toThrow("0 到 10000");
  });
  it("rejects refunds greater than receipts", () => {
    expect(() => calculateRevenueShare({ grossReceipt: 99, refundAmount: 100 })).toThrow("退款不能超过外部回款");
  });
});

describe("order state machine", () => {
  it("covers every persisted status in the transition contract", () => {
    for (const status of ORDER_STATUSES) {
      expect(() => canTransitionOrder("creator", status, "completed")).not.toThrow();
      expect(() => canTransitionOrder("player", status, "cancelled")).not.toThrow();
    }
  });
  it("requires the creator to follow confirmation, delivery and acceptance submission", () => {
    expect(canTransitionOrder("creator", "inquiry", "confirmed")).toBe(true);
    expect(canTransitionOrder("creator", "confirmed", "in_delivery")).toBe(true);
    expect(canTransitionOrder("creator", "in_delivery", "delivered")).toBe(true);
    expect(canTransitionOrder("creator", "inquiry", "delivered")).toBe(false);
    expect(canTransitionOrder("creator", "delivered", "completed")).toBe(false);
  });
  it("lets only the player confirm real delivery", () => {
    expect(canTransitionOrder("player", "delivered", "completed")).toBe(true);
    expect(canTransitionOrder("player", "in_delivery", "completed")).toBe(false);
    expect(canTransitionOrder("player", "inquiry", "cancelled")).toBe(true);
    expect(canTransitionOrder("player", "confirmed", "cancelled")).toBe(true);
    expect(canTransitionOrder("player", "in_delivery", "cancelled")).toBe(false);
  });
  it("makes completed and cancelled orders terminal", () => {
    for (const actor of ["creator", "player"] as const) {
      for (const target of ORDER_STATUSES) {
        expect(canTransitionOrder(actor, "completed", target)).toBe(false);
        expect(canTransitionOrder(actor, "cancelled", target)).toBe(false);
      }
    }
  });
  it("returns only valid next creator actions", () => {
    expect(nextCreatorAction("inquiry")).toEqual({ to: "confirmed", label: "确认需求与金额" });
    expect(nextCreatorAction("confirmed")).toEqual({ to: "in_delivery", label: "开始交付" });
    expect(nextCreatorAction("in_delivery")).toEqual({ to: "delivered", label: "提交玩家验收" });
    expect(nextCreatorAction("delivered")).toBeNull();
    expect(nextCreatorAction("completed")).toBeNull();
    expect(nextCreatorAction("cancelled")).toBeNull();
  });
});

describe("non-cash point rules", () => {
  it("has unique positive sources and deterministic rewards", () => {
    expect(new Set(pointRuleDefinitions.map(rule => rule.sourceKey)).size).toBe(pointRuleDefinitions.length);
    for (const rule of pointRuleDefinitions) {
      expect(Number.isSafeInteger(rule.delta)).toBe(true);
      expect(rule.delta).toBeGreaterThan(0);
      expect(pointsForSource(rule.sourceKey)).toBe(rule.delta);
    }
    expect(pointsForSource("effective_play")).toBe(5);
    expect(pointsForSource("order_creator")).toBe(30);
  });
});
