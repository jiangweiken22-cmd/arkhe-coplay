import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router";
import {
  ArrowDown,
  ArrowUpRight,
  Bookmark,
  Check,
  ChevronDown,
  ChevronUp,
  Clock3,
  Crown,
  Film,
  Gamepad2,
  Heart,
  Info,
  LayoutGrid,
  LoaderCircle,
  Lock,
  Mouse,
  Play,
  Radio,
  RotateCcw,
  Share2,
  Smartphone,
  Square,
  Timer,
  Unlock,
  Upload,
  Users,
  Volume2,
  VolumeX,
  WifiOff,
  Zap,
} from "lucide-react";
import { toast } from "sonner";
import { trpc } from "@/providers/trpc";
import { useAuth } from "@/hooks/useAuth";
import type { CatalogGame } from "@/lib/types";
import { compactNumber, formatDuration } from "@/lib/format";
import { cn } from "@/lib/utils";
import { BrandMark } from "@/components/BrandMark";
import { LoginDialog } from "@/components/LoginDialog";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useExperienceSession } from "@/hooks/useExperienceSession";
import { ErrorState } from "@/components/PageStates";
import { HighlightReelPreview } from "@/components/coplay/HighlightReelPreview";
import { TouchControlOverlay } from "@/components/coplay/TouchControlOverlay";
import { TrialPaywallModal } from "@/components/coplay/TrialPaywallModal";
import { PromoClipDrawer } from "@/components/coplay/PromoClipDrawer";
import { CoplayRoleDrawer } from "@/components/coplay/CoplayRoleDrawer";
import { formatCents, unlockReasonLabel } from "@/lib/coplay-client";

type KindFilter = "all" | "game" | "application";
const kindLabels: Record<KindFilter, string> = { all: "全部", game: "游戏", application: "应用" };

export default function Home() {
  const { user } = useAuth();
  const [params, setParams] = useSearchParams();
  const requestedKind = params.get("kind");
  const kind: KindFilter = requestedKind === "game" || requestedKind === "application" ? requestedKind : "all";
  const query = trpc.catalog.list.useQuery({ sort: "new", kind: kind === "all" ? undefined : kind });
  const libraryQuery = trpc.player.library.useQuery(undefined, {
    enabled: Boolean(user),
    retry: false,
    staleTime: 30_000,
  });
  const favoriteIds = useMemo(
    () => new Set((libraryQuery.data?.favorites ?? []).map((item) => item.id)),
    [libraryQuery.data],
  );
  const games = useMemo(() => query.data ?? [], [query.data]);
  const [activeIndex, setActiveIndex] = useState(0);
  const [introSlug, setIntroSlug] = useState<string | null>(null);
  const [runRequest, setRunRequest] = useState<{ slug: string; nonce: number } | null>(null);
  const [autoLaunchEnabled, setAutoLaunchEnabled] = useState(true);
  const [activeSlideRunning, setActiveSlideRunning] = useState(false);
  const [muted, setMuted] = useState(false);

  const consumeRunRequest = useCallback((slug: string) => {
    setRunRequest((current) => (current?.slug === slug ? null : current));
  }, []);

  const feedRef = useRef<HTMLElement>(null);
  const activeRef = useRef(activeIndex);
  const gamesRef = useRef(games);
  const initializedRef = useRef(false);
  const pendingFirstRef = useRef(false);
  const scrollFrameRef = useRef(0);
  const programmaticTargetRef = useRef<number | null>(null);
  const introOpen = Boolean(introSlug);
  const activeGame = games[activeIndex] ?? games[0];
  const nextGame = games[activeIndex + 1];
  const reducedMotion = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  useEffect(() => {
    document.title = "源创 · ArkheCoplay｜刷到即玩 · 众创游戏与微应用飞轮";
    document.documentElement.setAttribute("data-surface", "stage");
    document.body.style.background = "#111113";
    document.body.style.color = "#F5F3EE";
    return () => {
      document.documentElement.setAttribute("data-surface", "paper");
      document.body.style.background = "#FAF7F2";
      document.body.style.color = "#16161A";
    };
  }, []);

  useEffect(() => {
    activeRef.current = activeIndex;
    setActiveSlideRunning(false);
  }, [activeIndex]);
  useEffect(() => {
    gamesRef.current = games;
  }, [games]);

  // Neighbor prefetch for activeIndex and activeIndex + 1 (zero white flash)
  useEffect(() => {
    const targets = [activeGame, nextGame].filter(Boolean) as CatalogGame[];
    const links: HTMLLinkElement[] = [];
    for (const item of targets) {
      if (item.currentVersionId) {
        const link = document.createElement("link");
        link.rel = "prefetch";
        link.href = `/api/runtime/${item.currentVersionId}/index.html`;
        document.head.appendChild(link);
        links.push(link);
      }
      if (item.coverUrl) {
        const preload = new Image();
        preload.src = item.coverUrl;
      }
    }
    return () => {
      links.forEach((l) => l.remove());
    };
  }, [activeGame, nextGame]);

  const updateProjectUrl = useCallback(
    (game: CatalogGame | undefined) => {
      if (!game) return;
      setParams(
        (current) => {
          const next = new URLSearchParams(current);
          next.set("project", game.slug);
          if (kind === "all") next.delete("kind");
          else next.set("kind", kind);
          return next;
        },
        { replace: true },
      );
    },
    [kind, setParams],
  );

  const goTo = useCallback(
    (index: number) => {
      const list = gamesRef.current;
      if (!list.length) return;
      const next = Math.max(0, Math.min(index, list.length - 1));
      const node = feedRef.current;
      setActiveSlideRunning(false);
      programmaticTargetRef.current = next;
      setActiveIndex(next);
      activeRef.current = next;
      updateProjectUrl(list[next]);
      if (node) {
        node.style.scrollSnapType = "none";
        node.scrollTo({ top: node.scrollTop, behavior: "auto" });
        node.scrollTo({ top: next * node.clientHeight, behavior: reducedMotion() ? "auto" : "smooth" });
      }
    },
    [updateProjectUrl],
  );
  const goToRef = useRef(goTo);
  useEffect(() => {
    goToRef.current = goTo;
  }, [goTo]);

  useEffect(() => {
    if (!games.length) return;
    const requested = initializedRef.current && !pendingFirstRef.current ? null : params.get("project");
    const requestedIndex = requested ? games.findIndex((game) => game.slug === requested) : -1;
    const next = pendingFirstRef.current
      ? 0
      : requestedIndex >= 0
        ? requestedIndex
        : Math.min(activeRef.current, games.length - 1);
    initializedRef.current = true;
    pendingFirstRef.current = false;
    programmaticTargetRef.current = null;
    setActiveIndex(next);
    activeRef.current = next;
    updateProjectUrl(games[next]);
    const frame = requestAnimationFrame(() => {
      const node = feedRef.current;
      if (node) {
        node.style.scrollSnapType = "";
        node.scrollTo({ top: next * node.clientHeight, behavior: "auto" });
      }
    });
    return () => cancelAnimationFrame(frame);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query.data, kind]);

  useEffect(() => {
    const node = feedRef.current;
    if (!node) return;
    const onScroll = () => {
      cancelAnimationFrame(scrollFrameRef.current);
      scrollFrameRef.current = requestAnimationFrame(() => {
        const height = Math.max(1, node.clientHeight);
        const slides = node.querySelectorAll<HTMLElement>("[data-feed-slide]");
        slides.forEach((slide) => {
          const distance = (slide.offsetTop - node.scrollTop) / height;
          slide.style.setProperty("--feed-shift", String(Math.max(-1, Math.min(1, distance))));
        });
        const target = programmaticTargetRef.current;
        if (target !== null) {
          if (Math.abs(node.scrollTop / height - target) > 0.08) return;
          programmaticTargetRef.current = null;
          node.style.scrollSnapType = "";
        }
        const next = Math.max(0, Math.min(Math.round(node.scrollTop / height), gamesRef.current.length - 1));
        if (next !== activeRef.current && gamesRef.current[next]) {
          activeRef.current = next;
          setActiveIndex(next);
          updateProjectUrl(gamesRef.current[next]);
        }
      });
    };
    node.addEventListener("scroll", onScroll, { passive: true });
    onScroll();
    return () => {
      node.removeEventListener("scroll", onScroll);
      cancelAnimationFrame(scrollFrameRef.current);
    };
  }, [query.data, updateProjectUrl]);

  // Wheel navigation: automatically locked when activeSlideRunning === true so players never accidentally scroll away!
  useEffect(() => {
    const node = feedRef.current;
    if (!node) return;
    let locked = false;
    let accumulated = 0;
    let unlock = 0;
    const onWheel = (event: WheelEvent) => {
      if (introOpen || activeSlideRunning || event.ctrlKey || Math.abs(event.deltaY) < 4) return;
      event.preventDefault();
      if (locked) return;
      accumulated += event.deltaY;
      if (Math.abs(accumulated) < 28) return;
      const direction = accumulated > 0 ? 1 : -1;
      accumulated = 0;
      goToRef.current(activeRef.current + direction);
      locked = true;
      window.clearTimeout(unlock);
      unlock = window.setTimeout(() => {
        locked = false;
      }, reducedMotion() ? 80 : 620);
    };
    node.addEventListener("wheel", onWheel, { passive: false });
    return () => {
      node.removeEventListener("wheel", onWheel);
      window.clearTimeout(unlock);
    };
  }, [introOpen, activeSlideRunning, query.data]);

  // Keyboard navigation: locked while sandbox is actively running so arrow keys control the game!
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (introOpen || activeSlideRunning || event.altKey || event.ctrlKey || event.metaKey) return;
      const target = event.target as HTMLElement | null;
      if (target?.closest("input, textarea, select, [contenteditable=true], [role=dialog]")) return;
      let next: number | null = null;
      if (event.key === "ArrowDown" || event.key === "PageDown") next = activeRef.current + 1;
      if (event.key === "ArrowUp" || event.key === "PageUp") next = activeRef.current - 1;
      if (event.key === "Home") next = 0;
      if (event.key === "End") next = gamesRef.current.length - 1;
      if (next === null) return;
      event.preventDefault();
      goToRef.current(next);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [introOpen, activeSlideRunning]);

  const changeKind = (nextKind: KindFilter) => {
    pendingFirstRef.current = true;
    programmaticTargetRef.current = null;
    setActiveSlideRunning(false);
    setActiveIndex(0);
    activeRef.current = 0;
    const next = new URLSearchParams(params);
    if (nextKind === "all") next.delete("kind");
    else next.set("kind", nextKind);
    next.delete("project");
    setParams(next, { replace: true });
    if (feedRef.current) {
      feedRef.current.style.scrollSnapType = "";
      feedRef.current.scrollTo({ top: 0, behavior: "auto" });
    }
  };

  return (
    <div
      data-surface="stage"
      className={cn("discovery-shell", activeSlideRunning && "has-running-slide")}
    >
      <a href="#discovery-feed" className="discovery-skip">
        跳到作品内容
      </a>
      <header className="discovery-header">
        <BrandMark surface="stage" className="discovery-brand" />
        <div className="flex items-center justify-center gap-2">
          <nav className="discovery-filters" aria-label="作品类型筛选">
            {(Object.keys(kindLabels) as KindFilter[]).map((item) => (
              <button
                key={item}
                type="button"
                data-kind={item}
                aria-pressed={kind === item}
                onClick={() => changeKind(item)}
              >
                {kindLabels[item]}
              </button>
            ))}
          </nav>
          <button
            type="button"
            data-testid="auto-launch-toggle"
            aria-pressed={autoLaunchEnabled}
            onClick={() => setAutoLaunchEnabled((v) => !v)}
            title="停留 1.8 秒自动秒切进入沙箱真机"
            className={cn(
              "hidden h-10 items-center gap-1.5 rounded-full border px-3 text-[11px] font-semibold backdrop-blur-md transition-colors md:inline-flex",
              autoLaunchEnabled
                ? "border-[#D96B27]/70 bg-[#D96B27]/20 text-[#F3A46F]"
                : "border-white/15 bg-[#111113]/80 text-[#B8B5AD] hover:text-white",
            )}
          >
            <Zap className="size-3.5" />
            <span>{autoLaunchEnabled ? "自动秒切：开" : "自动秒切：关"}</span>
          </button>
        </div>
        <nav className="discovery-links" aria-label="快捷入口">
          <Link to="/coplay">
            <Users />
            共创飞轮
          </Link>
          <Link to="/discover">
            <LayoutGrid />
            全部作品
          </Link>
          <Link to="/studio">
            <Upload />
            发布作品
          </Link>
          <LoginDialog compactTrigger />
        </nav>
      </header>

      <main
        id="discovery-feed"
        ref={feedRef}
        className={cn("discovery-feed", activeSlideRunning && "is-scroll-locked")}
        aria-label="纵向滑动高光发现流"
        tabIndex={-1}
        onTouchStart={() => {
          if (activeSlideRunning) return;
          programmaticTargetRef.current = null;
          if (feedRef.current) feedRef.current.style.scrollSnapType = "";
        }}
      >
        {query.isLoading && (
          <div className="discovery-message">
            <LoaderCircle className="animate-spin" />
            <p>正在准备源创高光实机流</p>
          </div>
        )}
        {query.error && (
          <div className="discovery-message">
            <ErrorState message={query.error.message} retry={() => void query.refetch()} />
          </div>
        )}
        {!query.isLoading && !query.error && !games.length && (
          <div className="discovery-message">
            <Gamepad2 />
            <h1>这个分类还没有作品</h1>
            <p>切换到全部，继续刷高光即玩流。</p>
            <Button onClick={() => changeKind("all")}>查看全部</Button>
          </div>
        )}
        {games.map((game, index) => (
          <FeedSlide
            key={game.id}
            game={game}
            index={index}
            total={games.length}
            active={index === activeIndex && !introOpen}
            autoLaunchEnabled={autoLaunchEnabled}
            muted={muted}
            onToggleMute={() => setMuted((prev) => !prev)}
            initialFavorite={favoriteIds.has(game.id)}
            runSignal={runRequest?.slug === game.slug && index === activeIndex ? runRequest.nonce : 0}
            onRunConsumed={consumeRunRequest}
            onRunningChange={(running) => {
              if (index === activeRef.current) setActiveSlideRunning(running);
            }}
            onDetails={() => setIntroSlug(game.slug)}
            onPrevSlide={() => goTo(index - 1)}
            onNextSlide={() => goTo(index + 1)}
          />
        ))}
      </main>

      {games.length > 0 && (
        <div className="discovery-pagination" aria-label="发现流导航">
          <button
            type="button"
            onClick={() => goTo(activeIndex - 1)}
            disabled={activeIndex === 0}
            aria-label="上一个项目"
          >
            <ChevronUp />
          </button>
          <span data-testid="feed-position">
            <strong>{String(activeIndex + 1).padStart(2, "0")}</strong> /{" "}
            {String(games.length).padStart(2, "0")}
          </span>
          <button
            type="button"
            onClick={() => goTo(activeIndex + 1)}
            disabled={activeIndex === games.length - 1}
            aria-label="下一个项目"
          >
            <ChevronDown />
          </button>
        </div>
      )}

      {games.length > 1 && !activeSlideRunning && (
        <div className="discovery-hint">
          <Mouse />
          <span>滑动 / 滚轮 / ↑↓ 刷流 · 停留 1.8s 秒切真机</span>
          <ArrowDown />
        </div>
      )}

      {introSlug && (
        <ProjectIntro
          slug={introSlug}
          fallback={games.find((game) => game.slug === introSlug)}
          onClose={() => setIntroSlug(null)}
          onStart={() => {
            const slug = introSlug;
            setIntroSlug(null);
            setRunRequest((current) => ({ slug, nonce: (current?.nonce ?? 0) + 1 }));
          }}
        />
      )}
      {activeGame && (
        <span className="sr-only" aria-live="polite">
          当前项目：{activeGame.title}，第 {activeIndex + 1} 个，共 {games.length} 个
        </span>
      )}
    </div>
  );
}

function readLikedGame(gameId: number): boolean {
  try {
    const raw = localStorage.getItem("arkhe:feed:likes");
    if (!raw) return false;
    const ids = JSON.parse(raw) as number[];
    return Array.isArray(ids) && ids.includes(gameId);
  } catch {
    return false;
  }
}

function writeLikedGame(gameId: number, nextLiked: boolean) {
  try {
    const raw = localStorage.getItem("arkhe:feed:likes");
    const parsed = raw ? (JSON.parse(raw) as number[]) : [];
    const set = new Set(Array.isArray(parsed) ? parsed : []);
    if (nextLiked) set.add(gameId);
    else set.delete(gameId);
    localStorage.setItem("arkhe:feed:likes", JSON.stringify([...set]));
  } catch {
    // ignore storage errors
  }
}

function FeedSlide({
  game,
  index,
  total,
  active,
  autoLaunchEnabled,
  muted,
  onToggleMute,
  initialFavorite,
  runSignal,
  onRunConsumed,
  onRunningChange,
  onDetails,
  onPrevSlide,
  onNextSlide,
}: {
  game: CatalogGame;
  index: number;
  total: number;
  active: boolean;
  autoLaunchEnabled: boolean;
  muted: boolean;
  onToggleMute: () => void;
  initialFavorite: boolean;
  runSignal: number;
  onRunConsumed: (slug: string) => void;
  onRunningChange: (running: boolean) => void;
  onDetails: () => void;
  onPrevSlide: () => void;
  onNextSlide: () => void;
}) {
  const { user } = useAuth();
  const utils = trpc.useUtils();
  const session = useExperienceSession(game, active);
  const {
    launched,
    loaded,
    elapsed,
    completed,
    frameKey,
    runtimeError,
    iframeRef,
    launch,
    access,
    trialBlocked,
    trialRemainingSeconds,
    paywallDismissed,
    setPaywallDismissed,
    sendVirtualInput,
    sendMute,
    refetchAccess,
    sessionId,
  } = session;

  const [paywallManualOpen, setPaywallManualOpen] = useState(false);
  const [promoOpen, setPromoOpen] = useState(false);
  const [roleDrawerOpen, setRoleDrawerOpen] = useState(false);
  const [loginOpen, setLoginOpen] = useState(false);
  const [liked, setLiked] = useState(() => readLikedGame(game.id));
  const [favorited, setFavorited] = useState(initialFavorite);

  useEffect(() => {
    setFavorited(initialFavorite);
  }, [initialFavorite]);

  const toggleFavorite = trpc.player.toggleFavorite.useMutation({
    onSuccess: async (result) => {
      setFavorited(result.favorite);
      await utils.player.library.invalidate();
      toast.success(result.favorite ? `已收藏《${game.title}》到作品库` : "已取消收藏");
    },
    onError: (error) => {
      toast.error(error.message);
    },
  });

  useEffect(() => {
    if (launched && loaded) {
      sendMute(muted);
    }
  }, [launched, loaded, muted, sendMute]);

  const likeCount = Math.max(1, game.effectivePlays + game.reviewCount) + (liked ? 1 : 0);

  const handleToggleLike = () => {
    const next = !liked;
    setLiked(next);
    writeLikedGame(game.id, next);
  };

  const handleToggleFavorite = () => {
    if (!user) {
      setLoginOpen(true);
      return;
    }
    toggleFavorite.mutate({ gameId: game.id });
  };

  const consumedRunRef = useRef(0);
  useEffect(() => {
    if (!active || runSignal <= 0 || consumedRunRef.current === runSignal) return;
    consumedRunRef.current = runSignal;
    onRunConsumed(game.slug);
    void launch();
  }, [active, runSignal, game.slug, onRunConsumed, launch]);

  useEffect(() => {
    if (active) onRunningChange(launched);
  }, [active, launched, onRunningChange]);

  const paywallOpen = (trialBlocked && !paywallDismissed) || paywallManualOpen;
  const typeLabel = game.contentKind === "application" ? "应用" : "游戏";

  return (
    <section
      className={cn("discovery-slide", active && "is-active", launched && "is-running")}
      data-feed-slide
      data-project={game.slug}
      aria-label={`${index + 1} / ${total}：${game.title}`}
    >
      <div className="discovery-meta">
        <div className="discovery-index">
          <span>{String(index + 1).padStart(2, "0")}</span>
          <span>
            {typeLabel} / {game.genre}
          </span>
        </div>

        <div className="discovery-meta-main">
          <p className="discovery-series">{game.seriesTitle || "源创独立共创作品"}</p>
          <h1>{game.title}</h1>
          <p className="discovery-tagline">{game.tagline}</p>
          <p className="discovery-creator">BY {game.creatorName}</p>
          <div className="discovery-stats">
            <span>{compactNumber(game.plays)} 次启动</span>
            <span>约 {game.durationMinutes} 分钟</span>
            {game.rating > 0 && <span>★ {game.rating.toFixed(1)}</span>}
          </div>

          {/* Access / Trial Status Pill */}
          <div className="mt-4 flex flex-wrap items-center gap-2">
            {access.unlocked ? (
              <span className="mono inline-flex items-center gap-1.5 rounded-full border border-[#1F8A5B]/50 bg-[#1F8A5B]/15 px-3 py-1 text-[11px] font-medium text-[#7EE0B0]">
                <Unlock className="size-3.5" />
                {unlockReasonLabel(access.unlockReason)}
              </span>
            ) : (
              <button
                type="button"
                onClick={() => setPaywallManualOpen(true)}
                className="mono inline-flex items-center gap-1.5 rounded-full border border-[#D96B27]/60 bg-[#D96B27]/15 px-3 py-1 text-[11px] font-medium text-[#F3A46F] transition-colors hover:bg-[#D96B27] hover:text-white"
              >
                <Crown className="size-3.5" />
                {launched
                  ? `免费试玩倒计时 ${trialRemainingSeconds}s · 解锁 ${formatCents(access.singleUnlockPriceCents)}`
                  : `前 ${access.freeTrialSeconds}s 免费试玩 · 解锁 ${formatCents(access.singleUnlockPriceCents)}`}
              </button>
            )}
          </div>

          {!launched ? (
            <div className="discovery-primary-actions">
              <Button
                size="lg"
                data-testid="start-experience"
                disabled={!active || session.startPending}
                onClick={() => void session.launch()}
                className="bg-[#D96B27] font-semibold text-white hover:bg-[#C25B1B]"
              >
                {session.startPending ? (
                  <LoaderCircle className="animate-spin" />
                ) : (
                  <Play className="fill-current" />
                )}
                {session.startPending
                  ? "正在秒切真机…"
                  : game.contentKind === "application"
                    ? "秒切打开应用"
                    : "秒切即玩"}
              </Button>
              <Button
                size="lg"
                variant="outline"
                onClick={() => setRoleDrawerOpen(true)}
                className="border-white/20 bg-white/5 text-[#F5F3EE] hover:border-[#D96B27] hover:bg-white/10"
              >
                <Users className="size-4 text-[#D96B27]" />
                三角色共创
              </Button>
              <Button
                size="lg"
                variant="outline"
                onClick={onDetails}
                className="border-white/20 bg-white/5 text-[#F5F3EE] hover:bg-white/10"
              >
                <Info />
                详情
              </Button>
            </div>
          ) : (
            <div className="discovery-primary-actions">
              <span
                data-testid="sandbox-running-status"
                className="inline-flex min-h-[46px] items-center gap-2 rounded-[10px] border border-[#1F8A5B]/60 bg-[#1F8A5B]/20 px-4 text-sm font-semibold text-[#7EE0B0]"
              >
                <Radio className="size-4 animate-pulse" />
                {loaded ? "真机运行中" : "真机加载中…"}
              </span>
              <Button
                size="lg"
                variant="outline"
                onClick={session.stop}
                className="border-[#D96B27]/60 bg-[#D96B27]/15 text-[#F5F3EE] hover:bg-[#D96B27] hover:text-white"
              >
                <Square className="size-4" />
                退出试玩 · 继续刷流
              </Button>
              <Button
                size="lg"
                variant="outline"
                onClick={() => setPromoOpen(true)}
                className="border-white/20 bg-white/5 text-[#F5F3EE] hover:border-[#D96B27]"
              >
                <Film className="size-4 text-[#D96B27]" />
                录 9:16 联名片
              </Button>
            </div>
          )}
        </div>

        <div className="discovery-meta-foot">
          <span>30s 免费试玩 · 免下载</span>
          <span>10000 基点实时分账</span>
          <span>原生 9:16 录屏</span>
        </div>
      </div>

      <div className="discovery-stage">
        {/* Highlight Reel Preview (also acts as zero-white-flash mask while iframe boots) */}
        <HighlightReelPreview
          game={game}
          active={active && !promoOpen && !roleDrawerOpen && !paywallOpen}
          autoLaunchEnabled={autoLaunchEnabled}
          launched={launched}
          loaded={loaded}
          onLaunch={() => void session.launch()}
          index={index}
        />

        <div className="discovery-stage-label">
          <span>
            {typeLabel} · {game.genre}
          </span>
          <span>源创 · ARKHE SELECTION</span>
        </div>

        <div className="discovery-mobile-copy">
          <p>{game.seriesTitle || "独立作品"}</p>
          <h2>{game.title}</h2>
          <span>{game.tagline}</span>
        </div>

        {/* Live Sandbox Runtime */}
        {launched && (
          <div className="discovery-runtime">
            {/* Dedicated non-occluding top sandbox control bar */}
            <div className="relative z-20 flex h-12 shrink-0 items-center justify-between gap-2 border-b border-white/10 bg-[#141417] px-3">
              <div className="flex min-w-0 items-center gap-2">
                <button
                  type="button"
                  data-testid="exit-play-scroll-pill"
                  onClick={session.stop}
                  className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full border border-white/20 bg-[#19191C] px-3 text-xs font-semibold text-[#F5F3EE] transition-colors hover:border-[#D96B27] hover:bg-[#D96B27]"
                >
                  <Square className="size-3 fill-current" />
                  <span className="sm:hidden">退出试玩</span>
                  <span className="hidden sm:inline">退出试玩 · 继续上下刷流</span>
                </button>
                <div className="hidden items-center gap-1 sm:flex">
                  <button
                    type="button"
                    disabled={index === 0}
                    onClick={onPrevSlide}
                    className="grid size-8 place-items-center rounded-full border border-white/15 bg-[#19191C] text-[#F5F3EE] disabled:opacity-30 hover:border-[#D96B27]"
                    aria-label="切到上一款作品"
                  >
                    <ChevronUp className="size-4" />
                  </button>
                  <button
                    type="button"
                    disabled={index === total - 1}
                    onClick={onNextSlide}
                    className="grid size-8 place-items-center rounded-full border border-white/15 bg-[#19191C] text-[#F5F3EE] disabled:opacity-30 hover:border-[#D96B27]"
                    aria-label="切到下一款作品"
                  >
                    <ChevronDown className="size-4" />
                  </button>
                </div>
              </div>

              <div className="relative flex shrink-0 items-center gap-2">
                <div className="relative">
                  <TouchControlOverlay
                    onInput={sendVirtualInput}
                    className="max-sm:[&>span]:hidden"
                  />
                </div>
                {access.unlocked ? (
                  <span className="mono inline-flex h-8 items-center gap-1.5 rounded-full border border-[#1F8A5B]/50 bg-[#1F8A5B]/15 px-3 text-[11px] font-semibold text-[#7EE0B0]">
                    <Unlock className="size-3.5" />
                    已畅玩解锁
                  </span>
                ) : (
                  <button
                    type="button"
                    onClick={() => setPaywallManualOpen(true)}
                    data-testid="trial-countdown-badge"
                    className="mono inline-flex h-8 items-center gap-1.5 rounded-full border border-[#D96B27]/70 bg-[#D96B27]/15 px-3 text-[11px] font-semibold text-[#F3A46F] hover:bg-[#D96B27] hover:text-white"
                  >
                    <Timer className="size-3.5" />
                    免费试玩 {trialRemainingSeconds}s
                  </button>
                )}
              </div>
            </div>

            <div className="relative min-h-0 flex-1">
              {!loaded && !runtimeError && (
                <div className="discovery-loading">
                  <LoaderCircle className="size-7 animate-spin" />
                  <span className="text-xs font-medium">正在无白屏切换至隔离沙箱真机…</span>
                </div>
              )}

              {runtimeError ? (
                <div className="discovery-runtime-error">
                  <WifiOff />
                  <h2>资源加载失败</h2>
                  <p>请检查网络，或重新加载当前版本。</p>
                  <Button onClick={session.replay}>重新加载</Button>
                </div>
              ) : (
                <iframe
                  key={frameKey}
                  ref={iframeRef}
                  data-testid="runtime-frame"
                  src={`/api/runtime/${game.currentVersionId}/index.html`}
                  title={`${game.title}${typeLabel}运行区域`}
                  sandbox="allow-scripts allow-pointer-lock"
                  allow="fullscreen; gamepad; autoplay"
                  style={{ opacity: loaded ? 1 : 0 }}
                  onLoad={() => session.setLoaded(true)}
                  onError={() => session.setRuntimeError(true)}
                />
              )}
            </div>

            {/* 30s Trial Pause Scrim if blocked and user closed modal */}
            {trialBlocked && (
              <div className="absolute inset-0 z-20 flex flex-col items-center justify-center gap-4 bg-[#111113]/85 px-6 text-center backdrop-blur-md">
                <span className="grid size-14 place-items-center rounded-full bg-[#D96B27]/20 text-[#D96B27]">
                  <Lock className="size-7" />
                </span>
                <h2 className="text-xl font-bold text-[#F5F3EE]">
                  30 秒免费试玩已结束，游戏进度已暂停保存
                </h2>
                <p className="max-w-md text-xs leading-6 text-[#B8B5AD]">
                  支持单作 {formatCents(access.singleUnlockPriceCents)} 永久解锁或开通 Coplay Pass（{formatCents(access.passMonthlyPriceCents)}/30天），实时按 10000 基点拆给主创与搭子。
                </p>
                <div className="flex flex-wrap justify-center gap-2.5">
                  <Button
                    onClick={() => {
                      setPaywallDismissed(false);
                      setPaywallManualOpen(true);
                    }}
                    className="rounded-[10px] bg-[#D96B27] font-semibold text-white hover:bg-[#C25B1B]"
                  >
                    <Unlock className="size-4" />
                    打开透明分账收银台解锁
                  </Button>
                  <Button
                    variant="outline"
                    onClick={session.stop}
                    className="rounded-[10px] border-white/20 bg-white/5 text-[#F5F3EE]"
                  >
                    退出试玩继续刷下一款
                  </Button>
                </div>
              </div>
            )}

            <div className="discovery-runtime-status">
              <span className={cn("status-chip", elapsed >= 30 && "is-effective")}>
                <Timer />
                {formatDuration(elapsed)} ·{" "}
                {elapsed >= 60
                  ? "已达 60s 试玩官资格"
                  : elapsed >= 30
                    ? `已有效体验（再玩 ${60 - elapsed}s 领试玩官积分）`
                    : `再体验 ${Math.max(0, 30 - elapsed)}s 计为有效`}
              </span>
              <span className="status-chip">
                {game.contentKind === "application" ? "应用沙箱运行中（滚轮已锁定）" : "真机沙箱运行中（滚轮已锁定）"}
              </span>
            </div>

            {completed && (
              <div className="discovery-complete">
                <Check />
                {game.contentKind === "application" ? "任务完成，已记录" : "完赛已记录，还可以再玩一局"}
              </div>
            )}
          </div>
        )}

        {/* Right Action Rail */}
        <div className="discovery-rail" aria-label={`${game.title}操作`}>
          {!launched ? (
            <button
              type="button"
              className="rail-primary"
              disabled={!active || session.startPending}
              onClick={() => void session.launch()}
              title="秒切即玩"
              aria-label={game.contentKind === "application" ? `打开${game.title}` : `试玩${game.title}`}
            >
              <Play />
            </button>
          ) : (
            <>
              <button type="button" onClick={session.replay} title="重新开始" aria-label="重新开始">
                <RotateCcw />
              </button>
              <button type="button" onClick={session.stop} title="退出试玩" aria-label="结束体验">
                <Square />
              </button>
            </>
          )}
          <button
            type="button"
            data-testid="rail-like-btn"
            aria-pressed={liked}
            onClick={handleToggleLike}
            title={liked ? "取消点赞" : "快捷点赞"}
            aria-label={`${liked ? "取消点赞" : "点赞"}${game.title}`}
            className={cn(liked && "rail-active")}
          >
            <Heart className={cn(liked && "fill-[#D96B27] text-[#D96B27]")} />
            <span className="rail-count">{compactNumber(likeCount)}</span>
          </button>
          <button
            type="button"
            data-testid="rail-favorite-btn"
            aria-pressed={favorited}
            disabled={toggleFavorite.isPending}
            onClick={handleToggleFavorite}
            title={favorited ? "取消收藏" : "快捷收藏"}
            aria-label={`${favorited ? "取消收藏" : "收藏"}${game.title}`}
            className={cn(favorited && "rail-active")}
          >
            <Bookmark className={cn(favorited && "fill-[#D96B27] text-[#D96B27]")} />
          </button>
          <button
            type="button"
            data-testid="rail-mute-toggle"
            aria-pressed={muted}
            onClick={onToggleMute}
            title={muted ? "取消静音" : "一键静音"}
            aria-label={muted ? "开启声音" : "静音"}
            className={cn(muted && "rail-highlight")}
          >
            {muted ? <VolumeX /> : <Volume2 />}
          </button>
          <button
            type="button"
            className="rail-highlight"
            data-testid="rail-promo-clip"
            onClick={() => setPromoOpen(true)}
            title="一键录 9:16 联名片"
            aria-label={`录制${game.title}的 9:16 联名推广片`}
          >
            <Film />
          </button>
          <button
            type="button"
            data-testid="rail-coplay-roles"
            onClick={() => setRoleDrawerOpen(true)}
            title="三角色共创（试玩官/众筹/搭子）"
            aria-label={`参与${game.title}三角色共创`}
          >
            <Users />
          </button>
          <button type="button" data-testid="open-intro" onClick={onDetails} title="项目介绍" aria-label={`查看${game.title}项目介绍`}>
            <Info />
          </button>
          <button type="button" onClick={() => void session.share()} title="分享作品" aria-label={`分享${game.title}`}>
            <Share2 />
          </button>
          <Link to={`/game/${game.slug}`} title="完整作品档案" aria-label={`打开${game.title}完整档案`}>
            <ArrowUpRight />
          </Link>
        </div>

        {!launched && (
          <button
            type="button"
            className="discovery-mobile-start"
            disabled={!active || session.startPending}
            onClick={() => void session.launch()}
          >
            <Play />
            {game.contentKind === "application" ? "秒切打开" : "秒切即玩"}
          </button>
        )}
      </div>

      {/* 30s Trial Paywall Modal */}
      <TrialPaywallModal
        open={paywallOpen}
        onOpenChange={(nextOpen) => {
          if (!nextOpen) {
            setPaywallManualOpen(false);
            if (trialBlocked) setPaywallDismissed(true);
          } else {
            setPaywallManualOpen(true);
          }
        }}
        gameId={game.id}
        gameTitle={game.title}
        access={access}
        elapsedSeconds={elapsed}
        onUnlocked={() => {
          setPaywallDismissed(false);
          setPaywallManualOpen(false);
          void refetchAccess();
        }}
      />

      {/* Native 9:16 Promo Clip Recorder Drawer */}
      <PromoClipDrawer
        open={promoOpen}
        onOpenChange={setPromoOpen}
        game={game}
        iframeRef={iframeRef}
      />

      {/* Three-Role Coplay Quick Drawer */}
      <CoplayRoleDrawer
        open={roleDrawerOpen}
        onOpenChange={setRoleDrawerOpen}
        game={game}
        sessionSeconds={elapsed}
        sessionId={sessionId}
        iframeRef={iframeRef}
      />

      <LoginDialog open={loginOpen} onOpenChange={setLoginOpen} showTrigger={false} />
    </section>
  );
}

function ProjectIntro({
  slug,
  fallback,
  onClose,
  onStart,
}: {
  slug: string;
  fallback?: CatalogGame;
  onClose: () => void;
  onStart: () => void;
}) {
  const query = trpc.catalog.detail.useQuery({ slug }, { retry: false });
  const game = query.data?.game ?? fallback;
  if (!game) return null;
  const typeLabel = game.contentKind === "application" ? "应用" : "游戏";
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <DialogContent className="discovery-dialog" data-testid="project-intro">
        <div className="discovery-dialog-cover">
          {game.coverUrl ? <img src={game.coverUrl} alt={`${game.title}封面`} /> : <div />}
          <span>
            {typeLabel} / {game.genre}
          </span>
        </div>
        <div className="discovery-dialog-body">
          <DialogHeader>
            <p className="discovery-series">
              {game.seriesTitle || "源创独立作品"} · {game.creatorName}
            </p>
            <DialogTitle>{game.title}</DialogTitle>
            <DialogDescription>{game.tagline}</DialogDescription>
          </DialogHeader>
          <p className="discovery-description">{game.description}</p>
          <dl className="discovery-facts">
            <div>
              <dt>
                <Gamepad2 />
                操作
              </dt>
              <dd>{game.controls}</dd>
            </div>
            <div>
              <dt>
                <Clock3 />
                时长
              </dt>
              <dd>约 {game.durationMinutes} 分钟</dd>
            </div>
            <div>
              <dt>
                <Smartphone />
                屏幕
              </dt>
              <dd>
                {game.orientation === "portrait"
                  ? "竖屏优先"
                  : game.orientation === "landscape"
                    ? "横屏优先"
                    : "横竖屏均可"}
              </dd>
            </div>
          </dl>
          <div className="discovery-tags">
            {game.tags
              .split(/[,，]/)
              .map((tag) => tag.trim())
              .filter(Boolean)
              .map((tag) => (
                <span key={tag}>#{tag}</span>
              ))}
          </div>
          {query.isLoading && (
            <p className="discovery-log-loading">
              <LoaderCircle className="animate-spin" />
              正在读取完整项目档案
            </p>
          )}
          {query.error && <p className="discovery-log-error">完整档案暂未载入，当前介绍仍可阅读。</p>}
          {!!query.data?.devlogs.length && (
            <section className="discovery-devlogs">
              <h3>创作与版本记录</h3>
              {query.data.devlogs.slice(0, 2).map((log) => (
                <article key={log.id}>
                  <h4>{log.title}</h4>
                  <p>{log.content}</p>
                </article>
              ))}
            </section>
          )}
          {game.sourceType === "open_source" && (
            <p className="discovery-license">
              开源原作：{game.sourceAuthor} · {game.sourceLicense}
              <br />
              固定版本：{game.sourceCommit}
            </p>
          )}
          <div className="discovery-dialog-actions">
            <Button size="lg" onClick={onStart} className="bg-[#D96B27] font-semibold text-white hover:bg-[#C25B1B]">
              <Play className="fill-current" />
              {game.contentKind === "application" ? "在当前页秒切打开" : "在当前页秒切试玩"}
            </Button>
            <Button asChild size="lg" variant="outline" className="border-white/20 bg-white/5 text-[#F5F3EE]">
              <Link to={`/game/${game.slug}`}>
                完整作品档案
                <ArrowUpRight />
              </Link>
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
