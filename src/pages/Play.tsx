import { useEffect, useRef, useState } from "react";
import { Link, useParams } from "react-router";
import {
  ArrowLeft,
  Check,
  Crown,
  Expand,
  Film,
  Github,
  LoaderCircle,
  Lock,
  Play as PlayIcon,
  RotateCcw,
  Share2,
  Smartphone,
  Timer,
  Unlock,
  Users,
  WifiOff,
} from "lucide-react";
import { toast } from "sonner";
import { trpc } from "@/providers/trpc";
import { Button } from "@/components/ui/button";
import { ErrorState, LoadingBlock } from "@/components/PageStates";
import { formatDuration } from "@/lib/format";
import { useExperienceSession } from "@/hooks/useExperienceSession";
import { TouchControlOverlay } from "@/components/coplay/TouchControlOverlay";
import { TrialPaywallModal } from "@/components/coplay/TrialPaywallModal";
import { PromoClipDrawer } from "@/components/coplay/PromoClipDrawer";
import { CoplayRoleDrawer } from "@/components/coplay/CoplayRoleDrawer";
import { formatCents, unlockReasonLabel } from "@/lib/coplay-client";
import type { CatalogGame } from "@/lib/types";

export default function Play() {
  const { slug = "" } = useParams();
  const query = trpc.catalog.detail.useQuery({ slug }, { retry: false });
  const game = query.data?.game;
  const stageRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (game) document.title = `正在体验 ${game.title}｜源创 · ArkheCoplay`;
  }, [game]);

  useEffect(() => {
    const notifyDeferredUpdate = () =>
      toast.info("新版本已就绪，本次体验不会中断，下次打开时自动使用");
    window.addEventListener("arkhe:update-deferred", notifyDeferredUpdate);
    window.addEventListener("playseed:update-deferred", notifyDeferredUpdate);
    return () => {
      window.removeEventListener("arkhe:update-deferred", notifyDeferredUpdate);
      window.removeEventListener("playseed:update-deferred", notifyDeferredUpdate);
    };
  }, []);

  if (query.isLoading)
    return (
      <div className="page-wrap">
        <LoadingBlock label="正在准备安全体验环境" />
      </div>
    );
  if (query.error || !game)
    return (
      <div className="page-wrap">
        <ErrorState message={query.error?.message || "作品不存在"} />
      </div>
    );
  return <PlaySurface key={game.id} game={game} stageRef={stageRef} />;
}

function PlaySurface({
  game,
  stageRef,
}: {
  game: CatalogGame;
  stageRef: React.RefObject<HTMLDivElement | null>;
}) {
  const session = useExperienceSession(game);
  const {
    launched,
    loaded,
    elapsed,
    completed,
    frameKey,
    runtimeError,
    iframeRef,
    access,
    trialBlocked,
    trialRemainingSeconds,
    paywallDismissed,
    setPaywallDismissed,
    sendVirtualInput,
    refetchAccess,
    sessionId,
  } = session;

  const [paywallManualOpen, setPaywallManualOpen] = useState(false);
  const [promoOpen, setPromoOpen] = useState(false);
  const [roleDrawerOpen, setRoleDrawerOpen] = useState(false);
  const paywallOpen = (trialBlocked && !paywallDismissed) || paywallManualOpen;
  const typeLabel = game.contentKind === "application" ? "应用" : "游戏";

  return (
    <div data-surface="stage" className="min-h-[calc(100vh-4rem)] bg-[#111113] text-[#F5F3EE] lg:min-h-[calc(100vh-4.5rem)]">
      {/* Top Theater Toolbar */}
      <div className="flex min-h-14 flex-wrap items-center justify-between gap-2 border-b border-white/10 bg-[#151518] px-3 py-2 sm:px-5">
        <div className="flex min-w-0 items-center gap-3">
          <Button asChild variant="ghost" size="icon" className="text-[#F5F3EE] hover:bg-white/10" aria-label="返回作品详情">
            <Link to={`/game/${game.slug}`}>
              <ArrowLeft />
            </Link>
          </Button>
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold text-[#F5F3EE]">{game.title}</p>
            <p className="mono mt-0.5 text-[9px] uppercase tracking-[.1em] text-[#B8B5AD]">
              ARKHE SANDBOX · {typeLabel} / {game.genre}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Trial / Unlocked status pill */}
          {access.unlocked ? (
            <span className="mono inline-flex h-8 items-center gap-1.5 rounded-full border border-[#1F8A5B]/50 bg-[#1F8A5B]/15 px-3 text-[11px] font-medium text-[#7EE0B0]">
              <Unlock className="size-3" />
              {unlockReasonLabel(access.unlockReason)}
            </span>
          ) : (
            <button
              type="button"
              onClick={() => setPaywallManualOpen(true)}
              data-testid="play-trial-badge"
              className="mono inline-flex h-8 items-center gap-1.5 rounded-full border border-[#D96B27]/65 bg-[#D96B27]/15 px-3 text-[11px] font-semibold text-[#F3A46F] hover:bg-[#D96B27] hover:text-white"
            >
              <Crown className="size-3" />
              {launched ? `免费试玩 ${trialRemainingSeconds}s` : `30s 免费试玩 · ${formatCents(access.singleUnlockPriceCents)} 解锁`}
            </button>
          )}

          <span className="mono hidden items-center gap-1.5 text-[11px] text-[#B8B5AD] sm:flex">
            <Timer className="size-3.5 text-[#D96B27]" />
            {formatDuration(elapsed)}
          </span>

          <Button
            variant="outline"
            size="sm"
            onClick={() => setPromoOpen(true)}
            className="h-8 rounded-[8px] border-[#D96B27]/50 bg-[#D96B27]/15 text-xs text-[#F5F3EE] hover:bg-[#D96B27]"
          >
            <Film className="size-3.5" />
            <span className="hidden sm:inline">录 9:16 联名片</span>
          </Button>

          <Button
            variant="outline"
            size="sm"
            onClick={() => setRoleDrawerOpen(true)}
            className="h-8 rounded-[8px] border-white/15 bg-white/5 text-xs text-[#F5F3EE] hover:border-[#D96B27]"
          >
            <Users className="size-3.5 text-[#D96B27]" />
            <span className="hidden sm:inline">三角色共创</span>
          </Button>

          <Button
            variant="ghost"
            size="icon"
            className="size-8 text-[#F5F3EE] hover:bg-white/10"
            onClick={() => void session.share()}
            aria-label="分享"
          >
            <Share2 className="size-4" />
          </Button>

          {launched && (
            <>
              <Button
                variant="ghost"
                size="icon"
                className="size-8 text-[#F5F3EE] hover:bg-white/10"
                onClick={session.replay}
                aria-label="重新开始"
              >
                <RotateCcw className="size-4" />
              </Button>
              <Button
                variant="ghost"
                size="icon"
                className="size-8 text-[#F5F3EE] hover:bg-white/10"
                onClick={() => void stageRef.current?.requestFullscreen?.()}
                aria-label="全屏体验"
              >
                <Expand className="size-4" />
              </Button>
            </>
          )}
        </div>
      </div>

      {/* Main Theater Stage */}
      <div
        ref={stageRef}
        className="relative flex min-h-[calc(100dvh-14.5rem)] items-center justify-center overflow-hidden bg-[#111113] lg:min-h-[calc(100vh-10.5rem)]"
      >
        {!launched ? (
          <div className="absolute inset-0">
            {game.coverUrl && (
              <img
                src={game.coverUrl}
                alt=""
                className="h-full w-full object-cover opacity-30 blur-xs"
              />
            )}
            <div className="absolute inset-0 bg-gradient-to-t from-[#111113] via-[#111113]/75 to-[#111113]/35" />
            <div className="relative z-10 mx-auto flex min-h-[calc(100dvh-14.5rem)] max-w-xl flex-col items-center justify-center px-6 text-center">
              <p className="eyebrow">READY / 即点即体验</p>
              <h1 className="display-title mt-4 text-4xl text-[#F5F3EE] sm:text-6xl">
                {game.title}
              </h1>
              <p className="mt-4 max-w-md text-sm leading-7 text-[#B8B5AD]">{game.tagline}</p>
              <div className="mono mt-5 flex flex-wrap justify-center gap-4 text-[10px] text-[#B8B5AD]">
                <span>{game.controls}</span>
                <span>约 {game.durationMinutes} 分钟</span>
              </div>
              <Button
                size="lg"
                className="mt-8 h-13 rounded-[10px] bg-[#D96B27] px-10 text-base font-bold text-white hover:bg-[#C25B1B]"
                disabled={session.startPending}
                onClick={() => void session.launch()}
              >
                {session.startPending ? (
                  <LoaderCircle className="animate-spin" />
                ) : (
                  <PlayIcon className="fill-current" />
                )}
                {game.contentKind === "application" ? "立即秒开应用" : "开始真机试玩"}
              </Button>
              <p className="mono mt-5 text-[10px] uppercase tracking-[.1em] text-[#8F8C84]">
                前 30 秒免费试玩 · 沙箱隔离零下载 · 支持 10000 基点透明分账
              </p>
            </div>
          </div>
        ) : (
          <>
            <div className="absolute right-4 top-4 z-20">
              <TouchControlOverlay onInput={sendVirtualInput} />
            </div>

            {!loaded && !runtimeError && (
              <div className="absolute inset-0 z-10 grid place-items-center bg-[#111113]">
                <div className="text-center">
                  <LoaderCircle className="mx-auto size-7 animate-spin text-[#D96B27]" />
                  <p className="mono mt-4 text-[10px] tracking-[.12em] text-[#B8B5AD]">
                    LOADING ARKHE SANDBOX…
                  </p>
                </div>
              </div>
            )}

            {runtimeError ? (
              <div className="relative z-20 p-8 text-center">
                <WifiOff className="mx-auto size-8 text-[#B8B5AD]" />
                <h2 className="mt-4 text-xl font-semibold">{typeLabel}资源加载失败</h2>
                <p className="mt-2 text-sm text-[#B8B5AD]">请检查网络，或重新加载当前版本。</p>
                <Button className="mt-6 bg-[#D96B27] text-white" onClick={session.replay}>
                  重新加载
                </Button>
              </div>
            ) : (
              <iframe
                key={frameKey}
                ref={iframeRef}
                src={`/api/runtime/${game.currentVersionId}/index.html`}
                title={`${game.title}${typeLabel}运行区域`}
                className="h-[calc(100dvh-14.5rem)] w-full border-0 bg-white lg:h-[calc(100vh-10.5rem)]"
                sandbox="allow-scripts allow-pointer-lock"
                allow="fullscreen; gamepad; autoplay"
                onLoad={() => session.setLoaded(true)}
                onError={() => session.setRuntimeError(true)}
              />
            )}

            {trialBlocked && (
              <div className="absolute inset-0 z-20 flex flex-col items-center justify-center gap-4 bg-[#111113]/90 px-6 text-center backdrop-blur-md">
                <span className="grid size-14 place-items-center rounded-full bg-[#D96B27]/20 text-[#D96B27]">
                  <Lock className="size-7" />
                </span>
                <h2 className="text-xl font-bold text-[#F5F3EE]">30 秒免费试玩已结束，进度已保留</h2>
                <p className="max-w-md text-xs leading-6 text-[#B8B5AD]">
                  单作解锁 {formatCents(access.singleUnlockPriceCents)} 或开通 Coplay Pass 月卡即可立刻无缝续玩。
                </p>
                <Button
                  onClick={() => {
                    setPaywallDismissed(false);
                    setPaywallManualOpen(true);
                  }}
                  className="rounded-[10px] bg-[#D96B27] font-semibold text-white hover:bg-[#C25B1B]"
                >
                  <Unlock className="size-4" />
                  立即解锁继续体验
                </Button>
              </div>
            )}

            {completed && (
              <div className="pointer-events-none absolute left-1/2 top-5 z-30 flex -translate-x-1/2 items-center gap-2 rounded-full border border-[#D96B27] bg-[#19191C]/95 px-4 py-2.5 text-xs text-[#F3A46F] shadow-xl">
                <Check className="size-4" />
                {game.contentKind === "application" ? "任务完成，已记录" : "完赛已记录，还可以再玩一局"}
              </div>
            )}
          </>
        )}
      </div>

      {/* Bottom Telemetry Strip */}
      <div className="flex flex-col justify-between gap-3 border-t border-white/10 bg-[#151518] px-4 py-3 text-[11px] text-[#B8B5AD] sm:flex-row sm:items-center sm:px-5">
        <div className="flex items-center gap-2">
          <span
            className={`size-2 rounded-full ${elapsed >= 60 ? "bg-[#1F8A5B]" : elapsed >= 30 ? "bg-[#D96B27]" : "bg-[#6E6F76]"}`}
          />
          {elapsed >= 60
            ? "已满 60 秒真实游玩，认证试玩官评单资格已激活！"
            : elapsed >= 30
              ? `已计为有效体验（再玩 ${60 - elapsed} 秒解锁认证试玩官悬赏）`
              : launched
                ? `再体验 ${Math.max(0, 30 - elapsed)} 秒计为有效体验`
                : "启动后开始记录真实游玩遥测时长"}
        </div>
        {game.orientation !== "any" && (
          <div className="flex items-center gap-2">
            <Smartphone className="size-3.5" />
            {game.orientation === "portrait" ? "竖屏体验更佳" : "横屏体验更佳"}
          </div>
        )}
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <span>操作：{game.controls}</span>
          {game.sourceType === "open_source" && game.sourceUrl?.startsWith("https://github.com/") && (
            <a
              href={game.sourceUrl}
              target="_blank"
              rel="noreferrer noopener"
              className="flex items-center gap-1.5 text-[#F5F3EE] hover:text-[#F3A46F]"
            >
              <Github className="size-3.5" />
              开源原作 · {game.sourceLicense}
            </a>
          )}
        </div>
      </div>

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

      <PromoClipDrawer open={promoOpen} onOpenChange={setPromoOpen} game={game} iframeRef={iframeRef} />
      <CoplayRoleDrawer
        open={roleDrawerOpen}
        onOpenChange={setRoleDrawerOpen}
        game={game}
        sessionSeconds={elapsed}
        sessionId={sessionId}
        iframeRef={iframeRef}
      />
    </div>
  );
}
