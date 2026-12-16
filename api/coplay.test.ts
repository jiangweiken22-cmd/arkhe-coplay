import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  buildGameSplitRecipients,
  calculateMultiPartySplit,
  type CoplayAccessResponse,
  type CoplayCheckoutResponse,
  type CoplayHubResponse,
} from "@contracts/coplay";

const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), "arkhe-coplay-p1-3-test-"));
const testDbPath = path.join(tmpRoot, "coplay-p1-3.sqlite");
const testStorageDir = path.join(tmpRoot, "storage");
const testLogDir = path.join(tmpRoot, "logs");

process.env.DATABASE_URL = testDbPath;
process.env.STORAGE_DRIVER = "LOCAL_FS";
process.env.STORAGE_LOCAL_DIR = testStorageDir;
process.env.LOG_DIR = testLogDir;
process.env.ALLOW_DEV_QUICK_LOGIN = "true";
process.env.APP_SECRET = "test-secret-for-coplay-phase1-3-suite";

let app: (typeof import("./boot"))["default"];
let seed: (typeof import("../db/seed"))["seed"];
let closeDb: (typeof import("./queries/connection"))["closeDb"];
let getDb: (typeof import("./queries/connection"))["getDb"];
let schema: typeof import("../db/schema");

function extractCookie(res: Response): string {
  const raw = res.headers.get("set-cookie") ?? "";
  return raw.split(";")[0] ?? "";
}

async function quickLogin(role: "player" | "creator" | "admin"): Promise<{ cookie: string; userId: number }> {
  const res = await app.request("http://127.0.0.1:3300/api/auth/quick-login", {
    method: "POST",
    headers: { "Content-Type": "application/json", Host: "127.0.0.1:3300" },
    body: JSON.stringify({ role }),
  });
  expect(res.status).toBe(200);
  const body = (await res.json()) as { user: { id: number } };
  return { cookie: extractCookie(res), userId: body.user.id };
}

async function registerUser(email: string, name: string): Promise<{ cookie: string; userId: number }> {
  const res = await app.request("http://127.0.0.1:3300/api/auth/register", {
    method: "POST",
    headers: { "Content-Type": "application/json", Host: "127.0.0.1:3300" },
    body: JSON.stringify({ email, password: "Password123!", name }),
  });
  expect(res.status).toBe(201);
  const body = (await res.json()) as { user: { id: number } };
  return { cookie: extractCookie(res), userId: body.user.id };
}

describe("源创 · ArkheCoplay Phase 1–3 后端契约与全链路集成测试", () => {
  beforeAll(async () => {
    const connMod = await import("./queries/connection");
    closeDb = connMod.closeDb;
    getDb = connMod.getDb;
    schema = await import("../db/schema");
    const seedMod = await import("../db/seed");
    seed = seedMod.seed;
    const bootMod = await import("./boot");
    app = bootMod.default;
  });

  afterAll(() => {
    closeDb?.();
    fs.rmSync(tmpRoot, { recursive: true, force: true });
  });

  it("最大余数法多方整数基点分账在奇数与边界金额下恒等守恒", () => {
    const recipients = buildGameSplitRecipients({
      creatorId: 10,
      creatorName: "芽芽实验室",
      contractedPartners: [{ userId: 11, displayName: "独立音效师阿泽", shareBps: 1500 }],
    });
    expect(recipients.map((r) => r.bps)).toEqual([6500, 1500, 2000]);

    // 301 分在 6500/1500/2000 bps 下：base = 195 + 45 + 60 = 300，余数最大给主创 +1 => 196 + 45 + 60 = 301
    const split301 = calculateMultiPartySplit(301, recipients);
    expect(split301.map((p) => p.amountCents)).toEqual([196, 45, 60]);
    expect(split301.reduce((sum, p) => sum + p.amountCents, 0)).toBe(301);

    // 多搭子 + 1 分、0 分、大额奇数守恒验证
    const fourWay = buildGameSplitRecipients({
      creatorId: 10,
      creatorName: "主创",
      contractedPartners: [
        { userId: 11, displayName: "美术搭子", shareBps: 2333 },
        { userId: 12, displayName: "音效搭子", shareBps: 1334 },
      ],
    });
    expect(fourWay.map((r) => r.bps)).toEqual([4333, 2333, 1334, 2000]);
    for (const cents of [0, 1, 7, 99, 301, 2900, 999999]) {
      const postings = calculateMultiPartySplit(cents, fourWay);
      expect(postings.reduce((sum, p) => sum + p.amountCents, 0)).toBe(cents);
      expect(postings.every((p) => Number.isSafeInteger(p.amountCents) && p.amountCents >= 0)).toBe(true);
    }

    // 超限基点或非 10000 基点必须拒绝
    expect(() =>
      buildGameSplitRecipients({
        creatorId: 10,
        creatorName: "主创",
        contractedPartners: [{ userId: 11, displayName: "搭子", shareBps: 7001 }],
      }),
    ).toThrow();
    expect(() =>
      calculateMultiPartySplit(300, [
        { recipientRole: "creator", recipientId: 1, recipientName: "A", bps: 7000 },
        { recipientRole: "platform", recipientId: null, recipientName: "P", bps: 2000 },
      ]),
    ).toThrow();
  });

  it("连续两次执行 seed 完全幂等且灌入完整 Phase 1–3 共创数据", async () => {
    await seed();
    const db = getDb();
    const snap1 = {
      pricing: (await db.select().from(schema.gamePricing)).length,
      campaigns: (await db.select().from(schema.crowdfundCampaigns)).length,
      milestones: (await db.select().from(schema.crowdfundMilestones)).length,
      roles: (await db.select().from(schema.partnerRoles)).length,
      reports: (await db.select().from(schema.playtestReports)).length,
      contests: (await db.select().from(schema.brandContests)).length,
      ledger: (await db.select().from(schema.coplayLedgerEntries)).length,
    };

    expect(snap1.pricing).toBe(9);
    expect(snap1.campaigns).toBeGreaterThanOrEqual(3);
    expect(snap1.milestones).toBeGreaterThanOrEqual(9);
    expect(snap1.roles).toBeGreaterThanOrEqual(4);
    expect(snap1.reports).toBeGreaterThanOrEqual(3);
    expect(snap1.contests).toBeGreaterThanOrEqual(2);
    expect(snap1.ledger).toBeGreaterThanOrEqual(8);

    await seed();
    const snap2 = {
      pricing: (await db.select().from(schema.gamePricing)).length,
      campaigns: (await db.select().from(schema.crowdfundCampaigns)).length,
      milestones: (await db.select().from(schema.crowdfundMilestones)).length,
      roles: (await db.select().from(schema.partnerRoles)).length,
      reports: (await db.select().from(schema.playtestReports)).length,
      contests: (await db.select().from(schema.brandContests)).length,
      ledger: (await db.select().from(schema.coplayLedgerEntries)).length,
    };
    expect(snap2).toEqual(snap1);
  }, 30_000);

  it("30s 试玩墙权限校验 -> 单作微付费解锁、幂等防重与 Coplay Pass 月卡畅玩", async () => {
    const db = getDb();
    const allGames = await db.select().from(schema.games);
    const weekly = allGames.find((g) => g.slug === "weekly-escape")!;
    const open2048 = allGames.find((g) => g.slug === "open-2048")!;
    const palette = allGames.find((g) => g.slug === "palette-lab")!;

    // 未登录访问免费标杆作品
    const freeRes = await app.request(`http://127.0.0.1:3300/api/coplay/access/${open2048.id}`);
    expect(freeRes.status).toBe(200);
    const freeBody = (await freeRes.json()) as CoplayAccessResponse;
    expect(freeBody.unlocked).toBe(true);
    expect(freeBody.unlockReason).toBe("free");
    expect(freeBody.singleUnlockPriceCents).toBe(0);

    // 未登录结账必须返回 401
    const unauthCheckout = await app.request("http://127.0.0.1:3300/api/coplay/checkout", {
      method: "POST",
      headers: { "Content-Type": "application/json", Host: "127.0.0.1:3300" },
      body: JSON.stringify({ mode: "single_game", gameId: weekly.id, provider: "mock_instant" }),
    });
    expect(unauthCheckout.status).toBe(401);

    // 普通玩家登录，访问收费作品处于 trial_only 态
    const { cookie: playerCookie } = await quickLogin("player");
    const beforeAccessRes = await app.request(
      `http://127.0.0.1:3300/api/coplay/access/${weekly.id}`,
      { headers: { Cookie: playerCookie, Host: "127.0.0.1:3300" } },
    );
    expect(beforeAccessRes.status).toBe(200);
    const beforeAccess = (await beforeAccessRes.json()) as CoplayAccessResponse;
    expect(beforeAccess.unlocked).toBe(false);
    expect(beforeAccess.unlockReason).toBe("trial_only");
    expect(beforeAccess.freeTrialSeconds).toBe(30);
    expect(beforeAccess.singleUnlockPriceCents).toBe(300);
    expect(beforeAccess.splitPreview.map((s) => s.bps)).toEqual([6500, 1500, 2000]);

    // 单作解锁 + 幂等键防重
    const ledgerCountBefore = (await db.select().from(schema.coplayLedgerEntries)).length;
    const checkoutReq = {
      mode: "single_game",
      gameId: weekly.id,
      provider: "wechat_split",
      idempotencyKey: "idem-weekly-single-001",
    };
    const buy1Res = await app.request("http://127.0.0.1:3300/api/coplay/checkout", {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: playerCookie, Host: "127.0.0.1:3300" },
      body: JSON.stringify(checkoutReq),
    });
    expect(buy1Res.status).toBe(200);
    const buy1 = (await buy1Res.json()) as CoplayCheckoutResponse;
    expect(buy1.ok).toBe(true);
    expect(buy1.amountCents).toBe(300);
    expect(buy1.expiresAt).toBeNull();
    expect(buy1.postings.map((p) => p.amountCents)).toEqual([195, 45, 60]);
    expect(buy1.postings.reduce((sum, p) => sum + p.amountCents, 0)).toBe(300);

    // 重复提交相同 idempotencyKey 必须返回原订单且不再新增流水
    const buy2Res = await app.request("http://127.0.0.1:3300/api/coplay/checkout", {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: playerCookie, Host: "127.0.0.1:3300" },
      body: JSON.stringify(checkoutReq),
    });
    expect(buy2Res.status).toBe(200);
    const buy2 = (await buy2Res.json()) as CoplayCheckoutResponse;
    expect(buy2.orderNo).toBe(buy1.orderNo);
    const ledgerCountAfter = (await db.select().from(schema.coplayLedgerEntries)).length;
    expect(ledgerCountAfter).toBe(ledgerCountBefore + 3);

    // 再次查询 access 已变为 single_purchase 解锁
    const afterAccessRes = await app.request(
      `http://127.0.0.1:3300/api/coplay/access/${weekly.id}`,
      { headers: { Cookie: playerCookie, Host: "127.0.0.1:3300" } },
    );
    const afterAccess = (await afterAccessRes.json()) as CoplayAccessResponse;
    expect(afterAccess.unlocked).toBe(true);
    expect(afterAccess.unlockReason).toBe("single_purchase");

    // 注册新用户开通 Coplay Pass 月卡 -> 全站付费作品畅玩解锁
    const { cookie: passCookie } = await registerUser("pass-holder@arkhe.local", "月卡畅玩玩家");
    const passRes = await app.request("http://127.0.0.1:3300/api/coplay/checkout", {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: passCookie, Host: "127.0.0.1:3300" },
      body: JSON.stringify({
        mode: "monthly_pass",
        provider: "alipay_royalty",
        idempotencyKey: "idem-monthly-pass-001",
      }),
    });
    expect(passRes.status).toBe(200);
    const passBody = (await passRes.json()) as CoplayCheckoutResponse;
    expect(passBody.amountCents).toBe(2900);
    expect(passBody.expiresAt).toBeGreaterThan(Date.now());
    expect(passBody.postings.reduce((sum, p) => sum + p.amountCents, 0)).toBe(2900);

    const paletteAccessRes = await app.request(
      `http://127.0.0.1:3300/api/coplay/access/${palette.id}`,
      { headers: { Cookie: passCookie, Host: "127.0.0.1:3300" } },
    );
    const paletteAccess = (await paletteAccessRes.json()) as CoplayAccessResponse;
    expect(paletteAccess.unlocked).toBe(true);
    expect(paletteAccess.unlockReason).toBe("monthly_pass");
    expect(paletteAccess.subscription?.planKey).toBe("coplay_pass_monthly");
  });

  it("认证试玩官 60 秒真实遥测硬门禁：<60s 返回 403，>=60s 成功入库并发放 25 积分", async () => {
    const db = getDb();
    const [nightGame] = await db
      .select()
      .from(schema.games)
      .where(eq(schema.games.slug, "night-store"))
      .limit(1);

    const { cookie: testerCookie, userId: testerId } = await registerUser(
      "tester60@arkhe.local",
      "认证试玩官小测试",
    );

    // 写入 45 秒真实会话 -> 提交评单必须被 403 拦截
    const sessionId = "test_playtest_sess_001";
    await db.insert(schema.playSessions).values({
      id: sessionId,
      gameId: nightGame.id,
      userId: testerId,
      source: "direct",
      durationSeconds: 45,
      effective: true,
      completed: false,
      startedAt: new Date(),
      lastActiveAt: new Date(),
    });

    const payload = {
      gameId: nightGame.id,
      sessionId,
      funScore: 5,
      clarityScore: 4,
      difficultyScore: 4,
      stabilityScore: 5,
      verdict: "前 60 秒节奏非常稳，建议在选项切换时补充柔和音效提示。",
      annotations: [{ x: 0.2, y: 0.3, w: 0.4, h: 0.25, label: "此处按钮触控热区偏小" }],
      screenshotDataUrl: null,
    };

    const blockedRes = await app.request("http://127.0.0.1:3300/api/coplay/playtest-reports", {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: testerCookie, Host: "127.0.0.1:3300" },
      body: JSON.stringify(payload),
    });
    expect(blockedRes.status).toBe(403);
    const blockedBody = (await blockedRes.json()) as {
      code: string;
      details: { playedSeconds: number; requiredSeconds: number };
    };
    expect(blockedBody.code).toBe("PLAYTEST_DURATION_INSUFFICIENT");
    expect(blockedBody.details).toEqual({ playedSeconds: 45, requiredSeconds: 60 });

    // 更新会话至 75 秒 -> 门禁放行并奖励 25 积分
    await db
      .update(schema.playSessions)
      .set({ durationSeconds: 75 })
      .where(eq(schema.playSessions.id, sessionId));

    const okRes = await app.request("http://127.0.0.1:3300/api/coplay/playtest-reports", {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: testerCookie, Host: "127.0.0.1:3300" },
      body: JSON.stringify(payload),
    });
    expect(okRes.status).toBe(201);
    const okBody = (await okRes.json()) as {
      ok: true;
      reportId: number;
      playedSeconds: number;
      rewardPoints: number;
    };
    expect(okBody.ok).toBe(true);
    expect(okBody.reportId).toBeGreaterThan(0);
    expect(okBody.playedSeconds).toBe(75);
    expect(okBody.rewardPoints).toBe(25);

    const [ptAccount] = await db
      .select()
      .from(schema.pointAccounts)
      .where(eq(schema.pointAccounts.userId, testerId))
      .limit(1);
    expect(ptAccount?.balance).toBe(25);
  });

  it("里程碑众筹支持：自动解锁里程碑、达标 100% 转为 funded 并赋予支持者作品畅玩权限", async () => {
    const db = getDb();
    const [campaign] = await db
      .select()
      .from(schema.crowdfundCampaigns)
      .where(eq(schema.crowdfundCampaigns.slug, "weekly-escape-season2"))
      .limit(1);

    const { cookie: backerCookie } = await registerUser("backer@arkhe.local", "众筹支持者老王");

    // 初始 52000 / 100000，支持 10000 分 => 62000，解锁 60% 里程碑（共 2 个）
    const pledge1Res = await app.request("http://127.0.0.1:3300/api/coplay/campaigns/pledge", {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: backerCookie, Host: "127.0.0.1:3300" },
      body: JSON.stringify({
        campaignId: campaign.id,
        tierKey: "co_designer",
        amountCents: 10000,
        note: "冲刺 60% 关卡编辑器里程碑！",
        provider: "mock_instant",
      }),
    });
    expect(pledge1Res.status).toBe(200);
    const pledge1 = (await pledge1Res.json()) as {
      ok: true;
      pledgeId: number;
      orderNo: string;
      raisedCents: number;
      goalCents: number;
      status: string;
      unlockedMilestones: number;
      gameUnlocked: boolean;
    };
    expect(pledge1.raisedCents).toBe(62000);
    expect(pledge1.status).toBe("active");
    expect(pledge1.unlockedMilestones).toBe(2);
    expect(pledge1.gameUnlocked).toBe(true);

    // 验证支持者立刻获得该作品畅玩权益
    const accessRes = await app.request(
      `http://127.0.0.1:3300/api/coplay/access/${campaign.gameId}`,
      { headers: { Cookie: backerCookie, Host: "127.0.0.1:3300" } },
    );
    const access = (await accessRes.json()) as CoplayAccessResponse;
    expect(access.unlocked).toBe(true);
    expect(access.unlockReason).toBe("crowdfund_backer");

    // 继续支持 40000 分 => 102000 >= 100000，状态升为 funded 且解锁全部 3 个里程碑
    const pledge2Res = await app.request("http://127.0.0.1:3300/api/coplay/campaigns/pledge", {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: backerCookie, Host: "127.0.0.1:3300" },
      body: JSON.stringify({
        campaignId: campaign.id,
        tierKey: "producer",
        amountCents: 40000,
        note: "直接冲线 100%！",
        provider: "stripe_connect",
      }),
    });
    expect(pledge2Res.status).toBe(200);
    const pledge2 = (await pledge2Res.json()) as {
      raisedCents: number;
      status: string;
      unlockedMilestones: number;
    };
    expect(pledge2.raisedCents).toBe(102000);
    expect(pledge2.status).toBe("funded");
    expect(pledge2.unlockedMilestones).toBe(3);
  });

  it("开发搭子发布 -> 申请 -> 审批签约 -> 后续交易立即按新基点拆账给搭子", async () => {
    const db = getDb();
    const [rooftop] = await db
      .select()
      .from(schema.games)
      .where(eq(schema.games.slug, "rooftop-garden"))
      .limit(1);

    const { cookie: adminCookie } = await quickLogin("admin");
    const { cookie: partnerCookie, userId: partnerUserId } = await registerUser(
      "partner-dev@arkhe.local",
      "共创动效搭子小周",
    );
    const { cookie: buyerCookie } = await registerUser("rooftop-buyer@arkhe.local", "天台买单玩家");

    // 非主创普通用户发布搭子岗位必须被 403 拒绝
    const forbiddenRoleRes = await app.request("http://127.0.0.1:3300/api/coplay/partners/roles", {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: partnerCookie, Host: "127.0.0.1:3300" },
      body: JSON.stringify({
        gameId: rooftop.id,
        roleTitle: "越权岗位",
        skills: "Canvas",
        shareBps: 1000,
        commitment: "每周 3 小时",
      }),
    });
    expect(forbiddenRoleRes.status).toBe(403);

    // 管理员代发布新搭子岗位（1500 bps）
    const createRoleRes = await app.request("http://127.0.0.1:3300/api/coplay/partners/roles", {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: adminCookie, Host: "127.0.0.1:3300" },
      body: JSON.stringify({
        gameId: rooftop.id,
        roleTitle: "天台像素植物动效搭子",
        skills: "SVG 动画 / Canvas2D 粒子",
        shareBps: 1500,
        commitment: "每周 6 小时共创四季植物动效",
      }),
    });
    expect(createRoleRes.status).toBe(201);
    const { roleId } = (await createRoleRes.json()) as { ok: true; roleId: number };

    // 搭子提交申请
    const applyRes = await app.request("http://127.0.0.1:3300/api/coplay/partners/apply", {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: partnerCookie, Host: "127.0.0.1:3300" },
      body: JSON.stringify({
        roleId,
        pitch: "擅长温暖治愈风格 SVG/Canvas 动效，已完成多套 MIT 植物动画开源组件。",
        portfolioUrl: "https://example.com/zhou-portfolio",
      }),
    });
    expect(applyRes.status).toBe(201);
    const { applicationId } = (await applyRes.json()) as { ok: true; applicationId: number };

    // 审批通过签约
    const decideRes = await app.request("http://127.0.0.1:3300/api/coplay/partners/decide", {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: adminCookie, Host: "127.0.0.1:3300" },
      body: JSON.stringify({ applicationId, decision: "accepted" }),
    });
    expect(decideRes.status).toBe(200);
    const decided = (await decideRes.json()) as {
      ok: true;
      roleId: number;
      status: string;
      partnerUserId: number;
      shareBps: number;
    };
    expect(decided).toEqual({
      ok: true,
      roleId,
      status: "contracted",
      partnerUserId,
      shareBps: 1500,
    });

    // 验证新签约搭子自动获得作品畅玩权限且 splitPreview 立即变为 6500 / 1500 / 2000
    const partnerAccessRes = await app.request(
      `http://127.0.0.1:3300/api/coplay/access/${rooftop.id}`,
      { headers: { Cookie: partnerCookie, Host: "127.0.0.1:3300" } },
    );
    const partnerAccess = (await partnerAccessRes.json()) as CoplayAccessResponse;
    expect(partnerAccess.unlocked).toBe(true);
    expect(partnerAccess.unlockReason).toBe("partner");
    expect(partnerAccess.splitPreview.map((s) => s.bps)).toEqual([6500, 1500, 2000]);

    // 另一玩家购买 rooftop-garden (400 分)，新签约搭子立即获得 15% = 60 分拆账！
    const checkoutRes = await app.request("http://127.0.0.1:3300/api/coplay/checkout", {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: buyerCookie, Host: "127.0.0.1:3300" },
      body: JSON.stringify({
        mode: "single_game",
        gameId: rooftop.id,
        provider: "mock_instant",
      }),
    });
    expect(checkoutRes.status).toBe(200);
    const checkout = (await checkoutRes.json()) as CoplayCheckoutResponse;
    expect(checkout.amountCents).toBe(400);
    const partnerPosting = checkout.postings.find((p) => p.recipientRole === "partner");
    expect(partnerPosting).toBeDefined();
    expect(partnerPosting?.recipientId).toBe(partnerUserId);
    expect(partnerPosting?.bps).toBe(1500);
    expect(partnerPosting?.amountCents).toBe(60);
    expect(checkout.postings.reduce((sum, p) => sum + p.amountCents, 0)).toBe(400);
  });

  it("9:16 联名切片登记、跨界赛事报名、Hub 聚合、tRPC 镜像与全部沙箱入口 200 验证", async () => {
    const db = getDb();
    const allGames = await db.select().from(schema.games);
    const weekly = allGames.find((g) => g.slug === "weekly-escape")!;
    const [contest] = await db
      .select()
      .from(schema.brandContests)
      .where(eq(schema.brandContests.slug, "arkhe-coffee-rush-2026"))
      .limit(1);

    const { cookie: creatorCookie } = await quickLogin("creator");

    // 1. 登记 9:16 联名推广切片
    const clipRes = await app.request("http://127.0.0.1:3300/api/coplay/promo-clips", {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: creatorCookie, Host: "127.0.0.1:3300" },
      body: JSON.stringify({
        gameId: weekly.id,
        channel: "douyin",
        durationSeconds: 15,
        captionText: "周五 17:59 极限躲避周报，15 秒实录高能挑战！",
      }),
    });
    expect(clipRes.status).toBe(201);
    const clip = (await clipRes.json()) as {
      ok: true;
      contentItemId: number;
      shareUrl: string;
      hashtags: string[];
      coBrandBadge: string;
    };
    expect(clip.contentItemId).toBeGreaterThan(0);
    expect(clip.shareUrl).toBe("/?project=weekly-escape&from=coplay_clip");
    expect(clip.hashtags).toContain("#源创ArkheCoplay");
    expect(clip.coBrandBadge).toContain("源创 · ArkheCoplay");

    // 2. 报名跨界品牌联名赛事
    const enterRes = await app.request("http://127.0.0.1:3300/api/coplay/contests/enter", {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: creatorCookie, Host: "127.0.0.1:3300" },
      body: JSON.stringify({
        contestId: contest.id,
        gameId: weekly.id,
        pitch: "结合山雾精品咖啡晨间清醒 Buff 打造 3 分钟极限避障联动关卡。",
      }),
    });
    expect(enterRes.status).toBe(201);
    const entered = (await enterRes.json()) as { ok: true; entryId: number; entryCount: number };
    expect(entered.entryId).toBeGreaterThan(0);
    expect(entered.entryCount).toBe(3);

    // 重复报名返回 400
    const dupEnterRes = await app.request("http://127.0.0.1:3300/api/coplay/contests/enter", {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: creatorCookie, Host: "127.0.0.1:3300" },
      body: JSON.stringify({
        contestId: contest.id,
        gameId: weekly.id,
        pitch: "重复报名测试",
      }),
    });
    expect(dupEnterRes.status).toBe(400);

    // 3. GET /api/coplay/hub 与 tRPC 镜像 coplay.hub 验证
    const hubRes = await app.request("http://127.0.0.1:3300/api/coplay/hub", {
      headers: { Cookie: creatorCookie, Host: "127.0.0.1:3300" },
    });
    expect(hubRes.status).toBe(200);
    const hub = (await hubRes.json()) as CoplayHubResponse;
    expect(hub.brand.fullTitle).toBe("源创 · ArkheCoplay");
    expect(hub.mySummary.authenticated).toBe(true);
    expect(hub.playtestBounties.length).toBe(9);
    expect(hub.campaigns.length).toBeGreaterThanOrEqual(3);
    expect(hub.partnerRoles.length).toBeGreaterThanOrEqual(5);
    expect(hub.contests.length).toBeGreaterThanOrEqual(2);
    expect(hub.ledgerEntries.length).toBeGreaterThan(0);
    expect(hub.ipLeaderboard.length).toBe(9);
    for (let i = 1; i < hub.ipLeaderboard.length; i++) {
      expect(hub.ipLeaderboard[i - 1].ipHeatScore).toBeGreaterThanOrEqual(
        hub.ipLeaderboard[i].ipHeatScore,
      );
      expect(hub.ipLeaderboard[i].rank).toBe(i + 1);
    }

    const trpcHubRes = await app.request("http://127.0.0.1:3300/api/trpc/coplay.hub");
    expect(trpcHubRes.status).toBe(200);

    // 4. 所有已发布作品沙箱入口 index.html 均返回 200 且带有安全响应头
    for (const game of allGames) {
      expect(game.currentVersionId).toBeTruthy();
      const rtRes = await app.request(
        `http://127.0.0.1:3300/api/runtime/${game.currentVersionId}/index.html`,
      );
      expect(rtRes.status).toBe(200);
      expect(rtRes.headers.get("x-content-type-options")).toBe("nosniff");
      expect(rtRes.headers.get("cache-control")).toBe("no-store");
      expect(rtRes.headers.get("content-security-policy")).toContain("sandbox allow-scripts");
    }
  });
});
