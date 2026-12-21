import { useEffect, useMemo, useState, type FormEvent } from "react";
import { Link } from "react-router";
import {
  ArrowRight,
  Check,
  Coins,
  FileCheck2,
  Flame,
  Gamepad2,
  LoaderCircle,
  Milestone,
  Plus,
  ShieldCheck,
  Trophy,
} from "lucide-react";
import { toast } from "sonner";
import { trpc } from "@/providers/trpc";
import { useAuth } from "@/hooks/useAuth";
import { LoginDialog } from "@/components/LoginDialog";
import { PageHeading, StatusBadge } from "@/components/PageStates";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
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
  useCoplayHub,
  useCreateContest,
  useEnterContest,
  useSponsorContest,
  type CoplayProvider,
} from "@/lib/coplay-client";
import { compactNumber } from "@/lib/format";
import { cn } from "@/lib/utils";

const THIRTY_DAYS_MS = 30 * 24 * 60 * 60 * 1000;

function createDefaultNewContest() {
  return {
    title: "",
    sponsorBrand: "",
    theme: "",
    prizePoolYuan: "5000",
    revenueShareBps: "1000",
    deadlineDate: new Date(Date.now() + THIRTY_DAYS_MS).toISOString().slice(0, 10),
  };
}

function fallbackContestDeadlineMs() {
  return Date.now() + THIRTY_DAYS_MS;
}

function buildSponsorIdempotencyKey(contestId: number) {
  return `sponsor-${contestId}-${Date.now()}`;
}

export default function Brand() {
  const { user } = useAuth();
  const [loginOpen, setLoginOpen] = useState(false);
  const hubQuery = useCoplayHub();
  const catalogQuery = trpc.catalog.list.useQuery({ sort: "hot" });
  const enterContest = useEnterContest();
  const createContest = useCreateContest();
  const sponsorContest = useSponsorContest();
  const games = useMemo(() => catalogQuery.data ?? [], [catalogQuery.data]);
  const myGames = useMemo(
    () => (user ? games.filter((g) => g.creatorId === user.id || user.role === "admin") : games),
    [games, user],
  );

  const [contestGameId, setContestGameId] = useState<Record<number, string>>({});
  const [contestPitch, setContestPitch] = useState<Record<number, string>>({});

  // Create contest dialog state
  const [createContestOpen, setCreateContestOpen] = useState(false);
  const [newContest, setNewContest] = useState(createDefaultNewContest);

  // Sponsor prize pool state
  const [sponsorContestId, setSponsorContestId] = useState<number | null>(null);
  const [sponsorYuan, setSponsorYuan] = useState("2000");
  const [sponsorProvider, setSponsorProvider] = useState<CoplayProvider>("mock_instant");

  const mutation = trpc.brand.submit.useMutation({
    onSuccess: (result) => {
      toast.success(result.message);
      setSubmitted(true);
    },
    onError: (error) => toast.error(error.message),
  });
  const [submitted, setSubmitted] = useState(false);
  const [form, setForm] = useState({
    brandName: "",
    contactName: "",
    contactInfo: "",
    title: "",
    brief: "",
    targetAudience: "",
    budgetRange: "",
    desiredLaunchAt: "",
  });

  useEffect(() => {
    document.title = "IP 赛事与品牌联名合作｜源创 · ArkheCoplay";
  }, []);

  const update = (key: keyof typeof form, value: string) =>
    setForm((current) => ({ ...current, [key]: value }));

  const submit = (event: FormEvent) => {
    event.preventDefault();
    mutation.mutate({
      ...form,
      desiredLaunchAt: form.desiredLaunchAt ? new Date(`${form.desiredLaunchAt}T00:00:00`) : undefined,
    });
  };

  const handleCreateContest = async () => {
    if (!user) {
      setLoginOpen(true);
      return;
    }
    const prizeYuan = Number(newContest.prizePoolYuan);
    const shareBps = Number(newContest.revenueShareBps);
    const deadlineMs = newContest.deadlineDate
      ? new Date(`${newContest.deadlineDate}T23:59:59`).getTime()
      : fallbackContestDeadlineMs();
    if (
      newContest.title.trim().length < 2 ||
      newContest.sponsorBrand.trim().length < 2 ||
      newContest.theme.trim().length < 4
    ) {
      toast.error("请完整填写赛事名称、赞助品牌与命题方向");
      return;
    }
    if (!Number.isFinite(prizeYuan) || prizeYuan < 0 || !Number.isFinite(shareBps) || shareBps < 0 || shareBps > 7000) {
      toast.error("请填写有效的初始奖金池与联名分成基点（0–7000 bps）");
      return;
    }
    try {
      await createContest.mutateAsync({
        title: newContest.title.trim(),
        sponsorBrand: newContest.sponsorBrand.trim(),
        theme: newContest.theme.trim(),
        prizePoolCents: Math.round(prizeYuan * 100),
        revenueShareBps: Math.round(shareBps),
        deadlineAt: deadlineMs,
      });
      toast.success(`跨界命题赛《${newContest.title.trim()}》已上线开放报名！`);
      setCreateContestOpen(false);
      setNewContest(createDefaultNewContest());
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "发起跨界命题赛失败");
    }
  };

  const handleSponsorContest = async (contestId: number) => {
    if (!user) {
      setLoginOpen(true);
      return;
    }
    const yuan = Number(sponsorYuan);
    if (!Number.isFinite(yuan) || yuan <= 0) {
      toast.error("请输入有效的赞助金额（元）");
      return;
    }
    try {
      const res = await sponsorContest.mutateAsync({
        contestId,
        amountCents: Math.round(yuan * 100),
        provider: sponsorProvider,
        idempotencyKey: buildSponsorIdempotencyKey(contestId),
      });
      toast.success(
        `已追加赞助 ¥${yuan.toFixed(2)}！资金已实时进入 10000-bps 分账账本${res.orderNo ? `（单号 ${res.orderNo}）` : ""}`,
      );
      setSponsorContestId(null);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "追加奖金池赞助失败");
    }
  };

  const handleEnterContest = async (contestId: number) => {
    if (!user) {
      setLoginOpen(true);
      return;
    }
    const gameId = Number(contestGameId[contestId] || myGames[0]?.id || 0);
    const pitch = (contestPitch[contestId] ?? "").trim();
    if (!gameId || pitch.length < 6) {
      toast.error("请选择参赛作品并填写至少 6 个字的联名方案");
      return;
    }
    try {
      const res = await enterContest.mutateAsync({ contestId, gameId, pitch });
      toast.success(`已成功报名跨界联名赛事！当前共 ${res.entryCount} 款作品参赛`);
      setContestPitch((prev) => ({ ...prev, [contestId]: "" }));
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "报名失败");
    }
  };

  return (
    <div className="page-wrap space-y-14">
      <PageHeading
        eyebrow="BRAND LAB & IP CONTESTS / 跨界品牌联名与 IP 孵化赛事"
        title="别只投一条广告，把品牌做成能玩的 IP。"
        description="源创 · ArkheCoplay 连接实时赛马跑出的高潜独立游戏/微应用、创作者与品牌方，通过奖池赛事与透明 10000 基点分成实现可追踪的互动共创。"
        action={
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              data-testid="open-create-contest"
              onClick={() => {
                if (!user) {
                  setLoginOpen(true);
                  return;
                }
                setCreateContestOpen(true);
              }}
              className="rounded-[10px] bg-[#D96B27] font-semibold text-white hover:bg-[#C25B1B]"
            >
              <Plus className="size-4" />
              品牌方发起跨界命题赛
            </Button>
            <Button asChild variant="outline" className="rounded-[10px]">
              <Link to="/coplay">查看完整共创飞轮与账本 →</Link>
            </Button>
          </div>
        }
      />

      {/* Live Cross-Brand Contests & IP Leaderboard Linkage */}
      <section className="grid gap-6 lg:grid-cols-[1.15fr_0.85fr]">
        {/* Contests */}
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="flex items-center gap-2 text-2xl font-bold text-[#16161A]">
              <Trophy className="size-5 text-[#D96B27]" />
              进行中的跨界品牌联名赛事
            </h2>
            <span className="mono text-xs text-[#6E6F76]">
              {hubQuery.hub.contests.length} 场奖池赛事
            </span>
          </div>

          {hubQuery.hub.contests.length === 0 ? (
            <div className="rounded-[14px] border border-dashed border-[#C9C2B6] bg-[#FFFFFF] p-8 text-center text-sm text-[#55565E]">
              当前暂无进行中的联名命题赛，点击上方「品牌方发起跨界命题赛」即可 1 分钟发布新赛事奖池。
            </div>
          ) : (
            hubQuery.hub.contests.map((contest) => (
              <article
                key={contest.id}
                className="space-y-4 rounded-[14px] border border-[#E3DDD3] bg-[#FFFFFF] p-5"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <StatusBadge tone="verified">{contest.sponsorBrand} 赞助</StatusBadge>
                      <span className="mono text-[10px] text-[#6E6F76]">
                        联名分成 {formatBps(contest.revenueShareBps)}
                      </span>
                    </div>
                    <h3 className="mt-2 text-lg font-bold text-[#16161A]">{contest.title}</h3>
                    <p className="mt-1 text-xs leading-6 text-[#55565E]">{contest.theme}</p>
                  </div>
                  <div className="text-right">
                    <p className="mono text-2xl font-bold text-[#D96B27]">
                      {formatCents(contest.prizePoolCents)}
                    </p>
                    <p className="mono text-[10px] text-[#6E6F76]">{contest.entryCount} 款作品已报名</p>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      data-testid={`sponsor-contest-btn-${contest.id}`}
                      onClick={() =>
                        setSponsorContestId(sponsorContestId === contest.id ? null : contest.id)
                      }
                      className="mt-2 h-7 rounded-[7px] border-[#D96B27]/50 bg-[#FBE9DC]/50 px-2.5 text-[11px] font-semibold text-[#A84910] hover:bg-[#D96B27] hover:text-white"
                    >
                      <Coins className="size-3" />
                      追加品牌奖金池赞助
                    </Button>
                  </div>
                </div>

                {sponsorContestId === contest.id && (
                  <div
                    data-testid={`sponsor-contest-panel-${contest.id}`}
                    className="space-y-3 rounded-[10px] border border-[#F1C5A6] bg-[#FAF7F2] p-3.5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="text-xs font-semibold text-[#16161A]">
                        追加奖金池赞助（实时进入 10000-bps 透明复式分账）
                      </p>
                      <div className="flex gap-1.5">
                        {["500", "2000", "5000"].map((preset) => (
                          <button
                            key={preset}
                            type="button"
                            onClick={() => setSponsorYuan(preset)}
                            className={cn(
                              "mono rounded-[6px] border px-2 py-0.5 text-[11px]",
                              sponsorYuan === preset
                                ? "border-[#D96B27] bg-[#FBE9DC] font-semibold text-[#A84910]"
                                : "border-[#E3DDD3] bg-[#FFFFFF] text-[#55565E]",
                            )}
                          >
                            ¥{preset}
                          </button>
                        ))}
                      </div>
                    </div>
                    <div className="grid gap-2 sm:grid-cols-[140px_1fr_auto]">
                      <Input
                        type="number"
                        min={1}
                        step={100}
                        value={sponsorYuan}
                        onChange={(e) => setSponsorYuan(e.target.value)}
                        placeholder="金额（元）"
                        className="h-9 rounded-[8px] border-[#C9C2B6] bg-[#FFFFFF] text-xs"
                      />
                      <div className="flex flex-wrap items-center gap-1.5">
                        {COPLAY_PROVIDER_OPTIONS.map((opt) => (
                          <button
                            key={opt.value}
                            type="button"
                            onClick={() => setSponsorProvider(opt.value)}
                            className={cn(
                              "rounded-[6px] border px-2 py-1 text-[11px]",
                              sponsorProvider === opt.value
                                ? "border-[#D96B27] bg-[#FBE9DC] font-semibold text-[#A84910]"
                                : "border-[#E3DDD3] bg-[#FFFFFF] text-[#55565E]",
                            )}
                          >
                            {opt.shortLabel}
                          </button>
                        ))}
                      </div>
                      <Button
                        type="button"
                        size="sm"
                        disabled={sponsorContest.isPending}
                        onClick={() => void handleSponsorContest(contest.id)}
                        className="h-9 rounded-[8px] bg-[#1F8A5B] text-white hover:bg-[#186E48]"
                      >
                        {sponsorContest.isPending && <LoaderCircle className="size-3.5 animate-spin" />}
                        确认追加赞助
                      </Button>
                    </div>
                  </div>
                )}

                <div className="grid gap-2 border-t border-[#E3DDD3] pt-3.5 sm:grid-cols-[1fr_1.2fr_auto]">
                  <select
                    value={contestGameId[contest.id] ?? String(myGames[0]?.id ?? "")}
                    onChange={(e) =>
                      setContestGameId((prev) => ({ ...prev, [contest.id]: e.target.value }))
                    }
                    className="h-9 rounded-[8px] border border-[#C9C2B6] bg-[#FAF7F2] px-2.5 text-xs text-[#16161A]"
                  >
                    {myGames.map((g) => (
                      <option key={g.id} value={g.id}>
                        {g.title}
                      </option>
                    ))}
                  </select>
                  <Input
                    value={contestPitch[contest.id] ?? ""}
                    onChange={(e) =>
                      setContestPitch((prev) => ({ ...prev, [contest.id]: e.target.value }))
                    }
                    placeholder="填写联名关卡/视觉定制方案…"
                    className="h-9 rounded-[8px] border-[#C9C2B6] bg-[#FAF7F2] text-xs"
                  />
                  <Button
                    type="button"
                    size="sm"
                    disabled={enterContest.isPending}
                    onClick={() => void handleEnterContest(contest.id)}
                    className="h-9 rounded-[8px] bg-[#D96B27] text-white hover:bg-[#C25B1B]"
                  >
                    报名参赛
                  </Button>
                </div>
              </article>
            ))
          )}
        </div>

        {/* IP Heat Leaderboard Top 5 */}
        <div className="space-y-4">
          <h2 className="flex items-center gap-2 text-2xl font-bold text-[#16161A]">
            <Flame className="size-5 text-[#D96B27]" />
            实时 IP 潜力赛马榜
          </h2>
          <div className="divide-y divide-[#E3DDD3] rounded-[14px] border border-[#E3DDD3] bg-[#FFFFFF]">
            {hubQuery.hub.ipLeaderboard.slice(0, 5).map((item) => (
              <Link
                key={item.gameId}
                to={`/game/${item.gameSlug}`}
                className="flex items-center justify-between gap-3 p-4 transition-colors hover:bg-[#FAF7F2]"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <span className="mono grid size-8 shrink-0 place-items-center rounded-[8px] bg-[#FBE9DC] text-xs font-bold text-[#A84910]">
                    {item.rank}
                  </span>
                  <div className="min-w-0">
                    <p className="truncate text-sm font-bold text-[#16161A]">{item.gameTitle}</p>
                    <p className="mt-0.5 truncate text-xs text-[#6E6F76]">
                      {item.creatorName} · {compactNumber(item.plays)} 玩 · 有效率 {item.effectiveRatePercent}%
                    </p>
                  </div>
                </div>
                <div className="shrink-0 text-right">
                  <p className="mono text-sm font-bold text-[#D96B27]">{item.ipHeatScore} 分</p>
                  <p className="mono text-[10px] text-[#1F8A5B]">{item.stageLabel}</p>
                </div>
              </Link>
            ))}
            {hubQuery.hub.ipLeaderboard.length === 0 && (
              <p className="p-6 text-center text-xs text-[#6E6F76]">暂无赛马榜数据</p>
            )}
          </div>
        </div>
      </section>

      {/* Value Pillars */}
      <div className="grid gap-5 md:grid-cols-3">
        {[
          [Gamepad2, "互动定制", "基于赛马榜跑出的成熟玩法与角色，将品牌心智自然融入 30 秒高光实机体验。"],
          [Milestone, "里程碑交付", "需求、匹配、原型、联名录屏发行与验收全链路可追踪，数据实时回传。"],
          [ShieldCheck, "权属与基点分账", "先确权再商业化，通过 10000 基点透明复式账本保障品牌方、主创与搭子权益。"],
        ].map(([Icon, title, text], index) => {
          const I = Icon as typeof Gamepad2;
          return (
            <div key={String(title)} className="rounded-[14px] border border-[#E3DDD3] bg-[#FFFFFF] p-6">
              <div className="flex items-center justify-between">
                <I className="size-6 text-[#D96B27]" strokeWidth={1.6} />
                <span className="mono text-xs text-[#6E6F76]">0{index + 1}</span>
              </div>
              <h2 className="mt-5 text-xl font-bold text-[#16161A]">{String(title)}</h2>
              <p className="mt-2.5 text-sm leading-7 text-[#55565E]">{String(text)}</p>
            </div>
          );
        })}
      </div>

      {/* Brand Brief Submission */}
      <section className="grid gap-10 lg:grid-cols-[.72fr_1.28fr] lg:gap-14">
        <div>
          <p className="eyebrow">HOW IT WORKS</p>
          <h2 className="display-title mt-3 text-4xl text-[#16161A]">
            从一句命题，
            <br />
            到一次爆款联名。
          </h2>
          <ol className="mt-7 space-y-5">
            {[
              "提交品牌目标、受众、奖池预算与期望上线档期。",
              "基于 IP 潜力赛马榜匹配最适配的创作者与搭子团队。",
              "共同确认方案、权属、里程碑与 9:16 社媒联名发行计划。",
              "按节点交付验收，沉淀可复玩的品牌互动资产。",
            ].map((text, index) => (
              <li key={text} className="flex gap-4">
                <span className="mono mt-1 text-xs font-semibold text-[#A84910]">0{index + 1}</span>
                <p className="text-sm leading-7 text-[#55565E]">{text}</p>
              </li>
            ))}
          </ol>
          <div className="mt-8 rounded-[10px] border-l-4 border-[#D96B27] bg-[#FBE9DC]/65 p-5 text-xs leading-6 text-[#55565E]">
            提交需求不代表自动签约。平台会先评估玩法适配度、创作者意愿、素材权属与实际排期。
          </div>
        </div>

        <div className="rounded-[14px] border border-[#E3DDD3] bg-[#FFFFFF] p-6 sm:p-8">
          {submitted ? (
            <div className="flex min-h-[520px] flex-col items-center justify-center text-center">
              <span className="grid size-16 place-items-center rounded-full border-2 border-[#1F8A5B] bg-[#E4F2EA] text-[#1F8A5B]">
                <Check className="size-7" />
              </span>
              <p className="eyebrow mt-6">BRIEF RECEIVED</p>
              <h2 className="mt-3 text-3xl font-bold text-[#16161A]">品牌需求已进入评审</h2>
              <p className="mt-3 max-w-md text-sm leading-7 text-[#55565E]">
                运营团队会通过你留下的联系方式进一步沟通，请留意电话、邮箱或微信消息。
              </p>
              <Button
                variant="outline"
                className="mt-7 rounded-[10px]"
                onClick={() => {
                  setSubmitted(false);
                  setForm({
                    brandName: "",
                    contactName: "",
                    contactInfo: "",
                    title: "",
                    brief: "",
                    targetAudience: "",
                    budgetRange: "",
                    desiredLaunchAt: "",
                  });
                }}
              >
                再提交一个需求
              </Button>
            </div>
          ) : (
            <form onSubmit={submit}>
              <div className="mb-6 flex items-center gap-3">
                <FileCheck2 className="size-5 text-[#D96B27]" />
                <h2 className="text-xl font-bold text-[#16161A]">品牌联名 / 赛事赞助简报</h2>
              </div>
              <div className="grid gap-5 sm:grid-cols-2">
                <Field label="品牌 / 公司名称" required>
                  <Input
                    required
                    minLength={2}
                    value={form.brandName}
                    onChange={(e) => update("brandName", e.target.value)}
                    className="rounded-[8px] border-[#C9C2B6] bg-[#FAF7F2]"
                    placeholder="例如：山野咖啡"
                  />
                </Field>
                <Field label="联系人" required>
                  <Input
                    required
                    minLength={2}
                    value={form.contactName}
                    onChange={(e) => update("contactName", e.target.value)}
                    className="rounded-[8px] border-[#C9C2B6] bg-[#FAF7F2]"
                    placeholder="怎么称呼你"
                  />
                </Field>
                <Field label="联系方式" required>
                  <Input
                    required
                    minLength={5}
                    value={form.contactInfo}
                    onChange={(e) => update("contactInfo", e.target.value)}
                    className="rounded-[8px] border-[#C9C2B6] bg-[#FAF7F2]"
                    placeholder="邮箱 / 手机 / 微信"
                  />
                </Field>
                <Field label="期望上线日期">
                  <Input
                    type="date"
                    value={form.desiredLaunchAt}
                    onChange={(e) => update("desiredLaunchAt", e.target.value)}
                    className="rounded-[8px] border-[#C9C2B6] bg-[#FAF7F2]"
                  />
                </Field>
              </div>
              <div className="mt-5">
                <Field label="项目主题" required>
                  <Input
                    required
                    minLength={4}
                    value={form.title}
                    onChange={(e) => update("title", e.target.value)}
                    className="rounded-[8px] border-[#C9C2B6] bg-[#FAF7F2]"
                    placeholder="例如：夏日城市出逃互动挑战"
                  />
                </Field>
              </div>
              <div className="mt-5">
                <Field label="品牌目标与项目背景" required hint={`${form.brief.length}/5000`}>
                  <Textarea
                    required
                    minLength={20}
                    value={form.brief}
                    onChange={(e) => update("brief", e.target.value)}
                    className="min-h-36 rounded-[8px] border-[#C9C2B6] bg-[#FAF7F2]"
                    placeholder="请说明品牌想解决的问题、希望玩家感知到的核心信息……（至少 20 字）"
                  />
                </Field>
              </div>
              <div className="mt-5 grid gap-5 sm:grid-cols-2">
                <Field label="目标受众">
                  <Input
                    value={form.targetAudience}
                    onChange={(e) => update("targetAudience", e.target.value)}
                    className="rounded-[8px] border-[#C9C2B6] bg-[#FAF7F2]"
                    placeholder="例如：20—35 岁城市通勤人群"
                  />
                </Field>
                <Field label="预算范围">
                  <Input
                    value={form.budgetRange}
                    onChange={(e) => update("budgetRange", e.target.value)}
                    className="rounded-[8px] border-[#C9C2B6] bg-[#FAF7F2]"
                    placeholder="例如：10—20 万元，待评估"
                  />
                </Field>
              </div>
              <Button
                type="submit"
                size="lg"
                className="mt-7 h-12 w-full rounded-[10px] bg-[#D96B27] font-bold text-white hover:bg-[#C25B1B]"
                disabled={mutation.isPending}
              >
                {mutation.isPending ? "正在提交……" : "提交品牌联名需求"}
                <ArrowRight />
              </Button>
              <p className="mt-4 text-center text-[11px] leading-5 text-[#6E6F76]">
                提交即同意运营团队为项目评审使用以上信息；不会公开你的联系方式。
              </p>
            </form>
          )}
        </div>
      </section>

      {/* Self-serve Create Cross-Brand Contest Dialog */}
      <Dialog open={createContestOpen} onOpenChange={setCreateContestOpen}>
        <DialogContent
          data-surface="paper"
          data-testid="create-contest-dialog"
          className="max-h-[92dvh] overflow-y-auto rounded-[14px] border-[#E3DDD3] bg-[#FAF7F2] text-[#16161A] sm:max-w-xl"
        >
          <DialogHeader>
            <DialogTitle className="text-xl font-bold text-[#16161A]">
              品牌方自助发起跨界命题赛
            </DialogTitle>
            <DialogDescription className="text-xs leading-6 text-[#55565E]">
              发布后即刻进入全站共创飞轮与品牌实验室赛事列表，创作者可直接携带成熟作品报名，后续支持随时追加奖金池并按 10000-bps 实时分账。
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="命题赛标题" required>
                <Input
                  value={newContest.title}
                  onChange={(e) => setNewContest((c) => ({ ...c, title: e.target.value }))}
                  placeholder="例如：山野手冲 30 秒极速挑战赛"
                  className="rounded-[8px] border-[#C9C2B6] bg-[#FFFFFF]"
                />
              </Field>
              <Field label="赞助品牌名" required>
                <Input
                  value={newContest.sponsorBrand}
                  onChange={(e) => setNewContest((c) => ({ ...c, sponsorBrand: e.target.value }))}
                  placeholder="例如：山野咖啡"
                  className="rounded-[8px] border-[#C9C2B6] bg-[#FFFFFF]"
                />
              </Field>
            </div>
            <Field label="命题方向与联名创作要求" required>
              <Textarea
                value={newContest.theme}
                onChange={(e) => setNewContest((c) => ({ ...c, theme: e.target.value }))}
                placeholder="说明品牌核心体验元素、鼓励的玩法或交互微应用形态、评奖维度…"
                className="min-h-24 rounded-[8px] border-[#C9C2B6] bg-[#FFFFFF]"
              />
            </Field>
            <div className="grid gap-4 sm:grid-cols-3">
              <Field label="初始奖池（元）">
                <Input
                  type="number"
                  min={0}
                  step={500}
                  value={newContest.prizePoolYuan}
                  onChange={(e) => setNewContest((c) => ({ ...c, prizePoolYuan: e.target.value }))}
                  className="rounded-[8px] border-[#C9C2B6] bg-[#FFFFFF]"
                />
              </Field>
              <Field label="联名分成基点 (bps)">
                <Input
                  type="number"
                  min={0}
                  max={7000}
                  step={100}
                  value={newContest.revenueShareBps}
                  onChange={(e) => setNewContest((c) => ({ ...c, revenueShareBps: e.target.value }))}
                  className="rounded-[8px] border-[#C9C2B6] bg-[#FFFFFF]"
                />
              </Field>
              <Field label="报名截止日期">
                <Input
                  type="date"
                  value={newContest.deadlineDate}
                  onChange={(e) => setNewContest((c) => ({ ...c, deadlineDate: e.target.value }))}
                  className="rounded-[8px] border-[#C9C2B6] bg-[#FFFFFF]"
                />
              </Field>
            </div>
          </div>

          <DialogFooter className="mt-2">
            <Button type="button" variant="outline" onClick={() => setCreateContestOpen(false)}>
              取消
            </Button>
            <Button
              type="button"
              disabled={createContest.isPending}
              onClick={() => void handleCreateContest()}
              className="rounded-[10px] bg-[#D96B27] font-semibold text-white hover:bg-[#C25B1B]"
            >
              {createContest.isPending ? <LoaderCircle className="size-4 animate-spin" /> : <Trophy className="size-4" />}
              发布命题赛并开放报名
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <LoginDialog open={loginOpen} onOpenChange={setLoginOpen} showTrigger={false} />
    </div>
  );
}

function Field({
  label,
  required,
  hint,
  children,
}: {
  label: string;
  required?: boolean;
  hint?: string;
  children: React.ReactNode;
}) {
  return (
    <Label className="block text-xs text-[#55565E]">
      <span className="mb-2 flex justify-between">
        <span>
          {label}
          {required && <span className="text-[#D96B27]"> *</span>}
        </span>
        {hint && <span className="mono text-[10px] text-[#6E6F76]">{hint}</span>}
      </span>
      {children}
    </Label>
  );
}
