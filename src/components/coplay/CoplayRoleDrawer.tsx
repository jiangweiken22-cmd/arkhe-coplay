import { useMemo, useState } from "react";
import { Link } from "react-router";
import {
  ArrowUpRight,
  Award,
  CheckCircle2,
  ClipboardCheck,
  Coins,
  Handshake,
  LoaderCircle,
  Lock,
  Plus,
  Sparkles,
  Target,
} from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/hooks/useAuth";
import { LoginDialog } from "@/components/LoginDialog";
import { PlaytestAnnotator } from "@/components/coplay/PlaytestAnnotator";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  COPLAY_PROVIDER_OPTIONS,
  formatBps,
  formatCents,
  useApplyPartnerRole,
  useCampaignPledge,
  useCoplayAccess,
  useCoplayHub,
  useCreatePartnerRole,
  useDecidePartnerApplication,
  useSubmitPlaytestReport,
  type CoplayProvider,
  type PlaytestAnnotation,
} from "@/lib/coplay-client";
import { getActiveRefCode } from "@/lib/session";
import type { CatalogGame } from "@/lib/types";
import { cn } from "@/lib/utils";

export type CoplayRoleTab = "playtester" | "backer" | "partner";

export function CoplayRoleDrawer({
  open,
  onOpenChange,
  game,
  initialTab = "playtester",
  sessionSeconds = 0,
  sessionId,
  iframeRef,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  game: Pick<CatalogGame, "id" | "slug" | "title" | "creatorId" | "creatorName" | "coverUrl">;
  initialTab?: CoplayRoleTab;
  sessionSeconds?: number;
  sessionId?: string;
  iframeRef?: React.RefObject<HTMLIFrameElement | null>;
}) {
  const { user } = useAuth();
  const [loginOpen, setLoginOpen] = useState(false);
  const [tab, setTab] = useState<CoplayRoleTab>(initialTab);

  const hubQuery = useCoplayHub(game.id, open);
  const accessQuery = useCoplayAccess(game.id, game.creatorName, open, sessionId);
  const hub = hubQuery.hub;
  const access = accessQuery.access;

  // Playtester state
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
  const [pledgeNote, setPledgeNote] = useState("");
  const pledgeMutation = useCampaignPledge();

  // Partner state
  const [applyRoleId, setApplyRoleId] = useState<number | null>(null);
  const [applyPitch, setApplyPitch] = useState("");
  const [applyPortfolio, setApplyPortfolio] = useState("");
  const [showCreateRole, setShowCreateRole] = useState(false);
  const [newRoleTitle, setNewRoleTitle] = useState("");
  const [newRoleSkills, setNewRoleSkills] = useState("");
  const [newRoleBps, setNewRoleBps] = useState("1500");
  const [newRoleCommit, setNewRoleCommit] = useState("每周 6 小时共创迭代");
  const createRole = useCreatePartnerRole();
  const applyRole = useApplyPartnerRole();
  const decideApp = useDecidePartnerApplication();

  const bounty = useMemo(
    () => hub.playtestBounties.find((b) => b.gameId === game.id),
    [hub.playtestBounties, game.id],
  );
  const gameReports = useMemo(
    () => hub.recentPlaytestReports.filter((r) => r.gameId === game.id),
    [hub.recentPlaytestReports, game.id],
  );
  const gameCampaigns = useMemo(
    () => hub.campaigns.filter((c) => c.gameId === game.id),
    [hub.campaigns, game.id],
  );
  const gamePartnerRoles = useMemo(
    () => hub.partnerRoles.filter((r) => r.gameId === game.id),
    [hub.partnerRoles, game.id],
  );

  const totalPlayedSeconds = Math.max(
    sessionSeconds,
    access?.playtestedSeconds ?? 0,
    bounty?.myPlayedSeconds ?? 0,
  );
  const playtesterEligible =
    totalPlayedSeconds >= 60 || Boolean(access?.playtesterEligible) || Boolean(bounty?.eligible);
  const isCreatorOrAdmin = Boolean(user && (user.id === game.creatorId || user.role === "admin"));

  const totalPartnerBps = gamePartnerRoles
    .filter((r) => r.status !== "closed")
    .reduce((sum, r) => sum + r.shareBps, 0);
  const platformBps = 2000;
  const creatorBps = Math.max(1000, 10000 - platformBps - totalPartnerBps);

  const requireAuth = () => {
    if (!user) {
      setLoginOpen(true);
      return false;
    }
    return true;
  };

  const handleSubmitPlaytest = async () => {
    if (!requireAuth()) return;
    if (verdict.trim().length < 6) {
      toast.error("请填写至少 6 个字的真实试玩评测结论");
      return;
    }
    try {
      if (sessionId && sessionSeconds > 0) {
        await fetch("/api/trpc/tracking.heartbeat", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          credentials: "include",
          body: JSON.stringify({
            json: {
              gameId: game.id,
              sessionId,
              source: "coplay_playtest",
              durationSeconds: Math.floor(sessionSeconds),
            },
          }),
        }).catch(() => undefined);
      }
      const res = await submitReport.mutateAsync({
        gameId: game.id,
        sessionId,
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
      toast.error(error instanceof Error ? error.message : "提交试玩评单失败");
    }
  };

  const handlePledge = async (campaignId: number, tierKey: string, amountCents: number) => {
    if (!requireAuth()) return;
    try {
      const res = await pledgeMutation.mutateAsync({
        campaignId,
        tierKey,
        amountCents,
        note: pledgeNote.trim() || undefined,
        provider,
        ref: getActiveRefCode() ?? undefined,
      });
      toast.success(
        `众筹支持成功（单号 ${res.orderNo}）！${res.gameUnlocked ? "本作已为你自动免试玩墙解锁！" : ""}`,
      );
      setPledgeNote("");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "众筹支持失败");
    }
  };

  const handleCreateRole = async () => {
    if (!requireAuth()) return;
    try {
      await createRole.mutateAsync({
        gameId: game.id,
        roleTitle: newRoleTitle.trim(),
        skills: newRoleSkills.trim(),
        shareBps: Number(newRoleBps),
        commitment: newRoleCommit.trim(),
      });
      toast.success("开发搭子岗位已发布，进入全站招募池");
      setNewRoleTitle("");
      setNewRoleSkills("");
      setShowCreateRole(false);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "发布搭子岗位失败");
    }
  };

  const handleApplyRole = async (roleId: number) => {
    if (!requireAuth()) return;
    if (applyPitch.trim().length < 6) {
      toast.error("请填写至少 6 个字的入伙自荐说明");
      return;
    }
    try {
      await applyRole.mutateAsync({
        roleId,
        pitch: applyPitch.trim(),
        portfolioUrl: applyPortfolio.trim() || undefined,
      });
      toast.success("搭子申请已提交，等待作品主创审批签约");
      setApplyRoleId(null);
      setApplyPitch("");
      setApplyPortfolio("");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "提交申请失败");
    }
  };

  const handleDecide = async (applicationId: number, decision: "accepted" | "rejected") => {
    if (!requireAuth()) return;
    try {
      const res = await decideApp.mutateAsync({ applicationId, decision });
      toast.success(
        decision === "accepted"
          ? `已审批签约！${formatBps(res.shareBps)} 基点契约立即生效于后续分账`
          : "已婉拒该申请",
      );
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "审批操作失败");
    }
  };

  return (
    <>
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent
          data-surface="paper"
          data-testid="coplay-role-drawer"
          className="max-h-[92dvh] overflow-y-auto rounded-[14px] border-[#E3DDD3] bg-[#FAF7F2] p-0 text-[#16161A] shadow-2xl sm:max-w-3xl"
        >
          <div className="border-b border-[#E3DDD3] bg-[#FFFFFF] px-6 py-5">
            <DialogHeader>
              <div className="flex flex-wrap items-center justify-between gap-2 pr-8">
                <span className="mono rounded-[6px] bg-[#FBE9DC] px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-[#A84910]">
                  源创三角色共创飞轮 · {game.title}
                </span>
                <Link
                  to="/coplay"
                  onClick={() => onOpenChange(false)}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-[#A84910] hover:text-[#D96B27]"
                >
                  打开全站共创大厅
                  <ArrowUpRight className="size-3.5" />
                </Link>
              </div>
              <DialogTitle className="mt-2 text-2xl font-bold text-[#16161A]">
                用试玩、众筹或开发搭子身份参与《{game.title}》
              </DialogTitle>
              <DialogDescription className="text-xs leading-6 text-[#55565E]">
                主创 {game.creatorName} · 每一次真实 60s 评测、里程碑支持或基点搭子签约都会实时写入透明共创账本。
              </DialogDescription>
            </DialogHeader>

            {/* Role Tabs */}
            <div className="mt-4 grid grid-cols-3 gap-2">
              {[
                { id: "playtester" as const, label: "① 认证试玩官", icon: ClipboardCheck },
                { id: "backer" as const, label: "② 里程碑众筹", icon: Coins },
                { id: "partner" as const, label: "③ 开发搭子", icon: Handshake },
              ].map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setTab(item.id)}
                  className={cn(
                    "flex items-center justify-center gap-1.5 rounded-[10px] border px-3 py-2.5 text-xs font-semibold transition-colors",
                    tab === item.id
                      ? "border-[#D96B27] bg-[#D96B27] text-white"
                      : "border-[#E3DDD3] bg-[#FAF7F2] text-[#55565E] hover:border-[#C9C2B6] hover:text-[#16161A]",
                  )}
                >
                  <item.icon className="size-3.5" />
                  {item.label}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-5 p-6">
            {/* TAB 1: Playtester */}
            {tab === "playtester" && (
              <div className="space-y-5">
                {/* 60s telemetry gate bar */}
                <div className="rounded-[12px] border border-[#E3DDD3] bg-[#FFFFFF] p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      {playtesterEligible ? (
                        <span className="inline-flex items-center gap-1 rounded-[6px] bg-[#E4F2EA] px-2.5 py-1 text-xs font-semibold text-[#1F8A5B]">
                          <CheckCircle2 className="size-3.5" />
                          已达标 · 认证试玩官资格激活
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 rounded-[6px] bg-[#FBF3DF] px-2.5 py-1 text-xs font-semibold text-[#9A6008]">
                          <Lock className="size-3.5" />
                          60 秒真实游玩遥测门禁
                        </span>
                      )}
                    </div>
                    <span className="mono text-xs font-semibold text-[#16161A]">
                      已真实试玩 {Math.min(999, totalPlayedSeconds)}s / 60s
                    </span>
                  </div>
                  <div className="mt-3 h-2.5 w-full overflow-hidden rounded-full bg-[#E7E1D6]">
                    <div
                      className={cn(
                        "h-full transition-all",
                        playtesterEligible ? "bg-[#1F8A5B]" : "bg-[#D96B27]",
                      )}
                      style={{ width: `${Math.min(100, (totalPlayedSeconds / 60) * 100)}%` }}
                    />
                  </div>
                  {!playtesterEligible && (
                    <p className="mt-2 text-xs text-[#55565E]">
                      还差 {Math.max(0, 60 - totalPlayedSeconds)} 秒真实体验时长即可解锁提交认证评单并领取{" "}
                      <strong className="text-[#A84910]">+{bounty?.rewardPoints ?? 25} 悬赏积分</strong>。
                    </p>
                  )}
                </div>

                {/* Native Canvas2D Annotator */}
                <PlaytestAnnotator
                  coverUrl={game.coverUrl}
                  gameTitle={game.title}
                  annotations={annotations}
                  onChange={setAnnotations}
                  onSnapshotChange={setScreenshotDataUrl}
                  iframeRef={iframeRef}
                />

                {/* 4-dimension scores + verdict */}
                <div className="space-y-4 rounded-[12px] border border-[#E3DDD3] bg-[#FFFFFF] p-4">
                  <div className="grid gap-3 sm:grid-cols-2">
                    {[
                      { label: "趣味性", val: funScore, set: setFunScore },
                      { label: "引导清晰度", val: clarityScore, set: setClarityScore },
                      { label: "难度节奏", val: difficultyScore, set: setDifficultyScore },
                      { label: "运行稳定性", val: stabilityScore, set: setStabilityScore },
                    ].map((dim) => (
                      <label key={dim.label} className="block space-y-1.5 text-xs">
                        <span className="flex items-center justify-between font-medium text-[#16161A]">
                          <span>{dim.label}</span>
                          <span className="mono text-[#A84910]">{dim.val} / 5</span>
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
                    <Label className="text-xs text-[#55565E]">深度试玩结论与改进建议</Label>
                    <Textarea
                      value={verdict}
                      onChange={(e) => setVerdict(e.target.value)}
                      placeholder="例如：前 30 秒手感很顺滑，建议在连击反馈与触控热区上进一步优化…"
                      className="mt-2 min-h-24 rounded-[8px] border-[#C9C2B6] bg-[#FAF7F2] text-sm"
                    />
                  </div>
                  <Button
                    type="button"
                    disabled={submitReport.isPending || verdict.trim().length < 6}
                    onClick={() => void handleSubmitPlaytest()}
                    className="h-11 w-full rounded-[10px] bg-[#D96B27] font-semibold text-white hover:bg-[#C25B1B]"
                  >
                    {submitReport.isPending ? (
                      <LoaderCircle className="size-4 animate-spin" />
                    ) : (
                      <Award className="size-4" />
                    )}
                    提交认证试玩官评单（+{bounty?.rewardPoints ?? 25} 悬赏积分）
                  </Button>
                </div>

                {/* Recent playtest reports for this game */}
                {gameReports.length > 0 && (
                  <div className="space-y-2.5">
                    <p className="mono text-[10px] font-semibold uppercase tracking-wider text-[#6E6F76]">
                      最新认证试玩官评单 ({gameReports.length})
                    </p>
                    {gameReports.slice(0, 3).map((rep) => (
                      <article
                        key={rep.id}
                        className="rounded-[10px] border border-[#E3DDD3] bg-[#FFFFFF] p-3.5 text-xs"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold text-[#16161A]">{rep.testerName}</span>
                          <span className="mono rounded bg-[#E4F2EA] px-2 py-0.5 text-[10px] text-[#1F8A5B]">
                            真实试玩 {rep.playedSeconds}s · 趣味 {rep.funScore}/5
                          </span>
                        </div>
                        <p className="mt-2 leading-6 text-[#55565E]">{rep.verdict}</p>
                      </article>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* TAB 2: Backer */}
            {tab === "backer" && (
              <div className="space-y-4">
                {gameCampaigns.length === 0 ? (
                  <div className="rounded-[12px] border border-dashed border-[#C9C2B6] bg-[#FFFFFF] p-6 text-center text-sm text-[#55565E]">
                    《{game.title}》暂未开启里程碑众筹计划，可前往{" "}
                    <Link to="/coplay" className="font-semibold text-[#A84910] underline">
                      共创飞轮大厅
                    </Link>{" "}
                    浏览全站热门众筹项目。
                  </div>
                ) : (
                  gameCampaigns.map((camp) => {
                    const pct = Math.min(100, Math.round((camp.raisedCents / Math.max(1, camp.goalCents)) * 100));
                    return (
                      <div key={camp.id} className="space-y-4 rounded-[12px] border border-[#E3DDD3] bg-[#FFFFFF] p-5">
                        <div className="flex flex-wrap items-start justify-between gap-3">
                          <div>
                            <p className="mono text-[10px] font-semibold uppercase text-[#A84910]">
                              MILESTONE CROWDFUNDING · {camp.backerCount} 位支持者
                            </p>
                            <h3 className="mt-1 text-lg font-bold text-[#16161A]">{camp.title}</h3>
                            <p className="mt-1 text-xs leading-6 text-[#55565E]">{camp.summary}</p>
                          </div>
                          <div className="text-right">
                            <p className="mono text-xl font-bold text-[#D96B27]">
                              {formatCents(camp.raisedCents)}
                            </p>
                            <p className="mono text-[10px] text-[#6E6F76]">
                              目标 {formatCents(camp.goalCents)} ({pct}%)
                            </p>
                          </div>
                        </div>

                        <div className="h-2.5 w-full overflow-hidden rounded-full bg-[#E7E1D6]">
                          <div className="h-full bg-[#D96B27]" style={{ width: `${pct}%` }} />
                        </div>

                        {/* Milestones */}
                        <div className="grid gap-2 sm:grid-cols-3">
                          {camp.milestones.map((ms) => (
                            <div
                              key={ms.id}
                              className={cn(
                                "rounded-[8px] border p-2.5 text-xs",
                                ms.status === "delivered"
                                  ? "border-[#B5DFC9] bg-[#E4F2EA]/70"
                                  : ms.status === "unlocked"
                                    ? "border-[#F1C5A6] bg-[#FBE9DC]/65"
                                    : "border-[#E3DDD3] bg-[#FAF7F2]",
                              )}
                            >
                              <div className="flex items-center justify-between">
                                <span className="mono text-[10px] font-semibold text-[#6E6F76]">
                                  {ms.unlockPercent}% 节点
                                </span>
                                <span className="mono text-[10px] font-semibold text-[#1F8A5B]">
                                  {ms.status === "delivered"
                                    ? "已交付"
                                    : ms.status === "unlocked"
                                      ? "已解锁"
                                      : "待达成"}
                                </span>
                              </div>
                              <p className="mt-1 font-medium text-[#16161A]">{ms.title}</p>
                            </div>
                          ))}
                        </div>

                        {/* Provider + Note */}
                        <div className="grid gap-2 sm:grid-cols-2">
                          <div className="flex flex-wrap gap-1.5">
                            {COPLAY_PROVIDER_OPTIONS.map((p) => (
                              <button
                                key={p.value}
                                type="button"
                                onClick={() => setProvider(p.value)}
                                className={cn(
                                  "rounded-[6px] border px-2 py-1 text-[11px]",
                                  provider === p.value
                                    ? "border-[#D96B27] bg-[#FBE9DC] font-semibold text-[#A84910]"
                                    : "border-[#E3DDD3] bg-[#FAF7F2] text-[#55565E]",
                                )}
                              >
                                {p.shortLabel}
                              </button>
                            ))}
                          </div>
                          <Input
                            value={pledgeNote}
                            onChange={(e) => setPledgeNote(e.target.value)}
                            placeholder="给主创的加油留言（可选）"
                            className="h-8 rounded-[8px] border-[#C9C2B6] bg-[#FAF7F2] text-xs"
                          />
                        </div>

                        {/* Tier Cards */}
                        <div className="grid gap-3 sm:grid-cols-3">
                          {camp.tiers.map((tier) => (
                            <div
                              key={tier.key}
                              className="flex flex-col justify-between rounded-[10px] border border-[#E3DDD3] bg-[#FAF7F2] p-3.5"
                            >
                              <div>
                                <p className="text-xs font-semibold text-[#16161A]">{tier.title}</p>
                                <p className="mono mt-1 text-lg font-bold text-[#A84910]">
                                  {formatCents(tier.amountCents)}
                                </p>
                                <p className="mt-1.5 text-[11px] leading-5 text-[#55565E]">{tier.perk}</p>
                              </div>
                              <Button
                                type="button"
                                size="sm"
                                disabled={pledgeMutation.isPending}
                                onClick={() => void handlePledge(camp.id, tier.key, tier.amountCents)}
                                className="mt-3 w-full rounded-[8px] bg-[#D96B27] text-white hover:bg-[#C25B1B]"
                              >
                                支持并自动免墙
                              </Button>
                            </div>
                          ))}
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            )}

            {/* TAB 3: Partner */}
            {tab === "partner" && (
              <div className="space-y-4">
                {/* 10000 bps contract bar */}
                <div className="rounded-[12px] border border-[#E3DDD3] bg-[#FFFFFF] p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="flex items-center gap-1.5 text-xs font-semibold text-[#16161A]">
                      <Target className="size-3.5 text-[#D96B27]" />
                      《{game.title}》10000 基点分成契约结构
                    </p>
                    {isCreatorOrAdmin && (
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => setShowCreateRole((v) => !v)}
                        className="h-8 rounded-[8px] text-xs"
                      >
                        <Plus className="size-3.5" />
                        发布新搭子岗位
                      </Button>
                    )}
                  </div>
                  <div className="mt-3 flex h-3 w-full overflow-hidden rounded-full bg-[#E7E1D6]">
                    <div className="bg-[#D96B27]" style={{ width: `${creatorBps / 100}%` }} />
                    {totalPartnerBps > 0 && (
                      <div className="bg-[#1F8A5B]" style={{ width: `${totalPartnerBps / 100}%` }} />
                    )}
                    <div className="bg-[#6E6F76]" style={{ width: `${platformBps / 100}%` }} />
                  </div>
                  <div className="mono mt-2.5 flex flex-wrap gap-4 text-[11px] text-[#55565E]">
                    <span>主创保留 {formatBps(creatorBps)}</span>
                    <span className="text-[#1F8A5B]">搭子岗位 {formatBps(totalPartnerBps)}</span>
                    <span>平台算力池 {formatBps(platformBps)}</span>
                  </div>

                  {showCreateRole && isCreatorOrAdmin && (
                    <div className="mt-4 space-y-3 border-t border-[#E3DDD3] pt-4">
                      <div className="grid gap-3 sm:grid-cols-2">
                        <Input
                          value={newRoleTitle}
                          onChange={(e) => setNewRoleTitle(e.target.value)}
                          placeholder="岗位名：像素美术与动效搭子"
                          className="h-9 rounded-[8px] bg-[#FAF7F2] text-xs"
                        />
                        <Input
                          value={newRoleSkills}
                          onChange={(e) => setNewRoleSkills(e.target.value)}
                          placeholder="技能栈：Aseprite / Canvas2D"
                          className="h-9 rounded-[8px] bg-[#FAF7F2] text-xs"
                        />
                        <Input
                          type="number"
                          min={100}
                          max={7000}
                          step={100}
                          value={newRoleBps}
                          onChange={(e) => setNewRoleBps(e.target.value)}
                          placeholder="分成基点（如 1500 = 15%）"
                          className="h-9 rounded-[8px] bg-[#FAF7F2] text-xs"
                        />
                        <Input
                          value={newRoleCommit}
                          onChange={(e) => setNewRoleCommit(e.target.value)}
                          placeholder="投入约定：每周 6 小时"
                          className="h-9 rounded-[8px] bg-[#FAF7F2] text-xs"
                        />
                      </div>
                      <Button
                        type="button"
                        size="sm"
                        disabled={createRole.isPending || !newRoleTitle.trim() || !newRoleSkills.trim()}
                        onClick={() => void handleCreateRole()}
                        className="rounded-[8px] bg-[#D96B27] text-white hover:bg-[#C25B1B]"
                      >
                        发布岗位并锁定基点配额
                      </Button>
                    </div>
                  )}
                </div>

                {/* Partner Role List */}
                {gamePartnerRoles.length === 0 ? (
                  <div className="rounded-[12px] border border-dashed border-[#C9C2B6] bg-[#FFFFFF] p-6 text-center text-sm text-[#55565E]">
                    本作暂未发布开发搭子招募岗位。
                  </div>
                ) : (
                  gamePartnerRoles.map((role) => (
                    <div
                      key={role.id}
                      className="space-y-3 rounded-[12px] border border-[#E3DDD3] bg-[#FFFFFF] p-4"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <h4 className="text-sm font-bold text-[#16161A]">{role.roleTitle}</h4>
                            <span
                              className={cn(
                                "mono rounded-[6px] px-2 py-0.5 text-[10px] font-semibold",
                                role.status === "contracted"
                                  ? "bg-[#E4F2EA] text-[#1F8A5B]"
                                  : "bg-[#FBE9DC] text-[#A84910]",
                              )}
                            >
                              {role.status === "contracted"
                                ? `已签约：${role.partnerName}`
                                : `招募中 · ${formatBps(role.shareBps)} (${role.shareBps} bps)`}
                            </span>
                          </div>
                          <p className="mt-1 text-xs text-[#55565E]">
                            技能：{role.skills} · 约定：{role.commitment}
                          </p>
                        </div>

                        {role.status === "open" && user?.id !== role.creatorId && (
                          <Button
                            type="button"
                            size="sm"
                            onClick={() => setApplyRoleId(applyRoleId === role.id ? null : role.id)}
                            className="rounded-[8px] bg-[#D96B27] text-white hover:bg-[#C25B1B]"
                          >
                            <Sparkles className="size-3.5" />
                            申请入伙
                          </Button>
                        )}
                      </div>

                      {applyRoleId === role.id && (
                        <div className="space-y-2.5 rounded-[10px] border border-[#E3DDD3] bg-[#FAF7F2] p-3">
                          <Textarea
                            value={applyPitch}
                            onChange={(e) => setApplyPitch(e.target.value)}
                            placeholder="说明你擅长的模块、预计投入时间与能帮本作提升的环节…"
                            className="min-h-20 rounded-[8px] bg-[#FFFFFF] text-xs"
                          />
                          <Input
                            value={applyPortfolio}
                            onChange={(e) => setApplyPortfolio(e.target.value)}
                            placeholder="作品集或 GitHub 链接（可选）"
                            className="h-9 rounded-[8px] bg-[#FFFFFF] text-xs"
                          />
                          <Button
                            type="button"
                            size="sm"
                            disabled={applyRole.isPending}
                            onClick={() => void handleApplyRole(role.id)}
                            className="rounded-[8px] bg-[#16161A] text-white"
                          >
                            提交入伙申请
                          </Button>
                        </div>
                      )}

                      {isCreatorOrAdmin && role.applications.length > 0 && (
                        <div className="space-y-2 border-t border-[#E3DDD3] pt-3">
                          <p className="mono text-[10px] font-semibold uppercase text-[#6E6F76]">
                            入伙申请列表 ({role.applications.length})
                          </p>
                          {role.applications.map((app) => (
                            <div
                              key={app.id}
                              className="flex flex-wrap items-center justify-between gap-2 rounded-[8px] border border-[#E3DDD3] bg-[#FAF7F2] p-2.5 text-xs"
                            >
                              <div className="min-w-0 flex-1">
                                <span className="font-semibold text-[#16161A]">{app.applicantName}</span>
                                <p className="mt-0.5 text-[#55565E]">{app.pitch}</p>
                              </div>
                              {app.status === "pending" && role.status === "open" ? (
                                <div className="flex gap-1.5">
                                  <Button
                                    type="button"
                                    size="sm"
                                    disabled={decideApp.isPending}
                                    onClick={() => void handleDecide(app.id, "accepted")}
                                    className="h-7 rounded-[6px] bg-[#1F8A5B] px-2.5 text-[11px] text-white hover:bg-[#186E48]"
                                  >
                                    同意签约
                                  </Button>
                                  <Button
                                    type="button"
                                    size="sm"
                                    variant="outline"
                                    disabled={decideApp.isPending}
                                    onClick={() => void handleDecide(app.id, "rejected")}
                                    className="h-7 rounded-[6px] px-2.5 text-[11px]"
                                  >
                                    婉拒
                                  </Button>
                                </div>
                              ) : (
                                <span className="mono text-[10px] text-[#6E6F76]">{app.status}</span>
                              )}
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  ))
                )}
              </div>
            )}
          </div>
        </DialogContent>
      </Dialog>

      <LoginDialog open={loginOpen} onOpenChange={setLoginOpen} showTrigger={false} />
    </>
  );
}
