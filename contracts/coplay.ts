import { z } from "zod";

export const COPLAY_BRAND = {
  zhName: "源创",
  enName: "ArkheCoplay",
  fullTitle: "源创 · ArkheCoplay",
} as const;

export const FREE_TRIAL_SECONDS = 30;
export const DEFAULT_SINGLE_UNLOCK_PRICE_CENTS = 300;
export const COPLAY_PASS_MONTHLY_PRICE_CENTS = 2900;
export const COPLAY_PASS_DURATION_DAYS = 30;
export const COPLAY_PASS_PLAN_KEY = "coplay_pass_monthly";

export const PLAYTEST_REQUIRED_SECONDS = 60 as const;
export const PLAYTEST_BOUNTY_POINTS = 25;
export const PLAYTEST_BOUNTY_SOURCE_KEY = "playtest_bounty";

export const TOTAL_SPLIT_BPS = 10000;
export const PLATFORM_FEE_BPS = 2000;
export const MIN_CREATOR_BPS = 1000;
/** 开放给「开发搭子 + 推广人」瓜分的总基点上限；主创至少保留 MIN_CREATOR_BPS。 */
export const MAX_PARTNERS_TOTAL_BPS = TOTAL_SPLIT_BPS - PLATFORM_FEE_BPS - MIN_CREATOR_BPS; // 7000

/** 推广人（刷流带量者）默认流量红利基点，从主创余额中让渡，实时入账。 */
export const PROMOTER_SHARE_BPS = 500;
/** 单笔分账中推广人可拿到的基点上限，避免归因链被滥用吃掉主创收益。 */
export const MAX_PROMOTER_BPS = 1500;

export const PLATFORM_RECIPIENT_NAME = "源创平台服务与算力池";
export const MONTHLY_PASS_POOL_NAME = "源创月卡共创分账池";

/** 分享链 / 二维码携带的推广人归因参数名。 */
export const REF_QUERY_PARAM = "ref";
/** 推广人归因码前缀，便于与其他 query 值区分并做格式校验。 */
export const REF_CODE_PREFIX = "cp";
/** 归因有效期：超过该窗口的 ref 不再参与分账，防止永久吃返佣。 */
export const REF_ATTRIBUTION_WINDOW_DAYS = 30;

export const UNLOCK_REASONS = [
  "free",
  "creator",
  "partner",
  "single_purchase",
  "monthly_pass",
  "crowdfund_backer",
  "admin",
  "trial_only",
] as const;
export type UnlockReason = (typeof UNLOCK_REASONS)[number];

export const CHECKOUT_MODES = ["single_game", "monthly_pass"] as const;
export type CheckoutMode = (typeof CHECKOUT_MODES)[number];

export const PAYMENT_PROVIDERS = [
  "mock_instant",
  "stripe_connect",
  "wechat_split",
  "alipay_royalty",
] as const;
export type PaymentProvider = (typeof PAYMENT_PROVIDERS)[number];

export const LEDGER_SOURCE_TYPES = [
  "single_game",
  "monthly_pass",
  "crowdfund_pledge",
  "contest_sponsor",
] as const;
export type LedgerSourceType = (typeof LEDGER_SOURCE_TYPES)[number];

export const RECIPIENT_ROLES = ["creator", "partner", "promoter", "platform"] as const;
export type RecipientRole = (typeof RECIPIENT_ROLES)[number];

export const CAMPAIGN_STATUSES = ["active", "funded", "completed"] as const;
export type CampaignStatus = (typeof CAMPAIGN_STATUSES)[number];

export const MILESTONE_STATUSES = ["locked", "unlocked", "delivered"] as const;
export type MilestoneStatus = (typeof MILESTONE_STATUSES)[number];

export const PARTNER_ROLE_STATUSES = ["open", "contracted", "closed"] as const;
export type PartnerRoleStatus = (typeof PARTNER_ROLE_STATUSES)[number];

export const PARTNER_APPLICATION_STATUSES = ["pending", "accepted", "rejected"] as const;
export type PartnerApplicationStatus = (typeof PARTNER_APPLICATION_STATUSES)[number];

export const CONTEST_STATUSES = ["open", "judging", "settled"] as const;
export type ContestStatus = (typeof CONTEST_STATUSES)[number];

export const PROMO_CHANNELS = ["douyin", "bilibili", "xiaohongshu", "other"] as const;
export type PromoChannel = (typeof PROMO_CHANNELS)[number];

/** 账本结算对账状态：入账 → 已对账 → 已打款。 */
export const SETTLEMENT_STATUSES = ["pending", "reconciled", "paid"] as const;
export type SettlementStatus = (typeof SETTLEMENT_STATUSES)[number];

/** 试玩官评测转迭代工单的生命周期。 */
export const ITERATION_TICKET_STATUSES = ["open", "in_progress", "resolved"] as const;
export type IterationTicketStatus = (typeof ITERATION_TICKET_STATUSES)[number];

/** 非现金积分兑换场景目录（固定盘，不做后台配置表）。 */
export const POINT_REWARDS = [
  {
    key: "trial_extend_10m",
    title: "试玩时长 +10 分钟",
    description: "对单部付费作品追加 10 分钟深度试玩，不扣除解锁名额。",
    costPoints: 60,
  },
  {
    key: "single_unlock_voucher",
    title: "单作解锁券",
    description: "直接解锁一部 ¥3 档作品，等额权益由平台算力池承担。",
    costPoints: 300,
  },
  {
    key: "pass_day_pass",
    title: "Coplay Pass 日卡",
    description: "24 小时内畅玩全部 pass_included 作品，附带试玩官 1.2x 加成。",
    costPoints: 180,
  },
] as const;
export type PointRewardKey = (typeof POINT_REWARDS)[number]["key"];

// ---------------------------------------------------------------------------
// Zod Request Validation Schemas (100% aligned with frozen contract v2.0)
// ---------------------------------------------------------------------------

/**
 * 推广人归因码：`cp` + 用户 id + 短随机尾，形如 `cp12x7f3a9`。
 * 只接受该格式，避免把任意 query 值当成归因主体写进账本。
 */
export const refCodeSchema = z
  .string()
  .trim()
  .regex(/^cp[0-9]+[a-z0-9]{4,12}$/i, "推广归因码格式不合法");

export const optionalRefSchema = refCodeSchema.optional().nullable();

export const checkoutInputSchema = z
  .object({
    mode: z.enum(CHECKOUT_MODES),
    gameId: z.number().int().positive().optional(),
    provider: z.enum(PAYMENT_PROVIDERS).default("mock_instant"),
    idempotencyKey: z.string().trim().min(1).max(128).optional(),
    ref: optionalRefSchema,
  })
  .superRefine((value, ctx) => {
    if (value.mode === "single_game" && !value.gameId) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["gameId"],
        message: "单作解锁必须传入 gameId",
      });
    }
  });
export type CheckoutInput = z.infer<typeof checkoutInputSchema>;

export const playtestAnnotationSchema = z.object({
  x: z.number().min(0).max(1),
  y: z.number().min(0).max(1),
  w: z.number().min(0).max(1),
  h: z.number().min(0).max(1),
  label: z.string().trim().min(1).max(200),
});
export type PlaytestAnnotation = z.infer<typeof playtestAnnotationSchema>;

export const createPlaytestReportInputSchema = z.object({
  gameId: z.number().int().positive(),
  sessionId: z.string().trim().min(1).max(128).optional(),
  funScore: z.number().int().min(1).max(5),
  clarityScore: z.number().int().min(1).max(5),
  difficultyScore: z.number().int().min(1).max(5),
  stabilityScore: z.number().int().min(1).max(5),
  verdict: z.string().trim().min(4).max(3000),
  annotations: z.array(playtestAnnotationSchema).max(20).default([]),
  screenshotDataUrl: z.string().max(4_000_000).nullable().optional(),
});
export type CreatePlaytestReportInput = z.infer<typeof createPlaytestReportInputSchema>;

export const pledgeCampaignInputSchema = z.object({
  campaignId: z.number().int().positive(),
  tierKey: z.string().trim().min(1).max(64).default("supporter"),
  amountCents: z.number().int().positive().max(100_000_000),
  note: z.string().trim().max(500).optional(),
  provider: z.enum(PAYMENT_PROVIDERS).default("mock_instant"),
  ref: optionalRefSchema,
});
export type PledgeCampaignInput = z.infer<typeof pledgeCampaignInputSchema>;

export const crowdfundTierSchema = z.object({
  key: z.string().trim().min(1).max(64),
  title: z.string().trim().min(1).max(120),
  amountCents: z.number().int().positive().max(100_000_000),
  perk: z.string().trim().min(1).max(300),
});

export const createCampaignInputSchema = z.object({
  gameId: z.number().int().positive(),
  title: z.string().trim().min(2).max(120),
  summary: z.string().trim().min(4).max(2000),
  goalCents: z.number().int().positive().max(1_000_000_000),
  tiers: z.array(crowdfundTierSchema).min(1).max(8),
  milestones: z
    .array(
      z.object({
        title: z.string().trim().min(2).max(160),
        unlockPercent: z.number().int().min(1).max(100),
      }),
    )
    .min(1)
    .max(8),
});
export type CreateCampaignInput = z.infer<typeof createCampaignInputSchema>;

export const deliverMilestoneInputSchema = z.object({
  milestoneId: z.number().int().positive(),
  deliveryNote: z.string().trim().min(4).max(2000),
});
export type DeliverMilestoneInput = z.infer<typeof deliverMilestoneInputSchema>;

export const createContestInputSchema = z.object({
  title: z.string().trim().min(2).max(120),
  sponsorBrand: z.string().trim().min(2).max(120),
  theme: z.string().trim().min(4).max(2000),
  prizePoolCents: z.number().int().min(0).max(1_000_000_000),
  revenueShareBps: z.number().int().min(0).max(MAX_PARTNERS_TOTAL_BPS),
  deadlineAt: z.number().int().positive(),
});
export type CreateContestInput = z.infer<typeof createContestInputSchema>;

export const sponsorContestInputSchema = z.object({
  contestId: z.number().int().positive(),
  amountCents: z.number().int().positive().max(1_000_000_000),
  provider: z.enum(PAYMENT_PROVIDERS).default("mock_instant"),
  idempotencyKey: z.string().trim().min(1).max(128).optional(),
});
export type SponsorContestInput = z.infer<typeof sponsorContestInputSchema>;

export const forkGameInputSchema = z.object({
  gameId: z.number().int().positive(),
  title: z.string().trim().min(2).max(120),
  tagline: z.string().trim().min(2).max(200),
  remixNote: z.string().trim().min(4).max(2000),
});
export type ForkGameInput = z.infer<typeof forkGameInputSchema>;

export const reportToTicketInputSchema = z.object({
  reportId: z.number().int().positive(),
  title: z.string().trim().min(2).max(160),
  detail: z.string().trim().min(4).max(4000),
  targetVersion: z.string().trim().min(1).max(40).optional(),
});
export type ReportToTicketInput = z.infer<typeof reportToTicketInputSchema>;

export const resolveTicketInputSchema = z.object({
  ticketId: z.number().int().positive(),
  versionId: z.number().int().positive(),
  resolutionNote: z.string().trim().min(4).max(2000),
});
export type ResolveTicketInput = z.infer<typeof resolveTicketInputSchema>;

export const redeemPointsInputSchema = z.object({
  rewardKey: z.string().trim().min(1).max(64),
  gameId: z.number().int().positive().optional(),
});
export type RedeemPointsInput = z.infer<typeof redeemPointsInputSchema>;

export const createPartnerRoleInputSchema = z.object({
  gameId: z.number().int().positive(),
  roleTitle: z.string().trim().min(2).max(120),
  skills: z.string().trim().min(2).max(300),
  shareBps: z.number().int().min(100).max(MAX_PARTNERS_TOTAL_BPS),
  commitment: z.string().trim().min(2).max(240),
});
export type CreatePartnerRoleInput = z.infer<typeof createPartnerRoleInputSchema>;

export const applyPartnerRoleInputSchema = z.object({
  roleId: z.number().int().positive(),
  pitch: z.string().trim().min(4).max(2000),
  portfolioUrl: z
    .union([z.string().trim().url().max(500), z.literal(""), z.null()])
    .optional()
    .transform((val) => (val ? val : null)),
});
export type ApplyPartnerRoleInput = z.infer<typeof applyPartnerRoleInputSchema>;

export const decidePartnerApplicationInputSchema = z.object({
  applicationId: z.number().int().positive(),
  decision: z.enum(["accepted", "rejected"]),
});
export type DecidePartnerApplicationInput = z.infer<typeof decidePartnerApplicationInputSchema>;

export const createPromoClipInputSchema = z.object({
  gameId: z.number().int().positive(),
  channel: z.enum(PROMO_CHANNELS).default("douyin"),
  durationSeconds: z.number().int().min(3).max(600).default(15),
  captionText: z.string().trim().min(2).max(2000),
  assetKey: z.string().trim().max(500).optional(),
});
export type CreatePromoClipInput = z.infer<typeof createPromoClipInputSchema>;

export const enterContestInputSchema = z.object({
  contestId: z.number().int().positive(),
  gameId: z.number().int().positive(),
  pitch: z.string().trim().min(4).max(2000),
});
export type EnterContestInput = z.infer<typeof enterContestInputSchema>;

// ---------------------------------------------------------------------------
// Response DTO Interfaces (frozen contract v2.0)
// ---------------------------------------------------------------------------

export interface SplitPreviewItem {
  role: RecipientRole;
  userId: number | null;
  displayName: string;
  bps: number;
}

export interface SplitRecipientInput {
  recipientRole: RecipientRole;
  recipientId: number | null;
  recipientName: string;
  bps: number;
}

export interface SplitPosting extends SplitRecipientInput {
  amountCents: number;
}

export interface CoplayAccessResponse {
  gameId: number;
  freeTrialSeconds: number;
  singleUnlockPriceCents: number;
  passMonthlyPriceCents: number;
  unlocked: boolean;
  unlockReason: UnlockReason;
  subscription: {
    planKey: string;
    expiresAt: number;
    status: string;
  } | null;
  playtestedSeconds: number;
  playtesterEligible: boolean;
  splitPreview: SplitPreviewItem[];
}

export interface CoplayCheckoutResponse {
  ok: true;
  orderNo: string;
  mode: CheckoutMode;
  amountCents: number;
  provider: PaymentProvider;
  unlocked: true;
  expiresAt: number | null;
  postings: SplitPosting[];
}

export interface CrowdfundTier {
  key: string;
  title: string;
  amountCents: number;
  perk: string;
}

export interface CoplayHubResponse {
  brand: { zhName: "源创"; enName: "ArkheCoplay"; fullTitle: "源创 · ArkheCoplay" };
  mySummary: {
    authenticated: boolean;
    userId: number | null;
    activePass: { planKey: string; expiresAt: number } | null;
    unlockedGameIds: number[];
    playtestReportCount: number;
    backedTotalCents: number;
    activePartnerCount: number;
    /** 我的推广归因码，用于生成带 ref 的分享链与二维码。 */
    refCode: string | null;
    /** 作为推广人实时入账的流量红利累计（分）。 */
    promoterEarnedCents: number;
    /** 我拉新成功且已产生有效体验的玩家数。 */
    invitedPlayerCount: number;
    /** 积分余额，供非现金兑换场景使用。 */
    pointBalance: number;
  };
  playtestBounties: Array<{
    gameId: number;
    gameSlug: string;
    gameTitle: string;
    contentKind: "game" | "application";
    creatorName: string;
    rewardPoints: number;
    requiredSeconds: 60;
    myPlayedSeconds: number;
    eligible: boolean;
    reportCount: number;
    avgFunScore: number;
  }>;
  recentPlaytestReports: Array<{
    id: number;
    gameId: number;
    gameSlug: string;
    gameTitle: string;
    testerId: number;
    testerName: string;
    playedSeconds: number;
    funScore: number;
    clarityScore: number;
    difficultyScore: number;
    stabilityScore: number;
    verdict: string;
    annotations: PlaytestAnnotation[];
    screenshotDataUrl: string | null;
    rewardPoints: number;
    createdAt: number;
  }>;
  campaigns: Array<{
    id: number;
    gameId: number;
    gameSlug: string;
    gameTitle: string;
    creatorId: number;
    creatorName: string;
    title: string;
    summary: string;
    goalCents: number;
    raisedCents: number;
    backerCount: number;
    status: CampaignStatus;
    tiers: CrowdfundTier[];
    milestones: Array<{
      id: number;
      campaignId: number;
      title: string;
      unlockPercent: number;
      status: MilestoneStatus;
      deliveryNote: string | null;
      deliveredAt: number | null;
    }>;
  }>;
  partnerRoles: Array<{
    id: number;
    gameId: number;
    gameSlug: string;
    gameTitle: string;
    creatorId: number;
    creatorName: string;
    roleTitle: string;
    skills: string;
    shareBps: number;
    commitment: string;
    status: PartnerRoleStatus;
    partnerUserId: number | null;
    partnerName: string | null;
    applications: Array<{
      id: number;
      roleId: number;
      applicantId: number;
      applicantName: string;
      pitch: string;
      portfolioUrl: string | null;
      status: PartnerApplicationStatus;
      createdAt: number;
    }>;
  }>;
  ipLeaderboard: Array<{
    rank: number;
    gameId: number;
    gameSlug: string;
    gameTitle: string;
    contentKind: "game" | "application";
    seriesTitle: string | null;
    creatorName: string;
    ipHeatScore: number;
    plays: number;
    effectiveRatePercent: number;
    raisedCents: number;
    stageLabel: string;
  }>;
  contests: Array<{
    id: number;
    slug: string;
    title: string;
    sponsorBrand: string;
    theme: string;
    prizePoolCents: number;
    revenueShareBps: number;
    deadlineAt: number;
    entryCount: number;
    status: ContestStatus;
  }>;
  ledgerEntries: Array<{
    id: number;
    orderNo: string;
    sourceType: LedgerSourceType;
    gameId: number | null;
    gameTitle: string | null;
    recipientRole: RecipientRole;
    recipientName: string;
    bps: number;
    amountCents: number;
    provider: string;
    settlementStatus: SettlementStatus;
    settledAt: number | null;
    createdAt: number;
  }>;
  /** 试玩官评测转出的迭代工单，及其修复版本关联。 */
  iterationTickets: Array<{
    id: number;
    gameId: number;
    gameTitle: string;
    reportId: number | null;
    title: string;
    detail: string;
    status: IterationTicketStatus;
    reporterName: string;
    targetVersion: string | null;
    resolvedVersionId: number | null;
    resolvedVersionLabel: string | null;
    resolutionNote: string | null;
    createdAt: number;
  }>;
  /** 共享流量互推池：按推广带量排序的站内互推位。 */
  trafficPool: Array<{
    gameId: number;
    gameSlug: string;
    gameTitle: string;
    coverKey: string | null;
    creatorName: string;
    promoterCount: number;
    referredPlays: number;
    promoterPayoutCents: number;
  }>;
  /** 非现金积分兑换场景。 */
  pointRewards: Array<{
    key: string;
    title: string;
    description: string;
    costPoints: number;
    affordable: boolean;
  }>;
}

// ---------------------------------------------------------------------------
// Largest Remainder Method Multi-Party Integer Basis-Point Split
// ---------------------------------------------------------------------------

/**
 * 四角色分账：主创 / 开发搭子 / 推广人 / 平台，总和严格等于 TOTAL_SPLIT_BPS。
 * 推广人红利从主创余额让渡，所以搭子与推广人合计仍受 MAX_PARTNERS_TOTAL_BPS 约束。
 */
export function buildGameSplitRecipients(input: {
  creatorId: number;
  creatorName: string;
  contractedPartners: ReadonlyArray<{
    userId: number;
    displayName: string;
    shareBps: number;
  }>;
  promoter?: {
    userId: number;
    displayName: string;
    shareBps?: number;
  } | null;
}): SplitRecipientInput[] {
  const partnerTotalBps = input.contractedPartners.reduce((sum, partner) => {
    if (!Number.isSafeInteger(partner.shareBps) || partner.shareBps < 0) {
      throw new Error("开发搭子分成基点必须是非负安全整数");
    }
    return sum + partner.shareBps;
  }, 0);

  if (partnerTotalBps > MAX_PARTNERS_TOTAL_BPS) {
    throw new Error(
      `开发搭子分成总基点 (${partnerTotalBps}) 不能超过 ${MAX_PARTNERS_TOTAL_BPS} bps（主创最低保留 ${MIN_CREATOR_BPS} bps）`,
    );
  }

  // 推广人不能把主创压到保底线以下：剩余额度不足时按剩余额度截断，不足 1 bps 则本单不分推广人。
  let promoterBps = 0;
  if (input.promoter && input.promoter.userId > 0) {
    const requested = input.promoter.shareBps ?? PROMOTER_SHARE_BPS;
    if (!Number.isSafeInteger(requested) || requested < 0) {
      throw new Error("推广人分成基点必须是非负安全整数");
    }
    const headroom = MAX_PARTNERS_TOTAL_BPS - partnerTotalBps;
    promoterBps = Math.max(0, Math.min(requested, MAX_PROMOTER_BPS, headroom));
  }

  const creatorBps = TOTAL_SPLIT_BPS - PLATFORM_FEE_BPS - partnerTotalBps - promoterBps;
  const recipients: SplitRecipientInput[] = [
    {
      recipientRole: "creator",
      recipientId: input.creatorId,
      recipientName: input.creatorName,
      bps: creatorBps,
    },
  ];

  for (const partner of input.contractedPartners) {
    if (partner.shareBps <= 0) continue;
    recipients.push({
      recipientRole: "partner",
      recipientId: partner.userId,
      recipientName: partner.displayName,
      bps: partner.shareBps,
    });
  }

  if (input.promoter && promoterBps > 0) {
    recipients.push({
      recipientRole: "promoter",
      recipientId: input.promoter.userId,
      recipientName: input.promoter.displayName,
      bps: promoterBps,
    });
  }

  recipients.push({
    recipientRole: "platform",
    recipientId: null,
    recipientName: PLATFORM_RECIPIENT_NAME,
    bps: PLATFORM_FEE_BPS,
  });

  return recipients;
}

/** 由用户 id 生成稳定前缀 + 随机尾的推广归因码，格式与 refCodeSchema 对齐。 */
export function buildRefCode(userId: number, salt?: string): string {
  const tail = (salt ?? Math.random().toString(36).slice(2)).replace(/[^a-z0-9]/gi, "").toLowerCase();
  return `${REF_CODE_PREFIX}${userId}${(tail || "x0a1").slice(0, 8).padEnd(4, "0")}`;
}

/** 从归因码反解推广人用户 id；格式非法或解析失败返回 null。 */
export function parseRefCode(ref: string | null | undefined): number | null {
  if (!ref) return null;
  const match = /^cp([0-9]+)[a-z0-9]{4,12}$/i.exec(ref.trim());
  if (!match) return null;
  const userId = Number(match[1]);
  return Number.isSafeInteger(userId) && userId > 0 ? userId : null;
}

export function calculateMultiPartySplit(
  amountCents: number,
  recipients: readonly SplitRecipientInput[],
): SplitPosting[] {
  if (!Number.isSafeInteger(amountCents) || amountCents < 0) {
    throw new Error("分账金额必须是非负安全整数（分）");
  }
  if (!recipients.length) {
    throw new Error("分账接收方不能为空");
  }

  let totalBps = 0;
  for (const recipient of recipients) {
    if (!Number.isSafeInteger(recipient.bps) || recipient.bps < 0 || recipient.bps > TOTAL_SPLIT_BPS) {
      throw new Error(`无效的分账基点：${recipient.bps}`);
    }
    totalBps += recipient.bps;
  }
  if (totalBps !== TOTAL_SPLIT_BPS) {
    throw new Error(`分账基点总和必须严格等于 ${TOTAL_SPLIT_BPS}，当前为 ${totalBps}`);
  }

  const amountBig = BigInt(amountCents);
  const denomBig = BigInt(TOTAL_SPLIT_BPS);

  const items = recipients.map((recipient, index) => {
    const exactNumerator = amountBig * BigInt(recipient.bps);
    const base = Number(exactNumerator / denomBig);
    const remainder = Number(exactNumerator % denomBig);
    return {
      index,
      recipient,
      base,
      remainder,
    };
  });

  const baseSum = items.reduce((sum, item) => sum + item.base, 0);
  const remainingCents = amountCents - baseSum;

  const ranked = [...items].sort((a, b) => {
    if (b.remainder !== a.remainder) return b.remainder - a.remainder;
    if (b.recipient.bps !== a.recipient.bps) return b.recipient.bps - a.recipient.bps;
    return a.index - b.index;
  });

  const allocations = new Map<number, number>();
  for (const item of items) {
    allocations.set(item.index, item.base);
  }
  for (let i = 0; i < remainingCents; i++) {
    const target = ranked[i];
    if (!target) break;
    allocations.set(target.index, (allocations.get(target.index) ?? 0) + 1);
  }

  return recipients.map((recipient, index) => ({
    recipientRole: recipient.recipientRole,
    recipientId: recipient.recipientId,
    recipientName: recipient.recipientName,
    bps: recipient.bps,
    amountCents: allocations.get(index) ?? 0,
  }));
}
