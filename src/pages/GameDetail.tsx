import { useEffect, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router";
import {
  ArrowLeft,
  ArrowRight,
  Bookmark,
  CalendarDays,
  ClipboardCheck,
  Clock3,
  Coins,
  Crown,
  ExternalLink,
  Film,
  Flag,
  Gamepad2,
  GitCommitHorizontal,
  GitFork,
  Github,
  Handshake,
  LoaderCircle,
  Monitor,
  Play,
  Scale,
  Share2,
  Star,
  Unlock,
} from "lucide-react";
import { toast } from "sonner";
import { buildRefCode } from "@contracts/coplay";
import { trpc } from "@/providers/trpc";
import { useAuth } from "@/hooks/useAuth";
import { LOGIN_PATH } from "@/const";
import { GameCard } from "@/components/GameCard";
import { OrderDialog } from "@/components/OrderDialog";
import { CommunityBoard } from "@/components/CommunityBoard";
import { EmptyState, ErrorState, LoadingBlock } from "@/components/PageStates";
import { TrialPaywallModal } from "@/components/coplay/TrialPaywallModal";
import { PromoClipDrawer } from "@/components/coplay/PromoClipDrawer";
import { CoplayRoleDrawer, type CoplayRoleTab } from "@/components/coplay/CoplayRoleDrawer";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  buildFallbackAccess,
  formatBps,
  formatCents,
  unlockReasonLabel,
  useCoplayAccess,
  useCoplayHub,
  useForkGame,
} from "@/lib/coplay-client";
import { buildPromoShareUrl } from "@/lib/promo-recorder";
import { compactNumber, copyText, formatDate } from "@/lib/format";
import { getActiveRefCode, playSessionId, sourceFromLocation } from "@/lib/session";
import { cn } from "@/lib/utils";
import { graphicsRequirement, useGraphicsCapability } from "@/hooks/useGraphicsCapability";

export default function GameDetail() {
  const { slug = "" } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const query = trpc.catalog.detail.useQuery({ slug }, { retry: false });
  const graphics = useGraphicsCapability();
  const requirement = graphicsRequirement(query.data?.game.engine ?? "");
  const utils = trpc.useUtils();
  const impression = trpc.tracking.impression.useMutation();
  const reportImpression = impression.mutate;
  const shareEvent = trpc.tracking.event.useMutation();
  const favorite = trpc.player.toggleFavorite.useMutation({
    onSuccess: async (result) => {
      await utils.catalog.detail.invalidate({ slug });
      toast.success(result.favorite ? "已加入你的作品库" : "已取消收藏");
    },
    onError: (error) => toast.error(error.message),
  });
  const tracked = useRef(false);
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState("");
  const [complaintOpen, setComplaintOpen] = useState(false);
  const [reason, setReason] = useState("侵权或权属问题");
  const [detail, setDetail] = useState("");
  const [paywallOpen, setPaywallOpen] = useState(false);
  const [promoOpen, setPromoOpen] = useState(false);
  const [roleDrawerOpen, setRoleDrawerOpen] = useState(false);
  const [roleDrawerTab, setRoleDrawerTab] = useState<CoplayRoleTab>("playtester");
  const [forkOpen, setForkOpen] = useState(false);
  const [forkTitle, setForkTitle] = useState("");
  const [forkTagline, setForkTagline] = useState("");
  const [forkRemixNote, setForkRemixNote] = useState("");
  const forkGame = useForkGame();

  const gameId = query.data?.game.id;
  const activeRef = getActiveRefCode();
  const accessQuery = useCoplayAccess(gameId, query.data?.game.creatorName, Boolean(gameId), undefined, activeRef);
  const hubQuery = useCoplayHub(gameId, Boolean(gameId));
  const parentCatalogQuery = trpc.catalog.list.useQuery(
    { sort: "new" },
    { enabled: Boolean(query.data?.game.parentGameId), staleTime: 60_000 },
  );

  const review = trpc.player.review.useMutation({
    onSuccess: async (result) => {
      setComment("");
      await Promise.all([utils.catalog.detail.invalidate({ slug }), utils.economy.myPoints.invalidate()]);
      toast.success(
        result.pointsAwarded
          ? `评价已发布，非现金积分 +${result.pointsAwarded}`
          : "评价已更新；同一作品的评价积分不会重复发放",
      );
    },
    onError: (error) => toast.error(error.message),
  });
  const complain = trpc.player.complain.useMutation({
    onSuccess: () => {
      setComplaintOpen(false);
      setDetail("");
      toast.success("投诉已提交，运营团队会核查处理");
    },
    onError: (error) => toast.error(error.message),
  });

  useEffect(() => {
    if (query.data) document.title = `${query.data.game.title}｜源创 · ArkheCoplay`;
  }, [query.data]);

  useEffect(() => {
    const game = query.data?.game;
    if (!game || tracked.current) return;
    tracked.current = true;
    reportImpression({ gameId: game.id, sessionId: playSessionId(game.id), source: sourceFromLocation() });
  }, [query.data?.game, reportImpression]);

  if (query.isLoading)
    return (
      <div className="page-wrap">
        <LoadingBlock label="正在打开作品档案" />
      </div>
    );
  if (query.error || !query.data)
    return (
      <div className="page-wrap">
        <ErrorState message={query.error?.message || "作品不存在"} retry={() => void query.refetch()} />
        <Button asChild variant="outline" className="mt-6">
          <Link to="/discover">
            <ArrowLeft />
            返回发现页
          </Link>
        </Button>
      </div>
    );

  const { game, devlogs, reviews, related, isFavorite } = query.data;
  const access = accessQuery.access ?? buildFallbackAccess(game.id, game.creatorName);
  const gameCampaign = hubQuery.hub.campaigns.find((c) => c.gameId === game.id);
  const gameRoles = hubQuery.hub.partnerRoles.filter((r) => r.gameId === game.id);
  const parentGame = game.parentGameId
    ? (parentCatalogQuery.data ?? related).find((item) => item.id === game.parentGameId) ?? null
    : null;
  const isApplication = game.contentKind === "application";
  const repositoryUrl = game.sourceUrl?.startsWith("https://github.com/") ? game.sourceUrl : null;
  const requireLogin = () => {
    if (!user) {
      navigate(LOGIN_PATH);
      return true;
    }
    return false;
  };
  const openRole = (t: CoplayRoleTab) => {
    setRoleDrawerTab(t);
    setRoleDrawerOpen(true);
  };

  const openForkModal = () => {
    if (requireLogin()) return;
    setForkTitle(`${game.title} · Remix`);
    setForkTagline(`基于《${game.title}》的二创迭代版本`);
    setForkRemixNote("");
    setForkOpen(true);
  };

  const handleForkSubmit = async () => {
    if (requireLogin()) return;
    if (forkTitle.trim().length < 2 || forkTagline.trim().length < 2 || forkRemixNote.trim().length < 4) {
      toast.error("请填写新作品标题、一句话简介及至少 4 个字的二创改动说明");
      return;
    }
    try {
      const res = await forkGame.mutateAsync({
        gameId: game.id,
        title: forkTitle.trim(),
        tagline: forkTagline.trim(),
        remixNote: forkRemixNote.trim(),
      });
      toast.success(`二创分支《${forkTitle.trim()}》已创建！正在跳转至创作者工作台…`);
      setForkOpen(false);
      if (res.gameId) {
        navigate(`/studio/games/${res.gameId}`);
      } else if (res.slug) {
        navigate(`/game/${res.slug}`);
      }
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Fork 二创失败");
    }
  };

  const share = async () => {
    const myRefCode = hubQuery.hub.mySummary.refCode ?? (user?.id ? buildRefCode(user.id, "detail") : null);
    const url = buildPromoShareUrl({
      slug: game.slug,
      from: "share",
      refCode: myRefCode,
    });
    try {
      if (navigator.share) {
        await navigator.share({
          title: game.title,
          text: `${game.tagline}｜来 源创 · ArkheCoplay 刷到即玩`,
          url,
        });
      } else {
        await copyText(url);
        toast.success(
          myRefCode
            ? `体验链接已复制（已绑定 5% 带量归因码 ${myRefCode}）`
            : "体验链接已复制",
        );
      }
      shareEvent.mutate({
        gameId: game.id,
        sessionId: playSessionId(game.id),
        source: sourceFromLocation(),
        type: "share",
        durationSeconds: 0,
      });
    } catch (error) {
      if ((error as Error).name !== "AbortError") toast.error("分享未完成，请复制浏览器地址");
    }
  };

  return (
    <div>
      {/* Dark Stage Hero Band */}
      <section
        data-preserve-dark="true"
        className="relative min-h-[520px] overflow-hidden border-b border-[#E3DDD3] bg-[#111113] text-[#F5F3EE] lg:min-h-[600px]"
      >
        {game.coverUrl ? (
          <img
            src={game.coverUrl}
            alt=""
            className="absolute inset-0 h-full w-full scale-105 object-cover opacity-45 blur-xs"
          />
        ) : (
          <div className="grid-texture absolute inset-0" />
        )}
        <div className="absolute inset-0 bg-gradient-to-r from-[#111113] via-[#111113]/84 to-[#111113]/30" />
        <div className="absolute inset-0 bg-gradient-to-t from-[#111113] via-transparent to-[#111113]/35" />

        <div className="relative mx-auto flex min-h-[520px] max-w-[1520px] flex-col justify-end px-5 py-12 sm:px-10 lg:min-h-[600px] lg:px-11 lg:py-14">
          <Link
            to="/discover"
            className="absolute left-5 top-7 flex items-center gap-2 text-xs text-[#D5D2C9] hover:text-[#F3A46F] sm:left-10 lg:left-11"
          >
            <ArrowLeft className="size-4" />
            返回作品库
          </Link>

          <div className="max-w-4xl animate-enter">
            <div className="flex flex-wrap items-center gap-2.5">
              <span className="mono rounded-[6px] bg-[#D96B27] px-2.5 py-1 text-[10px] font-semibold uppercase text-white">
                {isApplication ? "应用" : "游戏"}
              </span>
              <span className="mono rounded-[6px] border border-white/20 bg-white/10 px-2.5 py-1 text-[10px] text-[#F5F3EE]">
                {game.genre}
              </span>
              {game.sourceType === "open_source" && (
                <span className="mono rounded-[6px] bg-[#FAF7F2] px-2.5 py-1 text-[10px] font-semibold text-[#16161A]">
                  开源精选
                </span>
              )}
              {requirement !== "html5" && (
                <span className="mono rounded-[6px] bg-[#EEF4FB] px-2.5 py-1 text-[10px] font-semibold text-[#285A8B]">
                  {requirement === "webgpu" ? "WebGPU" : "WebGL2"}
                </span>
              )}
              {access.unlocked ? (
                <span className="mono inline-flex items-center gap-1 rounded-[6px] bg-[#1F8A5B] px-2.5 py-1 text-[10px] font-semibold text-white">
                  <Unlock className="size-3" />
                  {unlockReasonLabel(access.unlockReason)}
                </span>
              ) : (
                <span className="mono inline-flex items-center gap-1 rounded-[6px] border border-[#D96B27]/70 bg-[#D96B27]/20 px-2.5 py-1 text-[10px] font-semibold text-[#F3A46F]">
                  <Crown className="size-3" />
                  前 30s 免费试玩 · {formatCents(access.singleUnlockPriceCents)} 解锁
                </span>
              )}
              {game.seriesTitle && (
                <Link to="/series" className="text-xs text-[#D5D2C9] hover:text-[#F3A46F]">
                  {game.seriesTitle} · 第 {game.episodeNo} 集
                </Link>
              )}
              {game.parentGameId && (
                parentGame ? (
                  <Link
                    to={`/game/${parentGame.slug}`}
                    data-testid="remix-lineage-badge"
                    className="mono inline-flex items-center gap-1 rounded-[6px] border border-[#F3A46F]/55 bg-[#D96B27]/20 px-2.5 py-1 text-[10px] font-semibold text-[#F3A46F] hover:bg-[#D96B27] hover:text-white"
                  >
                    <GitFork className="size-3" />
                    衍生自：{parentGame.title}
                  </Link>
                ) : (
                  <span
                    data-testid="remix-lineage-badge"
                    className="mono inline-flex items-center gap-1 rounded-[6px] border border-[#F3A46F]/55 bg-[#D96B27]/20 px-2.5 py-1 text-[10px] font-semibold text-[#F3A46F]"
                  >
                    <GitFork className="size-3" />
                    衍生自：原作 #{game.parentGameId}
                  </span>
                )
              )}
            </div>

            <h1 className="display-title mt-5 text-4xl text-[#F5F3EE] sm:text-6xl lg:text-7xl">
              {game.title}
            </h1>
            <p className="mt-5 max-w-2xl text-balance text-base leading-8 text-[#D5D2C9] sm:text-lg">
              {game.tagline}
            </p>
            <div className="mono mt-5 flex flex-wrap gap-x-6 gap-y-2 text-[10px] uppercase tracking-[.08em] text-[#B8B5AD]">
              <span>
                {game.sourceType === "open_source" ? "CURATED BY" : "BY"} {game.creatorName}
              </span>
              <span>{compactNumber(game.plays)} 次体验</span>
              {game.rating > 0 && <span className="text-[#F3A46F]">★ {game.rating.toFixed(1)} / 5</span>}
            </div>

            <div className="mt-8 flex flex-wrap gap-3">
              <Button
                asChild
                size="lg"
                className="h-12 rounded-[10px] bg-[#D96B27] px-7 text-sm font-bold text-white hover:bg-[#C25B1B]"
              >
                <Link to={`/play/${game.slug}`}>
                  <Play className="fill-current" />
                  {isApplication ? "立即 30s 免费试用" : "立即 30s 免费试玩"}
                </Link>
              </Button>
              {!access.unlocked && (
                <Button
                  size="lg"
                  variant="outline"
                  onClick={() => setPaywallOpen(true)}
                  className="h-12 rounded-[10px] border-[#D96B27]/70 bg-[#D96B27]/15 text-[#F5F3EE] hover:bg-[#D96B27] hover:text-white"
                >
                  <Crown className="size-4" />
                  解锁畅玩 / Coplay Pass
                </Button>
              )}
              <Button
                size="lg"
                variant="outline"
                onClick={() => setPromoOpen(true)}
                className="h-12 rounded-[10px] border-white/25 bg-white/10 text-[#F5F3EE] hover:border-[#D96B27] hover:bg-white/15"
              >
                <Film className="size-4 text-[#F3A46F]" />
                一键录 9:16 联名片
              </Button>
              <Button
                size="lg"
                variant="outline"
                data-testid="open-fork-dialog"
                onClick={openForkModal}
                className="h-12 rounded-[10px] border-white/25 bg-white/10 text-[#F5F3EE] hover:border-[#D96B27] hover:bg-white/15"
              >
                <GitFork className="size-4 text-[#F3A46F]" />
                一键 Fork / Remix 二创
              </Button>
              <Button
                variant="outline"
                size="lg"
                className="h-12 rounded-[10px] border-white/25 bg-white/10 text-[#F5F3EE] hover:bg-white/15"
                disabled={favorite.isPending}
                onClick={() => {
                  if (!requireLogin()) favorite.mutate({ gameId: game.id });
                }}
              >
                <Bookmark className={cn(isFavorite && "fill-[#D96B27] text-[#D96B27]")} />
                {isFavorite ? "已收藏" : "收藏"}
              </Button>
              {user?.id !== game.creatorId && (
                <OrderDialog
                  targetType="game"
                  targetId={game.id}
                  targetTitle={game.title}
                  triggerLabel="定制／合作意向"
                  defaultTitle={`关于《${game.title}》的定制合作`}
                  className="h-12 rounded-[10px] border-white/25 bg-white/10 px-5 text-[#F5F3EE] hover:bg-white/15"
                />
              )}
              <Button
                variant="outline"
                size="icon"
                className="size-12 rounded-[10px] border-white/25 bg-white/10 text-[#F5F3EE] hover:bg-white/15"
                onClick={() => void share()}
                aria-label={`分享${isApplication ? "应用" : "游戏"}`}
              >
                <Share2 />
              </Button>
            </div>
          </div>
        </div>
      </section>

      {/* Editorial Paper Content */}
      <div className="page-wrap space-y-12">
        {/* Three-Role Coplay Action Strip */}
        <section className="grid gap-4 md:grid-cols-3">
          <div className="flex flex-col justify-between rounded-[14px] border border-[#E3DDD3] bg-[#FFFFFF] p-5">
            <div>
              <span className="inline-flex items-center gap-1.5 rounded-[6px] bg-[#E4F2EA] px-2.5 py-1 text-[11px] font-semibold text-[#1F8A5B]">
                <ClipboardCheck className="size-3.5" />
                ① 认证试玩官
              </span>
              <h2 className="mt-3 text-lg font-bold text-[#16161A]">60s 真机试玩领悬赏积分</h2>
              <p className="mt-1.5 text-xs leading-6 text-[#55565E]">
                当前已记录真实试玩 <strong className="text-[#16161A]">{access.playtestedSeconds}s / 60s</strong>，支持原生 Canvas2D 截图框选批注 + 四维评分。
              </p>
            </div>
            <Button
              variant="outline"
              onClick={() => openRole("playtester")}
              className="mt-4 w-full rounded-[8px] border-[#C9C2B6]"
            >
              打开试玩官标注评测台
            </Button>
          </div>

          <div className="flex flex-col justify-between rounded-[14px] border border-[#E3DDD3] bg-[#FFFFFF] p-5">
            <div>
              <span className="inline-flex items-center gap-1.5 rounded-[6px] bg-[#FBE9DC] px-2.5 py-1 text-[11px] font-semibold text-[#A84910]">
                <Coins className="size-3.5" />
                ② 里程碑众筹者
              </span>
              <h2 className="mt-3 text-lg font-bold text-[#16161A]">
                {gameCampaign ? gameCampaign.title : "支持本作下一里程碑"}
              </h2>
              <p className="mt-1.5 text-xs leading-6 text-[#55565E]">
                {gameCampaign
                  ? `已筹 ${formatCents(gameCampaign.raisedCents)} / 目标 ${formatCents(gameCampaign.goalCents)}（${gameCampaign.backerCount} 位支持者），支持即自动免试玩墙！`
                  : "查看全站里程碑众筹进度与阶梯回报档位，助力独立创作者持续迭代。"}
              </p>
            </div>
            <Button
              onClick={() => openRole("backer")}
              className="mt-4 w-full rounded-[8px] bg-[#D96B27] text-white hover:bg-[#C25B1B]"
            >
              {gameCampaign ? "查看里程碑并支持" : "查看众筹计划"}
            </Button>
          </div>

          <div className="flex flex-col justify-between rounded-[14px] border border-[#E3DDD3] bg-[#FFFFFF] p-5">
            <div>
              <span className="inline-flex items-center gap-1.5 rounded-[6px] bg-[#EEF4FB] px-2.5 py-1 text-[11px] font-semibold text-[#285A8B]">
                <Handshake className="size-3.5" />
                ③ 开发搭子（10000 bps）
              </span>
              <h2 className="mt-3 text-lg font-bold text-[#16161A]">
                {gameRoles.length > 0 ? `${gameRoles.length} 个共创搭子岗位` : "加入或发布搭子契约"}
              </h2>
              <p className="mt-1.5 text-xs leading-6 text-[#55565E]">
                {gameRoles.length > 0
                  ? `最高提供 ${formatBps(Math.max(...gameRoles.map((r) => r.shareBps)))} 实时基点分成，签约后自动进入复式账本分润。`
                  : "美术、音效、关卡与调优搭子可与主创签订 10000 基点契约实时分账。"}
              </p>
            </div>
            <Button
              variant="outline"
              onClick={() => openRole("partner")}
              className="mt-4 w-full rounded-[8px] border-[#C9C2B6]"
            >
              查看基点分成与入伙
            </Button>
          </div>
        </section>

        <div className="grid gap-10 lg:grid-cols-[1.45fr_.55fr] lg:gap-14">
          <div>
            <section>
              <p className="eyebrow">ABOUT / 关于这一集</p>
              <h2 className="mt-3 text-3xl font-bold tracking-[-.035em] text-[#16161A]">
                这不是视频，你可以亲手{isApplication ? "用" : "玩"}。
              </h2>
              <p className="mt-5 whitespace-pre-wrap text-base leading-8 text-[#55565E]">
                {game.description}
              </p>
              {game.parentGameId && game.remixNote && (
                <div
                  data-testid="remix-note-card"
                  className="mt-6 rounded-[12px] border border-[#F1C5A6] bg-[#FBE9DC]/55 p-4 text-sm text-[#16161A]"
                >
                  <p className="mono flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-[#A84910]">
                    <GitFork className="size-3.5" />
                    REMIX LINEAGE · 衍生血缘与二创改动说明
                  </p>
                  <p className="mt-2 leading-6 text-[#55565E]">{game.remixNote}</p>
                </div>
              )}
              <div className="mt-6 flex flex-wrap gap-2">
                {game.tags
                  .split(/[,，]/)
                  .map((tag) => tag.trim())
                  .filter(Boolean)
                  .map((tag) => (
                    <span
                      key={tag}
                      className="rounded-[6px] border border-[#E3DDD3] bg-[#FFFFFF] px-3 py-1 text-xs text-[#55565E]"
                    >
                      #{tag}
                    </span>
                  ))}
              </div>
            </section>

            {game.sourceType === "open_source" && (
              <section
                aria-label="开源原作与许可证"
                className="mt-8 rounded-[14px] border border-[#B5DFC9] bg-[#E4F2EA]/60 p-6"
              >
                <div className="flex items-start gap-4">
                  <span className="grid size-11 shrink-0 place-items-center rounded-[10px] bg-[#1F8A5B] text-white">
                    <Github className="size-5" />
                  </span>
                  <div>
                    <p className="eyebrow">OPEN SOURCE / 原作与许可</p>
                    <h2 className="mt-1.5 text-2xl font-bold tracking-[-.03em] text-[#16161A]">
                      开源原作，来源可查。
                    </h2>
                  </div>
                </div>
                <p className="mt-4 text-sm leading-7 text-[#55565E]">
                  <strong className="text-[#16161A]">{game.creatorName}</strong> 负责发行策展与运行适配，不是原作作者。原作者为{" "}
                  <strong className="text-[#16161A]">{game.sourceAuthor}</strong>；原作规则、美术与音频保留，修改内容记录在运行包内。
                </p>
                <dl className="mt-5 grid gap-4 sm:grid-cols-2">
                  <div className="border-t border-[#B5DFC9] pt-4">
                    <dt className="flex items-center gap-2 text-xs text-[#55565E]">
                      <Scale className="size-3.5 text-[#1F8A5B]" />
                      开源许可证
                    </dt>
                    <dd className="mono mt-1.5 text-sm font-semibold text-[#16161A]">
                      {game.sourceLicense}
                    </dd>
                  </div>
                  <div className="border-t border-[#B5DFC9] pt-4">
                    <dt className="flex items-center gap-2 text-xs text-[#55565E]">
                      <GitCommitHorizontal className="size-3.5 text-[#1F8A5B]" />
                      固定上游 COMMIT
                    </dt>
                    <dd className="mono mt-1.5 break-all text-xs text-[#16161A]">
                      {game.sourceCommit}
                    </dd>
                  </div>
                </dl>
                {repositoryUrl && (
                  <Button asChild variant="outline" className="mt-5 rounded-[8px] bg-[#FFFFFF]">
                    <a href={repositoryUrl} target="_blank" rel="noreferrer noopener">
                      查看 GitHub 源仓库
                      <ExternalLink />
                    </a>
                  </Button>
                )}
              </section>
            )}

            <section className="section-space">
              <div className="mb-6 flex items-end justify-between">
                <div>
                  <p className="eyebrow">PLAYER NOTES / 用户反馈</p>
                  <h2 className="mt-2 text-3xl font-bold text-[#16161A]">体验完之后，说点真的。</h2>
                </div>
                <span className="mono text-xs text-[#6E6F76]">{reviews.length} 条</span>
              </div>

              <div className="rounded-[14px] border border-[#E3DDD3] bg-[#FFFFFF] p-5 sm:p-6">
                <div className="flex items-center justify-between gap-4">
                  <p className="text-sm font-semibold text-[#16161A]">你的评分</p>
                  <div className="flex gap-1">
                    {[1, 2, 3, 4, 5].map((value) => (
                      <button
                        key={value}
                        onClick={() => setRating(value)}
                        aria-label={`${value} 星`}
                        aria-pressed={rating === value}
                        className="p-1"
                      >
                        <Star
                          className={cn(
                            "size-5",
                            value <= rating ? "fill-[#D96B27] text-[#D96B27]" : "text-[#C9C2B6]",
                          )}
                        />
                      </button>
                    ))}
                  </div>
                </div>
                <Textarea
                  value={comment}
                  onChange={(event) => setComment(event.target.value)}
                  placeholder={
                    isApplication
                      ? "哪里好用？哪里还想再改进？（至少 2 个字）"
                      : "哪里有趣？哪里还想再改进？（至少 2 个字）"
                  }
                  className="mt-4 min-h-24 rounded-[10px] border-[#C9C2B6] bg-[#FAF7F2]"
                  maxLength={2000}
                />
                <div className="mt-4 flex justify-end">
                  <Button
                    className="rounded-[10px] bg-[#D96B27] text-white hover:bg-[#C25B1B]"
                    disabled={comment.trim().length < 2 || review.isPending}
                    onClick={() => {
                      if (!requireLogin()) review.mutate({ gameId: game.id, rating, comment });
                    }}
                  >
                    {review.isPending ? "发布中" : "发布评价"}
                    <ArrowRight />
                  </Button>
                </div>
              </div>

              <div className="mt-5 divide-y divide-[#E3DDD3] rounded-[14px] border border-[#E3DDD3] bg-[#FFFFFF] px-5">
                {reviews.map(({ review: item, userName }) => (
                  <article key={item.id} className="py-5">
                    <div className="flex items-center justify-between gap-4">
                      <div className="flex items-center gap-3">
                        <span className="grid size-8 place-items-center rounded-[8px] bg-[#FBE9DC] text-xs font-bold text-[#A84910]">
                          {(userName || "玩家").slice(0, 1)}
                        </span>
                        <div>
                          <p className="text-sm font-semibold text-[#16161A]">{userName || "匿名玩家"}</p>
                          <p className="mono mt-0.5 text-[10px] text-[#6E6F76]">{formatDate(item.createdAt)}</p>
                        </div>
                      </div>
                      <span className="mono text-xs font-semibold text-[#A84910]">★ {item.rating}.0</span>
                    </div>
                    <p className="mt-3 whitespace-pre-wrap text-sm leading-7 text-[#55565E]">{item.comment}</p>
                  </article>
                ))}
                {!reviews.length && (
                  <p className="py-8 text-center text-sm text-[#6E6F76]">
                    还没有评价。第一条真实反馈，对创作者很重要。
                  </p>
                )}
              </div>
            </section>
          </div>

          <aside className="space-y-6">
            <div className="rounded-[14px] border border-[#E3DDD3] bg-[#FFFFFF] p-6">
              <p className="mono text-[10px] font-semibold tracking-[.12em] text-[#6E6F76]">
                {isApplication ? "HOW TO USE" : "HOW TO PLAY"}
              </p>
              <dl className="mt-5 space-y-5 text-sm">
                {[
                  [Gamepad2, "操作方式", game.controls],
                  [Clock3, isApplication ? "预计用时" : "单局时长", `约 ${game.durationMinutes} 分钟`],
                  [
                    Monitor,
                    "屏幕方向",
                    game.orientation === "portrait"
                      ? "竖屏体验更佳"
                      : game.orientation === "landscape"
                        ? "横屏体验更佳"
                        : "横竖屏均可",
                  ],
                  [CalendarDays, "上架时间", formatDate(game.publishedAt)],
                ].map(([Icon, label, value]) => {
                  const I = Icon as typeof Gamepad2;
                  return (
                    <div key={String(label)} className="flex gap-3">
                      <I className="mt-0.5 size-4 shrink-0 text-[#D96B27]" />
                      <div>
                        <dt className="text-xs text-[#6E6F76]">{String(label)}</dt>
                        <dd className="mt-0.5 font-medium text-[#16161A]">{String(value)}</dd>
                      </div>
                    </div>
                  );
                })}
              </dl>
              {requirement !== "html5" && (
                <div
                  className={cn(
                    "mt-6 rounded-[8px] border-l-2 p-3 text-xs leading-5",
                    !graphics.checked
                      ? "border-[#C9C2B6] bg-[#FAF7F2] text-[#55565E]"
                      : graphics[requirement]
                        ? "border-[#1F8A5B] bg-[#E4F2EA] text-[#16161A]"
                        : "border-[#C87D12] bg-[#FBF3DF] text-[#9A6008]",
                  )}
                  aria-live="polite"
                >
                  <p className="mono text-[9px] font-semibold uppercase">
                    {requirement === "webgpu" ? "WebGPU" : "WebGL2"} CAPABILITY
                  </p>
                  <p className="mt-1.5">
                    {!graphics.checked
                      ? "正在检测当前浏览器与设备……"
                      : graphics[requirement]
                        ? `当前环境已满足 ${requirement === "webgpu" ? "WebGPU 适配器" : "WebGL2"} 要求。`
                        : `当前环境未满足 ${requirement === "webgpu" ? "WebGPU 适配器" : "WebGL2"} 要求，作品可能无法启动。`}
                  </p>
                </div>
              )}
            </div>

            <div className="rounded-[14px] border border-[#E3DDD3] bg-[#FFFFFF] p-6">
              <div className="flex items-center gap-3">
                <span className="grid size-10 place-items-center rounded-[10px] bg-[#D96B27] font-bold text-white">
                  {game.creatorName.slice(0, 1)}
                </span>
                <div>
                  <p className="text-sm font-semibold text-[#16161A]">{game.creatorName}</p>
                  <p className="mt-0.5 text-xs text-[#6E6F76]">
                    {game.sourceType === "open_source" ? "开源发行策展方" : "源创独立开发者"}
                  </p>
                </div>
              </div>
              <p className="mt-4 text-xs leading-6 text-[#55565E]">
                {game.sourceType === "open_source"
                  ? "负责许可核查、运行适配与版本发行；原作作者和许可证以上方来源档案为准。"
                  : "持续更新作品与开发日志。你的体验、试玩官反馈与众筹支持会直接驱动本作进化。"}
              </p>
            </div>

            <Dialog open={complaintOpen} onOpenChange={setComplaintOpen}>
              <DialogTrigger asChild>
                <button className="flex items-center gap-2 text-xs text-[#6E6F76] hover:text-[#C53838]">
                  <Flag className="size-3.5" />
                  投诉侵权、违规或安全问题
                </button>
              </DialogTrigger>
              <DialogContent
                data-surface="paper"
                className="rounded-[14px] border-[#E3DDD3] bg-[#FFFFFF] text-[#16161A]"
              >
                <DialogHeader>
                  <DialogTitle>提交作品投诉</DialogTitle>
                  <DialogDescription>请提供可核查的具体情况，平台会保留处理记录。</DialogDescription>
                </DialogHeader>
                <Select value={reason} onValueChange={setReason}>
                  <SelectTrigger className="w-full rounded-[8px]">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {["侵权或权属问题", "不适龄或违规内容", "恶意代码或安全风险", "虚假宣传", "其他问题"].map(
                      (item) => (
                        <SelectItem key={item} value={item}>
                          {item}
                        </SelectItem>
                      ),
                    )}
                  </SelectContent>
                </Select>
                <Textarea
                  value={detail}
                  onChange={(event) => setDetail(event.target.value)}
                  className="min-h-32 rounded-[8px]"
                  placeholder="请描述具体位置、问题和相关依据（至少 10 个字）"
                />
                <DialogFooter>
                  <Button variant="outline" onClick={() => setComplaintOpen(false)}>
                    取消
                  </Button>
                  <Button
                    variant="destructive"
                    disabled={detail.trim().length < 10 || complain.isPending}
                    onClick={() => {
                      if (!requireLogin()) complain.mutate({ gameId: game.id, reason, detail });
                    }}
                  >
                    提交投诉
                  </Button>
                </DialogFooter>
              </DialogContent>
            </Dialog>
          </aside>
        </div>

        <section className="section-space">
          <div className="mb-6">
            <p className="eyebrow">DEVLOG / 开发日志</p>
            <h2 className="mt-2 text-3xl font-bold text-[#16161A]">作品背后的生长记录</h2>
          </div>
          {devlogs.length ? (
            <div className="divide-y divide-[#E3DDD3] rounded-[14px] border border-[#E3DDD3] bg-[#FFFFFF] px-6">
              {devlogs.map((log, index) => (
                <article key={log.id} className="grid gap-4 py-6 md:grid-cols-[120px_1fr]">
                  <div>
                    <span className="mono text-xs font-semibold text-[#A84910]">
                      LOG {String(devlogs.length - index).padStart(2, "0")}
                    </span>
                    <p className="mono mt-1.5 text-[10px] text-[#6E6F76]">{formatDate(log.createdAt)}</p>
                  </div>
                  <div>
                    <h3 className="text-lg font-semibold text-[#16161A]">{log.title}</h3>
                    <p className="mt-2.5 whitespace-pre-wrap text-sm leading-7 text-[#55565E]">
                      {log.content}
                    </p>
                  </div>
                </article>
              ))}
            </div>
          ) : (
            <EmptyState
              title="作者还没有公开日志"
              description="下一次机制调整、角色变化与版本进展会记录在这里。"
            />
          )}
        </section>

        <CommunityBoard targetType="game" targetId={game.id} targetTitle={game.title} />

        {related.length > 0 && (
          <section className="section-space">
            <div className="mb-6">
              <p className="eyebrow">NEXT / 接着体验</p>
              <h2 className="mt-2 text-3xl font-bold text-[#16161A]">你可能也喜欢</h2>
            </div>
            <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-4">
              {related.map((item, index) => (
                <GameCard key={item.id} game={item} index={index} />
              ))}
            </div>
          </section>
        )}
      </div>

      <TrialPaywallModal
        open={paywallOpen}
        onOpenChange={setPaywallOpen}
        gameId={game.id}
        gameTitle={game.title}
        access={access}
        elapsedSeconds={access.playtestedSeconds}
        onUnlocked={() => {
          void accessQuery.refetch();
        }}
      />

      <PromoClipDrawer open={promoOpen} onOpenChange={setPromoOpen} game={game} />

      <CoplayRoleDrawer
        open={roleDrawerOpen}
        onOpenChange={setRoleDrawerOpen}
        game={game}
        initialTab={roleDrawerTab}
        sessionSeconds={access.playtestedSeconds}
      />

      {/* Fork / Remix Dialog */}
      <Dialog open={forkOpen} onOpenChange={setForkOpen}>
        <DialogContent
          data-surface="paper"
          data-testid="fork-game-dialog"
          className="rounded-[14px] border-[#E3DDD3] bg-[#FAF7F2] text-[#16161A] sm:max-w-lg"
        >
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-xl font-bold text-[#16161A]">
              <GitFork className="size-5 text-[#D96B27]" />
              基于《{game.title}》一键 Fork / Remix 二创
            </DialogTitle>
            <DialogDescription className="text-xs leading-6 text-[#55565E]">
              复制本作的基础配置与运行包版本作为起点，自动记录衍生血缘关系（<code className="mono">parentGameId</code>），创建后直接进入创作者工作台继续迭代。
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div>
              <Label className="text-xs text-[#55565E]">新衍生作品标题</Label>
              <Input
                value={forkTitle}
                onChange={(e) => setForkTitle(e.target.value)}
                placeholder="例如：霓虹弹珠 · 赛博重力模式"
                className="mt-1.5 h-10 rounded-[8px] border-[#C9C2B6] bg-[#FFFFFF]"
              />
            </div>
            <div>
              <Label className="text-xs text-[#55565E]">一句话卖点</Label>
              <Input
                value={forkTagline}
                onChange={(e) => setForkTagline(e.target.value)}
                placeholder="说明你这一版最爽的玩法改动"
                className="mt-1.5 h-10 rounded-[8px] border-[#C9C2B6] bg-[#FFFFFF]"
              />
            </div>
            <div>
              <Label className="text-xs text-[#55565E]">二创改动说明（remixNote，将公开展示于作品血缘卡）</Label>
              <Textarea
                value={forkRemixNote}
                onChange={(e) => setForkRemixNote(e.target.value)}
                placeholder="例如：保留原作物理引擎，新增双倍重力关卡、全新像素皮肤与触控震动反馈…"
                className="mt-1.5 min-h-24 rounded-[8px] border-[#C9C2B6] bg-[#FFFFFF]"
              />
            </div>
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setForkOpen(false)}>
              取消
            </Button>
            <Button
              type="button"
              disabled={forkGame.isPending}
              onClick={() => void handleForkSubmit()}
              className="rounded-[10px] bg-[#D96B27] font-semibold text-white hover:bg-[#C25B1B]"
            >
              {forkGame.isPending ? <LoaderCircle className="size-4 animate-spin" /> : <GitFork className="size-4" />}
              创建二创分支并进入 Studio
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
