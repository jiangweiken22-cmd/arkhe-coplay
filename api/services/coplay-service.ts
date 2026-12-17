import { createHash } from "node:crypto";
import { and, asc, desc, eq, gt, inArray, isNull, like, or } from "drizzle-orm";
import { nanoid } from "nanoid";
import {
  auditLogs,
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
  gameVersions,
  games,
  inviteRelations,
  ipProjects,
  iterationTickets,
  partnerApplications,
  partnerRoles,
  playSessions,
  playtestReports,
  pointAccounts,
  pointLedger,
  promoterAttributions,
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
  POINT_REWARDS,
  PROMOTER_SHARE_BPS,
  REF_ATTRIBUTION_WINDOW_DAYS,
  TOTAL_SPLIT_BPS,
  buildGameSplitRecipients,
  buildRefCode,
  calculateMultiPartySplit,
  parseRefCode,
  type ApplyPartnerRoleInput,
  type CheckoutInput,
  type CoplayAccessResponse,
  type CoplayCheckoutResponse,
  type CoplayHubResponse,
  type CreateCampaignInput,
  type CreateContestInput,
  type CreatePartnerRoleInput,
  type CreatePlaytestReportInput,
  type CreatePromoClipInput,
  type DecidePartnerApplicationInput,
  type DeliverMilestoneInput,
  type EnterContestInput,
  type ForkGameInput,
  type PaymentProvider,
  type PledgeCampaignInput,
  type PointRewardKey,
  type RedeemPointsInput,
  type ReportToTicketInput,
  type ResolveTicketInput,
  type SettlementStatus,
  type SplitPosting,
  type SplitPreviewItem,
  type SplitRecipientInput,
  type SponsorContestInput,
  type UnlockReason,
} from "@contracts/coplay";
import { getDb } from "../queries/connection";

const TRIAL_EXTEND_SECONDS = 600;
const PLAYTEST_PASS_BONUS_MULTIPLIER = 1.2;
const DEBUT_FIRST_GAME_BONUS_POINTS = 50;
const DEBUT_FIRST_GAME_SOURCE_KEY = "first_game_debut";
const REDEEM_TRIAL_EXTEND_SOURCE_KEY = "redeem_trial_extend_10m";
const COPLAY_PASS_DAY_PLAN_KEY = "coplay_pass_day";
const DAY_MS = 86_400_000;

type StoredCheckoutPostings = typeof coplayCheckoutOrders.$inferInsert["postingsJson"];

export type CoplayAccessDetailResponse = CoplayAccessResponse & {
  passIncluded: boolean;
  refCode: string | null;
  extendedTrialSeconds: number;
};

export interface RecordAttributionInput {
  ref: string;
  gameId?: number | null;
  source?: string;
  visitorSessionId?: string | null;
}

export interface SettleLedgerInput {
  entryId?: number;
  entryIds?: number[];
  status: Extract<SettlementStatus, "reconciled" | "paid">;
}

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

export function buildUserRefCode(userId: number): string {
  return buildRefCode(userId, "arkhe");
}

function generateOrderNo(prefix: "CP" | "CF" | "CS" | "PT"): string {
  const now = new Date();
  const y = now.getUTCFullYear();
  const m = String(now.getUTCMonth() + 1).padStart(2, "0");
  const d = String(now.getUTCDate()).padStart(2, "0");
  const suffix = nanoid(6).toUpperCase().replace(/[^A-Z0-9]/g, "X");
  return `${prefix}${y}${m}${d}${suffix}`;
}

function buildIdempotentSponsorOrderNo(
  contestId: number,
  userId: number,
  idempotencyKey: string,
): string {
  const digest = createHash("sha256")
    .update(`${contestId}:${userId}:${idempotencyKey}`)
    .digest("hex")
    .slice(0, 14)
    .toUpperCase();
  return `CS${contestId}U${userId}_${digest}`;
}

function slugifyTitle(title: string, fallbackPrefix: string): string {
  const base = title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 48);
  return `${base || fallbackPrefix}-${nanoid(6).toLowerCase()}`;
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

async function resolveValidPromoter(input: {
  buyerId: number;
  creatorId: number | null;
  gameId: number | null;
  explicitRef?: string | null;
}): Promise<{ userId: number; displayName: string; refCode: string } | null> {
  const db = getDb();
  const now = new Date();
  let promoterId: number | null = null;
  let resolvedRefCode: string | null = null;

  if (input.explicitRef) {
    const parsed = parseRefCode(input.explicitRef);
    if (!parsed) return null;
    // 显式传参若为自推自买或主创自推，严禁走回溯兜底或拿推广分红
    if (parsed === input.buyerId) return null;
    if (input.creatorId !== null && parsed === input.creatorId) return null;
    promoterId = parsed;
    resolvedRefCode = input.explicitRef.trim();
  } else {
    const activeAttributions = await db
      .select()
      .from(promoterAttributions)
      .where(
        and(
          eq(promoterAttributions.userId, input.buyerId),
          gt(promoterAttributions.expiresAt, now),
        ),
      )
      .orderBy(desc(promoterAttributions.createdAt), desc(promoterAttributions.id));

    const preferred =
      (input.gameId !== null
        ? activeAttributions.find((row) => row.gameId === input.gameId)
        : undefined) ?? activeAttributions[0];

    if (!preferred) return null;
    if (preferred.promoterId === input.buyerId) return null;
    if (input.creatorId !== null && preferred.promoterId === input.creatorId) return null;
    promoterId = preferred.promoterId;
    resolvedRefCode = preferred.refCode;
  }

  const [promoterUser] = await db
    .select({ id: users.id })
    .from(users)
    .where(eq(users.id, promoterId))
    .limit(1);
  if (!promoterUser) return null;

  const nameMap = await resolveUserDisplayNames([promoterId]);
  const displayName = nameMap.get(promoterId) ?? `推广人 #${promoterId}`;

  // 显式 ref 成交时补记归因与拉新关系（幂等），让互推池与推广战报实时同步
  if (input.explicitRef && resolvedRefCode) {
    const attrGameId = input.gameId ?? 0;
    const expiresAt = new Date(now.getTime() + REF_ATTRIBUTION_WINDOW_DAYS * DAY_MS);
    db.transaction((tx) => {
      tx.insert(promoterAttributions)
        .values({
          refCode: resolvedRefCode!,
          promoterId: promoterId!,
          gameId: attrGameId,
          visitorSessionId: null,
          userId: input.buyerId,
          channel: "checkout_ref",
          expiresAt,
          createdAt: now,
        })
        .onConflictDoNothing({
          target: [promoterAttributions.userId, promoterAttributions.gameId],
        })
        .run();

      tx.insert(inviteRelations)
        .values({
          inviterId: promoterId!,
          inviteeId: input.buyerId,
          refCode: resolvedRefCode!,
          firstGameId: input.gameId ?? null,
          debutGameId: null,
          debutRewardPoints: 0,
          createdAt: now,
        })
        .onConflictDoNothing({ target: inviteRelations.inviteeId })
        .run();
    });
  }

  return {
    userId: promoterId,
    displayName,
    refCode: resolvedRefCode ?? buildUserRefCode(promoterId),
  };
}

async function getGameSplitRecipients(
  gameId: number,
  promoter?: { userId: number; displayName: string; shareBps?: number } | null,
) {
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

  const safePromoter =
    promoter && promoter.userId !== game.creatorId ? promoter : null;

  const recipients = buildGameSplitRecipients({
    creatorId: game.creatorId,
    creatorName,
    contractedPartners,
    promoter: safePromoter,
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

async function getExtendedTrialSeconds(userId: number, gameId: number): Promise<number> {
  const rows = await getDb()
    .select({ id: pointLedger.id })
    .from(pointLedger)
    .where(
      and(
        eq(pointLedger.userId, userId),
        eq(pointLedger.sourceKey, REDEEM_TRIAL_EXTEND_SOURCE_KEY),
        or(
          eq(pointLedger.sourceId, String(gameId)),
          like(pointLedger.sourceId, `game:${gameId}:%`),
        ),
      ),
    );
  return rows.length * TRIAL_EXTEND_SECONDS;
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
  points: number;
  hasPassBonus: boolean;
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

    const balanceAfter = account.balance + input.points;
    tx.insert(pointLedger)
      .values({
        userId: input.userId,
        sourceKey: PLAYTEST_BOUNTY_SOURCE_KEY,
        sourceId,
        delta: input.points,
        balanceAfter,
        note: input.hasPassBonus
          ? `认证试玩官提交《${input.gameTitle}》实测评单（Coplay Pass 1.2x 加成）`
          : `认证试玩官提交《${input.gameTitle}》实测评单`,
      })
      .run();

    tx.update(pointAccounts)
      .set({
        balance: balanceAfter,
        lifetimeEarned: account.lifetimeEarned + input.points,
        updatedAt: new Date(),
      })
      .where(eq(pointAccounts.userId, input.userId))
      .run();

    return input.points;
  });
}

// ---------------------------------------------------------------------------
// 3.1 POST /api/coplay/attributions
// ---------------------------------------------------------------------------

export async function recordPromoterAttribution(
  user: PublicUser | null,
  input: RecordAttributionInput,
): Promise<{
  ok: true;
  recorded: boolean;
  ignoredReason: string | null;
  promoterId: number | null;
  refCode: string;
  gameId: number;
  expiresAt: number | null;
  inviteRecorded: boolean;
}> {
  const refCode = input.ref.trim();
  const promoterId = parseRefCode(refCode);
  const targetGameId = input.gameId ?? 0;

  if (!promoterId) {
    throw new CoplayServiceError(400, "INVALID_REF_CODE", "推广归因码格式不合法");
  }

  // 自推自买静默忽略
  if (user && user.id === promoterId) {
    return {
      ok: true,
      recorded: false,
      ignoredReason: "self_referral",
      promoterId: null,
      refCode,
      gameId: targetGameId,
      expiresAt: null,
      inviteRecorded: false,
    };
  }

  const db = getDb();
  const [promoterUser] = await db
    .select({ id: users.id })
    .from(users)
    .where(eq(users.id, promoterId))
    .limit(1);
  if (!promoterUser) {
    return {
      ok: true,
      recorded: false,
      ignoredReason: "promoter_not_found",
      promoterId: null,
      refCode,
      gameId: targetGameId,
      expiresAt: null,
      inviteRecorded: false,
    };
  }

  if (targetGameId > 0) {
    const [game] = await db
      .select({ id: games.id, creatorId: games.creatorId })
      .from(games)
      .where(eq(games.id, targetGameId))
      .limit(1);
    if (!game) {
      throw new CoplayServiceError(404, "GAME_NOT_FOUND", "作品不存在");
    }
    if (game.creatorId === promoterId) {
      return {
        ok: true,
        recorded: false,
        ignoredReason: "creator_self_promotion",
        promoterId: null,
        refCode,
        gameId: targetGameId,
        expiresAt: null,
        inviteRecorded: false,
      };
    }
  }

  const now = new Date();
  const expiresAt = new Date(now.getTime() + REF_ATTRIBUTION_WINDOW_DAYS * DAY_MS);
  const channel = (input.source ?? "link").trim().slice(0, 64) || "link";

  const txResult = db.transaction((tx) => {
    let effectiveExpiresAt = expiresAt;
    let recorded = false;
    let inviteRecorded = false;

    if (user) {
      const existing = tx
        .select()
        .from(promoterAttributions)
        .where(
          and(
            eq(promoterAttributions.userId, user.id),
            eq(promoterAttributions.gameId, targetGameId),
          ),
        )
        .limit(1)
        .get();

      if (!existing) {
        tx.insert(promoterAttributions)
          .values({
            refCode,
            promoterId,
            gameId: targetGameId,
            visitorSessionId: input.visitorSessionId ?? null,
            userId: user.id,
            channel,
            expiresAt,
            createdAt: now,
          })
          .run();
        recorded = true;
      } else if (existing.expiresAt.getTime() <= now.getTime()) {
        tx.update(promoterAttributions)
          .set({
            refCode,
            promoterId,
            channel,
            visitorSessionId: input.visitorSessionId ?? existing.visitorSessionId,
            expiresAt,
            createdAt: now,
          })
          .where(eq(promoterAttributions.id, existing.id))
          .run();
        recorded = true;
      } else {
        effectiveExpiresAt = existing.expiresAt;
        recorded = false;
      }

      const existingInvite = tx
        .select({ id: inviteRelations.id })
        .from(inviteRelations)
        .where(eq(inviteRelations.inviteeId, user.id))
        .limit(1)
        .get();
      if (!existingInvite) {
        tx.insert(inviteRelations)
          .values({
            inviterId: promoterId,
            inviteeId: user.id,
            refCode,
            firstGameId: targetGameId > 0 ? targetGameId : null,
            debutGameId: null,
            debutRewardPoints: 0,
            createdAt: now,
          })
          .onConflictDoNothing({ target: inviteRelations.inviteeId })
          .run();
        inviteRecorded = true;
      }
    } else {
      const sessionKey = input.visitorSessionId?.trim() || `anon_${nanoid(12)}`;
      const existingAnon = tx
        .select()
        .from(promoterAttributions)
        .where(
          and(
            eq(promoterAttributions.visitorSessionId, sessionKey),
            eq(promoterAttributions.gameId, targetGameId),
          ),
        )
        .limit(1)
        .get();
      if (!existingAnon) {
        tx.insert(promoterAttributions)
          .values({
            refCode,
            promoterId,
            gameId: targetGameId,
            visitorSessionId: sessionKey,
            userId: null,
            channel,
            expiresAt,
            createdAt: now,
          })
          .run();
        recorded = true;
      } else if (existingAnon.expiresAt.getTime() <= now.getTime()) {
        tx.update(promoterAttributions)
          .set({
            refCode,
            promoterId,
            channel,
            expiresAt,
            createdAt: now,
          })
          .where(eq(promoterAttributions.id, existingAnon.id))
          .run();
        recorded = true;
      } else {
        effectiveExpiresAt = existingAnon.expiresAt;
      }
    }

    return { recorded, effectiveExpiresAt, inviteRecorded };
  });

  return {
    ok: true,
    recorded: txResult.recorded,
    ignoredReason: null,
    promoterId,
    refCode,
    gameId: targetGameId,
    expiresAt: txResult.effectiveExpiresAt.getTime(),
    inviteRecorded: txResult.inviteRecorded,
  };
}

// ---------------------------------------------------------------------------
// 2.1 GET /api/coplay/access/:gameId
// ---------------------------------------------------------------------------

export async function getCoplayAccess(input: {
  gameId: number;
  user?: PublicUser | null;
  sessionId?: string | null;
}): Promise<CoplayAccessDetailResponse> {
  const db = getDb();
  const { game, contractedRoles, splitPreview } = await getGameSplitRecipients(input.gameId);

  const [pricing] = await db
    .select()
    .from(gamePricing)
    .where(eq(gamePricing.gameId, game.id))
    .limit(1);

  const baseFreeTrialSeconds = pricing?.freeTrialSeconds ?? FREE_TRIAL_SECONDS;
  const singleUnlockPriceCents =
    pricing?.singleUnlockPriceCents ?? DEFAULT_SINGLE_UNLOCK_PRICE_CENTS;
  const passIncluded = pricing ? Boolean(pricing.passIncluded) : true;

  const user = input.user ?? null;
  const [activeSub, entitlement, pledge, playtestedSeconds, extendedTrialSeconds] =
    await Promise.all([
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
      user ? getExtendedTrialSeconds(user.id, game.id) : Promise.resolve(0),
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
    } else if (activeSub && passIncluded) {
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
    freeTrialSeconds: baseFreeTrialSeconds + extendedTrialSeconds,
    extendedTrialSeconds,
    singleUnlockPriceCents,
    passMonthlyPriceCents: COPLAY_PASS_MONTHLY_PRICE_CENTS,
    passIncluded,
    refCode: user ? buildUserRefCode(user.id) : null,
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
        postings: existingOrder.postingsJson as unknown as SplitPosting[],
      };
    }
  }

  const orderNo = generateOrderNo("CP");
  const now = new Date();

  if (input.mode === "single_game") {
    const gameId = input.gameId!;
    const [targetGame] = await db.select().from(games).where(eq(games.id, gameId)).limit(1);
    if (!targetGame) {
      throw new CoplayServiceError(404, "GAME_NOT_FOUND", "作品不存在");
    }

    const promoter = await resolveValidPromoter({
      buyerId: user.id,
      creatorId: targetGame.creatorId,
      gameId: targetGame.id,
      explicitRef: input.ref ?? null,
    });

    const { game, recipients } = await getGameSplitRecipients(gameId, promoter);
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
          postingsJson: postings as unknown as StoredCheckoutPostings,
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
            settlementStatus: "pending",
            settledAt: null,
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
  let recipients: SplitRecipientInput[];
  if (attributionGameId) {
    const [attrGame] = await db
      .select({ id: games.id, creatorId: games.creatorId })
      .from(games)
      .where(eq(games.id, attributionGameId))
      .limit(1);
    if (!attrGame) {
      throw new CoplayServiceError(404, "GAME_NOT_FOUND", "作品不存在");
    }
    const promoter = await resolveValidPromoter({
      buyerId: user.id,
      creatorId: attrGame.creatorId,
      gameId: attrGame.id,
      explicitRef: input.ref ?? null,
    });
    const splitInfo = await getGameSplitRecipients(attributionGameId, promoter);
    recipients = splitInfo.recipients;
  } else {
    const promoter = await resolveValidPromoter({
      buyerId: user.id,
      creatorId: null,
      gameId: null,
      explicitRef: input.ref ?? null,
    });
    const promoterBps = promoter ? PROMOTER_SHARE_BPS : 0;
    recipients = [
      {
        recipientRole: "creator",
        recipientId: null,
        recipientName: MONTHLY_PASS_POOL_NAME,
        bps: TOTAL_SPLIT_BPS - PLATFORM_FEE_BPS - promoterBps,
      },
      ...(promoter
        ? [
            {
              recipientRole: "promoter" as const,
              recipientId: promoter.userId,
              recipientName: promoter.displayName,
              bps: promoterBps,
            },
          ]
        : []),
      {
        recipientRole: "platform",
        recipientId: null,
        recipientName: PLATFORM_RECIPIENT_NAME,
        bps: PLATFORM_FEE_BPS,
      },
    ];
  }

  const postings: SplitPosting[] = calculateMultiPartySplit(amountCents, recipients);
  const existingSub = await getActiveSubscription(user.id);
  const baseMs = existingSub ? Math.max(existingSub.expiresAt.getTime(), now.getTime()) : now.getTime();
  const expiresAt = new Date(baseMs + COPLAY_PASS_DURATION_DAYS * DAY_MS);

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
        postingsJson: postings as unknown as StoredCheckoutPostings,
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
          settlementStatus: "pending",
          settledAt: null,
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
    allTickets,
    allVersions,
    allAttributions,
    allInvites,
    activeSub,
    myEntitlements,
    myPledges,
    myPointAccount,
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
    db.select().from(coplayLedgerEntries).orderBy(desc(coplayLedgerEntries.createdAt), desc(coplayLedgerEntries.id)),
    db.select().from(iterationTickets).orderBy(desc(iterationTickets.createdAt), desc(iterationTickets.id)),
    db.select({ id: gameVersions.id, version: gameVersions.version }).from(gameVersions),
    db.select().from(promoterAttributions),
    db.select().from(inviteRelations),
    user ? getActiveSubscription(user.id) : Promise.resolve(null),
    user
      ? db.select().from(coplayEntitlements).where(eq(coplayEntitlements.userId, user.id))
      : Promise.resolve([]),
    user
      ? db.select().from(crowdfundPledges).where(eq(crowdfundPledges.backerId, user.id))
      : Promise.resolve([]),
    user
      ? db
          .select()
          .from(pointAccounts)
          .where(eq(pointAccounts.userId, user.id))
          .limit(1)
          .then((rows) => rows[0] ?? null)
      : Promise.resolve(null),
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
  for (const ticket of allTickets) userIdsToResolve.push(ticket.reporterId);

  const nameMap = await resolveUserDisplayNames(userIdsToResolve);
  const gameMap = new Map(publishedGames.map((g) => [g.id, g]));
  const seriesMap = new Map(allSeries.map((s) => [s.id, s]));
  const ipBySeriesMap = new Map(allIpProjects.map((p) => [p.seriesId, p]));
  const pricingMap = new Map(allPricing.map((p) => [p.gameId, p]));
  const versionMap = new Map(allVersions.map((v) => [v.id, v.version]));

  // Compute unlockedGameIds for current user (respecting game_pricing.passIncluded)
  const unlockedGameIdSet = new Set<number>();
  for (const g of publishedGames) {
    const pricing = pricingMap.get(g.id);
    const price = pricing?.singleUnlockPriceCents ?? DEFAULT_SINGLE_UNLOCK_PRICE_CENTS;
    const passIncluded = pricing ? Boolean(pricing.passIncluded) : true;
    if (price === 0) unlockedGameIdSet.add(g.id);
    if (user) {
      if (user.role === "admin" || g.creatorId === user.id || (activeSub && passIncluded)) {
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

  const pointBalance = myPointAccount?.balance ?? 0;
  const promoterEarnedCents = user
    ? allLedger
        .filter((e) => e.recipientRole === "promoter" && e.recipientId === user.id)
        .reduce((sum, e) => sum + e.amountCents, 0)
    : 0;
  const invitedPlayerCount = user
    ? allInvites.filter((inv) => inv.inviterId === user.id).length
    : 0;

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
    refCode: user ? buildUserRefCode(user.id) : null,
    promoterEarnedCents,
    invitedPlayerCount,
    pointBalance,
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

  const effectiveBountyPoints = activeSub
    ? Math.round(PLAYTEST_BOUNTY_POINTS * PLAYTEST_PASS_BONUS_MULTIPLIER)
    : PLAYTEST_BOUNTY_POINTS;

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
      rewardPoints: effectiveBountyPoints,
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
        deliveryNote: m.deliveryNote ?? null,
        deliveredAt: m.deliveredAt ? m.deliveredAt.getTime() : null,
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
    settlementStatus: entry.settlementStatus,
    settledAt: entry.settledAt ? entry.settledAt.getTime() : null,
    createdAt: entry.createdAt.getTime(),
  }));

  const scopedTickets = filterGameId
    ? allTickets.filter((t) => t.gameId === filterGameId)
    : allTickets;

  const iterationTicketItems = scopedTickets.slice(0, 50).map((t) => ({
    id: t.id,
    gameId: t.gameId,
    gameTitle: gameMap.get(t.gameId)?.title ?? `作品 #${t.gameId}`,
    reportId: t.reportId ?? null,
    title: t.title,
    detail: t.detail,
    status: t.status,
    reporterName: nameMap.get(t.reporterId) ?? `试玩官 #${t.reporterId}`,
    targetVersion: t.targetVersion ?? null,
    resolvedVersionId: t.resolvedVersionId ?? null,
    resolvedVersionLabel: t.resolvedVersionId
      ? versionMap.get(t.resolvedVersionId) ?? `v#${t.resolvedVersionId}`
      : null,
    resolutionNote: t.resolutionNote ?? null,
    createdAt: t.createdAt.getTime(),
  }));

  // 共享流量互推池：按推广带量与分红排序
  const promotersByGame = new Map<number, Set<number>>();
  const attrCountByGame = new Map<number, number>();
  const payoutByGame = new Map<number, number>();

  for (const attr of allAttributions) {
    if (attr.gameId <= 0) continue;
    const set = promotersByGame.get(attr.gameId) ?? new Set<number>();
    set.add(attr.promoterId);
    promotersByGame.set(attr.gameId, set);
    attrCountByGame.set(attr.gameId, (attrCountByGame.get(attr.gameId) ?? 0) + 1);
  }
  for (const entry of allLedger) {
    if (entry.recipientRole !== "promoter" || !entry.gameId) continue;
    if (entry.recipientId) {
      const set = promotersByGame.get(entry.gameId) ?? new Set<number>();
      set.add(entry.recipientId);
      promotersByGame.set(entry.gameId, set);
    }
    payoutByGame.set(entry.gameId, (payoutByGame.get(entry.gameId) ?? 0) + entry.amountCents);
  }

  const trafficPool = publishedGames
    .map((g) => {
      const gSessions = sessionsByGame.get(g.id) ?? [];
      const refSessions = gSessions.filter(
        (s) => s.source.includes("ref") || s.source.includes("clip") || s.source.includes("share"),
      ).length;
      const promoterCount = promotersByGame.get(g.id)?.size ?? 0;
      const referredPlays = (attrCountByGame.get(g.id) ?? 0) + refSessions;
      const promoterPayoutCents = payoutByGame.get(g.id) ?? 0;
      return {
        gameId: g.id,
        gameSlug: g.slug,
        gameTitle: g.title,
        coverKey: g.coverKey ?? null,
        creatorName: nameMap.get(g.creatorId) ?? `创作者 #${g.creatorId}`,
        promoterCount,
        referredPlays,
        promoterPayoutCents,
      };
    })
    .sort(
      (a, b) =>
        b.promoterPayoutCents - a.promoterPayoutCents ||
        b.referredPlays - a.referredPlays ||
        b.promoterCount - a.promoterCount ||
        a.gameId - b.gameId,
    );

  const pointRewards = POINT_REWARDS.map((reward) => ({
    key: reward.key,
    title: reward.title,
    description: reward.description,
    costPoints: reward.costPoints,
    affordable: Boolean(user) && pointBalance >= reward.costPoints,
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
    iterationTickets: iterationTicketItems,
    trafficPool,
    pointRewards,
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
  passBonusApplied: boolean;
}> {
  const db = getDb();
  const [game] = await db.select().from(games).where(eq(games.id, input.gameId)).limit(1);
  if (!game) {
    throw new CoplayServiceError(404, "GAME_NOT_FOUND", "作品不存在");
  }

  const [playedSeconds, activeSub] = await Promise.all([
    computePlayedSeconds({
      gameId: game.id,
      userId: user.id,
      sessionId: input.sessionId ?? null,
    }),
    getActiveSubscription(user.id),
  ]);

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

  const hasPassBonus = Boolean(activeSub);
  const targetPoints = hasPassBonus
    ? Math.round(PLAYTEST_BOUNTY_POINTS * PLAYTEST_PASS_BONUS_MULTIPLIER)
    : PLAYTEST_BOUNTY_POINTS;

  const rewardPoints = awardPlaytestBountyPointsTx({
    userId: user.id,
    gameId: game.id,
    gameTitle: game.title,
    points: targetPoints,
    hasPassBonus,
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
    passBonusApplied: hasPassBonus && rewardPoints > 0,
  };
}

// ---------------------------------------------------------------------------
// 2.5 Crowdfund Campaigns: Create, Pledge & Deliver Milestones
// ---------------------------------------------------------------------------

export async function createCampaign(
  user: PublicUser,
  input: CreateCampaignInput,
): Promise<{
  ok: true;
  campaignId: number;
  slug: string;
  milestoneIds: number[];
}> {
  const db = getDb();
  const [game] = await db.select().from(games).where(eq(games.id, input.gameId)).limit(1);
  if (!game) {
    throw new CoplayServiceError(404, "GAME_NOT_FOUND", "作品不存在");
  }
  if (game.creatorId !== user.id && user.role !== "admin") {
    throw new CoplayServiceError(403, "FORBIDDEN", "仅作品主创或管理员可发起里程碑众筹");
  }

  const now = new Date();
  const slug = `${game.slug}-cf-${nanoid(6).toLowerCase()}`;
  const sortedMilestones = [...input.milestones].sort(
    (a, b) => a.unlockPercent - b.unlockPercent,
  );

  const txResult = db.transaction((tx) => {
    const insertedCampaign = tx
      .insert(crowdfundCampaigns)
      .values({
        slug,
        gameId: game.id,
        creatorId: game.creatorId,
        title: input.title,
        summary: input.summary,
        goalCents: input.goalCents,
        raisedCents: 0,
        backerCount: 0,
        status: "active",
        tiersJson: input.tiers,
        createdAt: now,
        updatedAt: now,
      })
      .returning({ id: crowdfundCampaigns.id })
      .get();

    const milestoneIds: number[] = [];
    for (let idx = 0; idx < sortedMilestones.length; idx++) {
      const ms = sortedMilestones[idx];
      const insertedMs = tx
        .insert(crowdfundMilestones)
        .values({
          campaignId: insertedCampaign.id,
          title: ms.title,
          unlockPercent: ms.unlockPercent,
          status: "locked",
          sortOrder: idx,
          deliveryNote: null,
          deliveredAt: null,
          createdAt: now,
        })
        .returning({ id: crowdfundMilestones.id })
        .get();
      milestoneIds.push(insertedMs.id);
    }

    return { campaignId: insertedCampaign.id, milestoneIds };
  });

  return {
    ok: true,
    campaignId: txResult.campaignId,
    slug,
    milestoneIds: txResult.milestoneIds,
  };
}

export async function deliverMilestone(
  user: PublicUser,
  input: DeliverMilestoneInput,
): Promise<{
  ok: true;
  milestoneId: number;
  campaignId: number;
  status: "delivered";
  deliveryNote: string;
  deliveredAt: number;
}> {
  const db = getDb();
  const [milestone] = await db
    .select()
    .from(crowdfundMilestones)
    .where(eq(crowdfundMilestones.id, input.milestoneId))
    .limit(1);
  if (!milestone) {
    throw new CoplayServiceError(404, "MILESTONE_NOT_FOUND", "众筹里程碑不存在");
  }

  const [campaign] = await db
    .select()
    .from(crowdfundCampaigns)
    .where(eq(crowdfundCampaigns.id, milestone.campaignId))
    .limit(1);
  if (!campaign) {
    throw new CoplayServiceError(404, "CAMPAIGN_NOT_FOUND", "所属众筹项目不存在");
  }

  const [game] = await db.select().from(games).where(eq(games.id, campaign.gameId)).limit(1);
  if (!game) {
    throw new CoplayServiceError(404, "GAME_NOT_FOUND", "作品不存在");
  }
  if (game.creatorId !== user.id && user.role !== "admin") {
    throw new CoplayServiceError(403, "FORBIDDEN", "仅作品主创或管理员可交付里程碑");
  }

  if (milestone.status === "locked") {
    throw new CoplayServiceError(400, "MILESTONE_NOT_UNLOCKED", "该里程碑尚未解锁，暂不可标记交付");
  }
  if (milestone.status === "delivered") {
    throw new CoplayServiceError(400, "MILESTONE_ALREADY_DELIVERED", "该里程碑已完成交付，请勿重复提交");
  }

  const now = new Date();
  db.transaction((tx) => {
    tx.update(crowdfundMilestones)
      .set({
        status: "delivered",
        deliveryNote: input.deliveryNote,
        deliveredAt: now,
      })
      .where(eq(crowdfundMilestones.id, milestone.id))
      .run();

    const allMs = tx
      .select({ status: crowdfundMilestones.status })
      .from(crowdfundMilestones)
      .where(eq(crowdfundMilestones.campaignId, campaign.id))
      .all();

    if (
      campaign.status === "funded" &&
      allMs.length > 0 &&
      allMs.every((m) => m.status === "delivered")
    ) {
      tx.update(crowdfundCampaigns)
        .set({ status: "completed", updatedAt: now })
        .where(eq(crowdfundCampaigns.id, campaign.id))
        .run();
    }
  });

  return {
    ok: true,
    milestoneId: milestone.id,
    campaignId: campaign.id,
    status: "delivered",
    deliveryNote: input.deliveryNote,
    deliveredAt: now.getTime(),
  };
}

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
  postings: SplitPosting[];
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

  const [game] = await db.select().from(games).where(eq(games.id, campaign.gameId)).limit(1);
  if (!game) {
    throw new CoplayServiceError(404, "GAME_NOT_FOUND", "作品不存在");
  }

  const promoter = await resolveValidPromoter({
    buyerId: user.id,
    creatorId: game.creatorId,
    gameId: campaign.gameId,
    explicitRef: input.ref ?? null,
  });

  const { recipients } = await getGameSplitRecipients(campaign.gameId, promoter);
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
          settlementStatus: "pending",
          settledAt: null,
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
    postings,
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
  refShareUrl: string;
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
  const refCode = buildUserRefCode(user.id);
  const refShareUrl = `${shareUrl}&ref=${encodeURIComponent(refCode)}`;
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
    refShareUrl,
    hashtags,
    coBrandBadge,
  };
}

// ---------------------------------------------------------------------------
// 2.8 Brand Contests: Create, Enter (Secured) & Sponsor Split
// ---------------------------------------------------------------------------

export async function createBrandContest(
  _user: PublicUser,
  input: CreateContestInput,
): Promise<{
  ok: true;
  contestId: number;
  slug: string;
}> {
  const db = getDb();
  const now = new Date();
  const slug = slugifyTitle(input.title, "contest");
  const [{ id: contestId }] = await db
    .insert(brandContests)
    .values({
      slug,
      title: input.title,
      sponsorBrand: input.sponsorBrand,
      theme: input.theme,
      prizePoolCents: input.prizePoolCents,
      revenueShareBps: input.revenueShareBps,
      deadlineAt: new Date(input.deadlineAt),
      status: "open",
      createdAt: now,
      updatedAt: now,
    })
    .returning({ id: brandContests.id });

  return { ok: true, contestId, slug };
}

export async function sponsorBrandContest(
  user: PublicUser,
  input: SponsorContestInput,
): Promise<{
  ok: true;
  contestId: number;
  orderNo: string;
  amountCents: number;
  prizePoolCents: number;
  provider: PaymentProvider;
  postings: SplitPosting[];
  deduplicated: boolean;
}> {
  const db = getDb();
  const [contest] = await db
    .select()
    .from(brandContests)
    .where(eq(brandContests.id, input.contestId))
    .limit(1);
  if (!contest) {
    throw new CoplayServiceError(404, "CONTEST_NOT_FOUND", "联名赛事不存在");
  }

  const orderNo = input.idempotencyKey
    ? buildIdempotentSponsorOrderNo(contest.id, user.id, input.idempotencyKey)
    : generateOrderNo("CS");

  if (input.idempotencyKey) {
    const existingLedger = await db
      .select()
      .from(coplayLedgerEntries)
      .where(
        and(
          eq(coplayLedgerEntries.orderNo, orderNo),
          eq(coplayLedgerEntries.sourceType, "contest_sponsor"),
        ),
      )
      .orderBy(asc(coplayLedgerEntries.id));

    if (existingLedger.length > 0) {
      return {
        ok: true,
        contestId: contest.id,
        orderNo,
        amountCents: existingLedger.reduce((sum, item) => sum + item.amountCents, 0),
        prizePoolCents: contest.prizePoolCents,
        provider: existingLedger[0].provider as PaymentProvider,
        postings: existingLedger.map((item) => ({
          recipientRole: item.recipientRole,
          recipientId: item.recipientId,
          recipientName: item.recipientName,
          bps: item.bps,
          amountCents: item.amountCents,
        })),
        deduplicated: true,
      };
    }
  }

  // 查询当前赛事全部参赛作品，构造严格 10000-bps 赞助分账方案
  const contestEntryRows = await db
    .select({
      entryId: brandContestEntries.id,
      gameId: games.id,
      creatorId: games.creatorId,
    })
    .from(brandContestEntries)
    .innerJoin(games, eq(brandContestEntries.gameId, games.id))
    .where(eq(brandContestEntries.contestId, contest.id))
    .orderBy(asc(brandContestEntries.id));

  const creatorPoolBps = TOTAL_SPLIT_BPS - PLATFORM_FEE_BPS; // 8000
  const recipientsWithGame: Array<{
    gameId: number | null;
    recipient: SplitRecipientInput;
  }> = [];

  if (contestEntryRows.length > 0) {
    const entryGameIds = contestEntryRows.map((row) => row.gameId);
    const contractedRoles = await db
      .select()
      .from(partnerRoles)
      .where(
        and(
          inArray(partnerRoles.gameId, entryGameIds),
          eq(partnerRoles.status, "contracted"),
        ),
      )
      .orderBy(asc(partnerRoles.id));

    const userIdsToResolve: number[] = [];
    for (const row of contestEntryRows) userIdsToResolve.push(row.creatorId);
    for (const role of contractedRoles) {
      if (role.partnerUserId) userIdsToResolve.push(role.partnerUserId);
    }
    const nameMap = await resolveUserDisplayNames(userIdsToResolve);

    const rolesByGame = new Map<number, typeof contractedRoles>();
    for (const role of contractedRoles) {
      const list = rolesByGame.get(role.gameId) ?? [];
      list.push(role);
      rolesByGame.set(role.gameId, list);
    }

    const count = contestEntryRows.length;
    const baseGameBps = Math.floor(creatorPoolBps / count);
    const extraGameBps = creatorPoolBps % count;

    for (let i = 0; i < count; i++) {
      const entry = contestEntryRows[i];
      const gameBps = baseGameBps + (i < extraGameBps ? 1 : 0);
      const gameRoles = (rolesByGame.get(entry.gameId) ?? []).filter(
        (role): role is typeof role & { partnerUserId: number } =>
          role.partnerUserId !== null && role.shareBps > 0,
      );

      let allocatedPartnerBps = 0;
      const partnerSlices: Array<{ userId: number; displayName: string; bps: number }> = [];
      for (const role of gameRoles) {
        const scaledBps = Math.floor((gameBps * role.shareBps) / creatorPoolBps);
        if (scaledBps <= 0) continue;
        // 至少为主创保留 1 bps
        if (allocatedPartnerBps + scaledBps >= gameBps) continue;
        allocatedPartnerBps += scaledBps;
        partnerSlices.push({
          userId: role.partnerUserId,
          displayName: nameMap.get(role.partnerUserId) ?? `开发搭子 #${role.partnerUserId}`,
          bps: scaledBps,
        });
      }

      const creatorBps = gameBps - allocatedPartnerBps;
      recipientsWithGame.push({
        gameId: entry.gameId,
        recipient: {
          recipientRole: "creator",
          recipientId: entry.creatorId,
          recipientName: nameMap.get(entry.creatorId) ?? `创作者 #${entry.creatorId}`,
          bps: creatorBps,
        },
      });
      for (const slice of partnerSlices) {
        recipientsWithGame.push({
          gameId: entry.gameId,
          recipient: {
            recipientRole: "partner",
            recipientId: slice.userId,
            recipientName: slice.displayName,
            bps: slice.bps,
          },
        });
      }
    }

    recipientsWithGame.push({
      gameId: contestEntryRows.length === 1 ? contestEntryRows[0].gameId : null,
      recipient: {
        recipientRole: "platform",
        recipientId: null,
        recipientName: PLATFORM_RECIPIENT_NAME,
        bps: PLATFORM_FEE_BPS,
      },
    });
  } else {
    recipientsWithGame.push(
      {
        gameId: null,
        recipient: {
          recipientRole: "creator",
          recipientId: null,
          recipientName: `赛事赞助托管池 · ${contest.title}`,
          bps: creatorPoolBps,
        },
      },
      {
        gameId: null,
        recipient: {
          recipientRole: "platform",
          recipientId: null,
          recipientName: PLATFORM_RECIPIENT_NAME,
          bps: PLATFORM_FEE_BPS,
        },
      },
    );
  }

  const postings = calculateMultiPartySplit(
    input.amountCents,
    recipientsWithGame.map((item) => item.recipient),
  );
  const now = new Date();

  const newPrizePoolCents = db.transaction((tx) => {
    const freshContest = tx
      .select()
      .from(brandContests)
      .where(eq(brandContests.id, contest.id))
      .limit(1)
      .get();
    if (!freshContest) {
      throw new CoplayServiceError(404, "CONTEST_NOT_FOUND", "联名赛事不存在");
    }

    const updatedPool = freshContest.prizePoolCents + input.amountCents;
    tx.update(brandContests)
      .set({ prizePoolCents: updatedPool, updatedAt: now })
      .where(eq(brandContests.id, freshContest.id))
      .run();

    for (let i = 0; i < postings.length; i++) {
      const posting = postings[i];
      const meta = recipientsWithGame[i];
      tx.insert(coplayLedgerEntries)
        .values({
          orderNo,
          sourceType: "contest_sponsor",
          gameId: meta?.gameId ?? null,
          recipientRole: posting.recipientRole,
          recipientId: posting.recipientId,
          recipientName: posting.recipientName,
          bps: posting.bps,
          amountCents: posting.amountCents,
          provider: input.provider,
          settlementStatus: "pending",
          settledAt: null,
          createdAt: now,
        })
        .run();
    }

    return updatedPool;
  });

  return {
    ok: true,
    contestId: contest.id,
    orderNo,
    amountCents: input.amountCents,
    prizePoolCents: newPrizePoolCents,
    provider: input.provider,
    postings,
    deduplicated: false,
  };
}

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

  // 安全防线：严格校验仅作品主创、已签约搭子或管理员可代表该作品参赛
  if (game.creatorId !== user.id && user.role !== "admin") {
    const [contractedPartner] = await db
      .select({ id: partnerRoles.id })
      .from(partnerRoles)
      .where(
        and(
          eq(partnerRoles.gameId, game.id),
          eq(partnerRoles.status, "contracted"),
          eq(partnerRoles.partnerUserId, user.id),
        ),
      )
      .limit(1);
    if (!contractedPartner) {
      throw new CoplayServiceError(
        403,
        "FORBIDDEN",
        "仅作品主创、该作品已签约开发搭子或管理员可报名参加联名赛事",
      );
    }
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

// ---------------------------------------------------------------------------
// 3.3 Ledger Settlement & Non-Cash Point Rewards Redemption
// ---------------------------------------------------------------------------

export async function settleLedgerEntries(
  user: PublicUser,
  input: SettleLedgerInput,
): Promise<{
  ok: true;
  updatedCount: number;
  entryIds: number[];
  settlementStatus: Extract<SettlementStatus, "reconciled" | "paid">;
  settledAt: number;
}> {
  if (user.role !== "admin") {
    throw new CoplayServiceError(403, "FORBIDDEN", "仅平台管理员可执行账本对账与打款结算");
  }

  const targetIds = [
    ...new Set([
      ...(input.entryId ? [input.entryId] : []),
      ...(input.entryIds ?? []),
    ]),
  ];
  if (!targetIds.length) {
    throw new CoplayServiceError(400, "EMPTY_ENTRY_IDS", "请至少指定一条账本流水");
  }

  const db = getDb();
  const matched = await db
    .select({ id: coplayLedgerEntries.id })
    .from(coplayLedgerEntries)
    .where(inArray(coplayLedgerEntries.id, targetIds));

  if (!matched.length) {
    throw new CoplayServiceError(404, "LEDGER_ENTRY_NOT_FOUND", "未找到对应的账本流水");
  }

  const existingIds = matched.map((row) => row.id);
  const now = new Date();

  db.transaction((tx) => {
    tx.update(coplayLedgerEntries)
      .set({
        settlementStatus: input.status,
        settledAt: now,
      })
      .where(inArray(coplayLedgerEntries.id, existingIds))
      .run();

    tx.insert(auditLogs)
      .values({
        actorId: user.id,
        action: `coplay.ledger.${input.status}`,
        entityType: "coplay_ledger",
        entityId: existingIds.join(","),
        detail: `将 ${existingIds.length} 条 Coplay 账本流水标记为 ${input.status}`,
        createdAt: now,
      })
      .run();
  });

  return {
    ok: true,
    updatedCount: existingIds.length,
    entryIds: existingIds,
    settlementStatus: input.status,
    settledAt: now.getTime(),
  };
}

export async function redeemPoints(
  user: PublicUser,
  input: RedeemPointsInput,
): Promise<{
  ok: true;
  rewardKey: PointRewardKey;
  costPoints: number;
  balanceAfter: number;
  gameId: number | null;
  effect:
    | { type: "trial_extend_10m"; gameId: number; addedSeconds: number; totalExtendedSeconds: number }
    | { type: "single_unlock_voucher"; gameId: number; orderNo: string; unlocked: true }
    | { type: "pass_day_pass"; orderNo: string; planKey: string; expiresAt: number };
}> {
  const reward = POINT_REWARDS.find((item) => item.key === input.rewardKey);
  if (!reward) {
    throw new CoplayServiceError(400, "INVALID_REWARD_KEY", "不支持的非现金积分兑换项");
  }

  const db = getDb();
  let targetGame: typeof games.$inferSelect | null = null;
  if (reward.key === "trial_extend_10m" || reward.key === "single_unlock_voucher") {
    if (!input.gameId) {
      throw new CoplayServiceError(400, "GAME_ID_REQUIRED", `兑换「${reward.title}」必须指定 gameId`);
    }
    const [foundGame] = await db
      .select()
      .from(games)
      .where(eq(games.id, input.gameId))
      .limit(1);
    if (!foundGame) {
      throw new CoplayServiceError(404, "GAME_NOT_FOUND", "作品不存在");
    }
    targetGame = foundGame;

    if (reward.key === "single_unlock_voucher") {
      const [pricing] = await db
        .select()
        .from(gamePricing)
        .where(eq(gamePricing.gameId, foundGame.id))
        .limit(1);
      if ((pricing?.singleUnlockPriceCents ?? DEFAULT_SINGLE_UNLOCK_PRICE_CENTS) === 0) {
        throw new CoplayServiceError(400, "ALREADY_FREE", "该作品本身免费，无需消耗单作解锁券");
      }
      const [existingEnt] = await db
        .select({ id: coplayEntitlements.id })
        .from(coplayEntitlements)
        .where(
          and(
            eq(coplayEntitlements.userId, user.id),
            eq(coplayEntitlements.gameId, foundGame.id),
          ),
        )
        .limit(1);
      if (existingEnt) {
        throw new CoplayServiceError(400, "ALREADY_UNLOCKED", "你已解锁该作品，无需重复兑换");
      }
    }
  }

  const now = new Date();
  const orderNo = generateOrderNo("PT");
  const existingSub =
    reward.key === "pass_day_pass" ? await getActiveSubscription(user.id) : null;

  const txResult = db.transaction((tx) => {
    tx.insert(pointAccounts)
      .values({ userId: user.id, balance: 0, lifetimeEarned: 0 })
      .onConflictDoNothing({ target: pointAccounts.userId })
      .run();

    const account = tx
      .select()
      .from(pointAccounts)
      .where(eq(pointAccounts.userId, user.id))
      .limit(1)
      .get();
    if (!account) {
      throw new Error("积分账户初始化失败");
    }

    if (account.balance < reward.costPoints) {
      throw new CoplayServiceError(
        400,
        "INSUFFICIENT_POINTS",
        `积分不足：当前余额 ${account.balance} 分，兑换「${reward.title}」需要 ${reward.costPoints} 分`,
        { balance: account.balance, required: reward.costPoints },
      );
    }

    const balanceAfter = account.balance - reward.costPoints;
    const sourceKey = `redeem_${reward.key}`;
    const sourceId = targetGame
      ? `game:${targetGame.id}:${nanoid(8)}`
      : `pass:${nanoid(8)}`;

    tx.insert(pointLedger)
      .values({
        userId: user.id,
        sourceKey,
        sourceId,
        delta: -reward.costPoints,
        balanceAfter,
        note: targetGame
          ? `积分兑换「${reward.title}」→ 《${targetGame.title}》`
          : `积分兑换「${reward.title}」`,
        createdAt: now,
      })
      .run();

    tx.update(pointAccounts)
      .set({
        balance: balanceAfter,
        updatedAt: now,
      })
      .where(eq(pointAccounts.userId, user.id))
      .run();

    if (reward.key === "trial_extend_10m") {
      const extendRows = tx
        .select({ id: pointLedger.id })
        .from(pointLedger)
        .where(
          and(
            eq(pointLedger.userId, user.id),
            eq(pointLedger.sourceKey, REDEEM_TRIAL_EXTEND_SOURCE_KEY),
            or(
              eq(pointLedger.sourceId, String(targetGame!.id)),
              like(pointLedger.sourceId, `game:${targetGame!.id}:%`),
            ),
          ),
        )
        .all();

      return {
        balanceAfter,
        effect: {
          type: "trial_extend_10m" as const,
          gameId: targetGame!.id,
          addedSeconds: TRIAL_EXTEND_SECONDS,
          totalExtendedSeconds: extendRows.length * TRIAL_EXTEND_SECONDS,
        },
      };
    }

    if (reward.key === "single_unlock_voucher") {
      tx.insert(coplayEntitlements)
        .values({
          userId: user.id,
          gameId: targetGame!.id,
          sourceType: "grant",
          orderNo,
          priceCents: 0,
          provider: "points_redeem",
          createdAt: now,
        })
        .onConflictDoNothing({
          target: [coplayEntitlements.userId, coplayEntitlements.gameId],
        })
        .run();

      return {
        balanceAfter,
        effect: {
          type: "single_unlock_voucher" as const,
          gameId: targetGame!.id,
          orderNo,
          unlocked: true as const,
        },
      };
    }

    // pass_day_pass
    const baseMs = existingSub
      ? Math.max(existingSub.expiresAt.getTime(), now.getTime())
      : now.getTime();
    const expiresAt = new Date(baseMs + DAY_MS);

    tx.insert(coplaySubscriptions)
      .values({
        userId: user.id,
        planKey: COPLAY_PASS_DAY_PLAN_KEY,
        status: "active",
        priceCents: 0,
        provider: "points_redeem",
        orderNo,
        startsAt: now,
        expiresAt,
        createdAt: now,
        updatedAt: now,
      })
      .run();

    return {
      balanceAfter,
      effect: {
        type: "pass_day_pass" as const,
        orderNo,
        planKey: COPLAY_PASS_DAY_PLAN_KEY,
        expiresAt: expiresAt.getTime(),
      },
    };
  });

  return {
    ok: true,
    rewardKey: reward.key,
    costPoints: reward.costPoints,
    balanceAfter: txResult.balanceAfter,
    gameId: targetGame?.id ?? null,
    effect: txResult.effect,
  };
}

// ---------------------------------------------------------------------------
// 3.4 Iteration Tickets & One-Click Fork / Remix + Debut Creator Bonus
// ---------------------------------------------------------------------------

export async function createIterationTicket(
  user: PublicUser,
  input: ReportToTicketInput,
): Promise<{
  ok: true;
  ticketId: number;
  gameId: number;
  reportId: number;
  status: "open";
}> {
  const db = getDb();
  const [report] = await db
    .select()
    .from(playtestReports)
    .where(eq(playtestReports.id, input.reportId))
    .limit(1);
  if (!report) {
    throw new CoplayServiceError(404, "REPORT_NOT_FOUND", "试玩官评单不存在");
  }

  const [game] = await db.select().from(games).where(eq(games.id, report.gameId)).limit(1);
  if (!game) {
    throw new CoplayServiceError(404, "GAME_NOT_FOUND", "作品不存在");
  }
  if (game.creatorId !== user.id && user.role !== "admin") {
    throw new CoplayServiceError(403, "FORBIDDEN", "仅作品主创或管理员可将试玩官报告转为迭代工单");
  }

  const [existing] = await db
    .select({ id: iterationTickets.id })
    .from(iterationTickets)
    .where(eq(iterationTickets.reportId, report.id))
    .limit(1);
  if (existing) {
    throw new CoplayServiceError(400, "DUPLICATE_TICKET", "该试玩官评单已转入迭代工单，请勿重复创建");
  }

  const now = new Date();
  const [{ id: ticketId }] = await db
    .insert(iterationTickets)
    .values({
      gameId: report.gameId,
      reportId: report.id,
      reporterId: report.testerId,
      title: input.title,
      detail: input.detail,
      status: "open",
      targetVersion: input.targetVersion ?? null,
      resolvedVersionId: null,
      resolutionNote: null,
      createdAt: now,
      updatedAt: now,
    })
    .returning({ id: iterationTickets.id });

  return {
    ok: true,
    ticketId,
    gameId: report.gameId,
    reportId: report.id,
    status: "open",
  };
}

export async function resolveIterationTicket(
  user: PublicUser,
  input: ResolveTicketInput,
): Promise<{
  ok: true;
  ticketId: number;
  status: "resolved";
  resolvedVersionId: number;
  resolvedVersionLabel: string;
  resolutionNote: string;
}> {
  const db = getDb();
  const [ticket] = await db
    .select()
    .from(iterationTickets)
    .where(eq(iterationTickets.id, input.ticketId))
    .limit(1);
  if (!ticket) {
    throw new CoplayServiceError(404, "TICKET_NOT_FOUND", "迭代工单不存在");
  }

  const [game] = await db.select().from(games).where(eq(games.id, ticket.gameId)).limit(1);
  if (!game) {
    throw new CoplayServiceError(404, "GAME_NOT_FOUND", "作品不存在");
  }
  if (game.creatorId !== user.id && user.role !== "admin") {
    throw new CoplayServiceError(403, "FORBIDDEN", "仅作品主创或管理员可关闭并绑定修复版本");
  }

  const [version] = await db
    .select()
    .from(gameVersions)
    .where(eq(gameVersions.id, input.versionId))
    .limit(1);
  if (!version) {
    throw new CoplayServiceError(404, "VERSION_NOT_FOUND", "修复版本不存在");
  }
  if (version.gameId !== ticket.gameId) {
    throw new CoplayServiceError(400, "VERSION_MISMATCH", "所选版本不属于该迭代工单对应的作品");
  }

  const now = new Date();
  await db
    .update(iterationTickets)
    .set({
      status: "resolved",
      resolvedVersionId: version.id,
      resolutionNote: input.resolutionNote,
      updatedAt: now,
    })
    .where(eq(iterationTickets.id, ticket.id));

  return {
    ok: true,
    ticketId: ticket.id,
    status: "resolved",
    resolvedVersionId: version.id,
    resolvedVersionLabel: version.version,
    resolutionNote: input.resolutionNote,
  };
}

export async function forkGame(
  user: PublicUser,
  input: ForkGameInput,
): Promise<{
  ok: true;
  gameId: number;
  slug: string;
  versionId: number;
  parentGameId: number;
  remixNote: string;
  debutBonusPoints: number;
  runtimeUrl: string;
}> {
  const db = getDb();
  const [parentGame] = await db.select().from(games).where(eq(games.id, input.gameId)).limit(1);
  if (!parentGame) {
    throw new CoplayServiceError(404, "GAME_NOT_FOUND", "源作品不存在");
  }
  if (!parentGame.currentVersionId) {
    throw new CoplayServiceError(400, "SOURCE_VERSION_MISSING", "源作品暂无可运行版本，无法衍生 Fork");
  }

  const [parentVersion] = await db
    .select()
    .from(gameVersions)
    .where(eq(gameVersions.id, parentGame.currentVersionId))
    .limit(1);
  if (!parentVersion) {
    throw new CoplayServiceError(400, "SOURCE_VERSION_MISSING", "源作品运行包元数据缺失");
  }

  const [parentPricing] = await db
    .select()
    .from(gamePricing)
    .where(eq(gamePricing.gameId, parentGame.id))
    .limit(1);

  const now = new Date();
  const slug = slugifyTitle(input.title, `${parentGame.slug}-remix`);
  const description = `${input.remixNote}\n\n基于《${parentGame.title}》一键 Fork / Remix 衍生创作，保留完整可玩沙箱运行包并支持持续迭代。`;

  const txResult = db.transaction((tx) => {
    const ownedBefore = tx
      .select({ id: games.id })
      .from(games)
      .where(eq(games.creatorId, user.id))
      .limit(1)
      .get();
    const isDebutCreator = !ownedBefore;

    // 自动初始化 creator_profiles（幂等）
    tx.insert(creatorProfiles)
      .values({
        userId: user.id,
        handle: `creator-${user.id}`,
        displayName: user.name?.trim() || `独立共创者 ${user.id}`,
        bio: "通过一键 Fork / Remix 开启独立作品迭代的新锐创作者。",
        focus: parentGame.genre,
        verified: false,
        createdAt: now,
        updatedAt: now,
      })
      .onConflictDoNothing({ target: creatorProfiles.userId })
      .run();

    const createdGame = tx
      .insert(games)
      .values({
        creatorId: user.id,
        seriesId: null,
        currentVersionId: null,
        contentKind: parentGame.contentKind,
        slug,
        title: input.title,
        tagline: input.tagline,
        description,
        genre: parentGame.genre,
        tags: parentGame.tags ? `${parentGame.tags},Remix` : "Remix",
        engine: parentGame.engine,
        episodeNo: 1,
        durationMinutes: parentGame.durationMinutes,
        orientation: parentGame.orientation,
        controls: parentGame.controls,
        coverKey: parentGame.coverKey,
        zone: "open",
        status: "published",
        featured: false,
        rightsDeclared: true,
        sourceType: parentGame.sourceType,
        sourceUrl: parentGame.sourceUrl,
        sourceLicense: parentGame.sourceLicense,
        sourceAuthor: parentGame.sourceAuthor,
        sourceCommit: parentGame.sourceCommit,
        parentGameId: parentGame.id,
        remixNote: input.remixNote,
        publishedAt: now,
        createdAt: now,
        updatedAt: now,
      })
      .returning({ id: games.id })
      .get();

    const createdVersion = tx
      .insert(gameVersions)
      .values({
        gameId: createdGame.id,
        version: "1.0.0-remix.1",
        packageKey: parentVersion.packageKey,
        entryFile: parentVersion.entryFile,
        manifest: parentVersion.manifest,
        sizeBytes: parentVersion.sizeBytes,
        changelog: `基于《${parentGame.title}》(${parentVersion.version}) 一键 Remix：${input.remixNote}`,
        createdAt: now,
      })
      .returning({ id: gameVersions.id })
      .get();

    tx.update(games)
      .set({ currentVersionId: createdVersion.id, updatedAt: now })
      .where(eq(games.id, createdGame.id))
      .run();

    tx.insert(gamePricing)
      .values({
        gameId: createdGame.id,
        freeTrialSeconds: parentPricing?.freeTrialSeconds ?? FREE_TRIAL_SECONDS,
        singleUnlockPriceCents:
          parentPricing?.singleUnlockPriceCents ?? DEFAULT_SINGLE_UNLOCK_PRICE_CENTS,
        passIncluded: parentPricing ? Boolean(parentPricing.passIncluded) : true,
        updatedAt: now,
      })
      .onConflictDoNothing({ target: gamePricing.gameId })
      .run();

    let debutBonusPoints = 0;
    if (isDebutCreator) {
      tx.insert(pointAccounts)
        .values({ userId: user.id, balance: 0, lifetimeEarned: 0 })
        .onConflictDoNothing({ target: pointAccounts.userId })
        .run();

      const account = tx
        .select()
        .from(pointAccounts)
        .where(eq(pointAccounts.userId, user.id))
        .limit(1)
        .get();

      const existingDebut = tx
        .select({ id: pointLedger.id })
        .from(pointLedger)
        .where(
          and(
            eq(pointLedger.userId, user.id),
            eq(pointLedger.sourceKey, DEBUT_FIRST_GAME_SOURCE_KEY),
            eq(pointLedger.sourceId, String(user.id)),
          ),
        )
        .limit(1)
        .get();

      if (account && !existingDebut) {
        const balanceAfter = account.balance + DEBUT_FIRST_GAME_BONUS_POINTS;
        tx.insert(pointLedger)
          .values({
            userId: user.id,
            sourceKey: DEBUT_FIRST_GAME_SOURCE_KEY,
            sourceId: String(user.id),
            delta: DEBUT_FIRST_GAME_BONUS_POINTS,
            balanceAfter,
            note: `新开发者首作启航激励：《${input.title}》（Fork 自《${parentGame.title}》）`,
            createdAt: now,
          })
          .run();

        tx.update(pointAccounts)
          .set({
            balance: balanceAfter,
            lifetimeEarned: account.lifetimeEarned + DEBUT_FIRST_GAME_BONUS_POINTS,
            updatedAt: now,
          })
          .where(eq(pointAccounts.userId, user.id))
          .run();

        debutBonusPoints = DEBUT_FIRST_GAME_BONUS_POINTS;
      }

      // 回填邀请裂变记录的首作里程碑
      const inviteRow = tx
        .select()
        .from(inviteRelations)
        .where(eq(inviteRelations.inviteeId, user.id))
        .limit(1)
        .get();
      if (inviteRow && !inviteRow.debutGameId) {
        tx.update(inviteRelations)
          .set({
            debutGameId: createdGame.id,
            debutRewardPoints: debutBonusPoints || DEBUT_FIRST_GAME_BONUS_POINTS,
          })
          .where(eq(inviteRelations.id, inviteRow.id))
          .run();
      }
    }

    return {
      gameId: createdGame.id,
      versionId: createdVersion.id,
      entryFile: parentVersion.entryFile,
      debutBonusPoints,
    };
  });

  return {
    ok: true,
    gameId: txResult.gameId,
    slug,
    versionId: txResult.versionId,
    parentGameId: parentGame.id,
    remixNote: input.remixNote,
    debutBonusPoints: txResult.debutBonusPoints,
    runtimeUrl: `/api/runtime/${txResult.versionId}/${txResult.entryFile}`,
  };
}
