import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router";
import {
  Award,
  Check,
  CheckCircle2,
  ClipboardCheck,
  Coins,
  Copy,
  Crown,
  Flame,
  Gift,
  Handshake,
  LoaderCircle,
  Lock,
  Play,
  Plus,
  ReceiptText,
  Share2,
  ShieldAlert,
  Sparkles,
  Trophy,
  Users,
} from "lucide-react";
import { toast } from "sonner";
import { buildRefCode } from "@contracts/coplay";
import { trpc } from "@/providers/trpc";
import { useAuth } from "@/hooks/useAuth";
import { LoginDialog } from "@/components/LoginDialog";
import { PageHeading, StatusBadge } from "@/components/PageStates";
import { PlaytestAnnotator } from "@/components/coplay/PlaytestAnnotator";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  COPLAY_PROVIDER_OPTIONS,
  formatBps,
  formatCents,
  roleLabel,
  settlementStatusLabel,
  sourceTypeLabel,
  useApplyPartnerRole,
  useCampaignPledge,
  useCoplayHub,
  useCreateCampaign,
  useCreatePartnerRole,
  useDecidePartnerApplication,
  useDeliverMilestone,
  useEnterContest,
  useRedeemPoints,
  useSettleLedger,
  useSubmitPlaytestReport,
  type CoplayProvider,
  type PlaytestAnnotation,
} from "@/lib/coplay-client";
import { buildPromoShareUrl } from "@/lib/promo-recorder";
import { compactNumber, copyText, formatDate } from "@/lib/format";
import { getActiveRefCode } from "@/lib/session";
import { cn } from "@/lib/utils";

type HubTab = "playtester" | "backer" | "partner" | "ip" | "traffic";

export default function CoplayHub() {
  const { user } = useAuth();
  const [loginOpen, setLoginOpen] = useState(false);
  const [tab, setTab] = useState<HubTab>("playtester");

  const hubQuery = useCoplayHub();
  const catalogQuery = trpc.catalog.list.useQuery({ sort: "hot" });
  const hub = hubQuery.hub;
  const games = useMemo(() => catalogQuery.data ?? [], [catalogQuery.data]);

  // Playtester state
  const [selectedBountyGameId, setSelectedBountyGameId] = useState<number | null>(null);
  const [funScore, setFunScore] = useState(5);
  const [clarityScore, setClarityScore] = useState(4);
  const [difficultyScore, setDifficultyScore] = useState(4);
  const [stabilityScore, setStabilityScore] = useState(5);
  const [verdict, setVerdict] = useState("");
  const [annotations, setAnnotations] = useState<PlaytestAnnotation[]>([]);
  const [screenshotDataUrl, setScreenshotDataUrl] = useState<string | null>(null);
  const submitReport = useSubmitPlaytestReport();

  // Backer state
  const [provider, setProvider] = useState<CoplayProvider>("mock_instant");
  const [pledgeNotes, setPledgeNotes] = useState<Record<number, string>>({});
  const [showCreateCampaign, setShowCreateCampaign] = useState(false);
  const [campGameId, setCampGameId] = useState("");
  const [campTitle, setCampTitle] = useState("");
  const [campSummary, setCampSummary] = useState("");
  const [campGoalYuan, setCampGoalYuan] = useState("2000");
  const [campMs1, setCampMs1] = useState("核心关卡与手感打磨版");
  const [campMs2, setCampMs2] = useState("新增 Boss 战与排行榜");
  const [campMs3, setCampMs3] = useState("完整版上线与联名皮肤包");
  const [deliveringMilestoneId, setDeliveringMilestoneId] = useState<number | null>(null);
  const [deliveryNoteInput, setDeliveryNoteInput] = useState("");
  const pledgeMutation = useCampaignPledge();
  const createCampaign = useCreateCampaign();
  const deliverMilestone = useDeliverMilestone();

  // Traffic pool & point redemption & ledger settlement state
  const [copiedRef, setCopiedRef] = useState(false);
  const [copiedPoolSlug, setCopiedPoolSlug] = useState<string | null>(null);
  const [redeemGameId, setRedeemGameId] = useState<string>("");
  const redeemPoints = useRedeemPoints();
  const settleLedger = useSettleLedger();

  // Partner state
  const [newRoleGameId, setNewRoleGameId] = useState<string>("");
  const [newRoleTitle, setNewRoleTitle] = useState("");
  const [newRoleSkills, setNewRoleSkills] = useState("");
  const [newRoleBps, setNewRoleBps] = useState("1500");
  const [newRoleCommit, setNewRoleCommit] = useState("每周 6 小时共创迭代");
  const [applyRoleId, setApplyRoleId] = useState<number | null>(null);
  const [applyPitch, setApplyPitch] = useState("");
  const [applyPortfolio, setApplyPortfolio] = useState("");
  const createRole = useCreatePartnerRole();
  const applyRole = useApplyPartnerRole();
  const decideApp = useDecidePartnerApplication();

  // Contest entry state
  const [contestGameId, setContestGameId] = useState<Record<number, string>>({});
  const [contestPitch, setContestPitch] = useState<Record<number, string>>({});
  const enterContest = useEnterContest();

  useEffect(() => {
    document.title = "共创飞轮（三角色）与 IP 赛事中心｜源创 · ArkheCoplay";
  }, []);

  const activeBounty = useMemo(() => {
    if (!hub.playtestBounties.length) return null;
    return (
      hub.playtestBounties.find((b) => b.gameId === selectedBountyGameId) ??
      hub.playtestBounties[0]!
    );
  }, [hub.playtestBounties, selectedBountyGameId]);

  const activeBountyGame = useMemo(
    () => games.find((g) => g.id === activeBounty?.gameId),
    [games, activeBounty?.gameId],
  );

  const myGames = useMemo(
    () => (user ? games.filter((g) => g.creatorId === user.id || user.role === "admin") : []),
    [games, user],
  );

  const requireAuth = () => {
    if (!user) {
      setLoginOpen(true);
      return false;
    }
    return true;
  };

  const handleSubmitPlaytest = async () => {
    if (!requireAuth() || !activeBounty) return;
    if (verdict.trim().length < 6) {
      toast.error("请填写至少 6 个字的深度试玩评语");
      return;
    }
    try {
      const res = await submitReport.mutateAsync({
        gameId: activeBounty.gameId,
        funScore,
        clarityScore,
        difficultyScore,
        stabilityScore,
        verdict: verdict.trim(),
        annotations,
        screenshotDataUrl,
      });
      toast.success(`认证试玩官评单已提交！悬赏积分 +${res.rewardPoints}`);
      setVerdict("");
      setAnnotations([]);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "提交认证评单失败");
    }
  };

  const userId = user?.id;
  const summaryRefCode = hub.mySummary.refCode;
  const myRefCode = useMemo(
    () => summaryRefCode ?? (userId ? buildRefCode(userId, "hub") : null),
    [summaryRefCode, userId],
  );
  const activeInboundRef = getActiveRefCode();

  const handleCopyMyRefLink = async () => {
    if (!requireAuth() || !myRefCode) return;
    const url = `${window.location.origin}/?from=share&ref=${encodeURIComponent(myRefCode)}`;
    await copyText(url);
    setCopiedRef(true);
    toast.success(`我的带量归因链接已复制（${myRefCode} · 实时享 5% 流量红利）`);
    window.setTimeout(() => setCopiedRef(false), 1800);
  };

  const handleCopyTrafficLink = async (slug: string, title: string) => {
    const url = buildPromoShareUrl({
      slug,
      from: "coplay_clip",
      refCode: myRefCode,
    });
    await copyText(url);
    setCopiedPoolSlug(slug);
    toast.success(
      myRefCode
        ? `《${title}》带量互推链已复制（已绑定 ${myRefCode} · 5% 分红）`
        : `《${title}》试玩链已复制（登录后自动绑定 5% 带量归因码）`,
    );
    window.setTimeout(() => setCopiedPoolSlug(null), 1800);
  };

  const handleCreateCampaign = async () => {
    if (!requireAuth()) return;
    const gameId = Number(campGameId || myGames[0]?.id || 0);
    const goalYuan = Number(campGoalYuan);
    if (!gameId) {
      toast.error("请先选择名下作品");
      return;
    }
    if (campTitle.trim().length < 2 || campSummary.trim().length < 4 || !Number.isFinite(goalYuan) || goalYuan < 1) {
      toast.error("请完整填写众筹标题、说明与有效目标金额");
      return;
    }
    try {
      await createCampaign.mutateAsync({
        gameId,
        title: campTitle.trim(),
        summary: campSummary.trim(),
        goalCents: Math.round(goalYuan * 100),
        tiers: [
          { key: "supporter", title: "早鸟共创者", amountCents: 1800, perk: "免试玩墙永久畅玩 + 鸣谢名单" },
          { key: "guild", title: "进阶赞助人", amountCents: 6800, perk: "免试玩墙 + 专属联名徽章 + 内测分支" },
          { key: "patron", title: "联合出品席位", amountCents: 18800, perk: "全套权益 + 参与下版关卡共创投票" },
        ],
        milestones: [
          { title: campMs1.trim() || "阶段一：核心玩法优化", unlockPercent: 30 },
          { title: campMs2.trim() || "阶段二：内容扩充版本", unlockPercent: 60 },
          { title: campMs3.trim() || "阶段三：正式完整版交付", unlockPercent: 100 },
        ],
      });
      toast.success("新里程碑众筹计划已发布！");
      setCampTitle("");
      setCampSummary("");
      setShowCreateCampaign(false);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "发起众筹失败");
    }
  };

  const handleDeliverMilestone = async (milestoneId: number) => {
    if (!requireAuth()) return;
    if (deliveryNoteInput.trim().length < 4) {
      toast.error("请填写至少 4 个字的里程碑交付说明");
      return;
    }
    try {
      await deliverMilestone.mutateAsync({
        milestoneId,
        deliveryNote: deliveryNoteInput.trim(),
      });
      toast.success("里程碑已标记为已交付，交付说明已公开透明展示！");
      setDeliveringMilestoneId(null);
      setDeliveryNoteInput("");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "标记交付失败");
    }
  };

  const handleRedeemPoints = async (rewardKey: string, rewardTitle: string) => {
    if (!requireAuth()) return;
    const needsGame = rewardKey === "trial_extend_10m" || rewardKey === "single_unlock_voucher";
    const selectedGameId = Number(redeemGameId || games[0]?.id || 0);
    try {
      const res = await redeemPoints.mutateAsync({
        rewardKey,
        gameId: needsGame && selectedGameId > 0 ? selectedGameId : undefined,
      });
      toast.success(res.message || `已成功兑换「${rewardTitle}」！`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "积分兑换失败");
    }
  };

  const handleSettleLedger = async (entryId: number, status: "reconciled" | "paid") => {
    if (!requireAuth()) return;
    try {
      await settleLedger.mutateAsync({ entryId, status });
      toast.success(status === "paid" ? "已标记为已打款" : "已标记为已对账");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "更新结算状态失败");
    }
  };

  const handlePledge = async (campaignId: number, tierKey: string, amountCents: number) => {
    if (!requireAuth()) return;
    try {
      const res = await pledgeMutation.mutateAsync({
        campaignId,
        tierKey,
        amountCents,
        note: pledgeNotes[campaignId]?.trim() || undefined,
        provider,
        ref: activeInboundRef ?? undefined,
      });
      toast.success(
        `众筹支持成功（单号 ${res.orderNo}）！${res.gameUnlocked ? "该作品已为你自动解锁免试玩墙！" : ""}`,
      );
      setPledgeNotes((prev) => ({ ...prev, [campaignId]: "" }));
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "众筹支持失败");
    }
  };

  const handleCreatePartnerRole = async () => {
    if (!requireAuth()) return;
    const gameId = Number(newRoleGameId || myGames[0]?.id || 0);
    if (!gameId) {
      toast.error("请选择你要招募搭子的作品");
      return;
    }
    try {
      await createRole.mutateAsync({
        gameId,
        roleTitle: newRoleTitle.trim(),
        skills: newRoleSkills.trim(),
        shareBps: Number(newRoleBps),
        commitment: newRoleCommit.trim(),
      });
      toast.success("开发搭子岗位已发布，基点契约配额已锁定");
      setNewRoleTitle("");
      setNewRoleSkills("");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "发布岗位失败");
    }
  };

  const handleApplyPartner = async (roleId: number) => {
    if (!requireAuth()) return;
    if (applyPitch.trim().length < 6) {
      toast.error("请填写至少 6 个字的入伙申请说明");
      return;
    }
    try {
      await applyRole.mutateAsync({
        roleId,
        pitch: applyPitch.trim(),
        portfolioUrl: applyPortfolio.trim() || undefined,
      });
      toast.success("入伙申请已提交，等待作品主创审批");
      setApplyRoleId(null);
      setApplyPitch("");
      setApplyPortfolio("");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "申请入伙失败");
    }
  };

  const handleDecidePartner = async (applicationId: number, decision: "accepted" | "rejected") => {
    if (!requireAuth()) return;
    try {
      const res = await decideApp.mutateAsync({ applicationId, decision });
      toast.success(
        decision === "accepted"
          ? `签约生效！${formatBps(res.shareBps)} 基点契约已自动挂载至分账引擎`
          : "已婉拒该入伙申请",
      );
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "审批失败");
    }
  };

  const handleEnterContest = async (contestId: number) => {
    if (!requireAuth()) return;
    const gameId = Number(contestGameId[contestId] || myGames[0]?.id || games[0]?.id || 0);
    const pitch = (contestPitch[contestId] ?? "").trim();
    if (!gameId || pitch.length < 6) {
      toast.error("请选择参赛作品并填写至少 6 个字的联名参赛方案");
      return;
    }
    try {
      const res = await enterContest.mutateAsync({ contestId, gameId, pitch });
      toast.success(`报名成功！当前赛事已有 ${res.entryCount} 款作品角逐奖池`);
      setContestPitch((prev) => ({ ...prev, [contestId]: "" }));
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "报名赛事失败");
    }
  };

  return (
    <div className="page-wrap space-y-8">
      <PageHeading
        eyebrow="COPLAY FLYWHEEL / 源创三角色众创大厅"
        title="试玩官、众筹者与开发搭子，把好点子推成大 IP。"
        description="60 秒真实游玩遥测防刷评、里程碑阶梯众筹自动免试玩墙、10000 基点（bps）开发搭子透明契约分账，以及实时 IP 赛马榜与跨界联名赛事。"
        action={
          <Button asChild className="rounded-[10px] bg-[#D96B27] text-white hover:bg-[#C25B1B]">
            <Link to="/">
              <Play className="size-4 fill-current" />
              去高光刷流试玩
            </Link>
          </Button>
        }
      />

      {/* Top My Summary Strip */}
      <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
        <div className="rounded-[12px] border border-[#E3DDD3] bg-[#FFFFFF] p-4">
          <p className="mono text-[10px] uppercase tracking-wider text-[#6E6F76]">COPLAY PASS 状态</p>
          <p className="mt-2 flex items-center gap-1.5 text-base font-bold text-[#16161A]">
            <Crown className={cn("size-4", hub.mySummary.activePass ? "text-[#D96B27]" : "text-[#6E6F76]")} />
            {hub.mySummary.activePass ? "会员畅玩中" : "按单作 / 试玩"}
          </p>
          <p className="mt-1 text-[11px] text-[#55565E]">
            {hub.mySummary.activePass
              ? `到期 ${formatDate(new Date(hub.mySummary.activePass.expiresAt))}`
              : `已解锁 ${hub.mySummary.unlockedGameIds.length} 款作品`}
          </p>
        </div>

        <div className="rounded-[12px] border border-[#E3DDD3] bg-[#FFFFFF] p-4">
          <p className="mono text-[10px] uppercase tracking-wider text-[#6E6F76]">认证试玩官评单</p>
          <p className="mono mt-2 text-2xl font-bold text-[#16161A]">
            {hub.mySummary.playtestReportCount}
          </p>
          <p className="mt-1 text-[11px] text-[#55565E]">满 60s 真机试玩可领 +25 积分</p>
        </div>

        <div className="rounded-[12px] border border-[#E3DDD3] bg-[#FFFFFF] p-4">
          <p className="mono text-[10px] uppercase tracking-wider text-[#6E6F76]">累计众筹支持</p>
          <p className="mono mt-2 text-2xl font-bold text-[#A84910]">
            {formatCents(hub.mySummary.backedTotalCents)}
          </p>
          <p className="mt-1 text-[11px] text-[#55565E]">支持任意档位自动免试玩墙</p>
        </div>

        <div className="rounded-[12px] border border-[#E3DDD3] bg-[#FFFFFF] p-4">
          <p className="mono text-[10px] uppercase tracking-wider text-[#6E6F76]">生效搭子契约</p>
          <p className="mono mt-2 text-2xl font-bold text-[#1F8A5B]">
            {hub.mySummary.activePartnerCount}
          </p>
          <p className="mt-1 text-[11px] text-[#55565E]">10000 基点实时入账分润</p>
        </div>

        <div className="rounded-[12px] border border-[#E3DDD3] bg-[#FFFFFF] p-4">
          <p className="mono text-[10px] uppercase tracking-wider text-[#6E6F76]">我的积分余额</p>
          <p className="mono mt-2 text-2xl font-bold text-[#D96B27]" data-testid="hub-point-balance">
            {hub.mySummary.pointBalance}
          </p>
          <button
            type="button"
            onClick={() => setTab("traffic")}
            className="mt-1 text-[11px] font-semibold text-[#A84910] hover:underline"
          >
            兑换解锁券 / 日卡 →
          </button>
        </div>
      </section>

      {/* Personal Promoter Attribution & Traffic Dividend Strip */}
      <section
        data-testid="hub-promoter-strip"
        className="grid gap-4 rounded-[14px] border border-[#E3DDD3] bg-[#FFFFFF] p-5 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,0.65fr)_minmax(0,0.65fr)]"
      >
        <div className="flex min-w-0 flex-col justify-between gap-3 sm:flex-row sm:items-center">
          <div className="min-w-0">
            <p className="mono flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-[#A84910]">
              <Share2 className="size-3.5" />
              我的推广归因码（带量实时分红 5% / 500 bps）
            </p>
            <p className="mono mt-1.5 truncate text-lg font-bold text-[#16161A]" data-testid="my-ref-code">
              {myRefCode ?? "登录后自动生成专属归因码"}
            </p>
            <p className="mt-1 text-xs text-[#55565E]">
              带量链接与 9:16 推广片二维码自动写入此归因码，30 天窗口内单作解锁/月卡/众筹实时分润。
            </p>
          </div>
          <Button
            type="button"
            variant="outline"
            data-testid="copy-my-ref-link"
            onClick={() => void handleCopyMyRefLink()}
            className="h-10 shrink-0 rounded-[10px] border-[#D96B27]/50 bg-[#FBE9DC]/50 text-xs font-semibold text-[#A84910] hover:bg-[#D96B27] hover:text-white"
          >
            {copiedRef ? <Check className="size-4" /> : <Copy className="size-4" />}
            {copiedRef ? "已复制带量链" : "一键复制带量链接"}
          </Button>
        </div>

        <div className="rounded-[10px] border border-[#E3DDD3] bg-[#FAF7F2] px-4 py-3">
          <p className="mono text-[10px] uppercase tracking-wider text-[#6E6F76]">推广流量红利入账</p>
          <p className="mono mt-1.5 text-2xl font-bold text-[#1F8A5B]" data-testid="promoter-earned-cents">
            {formatCents(hub.mySummary.promoterEarnedCents)}
          </p>
          <p className="mt-0.5 text-[11px] text-[#55565E]">4 角色复式账本实时入账</p>
        </div>

        <div className="rounded-[10px] border border-[#E3DDD3] bg-[#FAF7F2] px-4 py-3">
          <p className="mono text-[10px] uppercase tracking-wider text-[#6E6F76]">邀请拉新人数</p>
          <p className="mono mt-1.5 flex items-baseline gap-1.5 text-2xl font-bold text-[#16161A]" data-testid="invited-player-count">
            {hub.mySummary.invitedPlayerCount}
            <span className="text-xs font-normal text-[#6E6F76]">位玩家</span>
          </p>
          <p className="mt-0.5 text-[11px] text-[#55565E]">有效带量体验玩家统计</p>
        </div>
      </section>

      {/* Main Navigation Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-[#E3DDD3] pb-4">
        {[
          { id: "playtester" as const, label: "① 认证试玩官（60s 遥测悬赏）", icon: ClipboardCheck },
          { id: "backer" as const, label: "② 里程碑众筹者", icon: Coins },
          { id: "partner" as const, label: "③ 开发搭子（10000 bps 分成契约）", icon: Handshake },
          { id: "ip" as const, label: "④ IP 赛马榜 · 联名赛事 · 分账账本", icon: Trophy },
          { id: "traffic" as const, label: "⑤ 共享流量互推池 & 积分兑换", icon: Gift },
        ].map((item) => (
          <button
            key={item.id}
            type="button"
            data-testid={`hub-tab-${item.id}`}
            onClick={() => setTab(item.id)}
            className={cn(
              "inline-flex items-center gap-2 rounded-[10px] border px-4 py-2.5 text-sm font-semibold transition-colors",
              tab === item.id
                ? "border-[#D96B27] bg-[#D96B27] text-white"
                : "border-[#E3DDD3] bg-[#FFFFFF] text-[#55565E] hover:border-[#C9C2B6] hover:text-[#16161A]",
            )}
          >
            <item.icon className="size-4" />
            {item.label}
          </button>
        ))}
      </div>

      {/* =================================================================
          TAB 1: PLAYTESTER
         ================================================================= */}
      {tab === "playtester" && (
        <div className="grid gap-6 lg:grid-cols-[0.95fr_1.05fr]">
          {/* Left: Playtest Bounties */}
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold text-[#16161A]">试玩官悬赏任务池</h2>
              <span className="mono text-xs text-[#6E6F76]">
                {hub.playtestBounties.length} 款在测作品
              </span>
            </div>

            {hub.playtestBounties.length === 0 ? (
              <div className="rounded-[12px] border border-dashed border-[#C9C2B6] bg-[#FFFFFF] p-8 text-center text-sm text-[#55565E]">
                正在同步试玩官悬赏数据，请确保后端服务已启动。
              </div>
            ) : (
              hub.playtestBounties.map((bounty) => {
                const selected = activeBounty?.gameId === bounty.gameId;
                const pct = Math.min(100, Math.round((bounty.myPlayedSeconds / bounty.requiredSeconds) * 100));
                return (
                  <div
                    key={bounty.gameId}
                    onClick={() => setSelectedBountyGameId(bounty.gameId)}
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") setSelectedBountyGameId(bounty.gameId);
                    }}
                    className={cn(
                      "cursor-pointer rounded-[12px] border p-4 transition-all",
                      selected
                        ? "border-[#D96B27] bg-[#FFFFFF] ring-2 ring-[#D96B27]/15"
                        : "border-[#E3DDD3] bg-[#FFFFFF] hover:border-[#C9C2B6]",
                    )}
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-2">
                          <h3 className="text-base font-bold text-[#16161A]">{bounty.gameTitle}</h3>
                          <StatusBadge tone={bounty.eligible ? "verified" : "warning"}>
                            {bounty.eligible ? "已满 60s 可评" : `已玩 ${bounty.myPlayedSeconds}s / 60s`}
                          </StatusBadge>
                        </div>
                        <p className="mt-1 text-xs text-[#55565E]">
                          主创 {bounty.creatorName} · 已有 {bounty.reportCount} 份认证评单 · 趣味均分{" "}
                          {bounty.avgFunScore.toFixed(1)}
                        </p>
                      </div>
                      <span className="mono rounded-[6px] bg-[#FBE9DC] px-2.5 py-1 text-xs font-bold text-[#A84910]">
                        +{bounty.rewardPoints} 积分
                      </span>
                    </div>

                    <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-[#E7E1D6]">
                      <div
                        className={cn("h-full", bounty.eligible ? "bg-[#1F8A5B]" : "bg-[#D96B27]")}
                        style={{ width: `${pct}%` }}
                      />
                    </div>

                    <div className="mt-3 flex items-center justify-between text-xs">
                      <span className="text-[#6E6F76]">
                        {bounty.eligible
                          ? "已通过 60 秒真实游玩遥测校验"
                          : `还差 ${Math.max(0, bounty.requiredSeconds - bounty.myPlayedSeconds)} 秒真实游玩即可提交`}
                      </span>
                      <Link
                        to={`/play/${bounty.gameSlug}`}
                        onClick={(e) => e.stopPropagation()}
                        className="font-semibold text-[#A84910] hover:underline"
                      >
                        去真机试玩 →
                      </Link>
                    </div>
                  </div>
                );
              })
            )}

            {/* Recent Playtest Reports */}
            {hub.recentPlaytestReports.length > 0 && (
              <div className="space-y-3 pt-4">
                <h3 className="text-base font-bold text-[#16161A]">全站最新认证试玩官评测流</h3>
                {hub.recentPlaytestReports.slice(0, 6).map((rep) => (
                  <article
                    key={rep.id}
                    className="rounded-[12px] border border-[#E3DDD3] bg-[#FFFFFF] p-4 text-xs"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-[#16161A]">{rep.testerName}</span>
                        <span className="text-[#6E6F76]">评测了</span>
                        <Link
                          to={`/game/${rep.gameSlug}`}
                          className="font-semibold text-[#A84910] hover:underline"
                        >
                          《{rep.gameTitle}》
                        </Link>
                      </div>
                      <span className="mono rounded bg-[#E4F2EA] px-2 py-0.5 text-[10px] font-semibold text-[#1F8A5B]">
                        真实试玩 {rep.playedSeconds}s · +{rep.rewardPoints} 分
                      </span>
                    </div>
                    <p className="mt-2.5 text-sm leading-6 text-[#16161A]">{rep.verdict}</p>
                    <div className="mono mt-2.5 flex flex-wrap gap-3 text-[10px] text-[#6E6F76]">
                      <span>趣味 {rep.funScore}/5</span>
                      <span>清晰 {rep.clarityScore}/5</span>
                      <span>难度 {rep.difficultyScore}/5</span>
                      <span>稳定 {rep.stabilityScore}/5</span>
                      {rep.annotations.length > 0 && (
                        <span className="text-[#A84910]">含 {rep.annotations.length} 处截图框选批注</span>
                      )}
                    </div>
                  </article>
                ))}
              </div>
            )}
          </div>

          {/* Right: Playtest Submission Desk with Native Canvas2D Annotator */}
          <div className="h-fit space-y-5 rounded-[14px] border border-[#E3DDD3] bg-[#FFFFFF] p-6">
            <div>
              <p className="eyebrow">PLAYTEST REPORT DESK</p>
              <h2 className="mt-2 text-xl font-bold text-[#16161A]">
                {activeBounty ? `提交《${activeBounty.gameTitle}》认证评单` : "请选择一款悬赏作品"}
              </h2>
              {activeBounty && (
                <div className="mt-2 flex flex-wrap items-center gap-2 text-xs">
                  {activeBounty.eligible ? (
                    <span className="inline-flex items-center gap-1 rounded-[6px] bg-[#E4F2EA] px-2.5 py-1 font-semibold text-[#1F8A5B]">
                      <CheckCircle2 className="size-3.5" />
                      已认证（真实试玩 {activeBounty.myPlayedSeconds}s / 60s）
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 rounded-[6px] bg-[#FBF3DF] px-2.5 py-1 font-semibold text-[#9A6008]">
                      <Lock className="size-3.5" />
                      未满 60 秒门禁（当前 {activeBounty.myPlayedSeconds}s）
                    </span>
                  )}
                </div>
              )}
            </div>

            {activeBounty && (
              <>
                <PlaytestAnnotator
                  coverUrl={activeBountyGame?.coverUrl}
                  gameTitle={activeBounty.gameTitle}
                  annotations={annotations}
                  onChange={setAnnotations}
                  onSnapshotChange={setScreenshotDataUrl}
                />

                <div className="grid gap-3.5 sm:grid-cols-2">
                  {[
                    { label: "趣味性 Fun", val: funScore, set: setFunScore },
                    { label: "引导清晰度 Clarity", val: clarityScore, set: setClarityScore },
                    { label: "难度节奏 Difficulty", val: difficultyScore, set: setDifficultyScore },
                    { label: "运行稳定性 Stability", val: stabilityScore, set: setStabilityScore },
                  ].map((dim) => (
                    <label key={dim.label} className="block space-y-1.5 text-xs">
                      <span className="flex justify-between font-medium text-[#16161A]">
                        <span>{dim.label}</span>
                        <span className="mono font-bold text-[#A84910]">{dim.val} / 5</span>
                      </span>
                      <input
                        type="range"
                        min={1}
                        max={5}
                        value={dim.val}
                        onChange={(e) => dim.set(Number(e.target.value))}
                        className="w-full accent-[#D96B27]"
                      />
                    </label>
                  ))}
                </div>

                <div>
                  <Label className="text-xs text-[#55565E]">深度试玩评测与调优建议</Label>
                  <Textarea
                    value={verdict}
                    onChange={(e) => setVerdict(e.target.value)}
                    placeholder="请写下真实体验亮点、卡点位置与具体改进建议（满 60 秒游玩即可提交领 +25 悬赏积分）…"
                    className="mt-2 min-h-28 rounded-[8px] border-[#C9C2B6] bg-[#FAF7F2]"
                  />
                </div>

                <Button
                  type="button"
                  size="lg"
                  disabled={submitReport.isPending || verdict.trim().length < 6}
                  onClick={() => void handleSubmitPlaytest()}
                  className="h-11 w-full rounded-[10px] bg-[#D96B27] font-semibold text-white hover:bg-[#C25B1B]"
                >
                  {submitReport.isPending ? (
                    <LoaderCircle className="size-4 animate-spin" />
                  ) : (
                    <Award className="size-4" />
                  )}
                  提交认证评单并领取 +{activeBounty.rewardPoints} 悬赏积分
                </Button>
              </>
            )}
          </div>
        </div>
      )}

      {/* =================================================================
          TAB 2: BACKER (MILESTONE CROWDFUNDING)
         ================================================================= */}
      {tab === "backer" && (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-[12px] border border-[#E3DDD3] bg-[#FFFFFF] p-4">
            <div>
              <p className="text-sm font-semibold text-[#16161A]">众筹支付与实时基点分账通道</p>
              <p className="text-xs text-[#55565E]">
                支持任意档位即可自动免除对应作品的 30 秒试玩墙，并解锁对应里程碑共创权益。
                {activeInboundRef && (
                  <span className="mono ml-2 rounded bg-[#FBF3DF] px-1.5 py-0.5 text-[10px] font-semibold text-[#9A6008]">
                    当前携带推广归因 {activeInboundRef}
                  </span>
                )}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {COPLAY_PROVIDER_OPTIONS.map((p) => (
                <button
                  key={p.value}
                  type="button"
                  onClick={() => setProvider(p.value)}
                  className={cn(
                    "rounded-[8px] border px-3 py-1.5 text-xs font-medium",
                    provider === p.value
                      ? "border-[#D96B27] bg-[#FBE9DC] font-semibold text-[#A84910]"
                      : "border-[#E3DDD3] bg-[#FAF7F2] text-[#55565E]",
                  )}
                >
                  {p.shortLabel}
                </button>
              ))}
              <Button
                type="button"
                size="sm"
                data-testid="toggle-create-campaign"
                onClick={() => {
                  if (!requireAuth()) return;
                  setShowCreateCampaign((v) => !v);
                }}
                className="rounded-[8px] bg-[#16161A] text-white hover:bg-[#2E2E34]"
              >
                <Plus className="size-3.5" />
                {showCreateCampaign ? "收起发起表单" : "创作者发起新众筹"}
              </Button>
            </div>
          </div>

          {showCreateCampaign && (
            <div
              data-testid="create-campaign-form"
              className="space-y-4 rounded-[14px] border border-[#D96B27]/40 bg-[#FFFFFF] p-6"
            >
              <div>
                <p className="eyebrow">LAUNCH MILESTONE CAMPAIGN</p>
                <h2 className="mt-1 text-xl font-bold text-[#16161A]">为名下作品发起新里程碑众筹</h2>
                <p className="mt-1 text-xs text-[#55565E]">
                  默认配置早鸟（¥18）、进阶（¥68）、联合出品（¥188）3 档阶梯回报，并绑定 30% / 60% / 100% 里程碑解锁节点。
                </p>
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <Label className="text-xs text-[#55565E]">关联作品</Label>
                  <select
                    value={campGameId || String(myGames[0]?.id ?? "")}
                    onChange={(e) => setCampGameId(e.target.value)}
                    className="mt-1.5 h-10 w-full rounded-[8px] border border-[#C9C2B6] bg-[#FAF7F2] px-3 text-sm text-[#16161A]"
                  >
                    {myGames.length === 0 ? (
                      <option value="">当前账号名下暂无作品</option>
                    ) : (
                      myGames.map((g) => (
                        <option key={g.id} value={g.id}>
                          {g.title}
                        </option>
                      ))
                    )}
                  </select>
                </div>
                <div>
                  <Label className="text-xs text-[#55565E]">众筹目标（元）</Label>
                  <Input
                    type="number"
                    min={10}
                    step={100}
                    value={campGoalYuan}
                    onChange={(e) => setCampGoalYuan(e.target.value)}
                    className="mt-1.5 h-10 rounded-[8px] border-[#C9C2B6] bg-[#FAF7F2]"
                  />
                </div>
                <div className="sm:col-span-2">
                  <Label className="text-xs text-[#55565E]">众筹主题标题</Label>
                  <Input
                    value={campTitle}
                    onChange={(e) => setCampTitle(e.target.value)}
                    placeholder="例如：第 2 章星际Boss战与双人联机模式共创计划"
                    className="mt-1.5 h-10 rounded-[8px] border-[#C9C2B6] bg-[#FAF7F2]"
                  />
                </div>
                <div className="sm:col-span-2">
                  <Label className="text-xs text-[#55565E]">众筹资金用途与迭代路线</Label>
                  <Textarea
                    value={campSummary}
                    onChange={(e) => setCampSummary(e.target.value)}
                    placeholder="清楚告知支持者资金将用于哪些美术、关卡、音效或服务器扩充…"
                    className="mt-1.5 min-h-24 rounded-[8px] border-[#C9C2B6] bg-[#FAF7F2]"
                  />
                </div>
              </div>
              <div className="grid gap-3 md:grid-cols-3">
                <div>
                  <Label className="text-xs text-[#55565E]">30% 里程碑交付目标</Label>
                  <Input
                    value={campMs1}
                    onChange={(e) => setCampMs1(e.target.value)}
                    className="mt-1.5 h-9 rounded-[8px] border-[#C9C2B6] bg-[#FAF7F2] text-xs"
                  />
                </div>
                <div>
                  <Label className="text-xs text-[#55565E]">60% 里程碑交付目标</Label>
                  <Input
                    value={campMs2}
                    onChange={(e) => setCampMs2(e.target.value)}
                    className="mt-1.5 h-9 rounded-[8px] border-[#C9C2B6] bg-[#FAF7F2] text-xs"
                  />
                </div>
                <div>
                  <Label className="text-xs text-[#55565E]">100% 里程碑交付目标</Label>
                  <Input
                    value={campMs3}
                    onChange={(e) => setCampMs3(e.target.value)}
                    className="mt-1.5 h-9 rounded-[8px] border-[#C9C2B6] bg-[#FAF7F2] text-xs"
                  />
                </div>
              </div>
              <div className="flex justify-end gap-2">
                <Button type="button" variant="outline" onClick={() => setShowCreateCampaign(false)}>
                  取消
                </Button>
                <Button
                  type="button"
                  disabled={createCampaign.isPending}
                  onClick={() => void handleCreateCampaign()}
                  className="rounded-[10px] bg-[#D96B27] font-semibold text-white hover:bg-[#C25B1B]"
                >
                  {createCampaign.isPending ? <LoaderCircle className="size-4 animate-spin" /> : <Plus className="size-4" />}
                  发布里程碑众筹
                </Button>
              </div>
            </div>
          )}

          <div className="grid gap-6">
            {hub.campaigns.map((camp) => {
              const pct = Math.min(100, Math.round((camp.raisedCents / Math.max(1, camp.goalCents)) * 100));
              return (
                <article
                  key={camp.id}
                  className="space-y-5 rounded-[14px] border border-[#E3DDD3] bg-[#FFFFFF] p-6"
                >
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <StatusBadge tone={camp.status === "funded" ? "verified" : "lime"}>
                          {camp.status === "funded" ? "已达标众筹" : "里程碑众筹中"}
                        </StatusBadge>
                        <Link
                          to={`/game/${camp.gameSlug}`}
                          className="text-xs font-semibold text-[#A84910] hover:underline"
                        >
                          关联作品：《{camp.gameTitle}》
                        </Link>
                        <span className="text-xs text-[#6E6F76]">主创 {camp.creatorName}</span>
                      </div>
                      <h2 className="mt-2 text-2xl font-bold text-[#16161A]">{camp.title}</h2>
                      <p className="mt-1.5 max-w-3xl text-sm leading-6 text-[#55565E]">{camp.summary}</p>
                    </div>
                    <div className="text-right">
                      <p className="mono text-3xl font-bold text-[#D96B27]">
                        {formatCents(camp.raisedCents)}
                      </p>
                      <p className="mono mt-1 text-xs text-[#6E6F76]">
                        目标 {formatCents(camp.goalCents)} · {pct}% · {camp.backerCount} 位支持者
                      </p>
                    </div>
                  </div>

                  <div className="h-3 w-full overflow-hidden rounded-full bg-[#E7E1D6]">
                    <div className="h-full bg-[#D96B27] transition-all" style={{ width: `${pct}%` }} />
                  </div>

                  {/* Milestones Stepper */}
                  <div className="grid gap-3 md:grid-cols-3">
                    {camp.milestones.map((ms) => {
                      const canDeliver =
                        ms.status === "unlocked" &&
                        Boolean(user && (user.id === camp.creatorId || user.role === "admin"));
                      return (
                        <div
                          key={ms.id}
                          className={cn(
                            "flex flex-col justify-between gap-2 rounded-[10px] border p-3.5",
                            ms.status === "delivered"
                              ? "border-[#B5DFC9] bg-[#E4F2EA]/75"
                              : ms.status === "unlocked"
                                ? "border-[#F1C5A6] bg-[#FBE9DC]/65"
                                : "border-[#E3DDD3] bg-[#FAF7F2]",
                          )}
                        >
                          <div>
                            <div className="flex items-center justify-between text-xs">
                              <span className="mono font-semibold text-[#55565E]">{ms.unlockPercent}% 里程碑</span>
                              <StatusBadge
                                tone={
                                  ms.status === "delivered"
                                    ? "verified"
                                    : ms.status === "unlocked"
                                      ? "lime"
                                      : "neutral"
                                }
                              >
                                {ms.status === "delivered"
                                  ? "已交付"
                                  : ms.status === "unlocked"
                                    ? "已解锁"
                                    : "锁定中"}
                              </StatusBadge>
                            </div>
                            <p className="mt-2 text-sm font-semibold text-[#16161A]">{ms.title}</p>
                            {ms.deliveryNote && (
                              <div className="mt-2 rounded-[6px] border border-[#B5DFC9] bg-[#FFFFFF]/80 px-2.5 py-1.5 text-[11px] leading-5 text-[#16161A]">
                                <span className="font-semibold text-[#1F8A5B]">交付说明：</span>
                                {ms.deliveryNote}
                                {ms.deliveredAt && (
                                  <span className="mono ml-1.5 text-[10px] text-[#6E6F76]">
                                    ({formatDate(new Date(ms.deliveredAt))})
                                  </span>
                                )}
                              </div>
                            )}
                          </div>

                          {canDeliver && (
                            <div className="pt-1">
                              {deliveringMilestoneId === ms.id ? (
                                <div className="space-y-2 rounded-[8px] border border-[#E3DDD3] bg-[#FFFFFF] p-2.5">
                                  <Input
                                    value={deliveryNoteInput}
                                    onChange={(e) => setDeliveryNoteInput(e.target.value)}
                                    placeholder="输入交付版本说明与验收要点…"
                                    className="h-8 rounded-[6px] bg-[#FAF7F2] text-xs"
                                  />
                                  <div className="flex gap-1.5">
                                    <Button
                                      type="button"
                                      size="sm"
                                      disabled={deliverMilestone.isPending}
                                      onClick={() => void handleDeliverMilestone(ms.id)}
                                      className="h-7 flex-1 rounded-[6px] bg-[#1F8A5B] text-[11px] text-white hover:bg-[#186E48]"
                                    >
                                      确认交付
                                    </Button>
                                    <Button
                                      type="button"
                                      size="sm"
                                      variant="outline"
                                      onClick={() => {
                                        setDeliveringMilestoneId(null);
                                        setDeliveryNoteInput("");
                                      }}
                                      className="h-7 rounded-[6px] px-2 text-[11px]"
                                    >
                                      取消
                                    </Button>
                                  </div>
                                </div>
                              ) : (
                                <Button
                                  type="button"
                                  size="sm"
                                  variant="outline"
                                  data-testid={`deliver-milestone-${ms.id}`}
                                  onClick={() => {
                                    setDeliveringMilestoneId(ms.id);
                                    setDeliveryNoteInput("");
                                  }}
                                  className="h-7 w-full rounded-[6px] border-[#1F8A5B]/50 bg-[#FFFFFF] text-[11px] font-semibold text-[#1F8A5B] hover:bg-[#E4F2EA]"
                                >
                                  <CheckCircle2 className="size-3" />
                                  标记已交付
                                </Button>
                              )}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>

                  {/* Pledge note + Tiers */}
                  <div className="space-y-3 border-t border-[#E3DDD3] pt-4">
                    <Input
                      value={pledgeNotes[camp.id] ?? ""}
                      onChange={(e) =>
                        setPledgeNotes((prev) => ({ ...prev, [camp.id]: e.target.value }))
                      }
                      placeholder="写一句给主创的里程碑加油留言（可选）…"
                      className="h-10 max-w-md rounded-[8px] border-[#C9C2B6] bg-[#FAF7F2] text-xs"
                    />
                    <div className="grid gap-4 md:grid-cols-3">
                      {camp.tiers.map((tier) => (
                        <div
                          key={tier.key}
                          className="flex flex-col justify-between rounded-[12px] border border-[#E3DDD3] bg-[#FAF7F2] p-4"
                        >
                          <div>
                            <p className="text-sm font-bold text-[#16161A]">{tier.title}</p>
                            <p className="mono mt-1 text-2xl font-bold text-[#A84910]">
                              {formatCents(tier.amountCents)}
                            </p>
                            <p className="mt-2 text-xs leading-6 text-[#55565E]">{tier.perk}</p>
                          </div>
                          <Button
                            type="button"
                            disabled={pledgeMutation.isPending}
                            onClick={() => void handlePledge(camp.id, tier.key, tier.amountCents)}
                            className="mt-4 w-full rounded-[10px] bg-[#D96B27] font-semibold text-white hover:bg-[#C25B1B]"
                          >
                            支持此档位 · 自动解锁本作
                          </Button>
                        </div>
                      ))}
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        </div>
      )}

      {/* =================================================================
          TAB 3: PARTNER (10000 BPS REVENUE SHARE CONTRACTS)
         ================================================================= */}
      {tab === "partner" && (
        <div className="grid gap-6 lg:grid-cols-[1.2fr_0.8fr]">
          {/* Left: Partner Role Cards */}
          <div className="space-y-4">
            <h2 className="text-lg font-bold text-[#16161A]">招募与签约中的开发搭子岗位</h2>
            {hub.partnerRoles.map((role) => {
              const platformBps = 2000;
              const creatorBps = Math.max(1000, 10000 - platformBps - role.shareBps);
              const canDecide = Boolean(user && (user.id === role.creatorId || user.role === "admin"));

              return (
                <article
                  key={role.id}
                  className="space-y-4 rounded-[14px] border border-[#E3DDD3] bg-[#FFFFFF] p-5"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <StatusBadge tone={role.status === "contracted" ? "verified" : "lime"}>
                          {role.status === "contracted" ? `已签约：${role.partnerName}` : "招募中"}
                        </StatusBadge>
                        <Link
                          to={`/game/${role.gameSlug}`}
                          className="text-xs font-semibold text-[#A84910] hover:underline"
                        >
                          《{role.gameTitle}》
                        </Link>
                        <span className="text-xs text-[#6E6F76]">主创 {role.creatorName}</span>
                      </div>
                      <h3 className="mt-2 text-lg font-bold text-[#16161A]">{role.roleTitle}</h3>
                      <p className="mt-1 text-xs text-[#55565E]">
                        所需技能：{role.skills} · 协作约定：{role.commitment}
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="mono text-xl font-bold text-[#1F8A5B]">{formatBps(role.shareBps)}</p>
                      <p className="mono text-[10px] text-[#6E6F76]">{role.shareBps} bps 实时分润</p>
                    </div>
                  </div>

                  {/* 10000 bps Split Bar */}
                  <div>
                    <div className="flex h-2.5 w-full overflow-hidden rounded-full bg-[#E7E1D6]">
                      <div className="bg-[#D96B27]" style={{ width: `${creatorBps / 100}%` }} />
                      <div className="bg-[#1F8A5B]" style={{ width: `${role.shareBps / 100}%` }} />
                      <div className="bg-[#6E6F76]" style={{ width: `${platformBps / 100}%` }} />
                    </div>
                    <div className="mono mt-2 flex flex-wrap gap-4 text-[10px] text-[#55565E]">
                      <span>主创 {formatBps(creatorBps)}</span>
                      <span className="font-semibold text-[#1F8A5B]">
                        本搭子岗 {formatBps(role.shareBps)}
                      </span>
                      <span>平台算力池 {formatBps(platformBps)}</span>
                    </div>
                  </div>

                  {/* Apply action */}
                  {role.status === "open" && user?.id !== role.creatorId && (
                    <div className="pt-1">
                      <Button
                        type="button"
                        size="sm"
                        onClick={() => setApplyRoleId(applyRoleId === role.id ? null : role.id)}
                        className="rounded-[8px] bg-[#D96B27] text-white hover:bg-[#C25B1B]"
                      >
                        <Sparkles className="size-3.5" />
                        {applyRoleId === role.id ? "收起申请表单" : "申请成为开发搭子"}
                      </Button>

                      {applyRoleId === role.id && (
                        <div className="mt-3 space-y-2.5 rounded-[10px] border border-[#E3DDD3] bg-[#FAF7F2] p-3.5">
                          <Textarea
                            value={applyPitch}
                            onChange={(e) => setApplyPitch(e.target.value)}
                            placeholder="说明你能负责的具体模块、过往作品与每周投入时间…"
                            className="min-h-20 rounded-[8px] bg-[#FFFFFF] text-xs"
                          />
                          <Input
                            value={applyPortfolio}
                            onChange={(e) => setApplyPortfolio(e.target.value)}
                            placeholder="作品集 / GitHub / Demo 链接（可选）"
                            className="h-9 rounded-[8px] bg-[#FFFFFF] text-xs"
                          />
                          <Button
                            type="button"
                            size="sm"
                            disabled={applyRole.isPending}
                            onClick={() => void handleApplyPartner(role.id)}
                            className="rounded-[8px] bg-[#16161A] text-white"
                          >
                            提交入伙申请
                          </Button>
                        </div>
                      )}
                    </div>
                  )}

                  {/* Creator Approval Queue */}
                  {role.applications.length > 0 && (
                    <div className="space-y-2 border-t border-[#E3DDD3] pt-3">
                      <p className="mono text-[10px] font-semibold uppercase text-[#6E6F76]">
                        申请记录 ({role.applications.length})
                      </p>
                      {role.applications.map((app) => (
                        <div
                          key={app.id}
                          className="flex flex-wrap items-center justify-between gap-2 rounded-[8px] border border-[#E3DDD3] bg-[#FAF7F2] p-3 text-xs"
                        >
                          <div className="min-w-0 flex-1">
                            <p className="font-semibold text-[#16161A]">
                              {app.applicantName}{" "}
                              {app.portfolioUrl && (
                                <a
                                  href={app.portfolioUrl}
                                  target="_blank"
                                  rel="noreferrer noopener"
                                  className="ml-2 font-normal text-[#A84910] underline"
                                >
                                  作品集
                                </a>
                              )}
                            </p>
                            <p className="mt-1 text-[#55565E]">{app.pitch}</p>
                          </div>
                          {canDecide && app.status === "pending" && role.status === "open" ? (
                            <div className="flex gap-1.5">
                              <Button
                                type="button"
                                size="sm"
                                disabled={decideApp.isPending}
                                onClick={() => void handleDecidePartner(app.id, "accepted")}
                                className="h-8 rounded-[6px] bg-[#1F8A5B] px-3 text-xs text-white hover:bg-[#186E48]"
                              >
                                在线审批签约
                              </Button>
                              <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                disabled={decideApp.isPending}
                                onClick={() => void handleDecidePartner(app.id, "rejected")}
                                className="h-8 rounded-[6px] px-3 text-xs"
                              >
                                婉拒
                              </Button>
                            </div>
                          ) : (
                            <StatusBadge
                              tone={
                                app.status === "accepted"
                                  ? "verified"
                                  : app.status === "rejected"
                                    ? "danger"
                                    : "warning"
                              }
                            >
                              {app.status === "accepted"
                                ? "已签约"
                                : app.status === "rejected"
                                  ? "已婉拒"
                                  : "待主创审批"}
                            </StatusBadge>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </article>
              );
            })}
          </div>

          {/* Right: Publish New Partner Role Form */}
          <div className="h-fit space-y-4 rounded-[14px] border border-[#E3DDD3] bg-[#FFFFFF] p-6">
            <div>
              <p className="eyebrow">PUBLISH PARTNER ROLE</p>
              <h2 className="mt-2 text-xl font-bold text-[#16161A]">发布新的开发搭子岗位</h2>
              <p className="mt-1.5 text-xs leading-6 text-[#55565E]">
                创作者可为名下作品划拨最高 7000 基点（70%）作为开发搭子分润池，签约后每笔单作购买、月卡与众筹均自动按基点实时分账。
              </p>
            </div>

            <div className="space-y-3.5">
              <div>
                <Label className="text-xs text-[#55565E]">选择你的作品</Label>
                <select
                  value={newRoleGameId || String(myGames[0]?.id ?? "")}
                  onChange={(e) => setNewRoleGameId(e.target.value)}
                  className="mt-1.5 h-10 w-full rounded-[8px] border border-[#C9C2B6] bg-[#FAF7F2] px-3 text-sm text-[#16161A]"
                >
                  {myGames.length === 0 ? (
                    <option value="">请先切换为独立创作者或管理员账号</option>
                  ) : (
                    myGames.map((g) => (
                      <option key={g.id} value={g.id}>
                        {g.title}
                      </option>
                    ))
                  )}
                </select>
              </div>

              <div>
                <Label className="text-xs text-[#55565E]">岗位名称</Label>
                <Input
                  value={newRoleTitle}
                  onChange={(e) => setNewRoleTitle(e.target.value)}
                  placeholder="例如：像素美术与动效搭子 / WebAudio 音效搭子"
                  className="mt-1.5 h-10 rounded-[8px] border-[#C9C2B6] bg-[#FAF7F2]"
                />
              </div>

              <div>
                <Label className="text-xs text-[#55565E]">技能需求</Label>
                <Input
                  value={newRoleSkills}
                  onChange={(e) => setNewRoleSkills(e.target.value)}
                  placeholder="例如：Aseprite / Canvas2D 粒子 / 关卡设计"
                  className="mt-1.5 h-10 rounded-[8px] border-[#C9C2B6] bg-[#FAF7F2]"
                />
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <Label className="text-xs text-[#55565E]">分成基点（100 bps = 1%）</Label>
                  <Input
                    type="number"
                    min={100}
                    max={7000}
                    step={100}
                    value={newRoleBps}
                    onChange={(e) => setNewRoleBps(e.target.value)}
                    className="mt-1.5 h-10 rounded-[8px] border-[#C9C2B6] bg-[#FAF7F2]"
                  />
                </div>
                <div>
                  <Label className="text-xs text-[#55565E]">投入约定</Label>
                  <Input
                    value={newRoleCommit}
                    onChange={(e) => setNewRoleCommit(e.target.value)}
                    className="mt-1.5 h-10 rounded-[8px] border-[#C9C2B6] bg-[#FAF7F2]"
                  />
                </div>
              </div>

              <Button
                type="button"
                size="lg"
                disabled={createRole.isPending || !newRoleTitle.trim() || !newRoleSkills.trim()}
                onClick={() => void handleCreatePartnerRole()}
                className="h-11 w-full rounded-[10px] bg-[#D96B27] font-semibold text-white hover:bg-[#C25B1B]"
              >
                <Plus className="size-4" />
                发布岗位并开放招募
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* =================================================================
          TAB 4: IP LEADERBOARD + CONTESTS + TRANSPARENT LEDGER
         ================================================================= */}
      {tab === "ip" && (
        <div className="space-y-8">
          {/* IP Leaderboard */}
          <section className="space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="eyebrow">IP INCUBATION LEADERBOARD</p>
                <h2 className="mt-1 text-2xl font-bold text-[#16161A]">实时 IP 潜力赛马榜</h2>
              </div>
              <span className="mono text-xs text-[#6E6F76]">综合热度 · 有效试玩率 · 众筹额</span>
            </div>

            <div className="overflow-x-auto rounded-[14px] border border-[#E3DDD3] bg-[#FFFFFF]">
              <table className="w-full min-w-[680px] text-left text-sm">
                <thead className="border-b border-[#E3DDD3] bg-[#FAF7F2] text-xs text-[#6E6F76]">
                  <tr>
                    <th className="px-4 py-3 font-medium">排名</th>
                    <th className="px-4 py-3 font-medium">作品 / IP 系列</th>
                    <th className="px-4 py-3 font-medium">主创</th>
                    <th className="px-4 py-3 font-medium">热度分</th>
                    <th className="px-4 py-3 font-medium">有效试玩率</th>
                    <th className="px-4 py-3 font-medium">众筹额</th>
                    <th className="px-4 py-3 font-medium">孵化阶段</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E3DDD3]">
                  {hub.ipLeaderboard.map((row) => (
                    <tr key={row.gameId} className="hover:bg-[#FAF7F2]/60">
                      <td className="mono px-4 py-3.5 font-bold text-[#A84910]">
                        #{String(row.rank).padStart(2, "0")}
                      </td>
                      <td className="px-4 py-3.5">
                        <Link
                          to={`/game/${row.gameSlug}`}
                          className="font-semibold text-[#16161A] hover:text-[#A84910]"
                        >
                          {row.gameTitle}
                        </Link>
                        {row.seriesTitle && (
                          <span className="ml-2 text-xs text-[#6E6F76]">· {row.seriesTitle}</span>
                        )}
                      </td>
                      <td className="px-4 py-3.5 text-[#55565E]">{row.creatorName}</td>
                      <td className="mono px-4 py-3.5 font-bold text-[#D96B27]">
                        <span className="inline-flex items-center gap-1">
                          <Flame className="size-3.5" />
                          {row.ipHeatScore}
                        </span>
                      </td>
                      <td className="mono px-4 py-3.5 text-[#1F8A5B]">
                        {row.effectiveRatePercent}% ({compactNumber(row.plays)} 玩)
                      </td>
                      <td className="mono px-4 py-3.5 font-semibold text-[#16161A]">
                        {formatCents(row.raisedCents)}
                      </td>
                      <td className="px-4 py-3.5">
                        <StatusBadge tone="lime">{row.stageLabel}</StatusBadge>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          {/* Cross-brand Contests */}
          <section className="space-y-4">
            <div className="flex flex-wrap items-end justify-between gap-2">
              <div>
                <p className="eyebrow">BRAND CO-CREATION CONTESTS</p>
                <h2 className="mt-1 text-2xl font-bold text-[#16161A]">跨界品牌联名与赛事奖池</h2>
              </div>
              <Link to="/brand" className="text-xs font-semibold text-[#A84910] hover:underline">
                品牌方发起联名命题 →
              </Link>
            </div>

            <div className="grid gap-5 lg:grid-cols-2">
              {hub.contests.map((contest) => (
                <article
                  key={contest.id}
                  className="space-y-4 rounded-[14px] border border-[#E3DDD3] bg-[#FFFFFF] p-5"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <div className="flex items-center gap-2">
                        <StatusBadge tone={contest.status === "open" ? "verified" : "neutral"}>
                          {contest.status === "open" ? "开放报名中" : contest.status}
                        </StatusBadge>
                        <span className="mono text-xs text-[#6E6F76]">赞助：{contest.sponsorBrand}</span>
                      </div>
                      <h3 className="mt-2 text-xl font-bold text-[#16161A]">{contest.title}</h3>
                      <p className="mt-1 text-xs leading-6 text-[#55565E]">{contest.theme}</p>
                    </div>
                    <div className="text-right">
                      <p className="mono text-2xl font-bold text-[#D96B27]">
                        {formatCents(contest.prizePoolCents)}
                      </p>
                      <p className="mono text-[10px] text-[#6E6F76]">
                        后续联名分成 {formatBps(contest.revenueShareBps)} · {contest.entryCount} 作品报名
                      </p>
                    </div>
                  </div>

                  <div className="space-y-2.5 border-t border-[#E3DDD3] pt-4">
                    <div className="grid gap-2 sm:grid-cols-2">
                      <select
                        value={contestGameId[contest.id] ?? String(myGames[0]?.id ?? games[0]?.id ?? "")}
                        onChange={(e) =>
                          setContestGameId((prev) => ({ ...prev, [contest.id]: e.target.value }))
                        }
                        className="h-9 rounded-[8px] border border-[#C9C2B6] bg-[#FAF7F2] px-2.5 text-xs text-[#16161A]"
                      >
                        {(myGames.length ? myGames : games).map((g) => (
                          <option key={g.id} value={g.id}>
                            参赛作品：{g.title}
                          </option>
                        ))}
                      </select>
                      <Input
                        value={contestPitch[contest.id] ?? ""}
                        onChange={(e) =>
                          setContestPitch((prev) => ({ ...prev, [contest.id]: e.target.value }))
                        }
                        placeholder="一句话品牌联名改造亮点…"
                        className="h-9 rounded-[8px] border-[#C9C2B6] bg-[#FAF7F2] text-xs"
                      />
                    </div>
                    <Button
                      type="button"
                      size="sm"
                      disabled={enterContest.isPending}
                      onClick={() => void handleEnterContest(contest.id)}
                      className="rounded-[8px] bg-[#D96B27] text-white hover:bg-[#C25B1B]"
                    >
                      <Trophy className="size-3.5" />
                      一键选作品报名参赛
                    </Button>
                  </div>
                </article>
              ))}
            </div>
          </section>

          {/* Transparent Basis-Point Ledger */}
          <section className="space-y-4">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div>
                <p className="eyebrow">TRANSPARENT 10000 BPS LEDGER</p>
                <h2 className="mt-1 flex items-center gap-2 text-2xl font-bold text-[#16161A]">
                  <ReceiptText className="size-6 text-[#D96B27]" />
                  实时透明四角色复式分账账本流水
                </h2>
              </div>
              <span className="mono text-xs text-[#6E6F76]">
                主创 · 搭子 · 推广人流量红利 · 平台 = 10000 bps
              </span>
            </div>

            {/* Compliance Boundary Notice */}
            <div
              data-testid="ledger-compliance-banner"
              className="flex items-start gap-3 rounded-[12px] border border-[#E5C98E] bg-[#FBF3DF]/70 px-4 py-3 text-xs leading-6 text-[#6D470A]"
            >
              <ShieldAlert className="mt-0.5 size-4 shrink-0 text-[#9A6008]" />
              <div>
                <strong className="font-semibold text-[#16161A]">本地模拟收单合规边界提示：</strong>
                当前默认支付通道（<code className="mono">mock_instant</code>）为本地研发与演示模拟收单，不发生真实资金划扣；真实商业化上线接入微信服务商分账、支付宝直付通或 Stripe Connect 前须完成商户收单资质与分账托管签约，账本状态（待对账 → 已对账 → 已打款）用于透明对账闭环留痕。
              </div>
            </div>

            <div className="overflow-x-auto rounded-[14px] border border-[#E3DDD3] bg-[#FFFFFF]">
              <table className="w-full min-w-[820px] text-left text-xs">
                <thead className="border-b border-[#E3DDD3] bg-[#FAF7F2] text-[#6E6F76]">
                  <tr>
                    <th className="px-4 py-3 font-medium">订单号</th>
                    <th className="px-4 py-3 font-medium">来源类型</th>
                    <th className="px-4 py-3 font-medium">关联作品</th>
                    <th className="px-4 py-3 font-medium">分账方 / 角色</th>
                    <th className="px-4 py-3 font-medium">基点比例</th>
                    <th className="px-4 py-3 font-medium">实时入账</th>
                    <th className="px-4 py-3 font-medium">结算状态</th>
                    <th className="px-4 py-3 font-medium">通道</th>
                    {user?.role === "admin" && <th className="px-4 py-3 font-medium">对账操作</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E3DDD3]">
                  {hub.ledgerEntries.slice(0, 25).map((entry) => (
                    <tr key={entry.id} className="hover:bg-[#FAF7F2]/60">
                      <td className="mono px-4 py-3 text-[#55565E]">{entry.orderNo}</td>
                      <td className="px-4 py-3 font-medium text-[#16161A]">
                        {sourceTypeLabel(entry.sourceType)}
                      </td>
                      <td className="px-4 py-3 text-[#55565E]">{entry.gameTitle || "全站月卡池"}</td>
                      <td className="px-4 py-3">
                        <span className="font-semibold text-[#16161A]">{entry.recipientName}</span>
                        <span
                          className={cn(
                            "mono ml-2 rounded px-1.5 py-0.5 text-[10px]",
                            entry.recipientRole === "promoter"
                              ? "bg-[#FBF3DF] font-semibold text-[#9A6008]"
                              : entry.recipientRole === "partner"
                                ? "bg-[#E4F2EA] font-semibold text-[#1F8A5B]"
                                : entry.recipientRole === "creator"
                                  ? "bg-[#FBE9DC] font-semibold text-[#A84910]"
                                  : "bg-[#F2EDE4] text-[#55565E]",
                          )}
                        >
                          {roleLabel(entry.recipientRole)}
                        </span>
                      </td>
                      <td className="mono px-4 py-3 text-[#55565E]">
                        {formatBps(entry.bps)} ({entry.bps} bps)
                      </td>
                      <td className="mono px-4 py-3 font-bold text-[#1F8A5B]">
                        +{formatCents(entry.amountCents)}
                      </td>
                      <td className="px-4 py-3">
                        <StatusBadge
                          tone={
                            entry.settlementStatus === "paid"
                              ? "verified"
                              : entry.settlementStatus === "reconciled"
                                ? "lime"
                                : "warning"
                          }
                        >
                          {settlementStatusLabel(entry.settlementStatus)}
                        </StatusBadge>
                      </td>
                      <td className="mono px-4 py-3 uppercase text-[#6E6F76]">{entry.provider}</td>
                      {user?.role === "admin" && (
                        <td className="px-4 py-3">
                          {entry.settlementStatus === "pending" ? (
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              disabled={settleLedger.isPending}
                              onClick={() => void handleSettleLedger(entry.id, "reconciled")}
                              className="h-7 rounded-[6px] px-2.5 text-[11px]"
                            >
                              标记已对账
                            </Button>
                          ) : entry.settlementStatus === "reconciled" ? (
                            <Button
                              type="button"
                              size="sm"
                              disabled={settleLedger.isPending}
                              onClick={() => void handleSettleLedger(entry.id, "paid")}
                              className="h-7 rounded-[6px] bg-[#1F8A5B] px-2.5 text-[11px] text-white hover:bg-[#186E48]"
                            >
                              标记已打款
                            </Button>
                          ) : (
                            <span className="mono text-[10px] text-[#1F8A5B]">✓ 已结清</span>
                          )}
                        </td>
                      )}
                    </tr>
                  ))}
                  {hub.ledgerEntries.length === 0 && (
                    <tr>
                      <td colSpan={user?.role === "admin" ? 9 : 8} className="px-4 py-8 text-center text-[#6E6F76]">
                        暂无实时分账记录。完成任意单作解锁、Coplay Pass 开通、众筹支持或赛事赞助后将即时上账。
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      )}

      {/* =================================================================
          TAB 5: TRAFFIC MUTUAL-PROMOTION POOL & POINT REWARDS REDEMPTION
         ================================================================= */}
      {tab === "traffic" && (
        <div className="space-y-10" data-testid="hub-traffic-rewards-panel">
          {/* Non-cash Point Redemption */}
          <section className="space-y-4">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div>
                <p className="eyebrow">NON-CASH POINT REDEMPTION</p>
                <h2 className="mt-1 flex items-center gap-2 text-2xl font-bold text-[#16161A]">
                  <Gift className="size-5 text-[#D96B27]" />
                  非现金积分权益兑换（当前可用 {hub.mySummary.pointBalance} 积分）
                </h2>
              </div>
              {games.length > 0 && (
                <div className="flex items-center gap-2">
                  <Label className="text-xs text-[#55565E]">单作权益适用作品：</Label>
                  <select
                    value={redeemGameId || String(games[0]?.id ?? "")}
                    onChange={(e) => setRedeemGameId(e.target.value)}
                    className="h-9 rounded-[8px] border border-[#C9C2B6] bg-[#FFFFFF] px-2.5 text-xs text-[#16161A]"
                  >
                    {games.map((g) => (
                      <option key={g.id} value={g.id}>
                        {g.title}
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>

            <div className="grid gap-5 md:grid-cols-3">
              {hub.pointRewards.map((reward) => {
                const canAfford = reward.affordable && hub.mySummary.pointBalance >= reward.costPoints;
                return (
                  <article
                    key={reward.key}
                    data-testid={`point-reward-${reward.key}`}
                    className="flex flex-col justify-between rounded-[14px] border border-[#E3DDD3] bg-[#FFFFFF] p-5"
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="mono rounded-[6px] bg-[#FBE9DC] px-2.5 py-1 text-xs font-bold text-[#A84910]">
                          {reward.costPoints} 积分
                        </span>
                        <StatusBadge tone={canAfford ? "verified" : "neutral"}>
                          {canAfford ? "可立即兑换" : "积分不足"}
                        </StatusBadge>
                      </div>
                      <h3 className="mt-3 text-lg font-bold text-[#16161A]">{reward.title}</h3>
                      <p className="mt-1.5 text-xs leading-6 text-[#55565E]">{reward.description}</p>
                    </div>
                    <Button
                      type="button"
                      disabled={redeemPoints.isPending || (Boolean(user) && !canAfford)}
                      onClick={() => void handleRedeemPoints(reward.key, reward.title)}
                      className="mt-5 w-full rounded-[10px] bg-[#D96B27] font-semibold text-white hover:bg-[#C25B1B] disabled:border disabled:border-[#C9C2B6] disabled:bg-[#E7E1D6] disabled:text-[#55565E] disabled:opacity-100"
                    >
                      {redeemPoints.isPending ? (
                        <LoaderCircle className="size-4 animate-spin" />
                      ) : (
                        <Sparkles className="size-4" />
                      )}
                      {user ? `使用 ${reward.costPoints} 积分兑换` : "登录后兑换权益"}
                    </Button>
                  </article>
                );
              })}
            </div>
          </section>

          {/* Shared Traffic Mutual-Promotion Pool */}
          <section className="space-y-4">
            <div className="flex flex-wrap items-end justify-between gap-2">
              <div>
                <p className="eyebrow">SHARED TRAFFIC MUTUAL-PROMO POOL</p>
                <h2 className="mt-1 flex items-center gap-2 text-2xl font-bold text-[#16161A]">
                  <Users className="size-5 text-[#D96B27]" />
                  共享流量互推池（按推广带量排名）
                </h2>
              </div>
              <span className="mono text-xs text-[#6E6F76]">
                复制任意带量链分发，成交即享 5%（500 bps）推广人红利
              </span>
            </div>

            {hub.trafficPool.length === 0 ? (
              <div className="rounded-[14px] border border-dashed border-[#C9C2B6] bg-[#FFFFFF] p-8 text-center text-sm text-[#55565E]">
                暂无带量互推排行数据。复制上方你的专属归因码链接去分享试玩，即可抢占首批流量互推榜单！
              </div>
            ) : (
              <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
                {hub.trafficPool.map((item, idx) => (
                  <article
                    key={item.gameId}
                    className="flex flex-col justify-between rounded-[14px] border border-[#E3DDD3] bg-[#FFFFFF] p-5"
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="mono rounded-[6px] bg-[#FBE9DC] px-2 py-0.5 text-[11px] font-bold text-[#A84910]">
                          TOP {String(idx + 1).padStart(2, "0")}
                        </span>
                        <span className="mono text-[11px] text-[#1F8A5B]">
                          已派发红利 {formatCents(item.promoterPayoutCents)}
                        </span>
                      </div>
                      <h3 className="mt-3 text-lg font-bold text-[#16161A]">
                        <Link to={`/game/${item.gameSlug}`} className="hover:text-[#A84910]">
                          {item.gameTitle}
                        </Link>
                      </h3>
                      <p className="mt-1 text-xs text-[#55565E]">主创 {item.creatorName}</p>
                      <div className="mono mt-3 flex flex-wrap gap-3 text-[11px] text-[#6E6F76]">
                        <span>{item.promoterCount} 位推广人</span>
                        <span>{compactNumber(item.referredPlays)} 次带量试玩</span>
                      </div>
                    </div>

                    <div className="mt-4 flex gap-2 border-t border-[#E3DDD3] pt-4">
                      <Button asChild size="sm" className="flex-1 rounded-[8px] bg-[#D96B27] text-white hover:bg-[#C25B1B]">
                        <Link to={`/play/${item.gameSlug}`}>
                          <Play className="size-3.5 fill-current" />
                          一键试玩
                        </Link>
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => void handleCopyTrafficLink(item.gameSlug, item.gameTitle)}
                        className="flex-1 rounded-[8px] border-[#C9C2B6]"
                      >
                        {copiedPoolSlug === item.gameSlug ? (
                          <Check className="size-3.5 text-[#1F8A5B]" />
                        ) : (
                          <Copy className="size-3.5" />
                        )}
                        {copiedPoolSlug === item.gameSlug ? "已复制" : "复制带量链"}
                      </Button>
                    </div>
                  </article>
                ))}
              </div>
            )}
          </section>
        </div>
      )}

      <LoginDialog open={loginOpen} onOpenChange={setLoginOpen} showTrigger={false} />
    </div>
  );
}
