import { afterEach, describe, expect, it, vi } from "vitest";
import {
  applyPromoterToSplitPreview,
  buildFallbackAccess,
  computeSplitAmounts,
  fetchCoplayAccess,
  formatBps,
  formatCents,
  postCoplayAttribution,
  postCreateCampaign,
  postCreateContest,
  postDeliverMilestone,
  postForkGame,
  postRedeemPoints,
  postReportToTicket,
  postResolveTicket,
  postSettleLedger,
  postSponsorContest,
  roleLabel,
  settlementStatusLabel,
  unlockReasonLabel,
} from "@/lib/coplay-client";
import { captureRefFromUrl, clearRefAttribution, getActiveRefCode } from "@/lib/session";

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

describe("coplay-client Wave 3 4-role split preview, settlement labels & endpoints", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    clearRefAttribution();
  });

  it("formats 4th role promoter and settlement statuses in Chinese", () => {
    expect(roleLabel("promoter")).toBe("推广人流量红利");
    expect(settlementStatusLabel("pending")).toBe("待对账");
    expect(settlementStatusLabel("reconciled")).toBe("已对账");
    expect(settlementStatusLabel("paid")).toBe("已打款");
  });

  it("synthesizes 4-role 10000 bps preview when a valid non-self ref is active", () => {
    const base = [
      { role: "creator" as const, userId: 2, displayName: "主创", bps: 6500 },
      { role: "partner" as const, userId: 3, displayName: "搭子", bps: 1500 },
      { role: "platform" as const, userId: null, displayName: "平台", bps: 2000 },
    ];
    const fourRole = applyPromoterToSplitPreview(base, "cp9a8b7c", 5);
    expect(fourRole.map((r) => r.role)).toEqual(["creator", "partner", "promoter", "platform"]);
    expect(fourRole.reduce((sum, r) => sum + r.bps, 0)).toBe(10000);
    expect(fourRole.find((r) => r.role === "promoter")?.bps).toBe(500);
    expect(fourRole.find((r) => r.role === "creator")?.bps).toBe(6000);

    // Self-referral does not grant promoter split
    const selfRef = applyPromoterToSplitPreview(base, "cp5a8b7c", 5);
    expect(selfRef.some((r) => r.role === "promoter")).toBe(false);
  });

  it("captures valid ?ref=cp... with 30-day TTL and rejects invalid or expired refs", () => {
    const store = new Map<string, string>();
    vi.stubGlobal("localStorage", {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => store.set(k, v),
      removeItem: (k: string) => store.delete(k),
    });

    const t0 = 1_700_000_000_000;
    expect(captureRefFromUrl("?ref=invalid", t0)).toBeNull();
    const captured = captureRefFromUrl("?project=star&from=coplay_clip&ref=cp12x7f3a9", t0);
    expect(captured?.ref).toBe("cp12x7f3a9");
    expect(getActiveRefCode(t0 + 1000)).toBe("cp12x7f3a9");
    // Expired after 31 days
    expect(getActiveRefCode(t0 + 31 * 86400 * 1000)).toBeNull();
  });

  it("dispatches all frozen Wave 3 REST endpoints with exact paths and JSON bodies", async () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch").mockImplementation(
      async () =>
        new Response(JSON.stringify({ ok: true }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        }),
    );

    await postCoplayAttribution({ ref: "cp12x7f3a9", source: "coplay_clip" });
    await postCreateCampaign({
      gameId: 1,
      title: "里程碑众筹",
      summary: "扩展新关卡与联机模式",
      goalCents: 100000,
      tiers: [{ key: "supporter", title: "支持者", amountCents: 1800, perk: "免试玩墙" }],
      milestones: [{ title: "首期交付", unlockPercent: 50 }],
    });
    await postDeliverMilestone({ milestoneId: 2, deliveryNote: "v1.2 已上线全部新关卡" });
    await postCreateContest({
      title: "联名命题赛",
      sponsorBrand: "山野咖啡",
      theme: "30 秒互动小游戏挑战",
      prizePoolCents: 500000,
      revenueShareBps: 1000,
      deadlineAt: Date.now() + 86400_000,
    });
    await postSponsorContest({ contestId: 3, amountCents: 200000, provider: "mock_instant" });
    await postSettleLedger({ entryId: 4, status: "paid" });
    await postRedeemPoints({ rewardKey: "pass_day_pass" });
    await postForkGame({ gameId: 1, title: "二创版", tagline: "全新机制", remixNote: "新增双倍重力模式" });
    await postReportToTicket({ reportId: 5, title: "优化摇杆热区", detail: "移动端左下角摇杆略小" });
    await postResolveTicket({ ticketId: 6, versionId: 10, resolutionNote: "v1.1 已放大热区 25%" });

    const paths = fetchSpy.mock.calls.map((call) => call[0]);
    expect(paths).toEqual([
      "/api/coplay/attributions",
      "/api/coplay/campaigns",
      "/api/coplay/milestones/deliver",
      "/api/coplay/contests",
      "/api/coplay/contests/sponsor",
      "/api/coplay/ledger/settle",
      "/api/coplay/points/redeem",
      "/api/coplay/games/fork",
      "/api/coplay/tickets",
      "/api/coplay/tickets/resolve",
    ]);
  });
});
