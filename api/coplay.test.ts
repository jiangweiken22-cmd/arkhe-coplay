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

  it("连续两次执行 seed 完全幂等且灌入完整 Phase 1–3 与 Wave 3 共创数据", async () => {
    await seed();
    const db = getDb();
    const [devCreator] = await db
      .select()
      .from(schema.users)
      .where(eq(schema.users.email, "creator@arkhe.local"))
      .limit(1);
    expect(devCreator).toBeDefined();
    const devCreatorGames = await db
      .select()
      .from(schema.games)
      .where(eq(schema.games.creatorId, devCreator.id));
    expect(devCreatorGames.map((g) => g.slug).sort()).toEqual(["palette-lab", "weekly-escape"]);

    const snap1 = {
      pricing: (await db.select().from(schema.gamePricing)).length,
      campaigns: (await db.select().from(schema.crowdfundCampaigns)).length,
      milestones: (await db.select().from(schema.crowdfundMilestones)).length,
      roles: (await db.select().from(schema.partnerRoles)).length,
      reports: (await db.select().from(schema.playtestReports)).length,
      contests: (await db.select().from(schema.brandContests)).length,
      ledger: (await db.select().from(schema.coplayLedgerEntries)).length,
      tickets: (await db.select().from(schema.iterationTickets)).length,
      attributions: (await db.select().from(schema.promoterAttributions)).length,
      invites: (await db.select().from(schema.inviteRelations)).length,
      briefs: (await db.select().from(schema.brandBriefs)).length,
      complaints: (await db.select().from(schema.complaints)).length,
      auditLogs: (await db.select().from(schema.auditLogs)).length,
      threads: (await db.select().from(schema.interactionThreads)).length,
      orders: (await db.select().from(schema.creatorOrders)).length,
      settlements: (await db.select().from(schema.settlementEntries)).length,
    };

    expect(snap1.pricing).toBe(9);
    expect(snap1.campaigns).toBeGreaterThanOrEqual(3);
    expect(snap1.milestones).toBeGreaterThanOrEqual(9);
    expect(snap1.roles).toBeGreaterThanOrEqual(4);
    expect(snap1.reports).toBeGreaterThanOrEqual(4);
    expect(snap1.contests).toBeGreaterThanOrEqual(2);
    expect(snap1.ledger).toBeGreaterThanOrEqual(12);
    expect(snap1.tickets).toBeGreaterThanOrEqual(2);
    expect(snap1.attributions).toBeGreaterThanOrEqual(3);
    expect(snap1.invites).toBeGreaterThanOrEqual(2);
    expect(snap1.briefs).toBeGreaterThanOrEqual(2);
    expect(snap1.complaints).toBeGreaterThanOrEqual(1);
    expect(snap1.auditLogs).toBeGreaterThanOrEqual(3);
    expect(snap1.threads).toBeGreaterThanOrEqual(2);
    expect(snap1.orders).toBeGreaterThanOrEqual(2);
    expect(snap1.settlements).toBeGreaterThanOrEqual(1);

    await seed();
    const snap2 = {
      pricing: (await db.select().from(schema.gamePricing)).length,
      campaigns: (await db.select().from(schema.crowdfundCampaigns)).length,
      milestones: (await db.select().from(schema.crowdfundMilestones)).length,
      roles: (await db.select().from(schema.partnerRoles)).length,
      reports: (await db.select().from(schema.playtestReports)).length,
      contests: (await db.select().from(schema.brandContests)).length,
      ledger: (await db.select().from(schema.coplayLedgerEntries)).length,
      tickets: (await db.select().from(schema.iterationTickets)).length,
      attributions: (await db.select().from(schema.promoterAttributions)).length,
      invites: (await db.select().from(schema.inviteRelations)).length,
      briefs: (await db.select().from(schema.brandBriefs)).length,
      complaints: (await db.select().from(schema.complaints)).length,
      auditLogs: (await db.select().from(schema.auditLogs)).length,
      threads: (await db.select().from(schema.interactionThreads)).length,
      orders: (await db.select().from(schema.creatorOrders)).length,
      settlements: (await db.select().from(schema.settlementEntries)).length,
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

  it("Wave 3-1: 推广归因落库、防自推自买与 4 角色 10000-bps 实时分账守恒", async () => {
    const db = getDb();
    const allGames = await db.select().from(schema.games);
    const weekly = allGames.find((g) => g.slug === "weekly-escape")!;
    const [campaign] = await db
      .select()
      .from(schema.crowdfundCampaigns)
      .where(eq(schema.crowdfundCampaigns.slug, "weekly-escape-season2"))
      .limit(1);

    const { cookie: promoterCookie, userId: promoterId } = await registerUser(
      "promoter-wave3@arkhe.local",
      "爆款推广官小林",
    );
    const { cookie: buyerCookie, userId: buyerId } = await registerUser(
      "referred-buyer@arkhe.local",
      "被带量玩家小陈",
    );

    // 获取推广人专属稳定 refCode
    const accessForRefRes = await app.request(
      `http://127.0.0.1:3300/api/coplay/access/${weekly.id}`,
      { headers: { Cookie: promoterCookie, Host: "127.0.0.1:3300" } },
    );
    const accessForRef = (await accessForRefRes.json()) as CoplayAccessResponse & {
      refCode: string | null;
    };
    expect(accessForRef.refCode).toBe(`cp${promoterId}arkhe`);

    // 1. 自推自买静默忽略
    const selfAttrRes = await app.request("http://127.0.0.1:3300/api/coplay/attributions", {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: promoterCookie, Host: "127.0.0.1:3300" },
      body: JSON.stringify({ ref: accessForRef.refCode, gameId: weekly.id, source: "douyin" }),
    });
    expect(selfAttrRes.status).toBe(200);
    const selfAttr = (await selfAttrRes.json()) as { recorded: boolean; ignoredReason: string | null };
    expect(selfAttr.recorded).toBe(false);
    expect(selfAttr.ignoredReason).toBe("self_referral");

    // 2. 非本人访问落库 promoter_attributions 与幂等 invite_relations
    const attrRes = await app.request("http://127.0.0.1:3300/api/coplay/attributions", {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: buyerCookie, Host: "127.0.0.1:3300" },
      body: JSON.stringify({ ref: accessForRef.refCode, gameId: weekly.id, source: "douyin" }),
    });
    expect(attrRes.status).toBe(200);
    const attrBody = (await attrRes.json()) as {
      ok: true;
      recorded: boolean;
      promoterId: number;
      inviteRecorded: boolean;
    };
    expect(attrBody.recorded).toBe(true);
    expect(attrBody.promoterId).toBe(promoterId);
    expect(attrBody.inviteRecorded).toBe(true);

    // 3. 买家不显式传 ref 结账：自动回溯 30 天内归因，写入 4 角色严格 10000-bps 分账（6000/1500/500/2000）
    const checkoutRes = await app.request("http://127.0.0.1:3300/api/coplay/checkout", {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: buyerCookie, Host: "127.0.0.1:3300" },
      body: JSON.stringify({
        mode: "single_game",
        gameId: weekly.id,
        provider: "wechat_split",
        idempotencyKey: "idem-wave3-four-way-001",
      }),
    });
    expect(checkoutRes.status).toBe(200);
    const checkout = (await checkoutRes.json()) as CoplayCheckoutResponse;
    expect(checkout.postings.map((p) => p.recipientRole)).toEqual([
      "creator",
      "partner",
      "promoter",
      "platform",
    ]);
    expect(checkout.postings.map((p) => p.bps)).toEqual([6000, 1500, 500, 2000]);
    expect(checkout.postings.reduce((s, p) => s + p.bps, 0)).toBe(10000);
    expect(checkout.postings.map((p) => p.amountCents)).toEqual([180, 45, 15, 60]);
    expect(checkout.postings.reduce((s, p) => s + p.amountCents, 0)).toBe(300);

    // 4. 众筹支持回溯归因也走 4 角色守恒；且显式传入买家自己的 ref 严禁拿推广分成
    const pledgeSelfRes = await app.request("http://127.0.0.1:3300/api/coplay/campaigns/pledge", {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: buyerCookie, Host: "127.0.0.1:3300" },
      body: JSON.stringify({
        campaignId: campaign.id,
        tierKey: "supporter",
        amountCents: 1901,
        ref: `cp${buyerId}arkhe`,
      }),
    });
    expect(pledgeSelfRes.status).toBe(200);
    const pledgeSelf = (await pledgeSelfRes.json()) as {
      postings: Array<{ recipientRole: string; bps: number; amountCents: number }>;
    };
    expect(pledgeSelf.postings.some((p) => p.recipientRole === "promoter")).toBe(false);
    expect(pledgeSelf.postings.reduce((s, p) => s + p.amountCents, 0)).toBe(1901);

    const pledgePromoRes = await app.request("http://127.0.0.1:3300/api/coplay/campaigns/pledge", {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: buyerCookie, Host: "127.0.0.1:3300" },
      body: JSON.stringify({
        campaignId: campaign.id,
        tierKey: "supporter",
        amountCents: 1901,
      }),
    });
    expect(pledgePromoRes.status).toBe(200);
    const pledgePromo = (await pledgePromoRes.json()) as {
      postings: Array<{ recipientRole: string; recipientId: number | null; bps: number; amountCents: number }>;
    };
    const promoPosting = pledgePromo.postings.find((p) => p.recipientRole === "promoter");
    expect(promoPosting?.recipientId).toBe(promoterId);
    expect(promoPosting?.bps).toBe(500);
    expect(pledgePromo.postings.reduce((s, p) => s + p.bps, 0)).toBe(10000);
    expect(pledgePromo.postings.reduce((s, p) => s + p.amountCents, 0)).toBe(1901);

    // 校验推广人 Hub 统计已实时反映推广收益与拉新人数
    const promoterHubRes = await app.request("http://127.0.0.1:3300/api/coplay/hub", {
      headers: { Cookie: promoterCookie, Host: "127.0.0.1:3300" },
    });
    const promoterHub = (await promoterHubRes.json()) as CoplayHubResponse;
    expect(promoterHub.mySummary.refCode).toBe(`cp${promoterId}arkhe`);
    expect(promoterHub.mySummary.invitedPlayerCount).toBe(1);
    expect(promoterHub.mySummary.promoterEarnedCents).toBe(15 + (promoPosting?.amountCents ?? 0));
  });

  it("Wave 3-2: 创作者新建众筹与里程碑交付、品牌新建赛事、越权参赛 403 与赞助 10000-bps 防重分账", async () => {
    const db = getDb();
    const allGames = await db.select().from(schema.games);
    const palette = allGames.find((g) => g.slug === "palette-lab")!;
    const weekly = allGames.find((g) => g.slug === "weekly-escape")!;
    const { cookie: creatorCookie } = await quickLogin("creator");
    const { cookie: strangerCookie } = await registerUser(
      "stranger-wave3@arkhe.local",
      "路人玩家小张",
    );

    // 1. 非主创新建众筹必须 403
    const forbiddenCampaignRes = await app.request("http://127.0.0.1:3300/api/coplay/campaigns", {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: strangerCookie, Host: "127.0.0.1:3300" },
      body: JSON.stringify({
        gameId: palette.id,
        title: "越群众筹",
        summary: "尝试越权建众筹项目",
        goalCents: 10000,
        tiers: [{ key: "s", title: "支持", amountCents: 1000, perk: "解锁" }],
        milestones: [{ title: "50% 里程碑", unlockPercent: 50 }],
      }),
    });
    expect(forbiddenCampaignRes.status).toBe(403);

    // 2. 主创新建众筹 -> 支持解锁里程碑 -> 主创交付里程碑
    const createCampaignRes = await app.request("http://127.0.0.1:3300/api/coplay/campaigns", {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: creatorCookie, Host: "127.0.0.1:3300" },
      body: JSON.stringify({
        gameId: palette.id,
        title: "《配色显微镜》色盲模拟与 Figma Token 导出扩充",
        summary: "新增三类色觉障碍实时预览与一键导出 Design Token JSON。",
        goalCents: 20000,
        tiers: [
          { key: "supporter", title: "设计师应援档", amountCents: 10000, perk: "完整版解锁 + 鸣谢" },
        ],
        milestones: [
          { title: "50% 解锁：色觉障碍模拟滤镜", unlockPercent: 50 },
          { title: "100% 解锁：一键导出 Tailwind & CSS Token", unlockPercent: 100 },
        ],
      }),
    });
    expect(createCampaignRes.status).toBe(201);
    const createdCampaign = (await createCampaignRes.json()) as {
      campaignId: number;
      milestoneIds: number[];
    };

    // 未解锁里程碑不可交付 (400)
    const deliverLockedRes = await app.request("http://127.0.0.1:3300/api/coplay/milestones/deliver", {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: creatorCookie, Host: "127.0.0.1:3300" },
      body: JSON.stringify({
        milestoneId: createdCampaign.milestoneIds[0],
        deliveryNote: "尝试提前交付未解锁里程碑",
      }),
    });
    expect(deliverLockedRes.status).toBe(400);

    // 支持 10000 分达到 50% 解锁第 1 个里程碑
    const pledgeRes = await app.request("http://127.0.0.1:3300/api/coplay/campaigns/pledge", {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: strangerCookie, Host: "127.0.0.1:3300" },
      body: JSON.stringify({
        campaignId: createdCampaign.campaignId,
        tierKey: "supporter",
        amountCents: 10000,
      }),
    });
    expect(pledgeRes.status).toBe(200);

    // 非主创交付返回 403
    const forbiddenDeliverRes = await app.request("http://127.0.0.1:3300/api/coplay/milestones/deliver", {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: strangerCookie, Host: "127.0.0.1:3300" },
      body: JSON.stringify({
        milestoneId: createdCampaign.milestoneIds[0],
        deliveryNote: "非主创尝试越权交付",
      }),
    });
    expect(forbiddenDeliverRes.status).toBe(403);

    // 主创交付已解锁里程碑成功
    const deliverOkRes = await app.request("http://127.0.0.1:3300/api/coplay/milestones/deliver", {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: creatorCookie, Host: "127.0.0.1:3300" },
      body: JSON.stringify({
        milestoneId: createdCampaign.milestoneIds[0],
        deliveryNote: "已上线红绿色盲/全色盲实时对比模拟滤镜，并在沙箱中通过回归验证。",
      }),
    });
    expect(deliverOkRes.status).toBe(200);
    const delivered = (await deliverOkRes.json()) as {
      status: string;
      deliveryNote: string;
      deliveredAt: number;
    };
    expect(delivered.status).toBe("delivered");
    expect(delivered.deliveredAt).toBeGreaterThan(0);

    // 3. 新建品牌跨界赛事 + 越权报名 403 + 合法报名 201 + 赞助分账与防重
    const createContestRes = await app.request("http://127.0.0.1:3300/api/coplay/contests", {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: strangerCookie, Host: "127.0.0.1:3300" },
      body: JSON.stringify({
        title: "「极简效率」桌面工具联名共创赛",
        sponsorBrand: "云墨文创",
        theme: "围绕 3 分钟专注与美学效率打造轻量互动工具。",
        prizePoolCents: 100000,
        revenueShareBps: 1500,
        deadlineAt: Date.now() + 14 * 86_400_000,
      }),
    });
    expect(createContestRes.status).toBe(201);
    const { contestId } = (await createContestRes.json()) as { contestId: number };

    // 尚无参赛作品时赞助 -> 写入托管池 8000/2000 分账
    const sponsorEscrowRes = await app.request("http://127.0.0.1:3300/api/coplay/contests/sponsor", {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: strangerCookie, Host: "127.0.0.1:3300" },
      body: JSON.stringify({
        contestId,
        amountCents: 5000,
        provider: "alipay_royalty",
        idempotencyKey: "idem-sponsor-escrow-1",
      }),
    });
    expect(sponsorEscrowRes.status).toBe(200);
    const sponsorEscrow = (await sponsorEscrowRes.json()) as {
      prizePoolCents: number;
      postings: Array<{ recipientRole: string; bps: number; amountCents: number }>;
      deduplicated: boolean;
    };
    expect(sponsorEscrow.prizePoolCents).toBe(105000);
    expect(sponsorEscrow.postings.map((p) => p.bps)).toEqual([8000, 2000]);
    expect(sponsorEscrow.deduplicated).toBe(false);

    // 越权报名他人作品必须严格返回 403 FORBIDDEN
    const forbiddenEnterRes = await app.request("http://127.0.0.1:3300/api/coplay/contests/enter", {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: strangerCookie, Host: "127.0.0.1:3300" },
      body: JSON.stringify({
        contestId,
        gameId: weekly.id,
        pitch: "路人越权替别人报名赛事",
      }),
    });
    expect(forbiddenEnterRes.status).toBe(403);

    // 主创合法报名自己名下作品 weekly-escape（带 1500 bps 已签约搭子）
    const okEnterRes = await app.request("http://127.0.0.1:3300/api/coplay/contests/enter", {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: creatorCookie, Host: "127.0.0.1:3300" },
      body: JSON.stringify({
        contestId,
        gameId: weekly.id,
        pitch: "联名文创效率计时皮肤，30 秒冲刺下班。",
      }),
    });
    expect(okEnterRes.status).toBe(201);

    // 有参赛作品时赞助 10001 分 -> 真实按 6500/1500/2000 分账至主创/搭子/平台，且 idempotencyKey 防重
    const sponsorReq = {
      contestId,
      amountCents: 10001,
      provider: "wechat_split",
      idempotencyKey: "idem-sponsor-live-001",
    };
    const sponsor1Res = await app.request("http://127.0.0.1:3300/api/coplay/contests/sponsor", {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: strangerCookie, Host: "127.0.0.1:3300" },
      body: JSON.stringify(sponsorReq),
    });
    expect(sponsor1Res.status).toBe(200);
    const sponsor1 = (await sponsor1Res.json()) as {
      orderNo: string;
      prizePoolCents: number;
      postings: Array<{ recipientRole: string; bps: number; amountCents: number }>;
      deduplicated: boolean;
    };
    expect(sponsor1.deduplicated).toBe(false);
    expect(sponsor1.prizePoolCents).toBe(115001);
    expect(sponsor1.postings.map((p) => p.recipientRole)).toEqual(["creator", "partner", "platform"]);
    expect(sponsor1.postings.reduce((s, p) => s + p.bps, 0)).toBe(10000);
    expect(sponsor1.postings.reduce((s, p) => s + p.amountCents, 0)).toBe(10001);

    const sponsor2Res = await app.request("http://127.0.0.1:3300/api/coplay/contests/sponsor", {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: strangerCookie, Host: "127.0.0.1:3300" },
      body: JSON.stringify(sponsorReq),
    });
    expect(sponsor2Res.status).toBe(200);
    const sponsor2 = (await sponsor2Res.json()) as {
      orderNo: string;
      prizePoolCents: number;
      deduplicated: boolean;
    };
    expect(sponsor2.deduplicated).toBe(true);
    expect(sponsor2.orderNo).toBe(sponsor1.orderNo);
    expect(sponsor2.prizePoolCents).toBe(115001);
  });

  it("Wave 3-3: Coplay Pass 1.2x 试玩加成、pass_included 鉴权、账本结算与 3 档非现金积分兑换真实生效", async () => {
    const db = getDb();
    const allGames = await db.select().from(schema.games);
    const smallSteps = allGames.find((g) => g.slug === "small-steps")!;
    const clientSorter = allGames.find((g) => g.slug === "client-sorter")!;
    const { cookie: adminCookie } = await quickLogin("admin");
    const { cookie: userCookie, userId } = await registerUser(
      "pass-redeem-wave3@arkhe.local",
      "积分兑换体验官",
    );

    // 预置 540 非现金积分（足以连续验证 60 + 180 + 300 三档权益）
    await db.insert(schema.pointAccounts).values({
      userId,
      balance: 540,
      lifetimeEarned: 540,
      updatedAt: new Date(),
    });

    // 1. 兑换 trial_extend_10m (-60) -> access 返回 freeTrialSeconds 立即 +600s
    const extRes = await app.request("http://127.0.0.1:3300/api/coplay/points/redeem", {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: userCookie, Host: "127.0.0.1:3300" },
      body: JSON.stringify({ rewardKey: "trial_extend_10m", gameId: smallSteps.id }),
    });
    expect(extRes.status).toBe(200);
    const extBody = (await extRes.json()) as { balanceAfter: number };
    expect(extBody.balanceAfter).toBe(480);

    const extAccessRes = await app.request(
      `http://127.0.0.1:3300/api/coplay/access/${smallSteps.id}`,
      { headers: { Cookie: userCookie, Host: "127.0.0.1:3300" } },
    );
    const extAccess = (await extAccessRes.json()) as CoplayAccessResponse & {
      extendedTrialSeconds: number;
      passIncluded: boolean;
    };
    expect(extAccess.extendedTrialSeconds).toBe(600);
    expect(extAccess.freeTrialSeconds).toBe(630);
    expect(extAccess.unlocked).toBe(false);

    // 2. 兑换 pass_day_pass (-180) -> 激活 24h 日卡，pass_included=true 作品畅玩，pass_included=false 不免墙
    const dayPassRes = await app.request("http://127.0.0.1:3300/api/coplay/points/redeem", {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: userCookie, Host: "127.0.0.1:3300" },
      body: JSON.stringify({ rewardKey: "pass_day_pass" }),
    });
    expect(dayPassRes.status).toBe(200);
    const dayPassBody = (await dayPassRes.json()) as { balanceAfter: number };
    expect(dayPassBody.balanceAfter).toBe(300);

    // 将 client-sorter 临时设为 passIncluded = false，验证月卡/日卡不自动免墙
    await db
      .update(schema.gamePricing)
      .set({ passIncluded: false })
      .where(eq(schema.gamePricing.gameId, clientSorter.id));

    const excludedAccessRes = await app.request(
      `http://127.0.0.1:3300/api/coplay/access/${clientSorter.id}`,
      { headers: { Cookie: userCookie, Host: "127.0.0.1:3300" } },
    );
    const excludedAccess = (await excludedAccessRes.json()) as CoplayAccessResponse & {
      passIncluded: boolean;
    };
    expect(excludedAccess.passIncluded).toBe(false);
    expect(excludedAccess.unlocked).toBe(false);
    expect(excludedAccess.unlockReason).toBe("trial_only");
    expect(excludedAccess.subscription?.planKey).toBe("coplay_pass_day");

    // small-steps (passIncluded = true) 已被日卡解锁
    const includedAccessRes = await app.request(
      `http://127.0.0.1:3300/api/coplay/access/${smallSteps.id}`,
      { headers: { Cookie: userCookie, Host: "127.0.0.1:3300" } },
    );
    const includedAccess = (await includedAccessRes.json()) as CoplayAccessResponse;
    expect(includedAccess.unlocked).toBe(true);
    expect(includedAccess.unlockReason).toBe("monthly_pass");

    // 3. 兑换 single_unlock_voucher (-300) 解锁 passIncluded=false 的 client-sorter -> 立即解锁
    const voucherRes = await app.request("http://127.0.0.1:3300/api/coplay/points/redeem", {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: userCookie, Host: "127.0.0.1:3300" },
      body: JSON.stringify({ rewardKey: "single_unlock_voucher", gameId: clientSorter.id }),
    });
    expect(voucherRes.status).toBe(200);
    const voucherBody = (await voucherRes.json()) as { balanceAfter: number };
    expect(voucherBody.balanceAfter).toBe(0);

    const unlockedExcludedRes = await app.request(
      `http://127.0.0.1:3300/api/coplay/access/${clientSorter.id}`,
      { headers: { Cookie: userCookie, Host: "127.0.0.1:3300" } },
    );
    const unlockedExcluded = (await unlockedExcludedRes.json()) as CoplayAccessResponse;
    expect(unlockedExcluded.unlocked).toBe(true);
    expect(unlockedExcluded.unlockReason).toBe("single_purchase");

    // 余额 0 再兑换必须 400 拒绝
    const insufficientRes = await app.request("http://127.0.0.1:3300/api/coplay/points/redeem", {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: userCookie, Host: "127.0.0.1:3300" },
      body: JSON.stringify({ rewardKey: "trial_extend_10m", gameId: smallSteps.id }),
    });
    expect(insufficientRes.status).toBe(400);

    // 恢复 client-sorter passIncluded = true
    await db
      .update(schema.gamePricing)
      .set({ passIncluded: true })
      .where(eq(schema.gamePricing.gameId, clientSorter.id));

    // 4. 活跃 Pass 持有者满 60s 提交试玩报告 -> 实得 30 积分（1.2x 加成！）
    await db.insert(schema.playSessions).values({
      id: "test_pass_12x_sess_001",
      gameId: smallSteps.id,
      userId,
      source: "direct",
      durationSeconds: 72,
      effective: true,
      completed: true,
      startedAt: new Date(),
      lastActiveAt: new Date(),
    });
    const reportRes = await app.request("http://127.0.0.1:3300/api/coplay/playtest-reports", {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: userCookie, Host: "127.0.0.1:3300" },
      body: JSON.stringify({
        gameId: smallSteps.id,
        sessionId: "test_pass_12x_sess_001",
        funScore: 5,
        clarityScore: 5,
        difficultyScore: 4,
        stabilityScore: 5,
        verdict: "Coplay Pass 活跃期实测小事清单，拆解任务非常直观且本地即时响应。",
        annotations: [],
      }),
    });
    expect(reportRes.status).toBe(201);
    const reportBody = (await reportRes.json()) as {
      rewardPoints: number;
      passBonusApplied: boolean;
    };
    expect(reportBody.rewardPoints).toBe(30);
    expect(reportBody.passBonusApplied).toBe(true);

    // 5. 账本结算：普通用户 403，管理员可将 pending 流水更新为 reconciled / paid
    const [pendingEntry] = await db
      .select()
      .from(schema.coplayLedgerEntries)
      .where(eq(schema.coplayLedgerEntries.settlementStatus, "pending"))
      .limit(1);
    expect(pendingEntry).toBeDefined();

    const forbiddenSettleRes = await app.request("http://127.0.0.1:3300/api/coplay/ledger/settle", {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: userCookie, Host: "127.0.0.1:3300" },
      body: JSON.stringify({ entryId: pendingEntry.id, status: "reconciled" }),
    });
    expect(forbiddenSettleRes.status).toBe(403);

    const okSettleRes = await app.request("http://127.0.0.1:3300/api/coplay/ledger/settle", {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: adminCookie, Host: "127.0.0.1:3300" },
      body: JSON.stringify({ entryIds: [pendingEntry.id], status: "paid" }),
    });
    expect(okSettleRes.status).toBe(200);
    const settleBody = (await okSettleRes.json()) as {
      updatedCount: number;
      settlementStatus: string;
      settledAt: number;
    };
    expect(settleBody.updatedCount).toBe(1);
    expect(settleBody.settlementStatus).toBe("paid");
    expect(settleBody.settledAt).toBeGreaterThan(0);
  });

  it("Wave 3-4: 试玩报告转工单与版本修复闭环 + 一键 Fork/Remix 血缘与新开发者首作 +50 激励", async () => {
    const db = getDb();
    const allGames = await db.select().from(schema.games);
    const weekly = allGames.find((g) => g.slug === "weekly-escape")!;
    const palette = allGames.find((g) => g.slug === "palette-lab")!;
    const { cookie: creatorCookie } = await quickLogin("creator");
    const { cookie: noviceCookie, userId: noviceId } = await registerUser(
      "novice-fork-wave3@arkhe.local",
      "新锐共创开发者小周",
    );

    // 先由新玩家满 60s 提一份 weekly-escape 试玩报告
    await db.insert(schema.playSessions).values({
      id: "test_ticket_sess_001",
      gameId: weekly.id,
      userId: noviceId,
      source: "direct",
      durationSeconds: 80,
      effective: true,
      completed: true,
      startedAt: new Date(),
      lastActiveAt: new Date(),
    });
    const repRes = await app.request("http://127.0.0.1:3300/api/coplay/playtest-reports", {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: noviceCookie, Host: "127.0.0.1:3300" },
      body: JSON.stringify({
        gameId: weekly.id,
        sessionId: "test_ticket_sess_001",
        funScore: 5,
        clarityScore: 4,
        difficultyScore: 4,
        stabilityScore: 5,
        verdict: "建议在结束后展示躲避的最高连击数，增加重玩动力。",
        annotations: [],
      }),
    });
    expect(repRes.status).toBe(201);
    const { reportId } = (await repRes.json()) as { reportId: number };

    // 1. 非主创转工单返回 403
    const forbiddenTicketRes = await app.request("http://127.0.0.1:3300/api/coplay/tickets", {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: noviceCookie, Host: "127.0.0.1:3300" },
      body: JSON.stringify({
        reportId,
        title: "越权建工单",
        detail: "非主创尝试创建迭代工单",
      }),
    });
    expect(forbiddenTicketRes.status).toBe(403);

    // 2. 主创将试玩报告转为迭代工单 -> 跨作品版本关闭 400 -> 同作品版本关闭 200
    const ticketRes = await app.request("http://127.0.0.1:3300/api/coplay/tickets", {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: creatorCookie, Host: "127.0.0.1:3300" },
      body: JSON.stringify({
        reportId,
        title: "结算弹窗补充最高连击数与个人最佳纪录",
        detail: "采纳试玩官建议，在 30 秒结束时显示最高躲避连击与历史最佳。",
        targetVersion: "1.0.1",
      }),
    });
    expect(ticketRes.status).toBe(201);
    const { ticketId } = (await ticketRes.json()) as { ticketId: number };

    const mismatchResolveRes = await app.request("http://127.0.0.1:3300/api/coplay/tickets/resolve", {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: creatorCookie, Host: "127.0.0.1:3300" },
      body: JSON.stringify({
        ticketId,
        versionId: palette.currentVersionId!,
        resolutionNote: "故意绑定其他作品版本应被拒绝",
      }),
    });
    expect(mismatchResolveRes.status).toBe(400);

    const resolveRes = await app.request("http://127.0.0.1:3300/api/coplay/tickets/resolve", {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: creatorCookie, Host: "127.0.0.1:3300" },
      body: JSON.stringify({
        ticketId,
        versionId: weekly.currentVersionId!,
        resolutionNote: "已完成连击统计展示并合入线上可玩版本。",
      }),
    });
    expect(resolveRes.status).toBe(200);
    const resolved = (await resolveRes.json()) as {
      status: string;
      resolvedVersionId: number;
      resolvedVersionLabel: string;
    };
    expect(resolved.status).toBe("resolved");
    expect(resolved.resolvedVersionId).toBe(weekly.currentVersionId);
    expect(resolved.resolvedVersionLabel).toBe("1.0.0");

    // 3. 0 作品新开发者一键 Fork/Remix -> 衍生新作品立即可玩 + 自动建 creator_profiles + 首作 +50 积分
    const fork1Res = await app.request("http://127.0.0.1:3300/api/coplay/games/fork", {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: noviceCookie, Host: "127.0.0.1:3300" },
      body: JSON.stringify({
        gameId: weekly.id,
        title: "周报逃离计划 · 远程办公版",
        tagline: "在家办公也能躲开突袭视频会议。",
        remixNote: "替换障碍文案为居家办公场景，并保留 30 秒原版流畅手感。",
      }),
    });
    expect(fork1Res.status).toBe(201);
    const fork1 = (await fork1Res.json()) as {
      gameId: number;
      versionId: number;
      parentGameId: number;
      remixNote: string;
      debutBonusPoints: number;
      runtimeUrl: string;
    };
    expect(fork1.parentGameId).toBe(weekly.id);
    expect(fork1.debutBonusPoints).toBe(50);

    // 验证新开发者 profile 自动创建 & 首作运行包立即可在沙箱 200 打开
    const [noviceProfile] = await db
      .select()
      .from(schema.creatorProfiles)
      .where(eq(schema.creatorProfiles.userId, noviceId))
      .limit(1);
    expect(noviceProfile).toBeDefined();

    const forkRuntimeRes = await app.request(`http://127.0.0.1:3300${fork1.runtimeUrl}`);
    expect(forkRuntimeRes.status).toBe(200);
    expect(forkRuntimeRes.headers.get("content-security-policy")).toContain("sandbox allow-scripts");

    // 二次 Fork 不再重复发首作 +50 积分
    const fork2Res = await app.request("http://127.0.0.1:3300/api/coplay/games/fork", {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: noviceCookie, Host: "127.0.0.1:3300" },
      body: JSON.stringify({
        gameId: palette.id,
        title: "配色显微镜 · 暗黑主题专版",
        tagline: "专注暗黑模式对比度检测。",
        remixNote: "默认配色切换为暗黑模式对比色组。",
      }),
    });
    expect(fork2Res.status).toBe(201);
    const fork2 = (await fork2Res.json()) as { debutBonusPoints: number };
    expect(fork2.debutBonusPoints).toBe(0);

    // 4. 校验 GET /api/coplay/hub 完整填充全部 Wave 3 字段
    const hubRes = await app.request("http://127.0.0.1:3300/api/coplay/hub", {
      headers: { Cookie: creatorCookie, Host: "127.0.0.1:3300" },
    });
    expect(hubRes.status).toBe(200);
    const hub = (await hubRes.json()) as CoplayHubResponse;
    expect(hub.mySummary.refCode).toBeTruthy();
    expect(hub.mySummary.promoterEarnedCents).toBeGreaterThan(0);
    expect(hub.mySummary.invitedPlayerCount).toBeGreaterThanOrEqual(2);
    expect(hub.mySummary.pointBalance).toBeGreaterThanOrEqual(240);
    expect(hub.iterationTickets.length).toBeGreaterThanOrEqual(3);
    expect(hub.iterationTickets.some((t) => t.status === "resolved" && t.resolvedVersionLabel === "1.0.0")).toBe(true);
    expect(hub.trafficPool.length).toBeGreaterThanOrEqual(9);
    expect(hub.trafficPool[0].promoterPayoutCents).toBeGreaterThan(0);
    expect(hub.pointRewards.length).toBe(3);
    expect(hub.pointRewards.find((r) => r.key === "trial_extend_10m")?.affordable).toBe(true);
    expect(hub.ledgerEntries.every((e) => ["pending", "reconciled", "paid"].includes(e.settlementStatus))).toBe(true);
    expect(
      hub.campaigns.some((c) => c.milestones.some((m) => m.status === "delivered" && Boolean(m.deliveryNote))),
    ).toBe(true);
  });
});
