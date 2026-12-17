import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  MIN_CREATOR_BPS,
  POINT_REWARDS,
  PROMOTER_SHARE_BPS,
  parseRefCode,
  type CoplayAccessResponse as ContractAccessResponse,
  type CoplayCheckoutResponse as ContractCheckoutResponse,
  type CoplayHubResponse as ContractHubResponse,
  type CreateCampaignInput,
  type CreateContestInput,
  type DeliverMilestoneInput,
  type ForkGameInput,
  type PaymentProvider,
  type PlaytestAnnotation as ContractPlaytestAnnotation,
  type RecipientRole,
  type RedeemPointsInput,
  type ReportToTicketInput,
  type ResolveTicketInput,
  type SettlementStatus,
  type SplitPosting,
  type SplitPreviewItem as ContractSplitPreviewItem,
  type SponsorContestInput,
  type UnlockReason as ContractUnlockReason,
} from "@contracts/coplay";

/* ==========================================================================
   源创 · ArkheCoplay /api/coplay/* 冻结共享契约客户端（Wave 3 完整闭环）
   所有请求/响应类型严格对齐 contracts/coplay.ts
   ========================================================================== */

export type UnlockReason = ContractUnlockReason;
export type CoplayProvider = PaymentProvider;
export type SplitRecipientRole = RecipientRole;
export type SplitPreviewItem = ContractSplitPreviewItem;
export type CoplayAccessResponse = ContractAccessResponse;
export type CoplayCheckoutPosting = SplitPosting;
export type CoplayCheckoutResponse = ContractCheckoutResponse;
export type PlaytestAnnotation = ContractPlaytestAnnotation;
export type CoplayHubResponse = ContractHubResponse;
export type {
  CreateCampaignInput,
  CreateContestInput,
  DeliverMilestoneInput,
  ForkGameInput,
  RedeemPointsInput,
  ReportToTicketInput,
  ResolveTicketInput,
  SettlementStatus,
  SponsorContestInput,
};

export interface CoplayCheckoutRequest {
  mode: "single_game" | "monthly_pass";
  gameId?: number;
  provider: CoplayProvider;
  idempotencyKey?: string;
  ref?: string | null;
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
  ref?: string | null;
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

export interface CreateCampaignResponse {
  ok: true;
  campaignId: number;
}

export interface DeliverMilestoneResponse {
  ok: true;
  milestoneId: number;
  status: "delivered";
  deliveryNote?: string;
  deliveredAt?: number;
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

export interface CreateContestResponse {
  ok: true;
  contestId: number;
  slug?: string;
}

export interface SponsorContestResponse {
  ok: true;
  contestId: number;
  orderNo?: string;
  prizePoolCents?: number;
  postings?: SplitPosting[];
}

export interface CoplayAttributionRequest {
  ref: string;
  gameId?: number;
  source?: string;
}

export interface CoplayAttributionResponse {
  ok: true;
  ref?: string;
  promoterId?: number;
  recorded?: boolean;
}

export interface SettleLedgerRequest {
  entryId?: number;
  entryIds?: number[];
  status: "reconciled" | "paid";
}

export interface SettleLedgerResponse {
  ok: true;
  updatedCount?: number;
  status: "reconciled" | "paid";
}

export interface RedeemPointsResponse {
  ok: true;
  rewardKey: string;
  costPoints?: number;
  remainingPoints?: number;
  pointBalance?: number;
  message?: string;
}

export interface ForkGameResponse {
  ok: true;
  gameId: number;
  slug: string;
  title?: string;
  parentGameId?: number;
}

export interface ReportToTicketResponse {
  ok: true;
  ticketId: number;
}

export interface ResolveTicketResponse {
  ok: true;
  ticketId: number;
  status: "resolved";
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
  if (role === "promoter") return "推广人流量红利";
  return "平台算力池";
}

export function settlementStatusLabel(status: SettlementStatus | string | undefined): string {
  if (status === "paid") return "已打款";
  if (status === "reconciled") return "已对账";
  return "待对账";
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
 * 结合当前生效的推广归因 ref，将 3 角色预览动态合成为严格 10000 bps 的 4 角色预览
 * （主创 / 开发搭子 / 推广人流量红利 / 平台 = 10000 bps），推广人红利从主创让渡且保证主创 >= MIN_CREATOR_BPS。
 */
export function applyPromoterToSplitPreview(
  baseSplit: SplitPreviewItem[],
  activeRef: string | null | undefined,
  currentUserId?: number | null,
): SplitPreviewItem[] {
  if (!activeRef) return baseSplit;
  const promoterUserId = parseRefCode(activeRef);
  if (!promoterUserId) return baseSplit;
  if (currentUserId && promoterUserId === currentUserId) return baseSplit;
  if (baseSplit.some((item) => item.role === "promoter")) return baseSplit;

  const creatorIdx = baseSplit.findIndex((item) => item.role === "creator");
  if (creatorIdx < 0) return baseSplit;
  const creator = baseSplit[creatorIdx]!;
  if (creator.userId && creator.userId === promoterUserId) return baseSplit;

  const headroom = Math.max(0, creator.bps - MIN_CREATOR_BPS);
  const promoterBps = Math.min(PROMOTER_SHARE_BPS, headroom);
  if (promoterBps <= 0) return baseSplit;

  const next: SplitPreviewItem[] = [];
  for (let i = 0; i < baseSplit.length; i += 1) {
    const item = baseSplit[i]!;
    if (i === creatorIdx) {
      next.push({ ...item, bps: item.bps - promoterBps });
    } else if (item.role === "platform") {
      next.push({
        role: "promoter",
        userId: promoterUserId,
        displayName: `推广归因 (${activeRef})`,
        bps: promoterBps,
      });
      next.push(item);
    } else {
      next.push(item);
    }
  }
  if (!next.some((item) => item.role === "promoter")) {
    next.push({
      role: "promoter",
      userId: promoterUserId,
      displayName: `推广归因 (${activeRef})`,
      bps: promoterBps,
    });
  }
  return next;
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
      refCode: null,
      promoterEarnedCents: 0,
      invitedPlayerCount: 0,
      pointBalance: 0,
    },
    playtestBounties: [],
    recentPlaytestReports: [],
    campaigns: [],
    partnerRoles: [],
    ipLeaderboard: [],
    contests: [],
    ledgerEntries: [],
    iterationTickets: [],
    trafficPool: [],
    pointRewards: POINT_REWARDS.map((item) => ({
      key: item.key,
      title: item.title,
      description: item.description,
      costPoints: item.costPoints,
      affordable: false,
    })),
  };
}

function normalizeHubResponse(raw: Partial<CoplayHubResponse> | null | undefined): CoplayHubResponse {
  const fallback = buildFallbackHub();
  if (!raw) return fallback;
  const pointBalance = raw.mySummary?.pointBalance ?? 0;
  return {
    brand: raw.brand ?? fallback.brand,
    mySummary: {
      ...fallback.mySummary,
      ...(raw.mySummary ?? {}),
      refCode: raw.mySummary?.refCode ?? null,
      promoterEarnedCents: raw.mySummary?.promoterEarnedCents ?? 0,
      invitedPlayerCount: raw.mySummary?.invitedPlayerCount ?? 0,
      pointBalance,
    },
    playtestBounties: raw.playtestBounties ?? [],
    recentPlaytestReports: raw.recentPlaytestReports ?? [],
    campaigns: (raw.campaigns ?? []).map((camp) => ({
      ...camp,
      milestones: (camp.milestones ?? []).map((ms) => ({
        ...ms,
        deliveryNote: ms.deliveryNote ?? null,
        deliveredAt: ms.deliveredAt ?? null,
      })),
    })),
    partnerRoles: raw.partnerRoles ?? [],
    ipLeaderboard: raw.ipLeaderboard ?? [],
    contests: raw.contests ?? [],
    ledgerEntries: (raw.ledgerEntries ?? []).map((entry) => ({
      ...entry,
      settlementStatus: entry.settlementStatus ?? "pending",
      settledAt: entry.settledAt ?? null,
    })),
    iterationTickets: raw.iterationTickets ?? [],
    trafficPool: raw.trafficPool ?? [],
    pointRewards:
      raw.pointRewards && raw.pointRewards.length > 0
        ? raw.pointRewards
        : POINT_REWARDS.map((item) => ({
            key: item.key,
            title: item.title,
            description: item.description,
            costPoints: item.costPoints,
            affordable: pointBalance >= item.costPoints,
          })),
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
  ref?: string | null,
): Promise<CoplayAccessResponse> {
  const search = new URLSearchParams();
  if (sessionId) search.set("sessionId", sessionId);
  if (ref) search.set("ref", ref);
  const qs = search.toString() ? `?${search.toString()}` : "";
  return coplayRequest<CoplayAccessResponse>(`/api/coplay/access/${gameId}${qs}`, {
    method: "GET",
  });
}

export async function fetchCoplayHub(gameId?: number): Promise<CoplayHubResponse> {
  const qs = typeof gameId === "number" ? `?gameId=${gameId}` : "";
  const raw = await coplayRequest<Partial<CoplayHubResponse>>(`/api/coplay/hub${qs}`, {
    method: "GET",
  });
  return normalizeHubResponse(raw);
}

export async function postCoplayAttribution(
  payload: CoplayAttributionRequest,
): Promise<CoplayAttributionResponse> {
  return coplayRequest<CoplayAttributionResponse>("/api/coplay/attributions", {
    method: "POST",
    body: JSON.stringify(payload),
  });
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

export async function postCreateCampaign(payload: CreateCampaignInput): Promise<CreateCampaignResponse> {
  return coplayRequest<CreateCampaignResponse>("/api/coplay/campaigns", {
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

export async function postDeliverMilestone(
  payload: DeliverMilestoneInput,
): Promise<DeliverMilestoneResponse> {
  return coplayRequest<DeliverMilestoneResponse>("/api/coplay/milestones/deliver", {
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

export async function postCreateContest(payload: CreateContestInput): Promise<CreateContestResponse> {
  return coplayRequest<CreateContestResponse>("/api/coplay/contests", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export async function postSponsorContest(payload: SponsorContestInput): Promise<SponsorContestResponse> {
  return coplayRequest<SponsorContestResponse>("/api/coplay/contests/sponsor", {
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

export async function postSettleLedger(payload: SettleLedgerRequest): Promise<SettleLedgerResponse> {
  return coplayRequest<SettleLedgerResponse>("/api/coplay/ledger/settle", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export async function postRedeemPoints(payload: RedeemPointsInput): Promise<RedeemPointsResponse> {
  return coplayRequest<RedeemPointsResponse>("/api/coplay/points/redeem", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export async function postForkGame(payload: ForkGameInput): Promise<ForkGameResponse> {
  return coplayRequest<ForkGameResponse>("/api/coplay/games/fork", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export async function postReportToTicket(payload: ReportToTicketInput): Promise<ReportToTicketResponse> {
  return coplayRequest<ReportToTicketResponse>("/api/coplay/tickets", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export async function postResolveTicket(payload: ResolveTicketInput): Promise<ResolveTicketResponse> {
  return coplayRequest<ResolveTicketResponse>("/api/coplay/tickets/resolve", {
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
  ref?: string | null,
) {
  const query = useQuery({
    queryKey: ["coplay", "access", gameId, sessionId ?? null, ref ?? null],
    enabled: enabled && typeof gameId === "number" && gameId > 0,
    retry: false,
    staleTime: 15_000,
    queryFn: async () => {
      try {
        return await fetchCoplayAccess(gameId!, sessionId, ref);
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

export function useCreateCampaign() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: postCreateCampaign,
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

export function useDeliverMilestone() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: postDeliverMilestone,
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

export function useCreateContest() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: postCreateContest,
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["coplay"] });
    },
  });
}

export function useSponsorContest() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: postSponsorContest,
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

export function useSettleLedger() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: postSettleLedger,
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["coplay"] });
    },
  });
}

export function useRedeemPoints() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: postRedeemPoints,
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["coplay"] });
    },
  });
}

export function useForkGame() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: postForkGame,
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["coplay"] });
    },
  });
}

export function useReportToTicket() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: postReportToTicket,
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["coplay"] });
    },
  });
}

export function useResolveTicket() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: postResolveTicket,
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["coplay"] });
    },
  });
}
