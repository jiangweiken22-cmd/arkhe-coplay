import { and, desc, eq, gt, inArray, isNull, or } from "drizzle-orm";
import { nanoid } from "nanoid";
import {
  brandContestEntries,
  brandContests,
  contentItems,
  coplayCheckoutOrders,
  coplayEntitlements,
  coplayLedgerEntries,
  coplaySubscriptions,
  creatorProfiles,
  crowdfundCampaigns,
  crowdfundMilestones,
  crowdfundPledges,
  gamePricing,
  games,
  ipProjects,
  partnerApplications,
  partnerRoles,
  playSessions,
  playtestReports,
  pointAccounts,
  pointLedger,
  reviews,
  series,
  users,
  type PublicUser,
} from "@db/schema";
import { ipStageLabels } from "@contracts/domain";
import {
  COPLAY_BRAND,
  COPLAY_PASS_DURATION_DAYS,
  COPLAY_PASS_MONTHLY_PRICE_CENTS,
  COPLAY_PASS_PLAN_KEY,
  DEFAULT_SINGLE_UNLOCK_PRICE_CENTS,
  FREE_TRIAL_SECONDS,
  MAX_PARTNERS_TOTAL_BPS,
  MONTHLY_PASS_POOL_NAME,
  PLATFORM_FEE_BPS,
  PLATFORM_RECIPIENT_NAME,
  PLAYTEST_BOUNTY_POINTS,
  PLAYTEST_BOUNTY_SOURCE_KEY,
  PLAYTEST_REQUIRED_SECONDS,
  TOTAL_SPLIT_BPS,
  buildGameSplitRecipients,
  calculateMultiPartySplit,
  type ApplyPartnerRoleInput,
  type CheckoutInput,
  type CoplayAccessResponse,
  type CoplayCheckoutResponse,
  type CoplayHubResponse,
  type CreatePartnerRoleInput,
  type CreatePlaytestReportInput,
  type CreatePromoClipInput,
  type DecidePartnerApplicationInput,
  type EnterContestInput,
  type PaymentProvider,
  type PledgeCampaignInput,
  type SplitPosting,
  type SplitPreviewItem,
  type UnlockReason,
} from "@contracts/coplay";
import { getDb } from "../queries/connection";

export class CoplayServiceError extends Error {
  readonly status: 400 | 401 | 403 | 404;
  readonly code: string;
  readonly details?: unknown;

  constructor(
    status: 400 | 401 | 403 | 404,
    code: string,
    message: string,
    details?: unknown,
  ) {
    super(message);
    this.name = "CoplayServiceError";
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

function generateOrderNo(prefix: "CP" | "CF"): string {
  const now = new Date();
  const y = now.getUTCFullYear();
  const m = String(now.getUTCMonth() + 1).padStart(2, "0");
  const d = String(now.getUTCDate()).padStart(2, "0");
  const suffix = nanoid(6).toUpperCase().replace(/[^A-Z0-9]/g, "X");
  return `${prefix}${y}${m}${d}${suffix}`;
}

async function resolveUserDisplayNames(userIds: number[]): Promise<Map<number, string>> {
  const uniqueIds = [...new Set(userIds.filter((id) => Number.isInteger(id) && id > 0))];
  const map = new Map<number, string>();
  if (!uniqueIds.length) return map;

  const db = getDb();
  const [userRows, profileRows] = await Promise.all([
    db
      .select({ id: users.id, name: users.name })
      .from(users)
      .where(inArray(users.id, uniqueIds)),
    db
      .select({ userId: creatorProfiles.userId, displayName: creatorProfiles.displayName })
      .from(creatorProfiles)
      .where(inArray(creatorProfiles.userId, uniqueIds)),
  ]);

  const profileMap = new Map(profileRows.map((p) => [p.userId, p.displayName]));
  for (const row of userRows) {
    map.set(row.id, profileMap.get(row.id) ?? row.name ?? `共创者 #${row.id}`);
  }
  return map;
}

async function getGameSplitRecipients(gameId: number) {
  const db = getDb();
  const [game] = await db.select().from(games).where(eq(games.id, gameId)).limit(1);
  if (!game) {
    throw new CoplayServiceError(404, "GAME_NOT_FOUND", "作品不存在");
  }

  const contractedRoles = await db
    .select()
    .from(partnerRoles)
    .where(and(eq(partnerRoles.gameId, gameId), eq(partnerRoles.status, "contracted")))
    .orderBy(partnerRoles.id);

  const userIds = [
    game.creatorId,
    ...contractedRoles
      .map((r) => r.partnerUserId)
      .filter((id): id is number => typeof id === "number"),
  ];
  const nameMap = await resolveUserDisplayNames(userIds);
  const creatorName = nameMap.get(game.creatorId) ?? `创作者 #${game.creatorId}`;

  const contractedPartners = contractedRoles
    .filter((role): role is typeof role & { partnerUserId: number } => role.partnerUserId !== null)
    .map((role) => ({
      userId: role.partnerUserId,
      displayName: nameMap.get(role.partnerUserId) ?? `开发搭子 #${role.partnerUserId}`,
      shareBps: role.shareBps,
    }));

  const recipients = buildGameSplitRecipients({
    creatorId: game.creatorId,
    creatorName,
    contractedPartners,
  });

  const splitPreview: SplitPreviewItem[] = recipients.map((r) => ({
    role: r.recipientRole,
    userId: r.recipientId,
    displayName: r.recipientName,
    bps: r.bps,
  }));

  return { game, creatorName, contractedRoles, recipients, splitPreview };
}

async function getActiveSubscription(userId: number) {
  const now = new Date();
  const [sub] = await getDb()
    .select()
    .from(coplaySubscriptions)
    .where(
      and(
        eq(coplaySubscriptions.userId, userId),
        eq(coplaySubscriptions.status, "active"),
        gt(coplaySubscriptions.expiresAt, now),
      ),
    )
    .orderBy(desc(coplaySubscriptions.expiresAt))
    .limit(1);
  return sub ?? null;
}

async function computePlayedSeconds(input: {
  gameId: number;
  userId?: number | null;
  sessionId?: string | null;
}): Promise<number> {
  const db = getDb();
  const matchConditions = [];
  if (input.userId) {
    matchConditions.push(eq(playSessions.userId, input.userId));
  }
  if (input.sessionId) {
    // Allow matching an anonymous or user-owned session by explicit sessionId
    matchConditions.push(
      and(
        eq(playSessions.id, input.sessionId),
        input.userId
          ? or(isNull(playSessions.userId), eq(playSessions.userId, input.userId))
          : isNull(playSessions.userId),
      ),
    );
  }
  if (!matchConditions.length) return 0;

  const rows = await db
    .select({ id: playSessions.id, durationSeconds: playSessions.durationSeconds })
    .from(playSessions)
    .where(and(eq(playSessions.gameId, input.gameId), or(...matchConditions)));

  const seen = new Set<string>();
  let total = 0;
  for (const row of rows) {
    if (seen.has(row.id)) continue;
    seen.add(row.id);
    total += Math.max(0, row.durationSeconds);
  }
  return total;
}

function awardPlaytestBountyPointsTx(input: {
  userId: number;
  gameId: number;
  gameTitle: string;
}): number {
  const db = getDb();
  const sourceId = String(input.gameId);

  return db.transaction((tx) => {
    tx.insert(pointAccounts)
      .values({ userId: input.userId, balance: 0, lifetimeEarned: 0 })
      .onConflictDoNothing({ target: pointAccounts.userId })
      .run();

    const account = tx
      .select()
      .from(pointAccounts)
      .where(eq(pointAccounts.userId, input.userId))
      .limit(1)
      .get();
    if (!account) {
      throw new Error("积分账户初始化失败");
    }

    const existing = tx
      .select({ id: pointLedger.id })
      .from(pointLedger)
      .where(
        and(
          eq(pointLedger.userId, input.userId),
          eq(pointLedger.sourceKey, PLAYTEST_BOUNTY_SOURCE_KEY),
          eq(pointLedger.sourceId, sourceId),
        ),
      )
      .limit(1)
      .get();

    if (existing) {
      return 0;
    }

    const balanceAfter = account.balance + PLAYTEST_BOUNTY_POINTS;
    tx.insert(pointLedger)
      .values({
        userId: input.userId,
        sourceKey: PLAYTEST_BOUNTY_SOURCE_KEY,
        sourceId,
        delta: PLAYTEST_BOUNTY_POINTS,
        balanceAfter,
        note: `认证试玩官提交《${input.gameTitle}》实测评单`,
      })
      .run();

    tx.update(pointAccounts)
      .set({
        balance: balanceAfter,
        lifetimeEarned: account.lifetimeEarned + PLAYTEST_BOUNTY_POINTS,
        updatedAt: new Date(),
      })
      .where(eq(pointAccounts.userId, input.userId))
      .run();

    return PLAYTEST_BOUNTY_POINTS;
  });
}

// ---------------------------------------------------------------------------
// 2.1 GET /api/coplay/access/:gameId
// ---------------------------------------------------------------------------

export async function getCoplayAccess(input: {
  gameId: number;
  user?: PublicUser | null;
  sessionId?: string | null;
}): Promise<CoplayAccessResponse> {
  const db = getDb();
  const { game, contractedRoles, splitPreview } = await getGameSplitRecipients(input.gameId);

  const [pricing] = await db
    .select()
    .from(gamePricing)
    .where(eq(gamePricing.gameId, game.id))
    .limit(1);

  const freeTrialSeconds = pricing?.freeTrialSeconds ?? FREE_TRIAL_SECONDS;
  const singleUnlockPriceCents =
    pricing?.singleUnlockPriceCents ?? DEFAULT_SINGLE_UNLOCK_PRICE_CENTS;

  const user = input.user ?? null;
  const [activeSub, entitlement, pledge, playtestedSeconds] = await Promise.all([
    user ? getActiveSubscription(user.id) : Promise.resolve(null),
    user
      ? db
          .select()
          .from(coplayEntitlements)
          .where(
            and(
              eq(coplayEntitlements.userId, user.id),
              eq(coplayEntitlements.gameId, game.id),
            ),
          )
          .limit(1)
          .then((rows) => rows[0] ?? null)
      : Promise.resolve(null),
    user
      ? db
          .select({ id: crowdfundPledges.id })
          .from(crowdfundPledges)
          .where(
            and(
              eq(crowdfundPledges.backerId, user.id),
              eq(crowdfundPledges.gameId, game.id),
            ),
          )
          .limit(1)
          .then((rows) => rows[0] ?? null)
      : Promise.resolve(null),
    computePlayedSeconds({
      gameId: game.id,
      userId: user?.id ?? null,
      sessionId: input.sessionId ?? null,
    }),
  ]);

  let unlocked = false;
  let unlockReason: UnlockReason = "trial_only";

  if (singleUnlockPriceCents === 0) {
    unlocked = true;
    unlockReason = "free";
  } else if (user) {
    const isPartner = contractedRoles.some((r) => r.partnerUserId === user.id);
    if (game.creatorId === user.id) {
      unlocked = true;
      unlockReason = "creator";
    } else if (isPartner) {
      unlocked = true;
      unlockReason = "partner";
    } else if (user.role === "admin") {
      unlocked = true;
      unlockReason = "admin";
    } else if (activeSub) {
      unlocked = true;
      unlockReason = "monthly_pass";
    } else if (entitlement) {
      unlocked = true;
      unlockReason =
        entitlement.sourceType === "crowdfund_pledge" ? "crowdfund_backer" : "single_purchase";
    } else if (pledge) {
      unlocked = true;
      unlockReason = "crowdfund_backer";
    }
  }

  return {
    gameId: game.id,
    freeTrialSeconds,
    singleUnlockPriceCents,
    passMonthlyPriceCents: COPLAY_PASS_MONTHLY_PRICE_CENTS,
    unlocked,
    unlockReason,
    subscription: activeSub
      ? {
          planKey: activeSub.planKey,
          expiresAt: activeSub.expiresAt.getTime(),
          status: activeSub.status,
        }
      : null,
    playtestedSeconds,
    playtesterEligible: playtestedSeconds >= PLAYTEST_REQUIRED_SECONDS,
    splitPreview,
  };
}

// ---------------------------------------------------------------------------
// 2.2 POST /api/coplay/checkout
// ---------------------------------------------------------------------------

export async function checkoutCoplay(
  user: PublicUser,
  input: CheckoutInput,
): Promise<CoplayCheckoutResponse> {
  const db = getDb();

  if (input.idempotencyKey) {
    const [existingOrder] = await db
      .select()
      .from(coplayCheckoutOrders)
      .where(
        and(
          eq(coplayCheckoutOrders.userId, user.id),
          eq(coplayCheckoutOrders.idempotencyKey, input.idempotencyKey),
        ),
      )
      .limit(1);

    if (existingOrder) {
      return {
        ok: true,
        orderNo: existingOrder.orderNo,
        mode: existingOrder.mode,
        amountCents: existingOrder.amountCents,
        provider: existingOrder.provider as PaymentProvider,
        unlocked: true,
        expiresAt: existingOrder.expiresAt ? existingOrder.expiresAt.getTime() : null,
        postings: existingOrder.postingsJson,
      };
    }
  }

  const orderNo = generateOrderNo("CP");
  const now = new Date();

  if (input.mode === "single_game") {
    const gameId = input.gameId!;
    const { game, recipients } = await getGameSplitRecipients(gameId);
    const [pricing] = await db
      .select()
      .from(gamePricing)
      .where(eq(gamePricing.gameId, game.id))
      .limit(1);

    const amountCents = pricing?.singleUnlockPriceCents ?? DEFAULT_SINGLE_UNLOCK_PRICE_CENTS;
    const postings: SplitPosting[] = calculateMultiPartySplit(amountCents, recipients);

    db.transaction((tx) => {
      tx.insert(coplayCheckoutOrders)
        .values({
          orderNo,
          userId: user.id,
          mode: "single_game",
          gameId: game.id,
          amountCents,
          provider: input.provider,
          idempotencyKey: input.idempotencyKey ?? null,
          expiresAt: null,
          postingsJson: postings,
          createdAt: now,
        })
        .run();

      tx.insert(coplayEntitlements)
        .values({
          userId: user.id,
          gameId: game.id,
          sourceType: "single_game",
          orderNo,
          priceCents: amountCents,
          provider: input.provider,
          createdAt: now,
        })
        .onConflictDoNothing({
          target: [coplayEntitlements.userId, coplayEntitlements.gameId],
        })
        .run();

      for (const posting of postings) {
        tx.insert(coplayLedgerEntries)
          .values({
            orderNo,
            sourceType: "single_game",
            gameId: game.id,
            recipientRole: posting.recipientRole,
            recipientId: posting.recipientId,
            recipientName: posting.recipientName,
            bps: posting.bps,
            amountCents: posting.amountCents,
            provider: input.provider,
            createdAt: now,
          })
          .run();
      }
    });

    return {
      ok: true,
      orderNo,
      mode: "single_game",
      amountCents,
      provider: input.provider,
      unlocked: true,
      expiresAt: null,
      postings,
    };
  }

  // mode === "monthly_pass"
  const amountCents = COPLAY_PASS_MONTHLY_PRICE_CENTS;
  const attributionGameId = input.gameId ?? null;
  let recipients;
  if (attributionGameId) {
    const splitInfo = await getGameSplitRecipients(attributionGameId);
    recipients = splitInfo.recipients;
  } else {
    recipients = [
      {
        recipientRole: "creator" as const,
        recipientId: null,
        recipientName: MONTHLY_PASS_POOL_NAME,
        bps: TOTAL_SPLIT_BPS - PLATFORM_FEE_BPS,
      },
      {
        recipientRole: "platform" as const,
        recipientId: null,
        recipientName: PLATFORM_RECIPIENT_NAME,
        bps: PLATFORM_FEE_BPS,
      },
    ];
  }

  const postings: SplitPosting[] = calculateMultiPartySplit(amountCents, recipients);
  const existingSub = await getActiveSubscription(user.id);
  const baseMs = existingSub ? Math.max(existingSub.expiresAt.getTime(), now.getTime()) : now.getTime();
  const expiresAt = new Date(baseMs + COPLAY_PASS_DURATION_DAYS * 86_400_000);

  db.transaction((tx) => {
    tx.insert(coplayCheckoutOrders)
      .values({
        orderNo,
        userId: user.id,
        mode: "monthly_pass",
        gameId: attributionGameId,
        amountCents,
        provider: input.provider,
        idempotencyKey: input.idempotencyKey ?? null,
        expiresAt,
        postingsJson: postings,
        createdAt: now,
      })
      .run();

    tx.insert(coplaySubscriptions)
      .values({
        userId: user.id,
        planKey: COPLAY_PASS_PLAN_KEY,
        status: "active",
        priceCents: amountCents,
        provider: input.provider,
        orderNo,
        startsAt: now,
        expiresAt,
        createdAt: now,
        updatedAt: now,
      })
      .run();

    for (const posting of postings) {
      tx.insert(coplayLedgerEntries)
        .values({
          orderNo,
          sourceType: "monthly_pass",
          gameId: attributionGameId,
          recipientRole: posting.recipientRole,
          recipientId: posting.recipientId,
          recipientName: posting.recipientName,
          bps: posting.bps,
          amountCents: posting.amountCents,
          provider: input.provider,
          createdAt: now,
        })
        .run();
    }
  });

  return {
    ok: true,
    orderNo,
    mode: "monthly_pass",
    amountCents,
    provider: input.provider,
    unlocked: true,
    expiresAt: expiresAt.getTime(),
    postings,
  };
}

// ---------------------------------------------------------------------------
// 2.3 GET /api/coplay/hub
// ---------------------------------------------------------------------------

export async function getCoplayHub(input: {
  user?: PublicUser | null;
  gameId?: number | null;
}): Promise<CoplayHubResponse> {
  const db = getDb();
  const user = input.user ?? null;
  const filterGameId = input.gameId ?? null;

  const [
    publishedGames,
    allSeries,
    allIpProjects,
    allPricing,
    allSessions,
    allReviews,
    allReports,
    allCampaigns,
    allMilestones,
    allPartnerRoles,
    allPartnerApps,
    allContests,
    allContestEntries,
    allLedger,
    activeSub,
    myEntitlements,
    myPledges,
  ] = await Promise.all([
    db.select().from(games).where(eq(games.status, "published")).orderBy(games.id),
    db.select().from(series),
    db.select().from(ipProjects),
    db.select().from(gamePricing),
    db.select().from(playSessions),
    db.select().from(reviews).where(eq(reviews.status, "visible")),
    db.select().from(playtestReports).orderBy(desc(playtestReports.createdAt)),
    db.select().from(crowdfundCampaigns).orderBy(desc(crowdfundCampaigns.raisedCents), crowdfundCampaigns.id),
    db.select().from(crowdfundMilestones).orderBy(crowdfundMilestones.sortOrder, crowdfundMilestones.id),
    db.select().from(partnerRoles).orderBy(partnerRoles.id),
    db.select().from(partnerApplications).orderBy(desc(partnerApplications.createdAt)),
    db.select().from(brandContests).orderBy(brandContests.id),
    db.select().from(brandContestEntries),
    db.select().from(coplayLedgerEntries).orderBy(desc(coplayLedgerEntries.createdAt), desc(coplayLedgerEntries.id)).limit(120),
    user ? getActiveSubscription(user.id) : Promise.resolve(null),
    user
      ? db.select().from(coplayEntitlements).where(eq(coplayEntitlements.userId, user.id))
      : Promise.resolve([]),
    user
      ? db.select().from(crowdfundPledges).where(eq(crowdfundPledges.backerId, user.id))
      : Promise.resolve([]),
  ]);

  const userIdsToResolve: number[] = [];
  for (const g of publishedGames) userIdsToResolve.push(g.creatorId);
  for (const r of allReports) userIdsToResolve.push(r.testerId);
  for (const c of allCampaigns) userIdsToResolve.push(c.creatorId);
  for (const role of allPartnerRoles) {
    userIdsToResolve.push(role.creatorId);
    if (role.partnerUserId) userIdsToResolve.push(role.partnerUserId);
  }
  for (const app of allPartnerApps) userIdsToResolve.push(app.applicantId);

  const nameMap = await resolveUserDisplayNames(userIdsToResolve);
  const gameMap = new Map(publishedGames.map((g) => [g.id, g]));
  const seriesMap = new Map(allSeries.map((s) => [s.id, s]));
  const ipBySeriesMap = new Map(allIpProjects.map((p) => [p.seriesId, p]));
  const pricingMap = new Map(allPricing.map((p) => [p.gameId, p]));

  // Compute unlockedGameIds for current user
  const unlockedGameIdSet = new Set<number>();
  for (const g of publishedGames) {
    const price = pricingMap.get(g.id)?.singleUnlockPriceCents ?? DEFAULT_SINGLE_UNLOCK_PRICE_CENTS;
    if (price === 0) unlockedGameIdSet.add(g.id);
    if (user) {
      if (user.role === "admin" || g.creatorId === user.id || activeSub) {
        unlockedGameIdSet.add(g.id);
      }
    }
  }
  if (user) {
    for (const ent of myEntitlements) unlockedGameIdSet.add(ent.gameId);
    for (const pl of myPledges) unlockedGameIdSet.add(pl.gameId);
    for (const role of allPartnerRoles) {
      if (role.status === "contracted" && role.partnerUserId === user.id) {
        unlockedGameIdSet.add(role.gameId);
      }
    }
  }

  const mySummary = {
    authenticated: Boolean(user),
    userId: user?.id ?? null,
    activePass: activeSub
      ? { planKey: activeSub.planKey, expiresAt: activeSub.expiresAt.getTime() }
      : null,
    unlockedGameIds: [...unlockedGameIdSet].sort((a, b) => a - b),
    playtestReportCount: user
      ? allReports.filter((r) => r.testerId === user.id).length
      : 0,
    backedTotalCents: myPledges.reduce((sum, p) => sum + p.amountCents, 0),
    activePartnerCount: user
      ? allPartnerRoles.filter(
          (r) => r.status === "contracted" && r.partnerUserId === user.id,
        ).length
      : 0,
  };

  // Pre-group sessions, reports, campaigns, milestones, applications
  const sessionsByGame = new Map<number, typeof allSessions>();
  for (const s of allSessions) {
    const arr = sessionsByGame.get(s.gameId) ?? [];
    arr.push(s);
    sessionsByGame.set(s.gameId, arr);
  }

  const reviewsByGame = new Map<number, typeof allReviews>();
  for (const r of allReviews) {
    const arr = reviewsByGame.get(r.gameId) ?? [];
    arr.push(r);
    reviewsByGame.set(r.gameId, arr);
  }

  const reportsByGame = new Map<number, typeof allReports>();
  for (const rep of allReports) {
    const arr = reportsByGame.get(rep.gameId) ?? [];
    arr.push(rep);
    reportsByGame.set(rep.gameId, arr);
  }

  const raisedByGame = new Map<number, number>();
  for (const c of allCampaigns) {
    raisedByGame.set(c.gameId, (raisedByGame.get(c.gameId) ?? 0) + c.raisedCents);
  }

  const milestonesByCampaign = new Map<number, typeof allMilestones>();
  for (const m of allMilestones) {
    const arr = milestonesByCampaign.get(m.campaignId) ?? [];
    arr.push(m);
    milestonesByCampaign.set(m.campaignId, arr);
  }

  const appsByRole = new Map<number, typeof allPartnerApps>();
  for (const a of allPartnerApps) {
    const arr = appsByRole.get(a.roleId) ?? [];
    arr.push(a);
    appsByRole.set(a.roleId, arr);
  }

  const entryCountByContest = new Map<number, number>();
  for (const e of allContestEntries) {
    entryCountByContest.set(e.contestId, (entryCountByContest.get(e.contestId) ?? 0) + 1);
  }

  const scopedGames = filterGameId
    ? publishedGames.filter((g) => g.id === filterGameId)
    : publishedGames;

  const playtestBounties = scopedGames.map((g) => {
    const gameSessions = sessionsByGame.get(g.id) ?? [];
    const myPlayedSeconds = user
      ? gameSessions
          .filter((s) => s.userId === user.id)
          .reduce((sum, s) => sum + Math.max(0, s.durationSeconds), 0)
      : 0;
    const gameReports = reportsByGame.get(g.id) ?? [];
    const avgFunScore = gameReports.length
      ? Math.round(
          (gameReports.reduce((sum, r) => sum + r.funScore, 0) / gameReports.length) * 10,
        ) / 10
      : 0;

    return {
      gameId: g.id,
      gameSlug: g.slug,
      gameTitle: g.title,
      contentKind: g.contentKind,
      creatorName: nameMap.get(g.creatorId) ?? `创作者 #${g.creatorId}`,
      rewardPoints: PLAYTEST_BOUNTY_POINTS,
      requiredSeconds: PLAYTEST_REQUIRED_SECONDS,
      myPlayedSeconds,
      eligible: myPlayedSeconds >= PLAYTEST_REQUIRED_SECONDS,
      reportCount: gameReports.length,
      avgFunScore,
    };
  });

  const scopedReports = filterGameId
    ? allReports.filter((r) => r.gameId === filterGameId)
    : allReports;

  const recentPlaytestReports = scopedReports.slice(0, 30).map((rep) => {
    const game = gameMap.get(rep.gameId);
    return {
      id: rep.id,
      gameId: rep.gameId,
      gameSlug: game?.slug ?? "",
      gameTitle: game?.title ?? `作品 #${rep.gameId}`,
      testerId: rep.testerId,
      testerName: nameMap.get(rep.testerId) ?? `试玩官 #${rep.testerId}`,
      playedSeconds: rep.playedSeconds,
      funScore: rep.funScore,
      clarityScore: rep.clarityScore,
      difficultyScore: rep.difficultyScore,
      stabilityScore: rep.stabilityScore,
      verdict: rep.verdict,
      annotations: Array.isArray(rep.annotationsJson) ? rep.annotationsJson : [],
      screenshotDataUrl: rep.screenshotDataUrl ?? null,
      rewardPoints: rep.rewardPoints,
      createdAt: rep.createdAt.getTime(),
    };
  });

  const scopedCampaigns = filterGameId
    ? allCampaigns.filter((c) => c.gameId === filterGameId)
    : allCampaigns;

  const campaigns = scopedCampaigns.map((c) => {
    const game = gameMap.get(c.gameId);
    const ms = milestonesByCampaign.get(c.id) ?? [];
    return {
      id: c.id,
      gameId: c.gameId,
      gameSlug: game?.slug ?? "",
      gameTitle: game?.title ?? `作品 #${c.gameId}`,
      creatorId: c.creatorId,
      creatorName: nameMap.get(c.creatorId) ?? `创作者 #${c.creatorId}`,
      title: c.title,
      summary: c.summary,
      goalCents: c.goalCents,
      raisedCents: c.raisedCents,
      backerCount: c.backerCount,
      status: c.status,
      tiers: Array.isArray(c.tiersJson) ? c.tiersJson : [],
      milestones: ms.map((m) => ({
        id: m.id,
        campaignId: m.campaignId,
        title: m.title,
        unlockPercent: m.unlockPercent,
        status: m.status,
      })),
    };
  });

  const scopedRoles = filterGameId
    ? allPartnerRoles.filter((r) => r.gameId === filterGameId)
    : allPartnerRoles;

  const partnerRoleItems = scopedRoles.map((role) => {
    const game = gameMap.get(role.gameId);
    const roleApps = appsByRole.get(role.id) ?? [];
    return {
      id: role.id,
      gameId: role.gameId,
      gameSlug: game?.slug ?? "",
      gameTitle: game?.title ?? `作品 #${role.gameId}`,
      creatorId: role.creatorId,
      creatorName: nameMap.get(role.creatorId) ?? `创作者 #${role.creatorId}`,
      roleTitle: role.roleTitle,
      skills: role.skills,
      shareBps: role.shareBps,
      commitment: role.commitment,
      status: role.status,
      partnerUserId: role.partnerUserId ?? null,
      partnerName: role.partnerUserId
        ? nameMap.get(role.partnerUserId) ?? `开发搭子 #${role.partnerUserId}`
        : null,
      applications: roleApps.map((app) => ({
        id: app.id,
        roleId: app.roleId,
        applicantId: app.applicantId,
        applicantName: nameMap.get(app.applicantId) ?? `申请人 #${app.applicantId}`,
        pitch: app.pitch,
        portfolioUrl: app.portfolioUrl ?? null,
        status: app.status,
        createdAt: app.createdAt.getTime(),
      })),
    };
  });

  // IP Heat Leaderboard across all published games
  const rawLeaderboard = publishedGames.map((g) => {
    const gSessions = sessionsByGame.get(g.id) ?? [];
    const plays = gSessions.length;
    const effectiveCount = gSessions.filter((s) => s.effective).length;
    const effectiveRatePercent = plays > 0 ? Math.round((effectiveCount / plays) * 100) : 0;

    const gReviews = reviewsByGame.get(g.id) ?? [];
    const gReports = reportsByGame.get(g.id) ?? [];
    const reviewAvg = gReviews.length
      ? gReviews.reduce((sum, r) => sum + r.rating, 0) / gReviews.length
      : gReports.length
        ? gReports.reduce(
            (sum, r) =>
              sum + (r.funScore + r.clarityScore + r.difficultyScore + r.stabilityScore) / 4,
            0,
          ) / gReports.length
        : 0;

    const raisedCents = raisedByGame.get(g.id) ?? 0;
    const ipHeatScore = Math.round(
      plays * 12 +
        effectiveCount * 25 +
        effectiveRatePercent * 2 +
        reviewAvg * 30 +
        Math.floor(raisedCents / 500) +
        gReports.length * 15,
    );

    const seriesRow = g.seriesId ? seriesMap.get(g.seriesId) : undefined;
    const ipRow = g.seriesId ? ipBySeriesMap.get(g.seriesId) : undefined;
    const stageLabel =
      g.sourceType === "open_source"
        ? "MIT 开源策展"
        : ipRow
          ? ipStageLabels[ipRow.stage] ?? "数据观察"
          : raisedCents > 0
            ? "共创孵化中"
            : "数据观察";

    return {
      gameId: g.id,
      gameSlug: g.slug,
      gameTitle: g.title,
      contentKind: g.contentKind,
      seriesTitle: seriesRow?.title ?? null,
      creatorName: nameMap.get(g.creatorId) ?? `创作者 #${g.creatorId}`,
      ipHeatScore,
      plays,
      effectiveRatePercent,
      raisedCents,
      stageLabel,
    };
  });

  rawLeaderboard.sort(
    (a, b) => b.ipHeatScore - a.ipHeatScore || b.plays - a.plays || a.gameId - b.gameId,
  );
  const ipLeaderboard = rawLeaderboard.map((item, idx) => ({
    rank: idx + 1,
    ...item,
  }));

  const contests = allContests.map((contest) => ({
    id: contest.id,
    slug: contest.slug,
    title: contest.title,
    sponsorBrand: contest.sponsorBrand,
    theme: contest.theme,
    prizePoolCents: contest.prizePoolCents,
    revenueShareBps: contest.revenueShareBps,
    deadlineAt: contest.deadlineAt.getTime(),
    entryCount: entryCountByContest.get(contest.id) ?? 0,
    status: contest.status,
  }));

  const scopedLedger = filterGameId
    ? allLedger.filter((entry) => entry.gameId === filterGameId)
    : allLedger;

  const ledgerEntries = scopedLedger.slice(0, 60).map((entry) => ({
    id: entry.id,
    orderNo: entry.orderNo,
    sourceType: entry.sourceType,
    gameId: entry.gameId ?? null,
    gameTitle: entry.gameId ? gameMap.get(entry.gameId)?.title ?? null : null,
    recipientRole: entry.recipientRole,
    recipientName: entry.recipientName,
    bps: entry.bps,
    amountCents: entry.amountCents,
    provider: entry.provider,
    createdAt: entry.createdAt.getTime(),
  }));

  return {
    brand: COPLAY_BRAND,
    mySummary,
    playtestBounties,
    recentPlaytestReports,
    campaigns,
    partnerRoles: partnerRoleItems,
    ipLeaderboard,
    contests,
    ledgerEntries,
  };
}

// ---------------------------------------------------------------------------
// 2.4 POST /api/coplay/playtest-reports
// ---------------------------------------------------------------------------

export async function createPlaytestReport(
  user: PublicUser,
  input: CreatePlaytestReportInput,
): Promise<{
  ok: true;
  reportId: number;
  playedSeconds: number;
  rewardPoints: number;
}> {
  const db = getDb();
  const [game] = await db.select().from(games).where(eq(games.id, input.gameId)).limit(1);
  if (!game) {
    throw new CoplayServiceError(404, "GAME_NOT_FOUND", "作品不存在");
  }

  const playedSeconds = await computePlayedSeconds({
    gameId: game.id,
    userId: user.id,
    sessionId: input.sessionId ?? null,
  });

  if (playedSeconds < PLAYTEST_REQUIRED_SECONDS) {
    throw new CoplayServiceError(
      403,
      "PLAYTEST_DURATION_INSUFFICIENT",
      "需真实体验满 60 秒方可提交认证试玩官评单",
      {
        playedSeconds,
        requiredSeconds: PLAYTEST_REQUIRED_SECONDS,
      },
    );
  }

  const rewardPoints = awardPlaytestBountyPointsTx({
    userId: user.id,
    gameId: game.id,
    gameTitle: game.title,
  });

  const [{ id: reportId }] = await db
    .insert(playtestReports)
    .values({
      gameId: game.id,
      testerId: user.id,
      sessionId: input.sessionId ?? null,
      playedSeconds,
      funScore: input.funScore,
      clarityScore: input.clarityScore,
      difficultyScore: input.difficultyScore,
      stabilityScore: input.stabilityScore,
      verdict: input.verdict,
      annotationsJson: input.annotations,
      screenshotDataUrl: input.screenshotDataUrl ?? null,
      rewardPoints,
      createdAt: new Date(),
    })
    .returning({ id: playtestReports.id });

  return {
    ok: true,
    reportId,
    playedSeconds,
    rewardPoints,
  };
}

// ---------------------------------------------------------------------------
// 2.5 POST /api/coplay/campaigns/pledge
// ---------------------------------------------------------------------------

export async function pledgeCampaign(
  user: PublicUser,
  input: PledgeCampaignInput,
): Promise<{
  ok: true;
  pledgeId: number;
  orderNo: string;
  raisedCents: number;
  goalCents: number;
  status: "active" | "funded" | "completed";
  unlockedMilestones: number;
  gameUnlocked: true;
}> {
  const db = getDb();
  const [campaign] = await db
    .select()
    .from(crowdfundCampaigns)
    .where(eq(crowdfundCampaigns.id, input.campaignId))
    .limit(1);
  if (!campaign) {
    throw new CoplayServiceError(404, "CAMPAIGN_NOT_FOUND", "众筹项目不存在");
  }

  const { recipients } = await getGameSplitRecipients(campaign.gameId);
  const postings = calculateMultiPartySplit(input.amountCents, recipients);
  const orderNo = generateOrderNo("CF");
  const now = new Date();

  const txResult = db.transaction((tx) => {
    const freshCampaign = tx
      .select()
      .from(crowdfundCampaigns)
      .where(eq(crowdfundCampaigns.id, campaign.id))
      .limit(1)
      .get();
    if (!freshCampaign) {
      throw new CoplayServiceError(404, "CAMPAIGN_NOT_FOUND", "众筹项目不存在");
    }

    const insertedPledge = tx
      .insert(crowdfundPledges)
      .values({
        campaignId: freshCampaign.id,
        gameId: freshCampaign.gameId,
        backerId: user.id,
        tierKey: input.tierKey,
        amountCents: input.amountCents,
        note: input.note ?? null,
        orderNo,
        provider: input.provider,
        createdAt: now,
      })
      .returning({ id: crowdfundPledges.id })
      .get();

    const newRaisedCents = freshCampaign.raisedCents + input.amountCents;
    const newBackerCount = freshCampaign.backerCount + 1;
    const progressPercent = Math.floor((newRaisedCents * 100) / freshCampaign.goalCents);
    const newStatus: "active" | "funded" | "completed" =
      freshCampaign.status === "completed"
        ? "completed"
        : newRaisedCents >= freshCampaign.goalCents
          ? "funded"
          : "active";

    tx.update(crowdfundCampaigns)
      .set({
        raisedCents: newRaisedCents,
        backerCount: newBackerCount,
        status: newStatus,
        updatedAt: now,
      })
      .where(eq(crowdfundCampaigns.id, freshCampaign.id))
      .run();

    const milestones = tx
      .select()
      .from(crowdfundMilestones)
      .where(eq(crowdfundMilestones.campaignId, freshCampaign.id))
      .all();

    let unlockedMilestones = 0;
    for (const ms of milestones) {
      if (ms.status === "locked" && ms.unlockPercent <= progressPercent) {
        tx.update(crowdfundMilestones)
          .set({ status: "unlocked" })
          .where(eq(crowdfundMilestones.id, ms.id))
          .run();
        unlockedMilestones++;
      } else if (ms.status === "unlocked" || ms.status === "delivered") {
        unlockedMilestones++;
      }
    }

    tx.insert(coplayEntitlements)
      .values({
        userId: user.id,
        gameId: freshCampaign.gameId,
        sourceType: "crowdfund_pledge",
        orderNo,
        priceCents: input.amountCents,
        provider: input.provider,
        createdAt: now,
      })
      .onConflictDoNothing({
        target: [coplayEntitlements.userId, coplayEntitlements.gameId],
      })
      .run();

    for (const posting of postings) {
      tx.insert(coplayLedgerEntries)
        .values({
          orderNo,
          sourceType: "crowdfund_pledge",
          gameId: freshCampaign.gameId,
          recipientRole: posting.recipientRole,
          recipientId: posting.recipientId,
          recipientName: posting.recipientName,
          bps: posting.bps,
          amountCents: posting.amountCents,
          provider: input.provider,
          createdAt: now,
        })
        .run();
    }

    return {
      pledgeId: insertedPledge.id,
      raisedCents: newRaisedCents,
      goalCents: freshCampaign.goalCents,
      status: newStatus,
      unlockedMilestones,
    };
  });

  return {
    ok: true,
    pledgeId: txResult.pledgeId,
    orderNo,
    raisedCents: txResult.raisedCents,
    goalCents: txResult.goalCents,
    status: txResult.status,
    unlockedMilestones: txResult.unlockedMilestones,
    gameUnlocked: true,
  };
}

// ---------------------------------------------------------------------------
// 2.6 Partner Roles, Applications & Contract Decision
// ---------------------------------------------------------------------------

export async function createPartnerRole(
  user: PublicUser,
  input: CreatePartnerRoleInput,
): Promise<{ ok: true; roleId: number }> {
  const db = getDb();
  const [game] = await db.select().from(games).where(eq(games.id, input.gameId)).limit(1);
  if (!game) {
    throw new CoplayServiceError(404, "GAME_NOT_FOUND", "作品不存在");
  }
  if (game.creatorId !== user.id && user.role !== "admin") {
    throw new CoplayServiceError(403, "FORBIDDEN", "仅作品主创或管理员可发布开发搭子岗位");
  }

  const activeRoles = await db
    .select()
    .from(partnerRoles)
    .where(
      and(
        eq(partnerRoles.gameId, game.id),
        inArray(partnerRoles.status, ["open", "contracted"]),
      ),
    );
  const existingTotalBps = activeRoles.reduce((sum, r) => sum + r.shareBps, 0);
  if (existingTotalBps + input.shareBps > MAX_PARTNERS_TOTAL_BPS) {
    throw new CoplayServiceError(
      400,
      "SPLIT_BPS_LIMIT_EXCEEDED",
      `该作品开放与已签约搭子总基点 (${existingTotalBps + input.shareBps}) 超出上限 ${MAX_PARTNERS_TOTAL_BPS} bps（主创至少保留 1000 bps + 平台 2000 bps）`,
      { existingTotalBps, requestedBps: input.shareBps, maxPartnersTotalBps: MAX_PARTNERS_TOTAL_BPS },
    );
  }

  const now = new Date();
  const [{ id: roleId }] = await db
    .insert(partnerRoles)
    .values({
      gameId: game.id,
      creatorId: game.creatorId,
      roleTitle: input.roleTitle,
      skills: input.skills,
      shareBps: input.shareBps,
      commitment: input.commitment,
      status: "open",
      partnerUserId: null,
      createdAt: now,
      updatedAt: now,
    })
    .returning({ id: partnerRoles.id });

  return { ok: true, roleId };
}

export async function applyPartnerRole(
  user: PublicUser,
  input: ApplyPartnerRoleInput,
): Promise<{ ok: true; applicationId: number }> {
  const db = getDb();
  const [role] = await db
    .select()
    .from(partnerRoles)
    .where(eq(partnerRoles.id, input.roleId))
    .limit(1);
  if (!role) {
    throw new CoplayServiceError(404, "ROLE_NOT_FOUND", "搭子岗位不存在");
  }
  if (role.status !== "open") {
    throw new CoplayServiceError(400, "ROLE_NOT_OPEN", "该搭子岗位已签约或关闭");
  }
  if (role.creatorId === user.id) {
    throw new CoplayServiceError(400, "SELF_APPLICATION_FORBIDDEN", "作品主创不能申请自己的搭子岗位");
  }

  const [existing] = await db
    .select()
    .from(partnerApplications)
    .where(
      and(
        eq(partnerApplications.roleId, role.id),
        eq(partnerApplications.applicantId, user.id),
      ),
    )
    .limit(1);
  if (existing) {
    throw new CoplayServiceError(400, "DUPLICATE_APPLICATION", "你已申请过该开发搭子岗位");
  }

  const now = new Date();
  const [{ id: applicationId }] = await db
    .insert(partnerApplications)
    .values({
      roleId: role.id,
      applicantId: user.id,
      pitch: input.pitch,
      portfolioUrl: input.portfolioUrl ?? null,
      status: "pending",
      createdAt: now,
      updatedAt: now,
    })
    .returning({ id: partnerApplications.id });

  return { ok: true, applicationId };
}

export async function decidePartnerApplication(
  user: PublicUser,
  input: DecidePartnerApplicationInput,
): Promise<{
  ok: true;
  roleId: number;
  status: "open" | "contracted" | "closed";
  partnerUserId: number | null;
  shareBps: number;
}> {
  const db = getDb();
  const [application] = await db
    .select()
    .from(partnerApplications)
    .where(eq(partnerApplications.id, input.applicationId))
    .limit(1);
  if (!application) {
    throw new CoplayServiceError(404, "APPLICATION_NOT_FOUND", "搭子申请不存在");
  }

  const [role] = await db
    .select()
    .from(partnerRoles)
    .where(eq(partnerRoles.id, application.roleId))
    .limit(1);
  if (!role) {
    throw new CoplayServiceError(404, "ROLE_NOT_FOUND", "搭子岗位不存在");
  }

  const [game] = await db.select().from(games).where(eq(games.id, role.gameId)).limit(1);
  if (!game) {
    throw new CoplayServiceError(404, "GAME_NOT_FOUND", "作品不存在");
  }

  if (game.creatorId !== user.id && user.role !== "admin") {
    throw new CoplayServiceError(403, "FORBIDDEN", "仅作品主创或管理员可审批搭子申请");
  }

  if (application.status !== "pending") {
    throw new CoplayServiceError(400, "APPLICATION_ALREADY_DECIDED", "该申请已处理，无法重复审批");
  }

  const now = new Date();
  if (input.decision === "rejected") {
    await db
      .update(partnerApplications)
      .set({ status: "rejected", updatedAt: now })
      .where(eq(partnerApplications.id, application.id));

    return {
      ok: true,
      roleId: role.id,
      status: role.status,
      partnerUserId: role.partnerUserId ?? null,
      shareBps: role.shareBps,
    };
  }

  if (role.status !== "open") {
    throw new CoplayServiceError(400, "ROLE_NOT_OPEN", "该岗位已被签约或关闭");
  }

  return db.transaction((tx) => {
    const contractedRoles = tx
      .select()
      .from(partnerRoles)
      .where(and(eq(partnerRoles.gameId, role.gameId), eq(partnerRoles.status, "contracted")))
      .all();

    const contractedBps = contractedRoles.reduce((sum, item) => sum + item.shareBps, 0);
    if (contractedBps + role.shareBps > MAX_PARTNERS_TOTAL_BPS) {
      throw new CoplayServiceError(
        400,
        "SPLIT_BPS_LIMIT_EXCEEDED",
        `签约后该作品已签约搭子总基点 (${contractedBps + role.shareBps}) 超过上限 ${MAX_PARTNERS_TOTAL_BPS} bps`,
        { contractedBps, roleShareBps: role.shareBps, maxPartnersTotalBps: MAX_PARTNERS_TOTAL_BPS },
      );
    }

    tx.update(partnerApplications)
      .set({ status: "accepted", updatedAt: now })
      .where(eq(partnerApplications.id, application.id))
      .run();

    const otherApps = tx
      .select({ id: partnerApplications.id })
      .from(partnerApplications)
      .where(
        and(
          eq(partnerApplications.roleId, role.id),
          eq(partnerApplications.status, "pending"),
        ),
      )
      .all();

    for (const other of otherApps) {
      if (other.id === application.id) continue;
      tx.update(partnerApplications)
        .set({ status: "rejected", updatedAt: now })
        .where(eq(partnerApplications.id, other.id))
        .run();
    }

    tx.update(partnerRoles)
      .set({
        status: "contracted",
        partnerUserId: application.applicantId,
        updatedAt: now,
      })
      .where(eq(partnerRoles.id, role.id))
      .run();

    return {
      ok: true as const,
      roleId: role.id,
      status: "contracted" as const,
      partnerUserId: application.applicantId,
      shareBps: role.shareBps,
    };
  });
}

// ---------------------------------------------------------------------------
// 2.7 POST /api/coplay/promo-clips
// ---------------------------------------------------------------------------

export async function createPromoClip(
  user: PublicUser,
  input: CreatePromoClipInput,
): Promise<{
  ok: true;
  contentItemId: number;
  shareUrl: string;
  hashtags: string[];
  coBrandBadge: string;
}> {
  const db = getDb();
  const [game] = await db.select().from(games).where(eq(games.id, input.gameId)).limit(1);
  if (!game) {
    throw new CoplayServiceError(404, "GAME_NOT_FOUND", "作品不存在");
  }

  const nameMap = await resolveUserDisplayNames([game.creatorId]);
  const creatorName = nameMap.get(game.creatorId) ?? "创作者";
  const shareUrl = `/?project=${encodeURIComponent(game.slug)}&from=coplay_clip`;
  const hashtags = ["#源创ArkheCoplay", "#刷到即玩", "#独立游戏共创"];
  const coBrandBadge = `${creatorName} × ${COPLAY_BRAND.fullTitle} 联合发行`;
  const now = new Date();

  const [{ id: contentItemId }] = await db
    .insert(contentItems)
    .values({
      creatorId: user.id,
      gameId: game.id,
      seriesId: game.seriesId,
      title: `《${game.title}》9:16 联名试玩切片 (${input.durationSeconds}s)`,
      format: "video",
      channel: input.channel,
      status: "published",
      script: input.captionText,
      assetKey: input.assetKey ?? null,
      publishUrl: shareUrl,
      publishedAt: now,
      createdAt: now,
      updatedAt: now,
    })
    .returning({ id: contentItems.id });

  return {
    ok: true,
    contentItemId,
    shareUrl,
    hashtags,
    coBrandBadge,
  };
}

// ---------------------------------------------------------------------------
// 2.8 POST /api/coplay/contests/enter
// ---------------------------------------------------------------------------

export async function enterBrandContest(
  user: PublicUser,
  input: EnterContestInput,
): Promise<{ ok: true; entryId: number; entryCount: number }> {
  const db = getDb();
  const [contest] = await db
    .select()
    .from(brandContests)
    .where(eq(brandContests.id, input.contestId))
    .limit(1);
  if (!contest) {
    throw new CoplayServiceError(404, "CONTEST_NOT_FOUND", "联名赛事不存在");
  }
  if (contest.status !== "open") {
    throw new CoplayServiceError(400, "CONTEST_CLOSED", "该赛事当前未开放报名");
  }

  const [game] = await db.select().from(games).where(eq(games.id, input.gameId)).limit(1);
  if (!game) {
    throw new CoplayServiceError(404, "GAME_NOT_FOUND", "作品不存在");
  }

  const [existing] = await db
    .select()
    .from(brandContestEntries)
    .where(
      and(
        eq(brandContestEntries.contestId, contest.id),
        eq(brandContestEntries.gameId, game.id),
      ),
    )
    .limit(1);
  if (existing) {
    throw new CoplayServiceError(400, "DUPLICATE_CONTEST_ENTRY", "该作品已报名此联名赛事");
  }

  return db.transaction((tx) => {
    const inserted = tx
      .insert(brandContestEntries)
      .values({
        contestId: contest.id,
        gameId: game.id,
        entrantId: user.id,
        pitch: input.pitch,
        createdAt: new Date(),
      })
      .returning({ id: brandContestEntries.id })
      .get();

    const allEntries = tx
      .select({ id: brandContestEntries.id })
      .from(brandContestEntries)
      .where(eq(brandContestEntries.contestId, contest.id))
      .all();

    return {
      ok: true as const,
      entryId: inserted.id,
      entryCount: allEntries.length,
    };
  });
}
