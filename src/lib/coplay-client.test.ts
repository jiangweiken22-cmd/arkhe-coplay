import { afterEach, describe, expect, it, vi } from "vitest";
import {
  buildFallbackAccess,
  computeSplitAmounts,
  fetchCoplayAccess,
  formatBps,
  formatCents,
  unlockReasonLabel,
} from "@/lib/coplay-client";

describe("coplay-client currency and bps formatting", () => {
  it("formats integer cents into exact CNY strings", () => {
    expect(formatCents(300)).toBe("¥3.00");
    expect(formatCents(2900)).toBe("¥29.00");
    expect(formatCents(0)).toBe("¥0.00");
    expect(formatCents(-150)).toBe("-¥1.50");
  });

  it("formats basis points into clean percentages", () => {
    expect(formatBps(6500)).toBe("65%");
    expect(formatBps(1500)).toBe("15%");
    expect(formatBps(2000)).toBe("20%");
    expect(formatBps(3333)).toBe("33.33%");
  });

  it("maps unlock reasons to Chinese labels", () => {
    expect(unlockReasonLabel("single_purchase")).toBe("单作已购永久畅玩");
    expect(unlockReasonLabel("monthly_pass")).toBe("Coplay Pass 会员畅玩");
    expect(unlockReasonLabel("crowdfund_backer")).toBe("众筹支持者免墙");
    expect(unlockReasonLabel("trial_only")).toBe("30s 免费试玩");
  });
});

describe("coplay-client 10000 bps largest-remainder revenue split", () => {
  it("splits 300 cents across 6500 / 1500 / 2000 bps with exact penny sum", () => {
    const result = computeSplitAmounts(300, [
      { role: "creator", userId: 2, displayName: "林深 Studio", bps: 6500 },
      { role: "partner", userId: 1, displayName: "试玩玩家阿泽", bps: 1500 },
      { role: "platform", userId: null, displayName: "源创平台服务与算力池", bps: 2000 },
    ]);
    expect(result.map((r) => r.amountCents)).toEqual([195, 45, 60]);
    expect(result.reduce((s, r) => s + r.amountCents, 0)).toBe(300);
  });

  it("preserves exact total with largest-remainder rounding on indivisible amounts", () => {
    const result = computeSplitAmounts(100, [
      { role: "creator", userId: 2, displayName: "主创", bps: 3333 },
      { role: "partner", userId: 3, displayName: "搭子", bps: 3333 },
      { role: "platform", userId: null, displayName: "平台", bps: 3334 },
    ]);
    expect(result.reduce((s, r) => s + r.amountCents, 0)).toBe(100);
    expect(result.map((r) => r.amountCents)).toEqual([33, 33, 34]);
  });

  it("handles zero amounts and fallback access safely", () => {
    const fallback = buildFallbackAccess(42, "独立作者");
    expect(fallback.freeTrialSeconds).toBe(30);
    expect(fallback.singleUnlockPriceCents).toBe(300);
    expect(fallback.passMonthlyPriceCents).toBe(2900);
    expect(computeSplitAmounts(0, fallback.splitPreview).map((r) => r.amountCents)).toEqual([0, 0]);
  });
});

describe("coplay-client fetchCoplayAccess sessionId forwarding", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("omits query string when sessionId is absent and encodes sessionId when provided", async () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch").mockImplementation(
      async () =>
        new Response(JSON.stringify(buildFallbackAccess(7, "主创")), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        }),
    );

    await fetchCoplayAccess(7);
    expect(fetchSpy).toHaveBeenNthCalledWith(
      1,
      "/api/coplay/access/7",
      expect.objectContaining({ method: "GET", credentials: "include" }),
    );

    await fetchCoplayAccess(7, "sess_abc-123");
    expect(fetchSpy).toHaveBeenNthCalledWith(
      2,
      "/api/coplay/access/7?sessionId=sess_abc-123",
      expect.objectContaining({ method: "GET", credentials: "include" }),
    );
  });
});
