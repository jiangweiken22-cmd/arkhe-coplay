import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

/* ==========================================================================
   源创 · ArkheCoplay /api/coplay/* 冻结共享契约客户端（v2.0）
   所有字段与 phase1-3-shared-contract.md §2.1–§2.8 保持 100% 严格一致
   ========================================================================== */

export type UnlockReason =
  | "free"
  | "creator"
  | "partner"
  | "single_purchase"
  | "monthly_pass"
  | "crowdfund_backer"
  | "admin"
  | "trial_only";

export type CoplayProvider =
  | "mock_instant"
  | "wechat_split"
  | "alipay_royalty"
  | "stripe_connect";

export type SplitRecipientRole = "creator" | "partner" | "platform";

export interface SplitPreviewItem {
  role: SplitRecipientRole;
  userId: number | null;
  displayName: string;
  bps: number;
}

export interface CoplayAccessResponse {
  gameId: number;
  freeTrialSeconds: number;
  singleUnlockPriceCents: number;
  passMonthlyPriceCents: number;
  unlocked: boolean;
  unlockReason: UnlockReason;
  subscription: { planKey: string; expiresAt: number } | null;
  playtestedSeconds: number;
  playtesterEligible: boolean;
  splitPreview: SplitPreviewItem[];
}

export interface CoplayCheckoutRequest {
  mode: "single_game" | "monthly_pass";
  gameId?: number;
  provider: CoplayProvider;
  idempotencyKey?: string;
}

export interface CoplayCheckoutPosting {
  recipientRole: SplitRecipientRole;
  recipientId: number | null;
  recipientName: string;
  bps: number;
  amountCents: number;
}

export interface CoplayCheckoutResponse {
  ok: true;
  orderNo: string;
  mode: "single_game" | "monthly_pass";
  amountCents: number;
  provider: CoplayProvider;
  unlocked: boolean;
  expiresAt: number | null;
  postings: CoplayCheckoutPosting[];
}

export interface PlaytestAnnotation {
  x: number;
  y: number;
  w: number;
  h: number;
  label: string;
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
    status: "active" | "funded" | "completed";
    tiers: Array<{ key: string; title: string; amountCents: number; perk: string }>;
    milestones: Array<{
      id: number;
      campaignId: number;
      title: string;
      unlockPercent: number;
      status: "locked" | "unlocked" | "delivered";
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
    status: "open" | "contracted" | "closed";
    partnerUserId: number | null;
    partnerName: string | null;
    applications: Array<{
      id: number;
      roleId: number;
      applicantId: number;
      applicantName: string;
      pitch: string;
      portfolioUrl: string | null;
      status: "pending" | "accepted" | "rejected";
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
    status: "open" | "judging" | "settled";
  }>;
  ledgerEntries: Array<{
    id: number;
    orderNo: string;
    sourceType: "single_game" | "monthly_pass" | "crowdfund_pledge" | "contest_sponsor";
    gameId: number | null;
    gameTitle: string | null;
    recipientRole: SplitRecipientRole;
    recipientName: string;
    bps: number;
    amountCents: number;
    provider: string;
    createdAt: number;
  }>;
}

export interface PlaytestReportRequest {
  gameId: number;
  sessionId?: string;
  funScore: number;
  clarityScore: number;
  difficultyScore: number;
  stabilityScore: number;
  verdict: string;
  annotations: PlaytestAnnotation[];
  screenshotDataUrl: string | null;
}

export interface PlaytestReportResponse {
  ok: true;
  reportId: number;
  playedSeconds: number;
  rewardPoints: number;
}

export interface CampaignPledgeRequest {
  campaignId: number;
  tierKey: string;
  amountCents: number;
  note?: string;
  provider: CoplayProvider;
}

export interface CampaignPledgeResponse {
  ok: true;
  pledgeId: number;
  orderNo: string;
  raisedCents: number;
  goalCents: number;
  status: "active" | "funded" | "completed";
  unlockedMilestones: number;
  gameUnlocked: boolean;
}

export interface CreatePartnerRoleRequest {
  gameId: number;
  roleTitle: string;
  skills: string;
  shareBps: number;
  commitment: string;
}

export interface CreatePartnerRoleResponse {
  ok: true;
  roleId: number;
}

export interface ApplyPartnerRoleRequest {
  roleId: number;
  pitch: string;
  portfolioUrl?: string;
}

export interface ApplyPartnerRoleResponse {
  ok: true;
  applicationId: number;
}

export interface DecidePartnerApplicationRequest {
  applicationId: number;
  decision: "accepted" | "rejected";
}

export interface DecidePartnerApplicationResponse {
  ok: true;
  roleId: number;
  status: "open" | "contracted" | "closed";
  partnerUserId: number | null;
  shareBps: number;
}

export interface PromoClipRequest {
  gameId: number;
  channel: "douyin" | "xiaohongshu" | "bilibili";
  durationSeconds: number;
  captionText: string;
  assetKey?: string;
}

export interface PromoClipResponse {
  ok: true;
  contentItemId: number;
  shareUrl: string;
  hashtags: string[];
  coBrandBadge: string;
}

export interface ContestEntryRequest {
  contestId: number;
  gameId: number;
  pitch: string;
}

export interface ContestEntryResponse {
  ok: true;
  entryId: number;
  entryCount: number;
}

export class CoplayApiError extends Error {
  status: number;
  code?: string;
  details?: unknown;
  constructor(message: string, status: number, code?: string, details?: unknown) {
    super(message);
    this.name = "CoplayApiError";
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export const COPLAY_PROVIDER_OPTIONS: Array<{
  value: CoplayProvider;
  label: string;
  shortLabel: string;
  badge: string;
}> = [
  { value: "mock_instant", label: "本地模拟秒付 (Mock Instant)", shortLabel: "模拟秒付", badge: "LOCAL" },
  { value: "wechat_split", label: "微信服务商分账", shortLabel: "微信分账", badge: "WECHAT" },
  { value: "alipay_royalty", label: "支付宝直付通", shortLabel: "支付宝直付通", badge: "ALIPAY" },
  { value: "stripe_connect", label: "Stripe Connect", shortLabel: "Stripe", badge: "GLOBAL" },
];

export function formatCents(cents: number | null | undefined): string {
  const safe = Number.isFinite(Number(cents)) ? Math.round(Number(cents)) : 0;
  const sign = safe < 0 ? "-" : "";
  return `${sign}¥${(Math.abs(safe) / 100).toFixed(2)}`;
}

export function formatBps(bps: number): string {
  const safe = Number.isFinite(bps) ? Math.max(0, Math.round(bps)) : 0;
  const pct = safe / 100;
  return Number.isInteger(pct) ? `${pct}%` : `${pct.toFixed(2)}%`;
}

export function unlockReasonLabel(reason: UnlockReason): string {
  const map: Record<UnlockReason, string> = {
    free: "免费畅玩作品",
    creator: "创作者本人免墙",
    partner: "签约搭子免墙",
    single_purchase: "单作已购永久畅玩",
    monthly_pass: "Coplay Pass 会员畅玩",
    crowdfund_backer: "众筹支持者免墙",
    admin: "管理员免墙",
    trial_only: "30s 免费试玩",
  };
  return map[reason] ?? "30s 免费试玩";
}

export function roleLabel(role: SplitRecipientRole): string {
  if (role === "creator") return "主创";
  if (role === "partner") return "开发搭子";
  return "平台算力池";
}

export function sourceTypeLabel(
  sourceType: "single_game" | "monthly_pass" | "crowdfund_pledge" | "contest_sponsor",
): string {
  const map = {
    single_game: "单作微付费",
    monthly_pass: "Coplay Pass 月卡",
    crowdfund_pledge: "里程碑众筹",
    contest_sponsor: "联名赛事奖池",
  };
  return map[sourceType];
}

/**
 * 最大余数法（Largest Remainder Method）按 10000 基点拆分整数分，保证拆分总和严格等于 amountCents。
 */
export function computeSplitAmounts(
  amountCents: number,
  splitPreview: SplitPreviewItem[],
): Array<SplitPreviewItem & { amountCents: number }> {
  const totalCents = Math.max(0, Math.round(amountCents));
  if (!splitPreview.length || totalCents === 0) {
    return splitPreview.map((item) => ({ ...item, amountCents: 0 }));
  }
  const totalBps = splitPreview.reduce((sum, item) => sum + Math.max(0, item.bps), 0) || 10000;
  const exact = splitPreview.map((item, index) => {
    const raw = (totalCents * Math.max(0, item.bps)) / totalBps;
    const floored = Math.floor(raw);
    return { item, index, floored, remainder: raw - floored };
  });
  let remaining = totalCents - exact.reduce((sum, row) => sum + row.floored, 0);
  const byRemainder = [...exact].sort((a, b) => b.remainder - a.remainder || a.index - b.index);
  for (let i = 0; i < byRemainder.length && remaining > 0; i += 1) {
    byRemainder[i]!.floored += 1;
    remaining -= 1;
  }
  return exact
    .sort((a, b) => a.index - b.index)
    .map((row) => ({ ...row.item, amountCents: row.floored }));
}

export function buildFallbackAccess(gameId: number, creatorName = "作品主创"): CoplayAccessResponse {
  return {
    gameId,
    freeTrialSeconds: 30,
    singleUnlockPriceCents: 300,
    passMonthlyPriceCents: 2900,
    unlocked: false,
    unlockReason: "trial_only",
    subscription: null,
    playtestedSeconds: 0,
    playtesterEligible: false,
    splitPreview: [
      { role: "creator", userId: null, displayName: creatorName, bps: 8000 },
      { role: "platform", userId: null, displayName: "源创平台服务与算力池", bps: 2000 },
    ],
  };
}

export function buildFallbackHub(): CoplayHubResponse {
  return {
    brand: { zhName: "源创", enName: "ArkheCoplay", fullTitle: "源创 · ArkheCoplay" },
    mySummary: {
      authenticated: false,
      userId: null,
      activePass: null,
      unlockedGameIds: [],
      playtestReportCount: 0,
      backedTotalCents: 0,
      activePartnerCount: 0,
    },
    playtestBounties: [],
    recentPlaytestReports: [],
    campaigns: [],
    partnerRoles: [],
    ipLeaderboard: [],
    contests: [],
    ledgerEntries: [],
  };
}

async function coplayRequest<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(path, {
    credentials: "include",
    headers: {
      "Content-Type": "application/json",
      ...(init?.headers ?? {}),
    },
    ...init,
  });
  const text = await response.text();
  let parsed: unknown = null;
  if (text) {
    try {
      parsed = JSON.parse(text);
    } catch {
      parsed = null;
    }
  }
  if (!response.ok) {
    const errObj = (parsed && typeof parsed === "object" ? parsed : {}) as {
      error?: string;
      code?: string;
      details?: unknown;
    };
    throw new CoplayApiError(
      errObj.error || `请求失败（HTTP ${response.status}）`,
      response.status,
      errObj.code,
      errObj.details,
    );
  }
  return parsed as T;
}

export async function fetchCoplayAccess(
  gameId: number,
  sessionId?: string,
): Promise<CoplayAccessResponse> {
  const qs = sessionId ? `?sessionId=${encodeURIComponent(sessionId)}` : "";
  return coplayRequest<CoplayAccessResponse>(`/api/coplay/access/${gameId}${qs}`, {
    method: "GET",
  });
}

export async function fetchCoplayHub(gameId?: number): Promise<CoplayHubResponse> {
  const qs = typeof gameId === "number" ? `?gameId=${gameId}` : "";
  return coplayRequest<CoplayHubResponse>(`/api/coplay/hub${qs}`, { method: "GET" });
}

export async function postCoplayCheckout(payload: CoplayCheckoutRequest): Promise<CoplayCheckoutResponse> {
  return coplayRequest<CoplayCheckoutResponse>("/api/coplay/checkout", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export async function postPlaytestReport(payload: PlaytestReportRequest): Promise<PlaytestReportResponse> {
  return coplayRequest<PlaytestReportResponse>("/api/coplay/playtest-reports", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export async function postCampaignPledge(payload: CampaignPledgeRequest): Promise<CampaignPledgeResponse> {
  return coplayRequest<CampaignPledgeResponse>("/api/coplay/campaigns/pledge", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export async function postCreatePartnerRole(payload: CreatePartnerRoleRequest): Promise<CreatePartnerRoleResponse> {
  return coplayRequest<CreatePartnerRoleResponse>("/api/coplay/partners/roles", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export async function postApplyPartnerRole(payload: ApplyPartnerRoleRequest): Promise<ApplyPartnerRoleResponse> {
  return coplayRequest<ApplyPartnerRoleResponse>("/api/coplay/partners/apply", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export async function postDecidePartnerApplication(
  payload: DecidePartnerApplicationRequest,
): Promise<DecidePartnerApplicationResponse> {
  return coplayRequest<DecidePartnerApplicationResponse>("/api/coplay/partners/decide", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export async function postPromoClip(payload: PromoClipRequest): Promise<PromoClipResponse> {
  return coplayRequest<PromoClipResponse>("/api/coplay/promo-clips", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export async function postContestEntry(payload: ContestEntryRequest): Promise<ContestEntryResponse> {
  return coplayRequest<ContestEntryResponse>("/api/coplay/contests/enter", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

/* =========================== React Query Hooks =========================== */

export function useCoplayAccess(
  gameId: number | undefined,
  creatorName?: string,
  enabled = true,
  sessionId?: string,
) {
  const query = useQuery({
    queryKey: ["coplay", "access", gameId, sessionId ?? null],
    enabled: enabled && typeof gameId === "number" && gameId > 0,
    retry: false,
    staleTime: 15_000,
    queryFn: async () => {
      try {
        return await fetchCoplayAccess(gameId!, sessionId);
      } catch (error) {
        if (error instanceof CoplayApiError && (error.status === 404 || error.status >= 500)) {
          return buildFallbackAccess(gameId!, creatorName);
        }
        return buildFallbackAccess(gameId!, creatorName);
      }
    },
  });
  return {
    ...query,
    access: query.data ?? (gameId ? buildFallbackAccess(gameId, creatorName) : null),
  };
}

export function useCoplayHub(gameId?: number, enabled = true) {
  const query = useQuery({
    queryKey: ["coplay", "hub", gameId ?? "all"],
    enabled,
    retry: false,
    staleTime: 15_000,
    queryFn: async () => {
      try {
        return await fetchCoplayHub(gameId);
      } catch {
        return buildFallbackHub();
      }
    },
  });
  return {
    ...query,
    hub: query.data ?? buildFallbackHub(),
  };
}

export function useCoplayCheckout() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: postCoplayCheckout,
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["coplay"] });
    },
  });
}

export function useSubmitPlaytestReport() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: postPlaytestReport,
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["coplay"] });
    },
  });
}

export function useCampaignPledge() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: postCampaignPledge,
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["coplay"] });
    },
  });
}

export function useCreatePartnerRole() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: postCreatePartnerRole,
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["coplay"] });
    },
  });
}

export function useApplyPartnerRole() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: postApplyPartnerRole,
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["coplay"] });
    },
  });
}

export function useDecidePartnerApplication() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: postDecidePartnerApplication,
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["coplay"] });
    },
  });
}

export function useRegisterPromoClip() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: postPromoClip,
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["coplay"] });
    },
  });
}

export function useEnterContest() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: postContestEntry,
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["coplay"] });
    },
  });
}
