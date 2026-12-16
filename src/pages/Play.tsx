import { useEffect, useRef } from "react";
import { Link, useParams } from "react-router";
import { ArrowLeft, Check, Expand, Github, LoaderCircle, Play as PlayIcon, RotateCcw, Share2, Smartphone, Timer, WifiOff } from "lucide-react";
import { toast } from "sonner";
import { trpc } from "@/providers/trpc";
import { Button } from "@/components/ui/button";
import { ErrorState, LoadingBlock } from "@/components/PageStates";
import { formatDuration } from "@/lib/format";
import { useExperienceSession } from "@/hooks/useExperienceSession";
import type { CatalogGame } from "@/lib/types";

export default function Play() {
  const { slug = "" } = useParams();
  const query = trpc.catalog.detail.useQuery({ slug }, { retry: false });
  const game = query.data?.game;
  const stageRef = useRef<HTMLDivElement>(null);
  useEffect(() => { if (game) document.title = `正在体验 ${game.title}｜Arkhe Coplay`; }, [game]);
  useEffect(() => {
    const notifyDeferredUpdate = () => toast.info("新版本已就绪，本次体验不会中断，下次打开时自动使用");
    window.addEventListener("playseed:update-deferred", notifyDeferredUpdate);
    return () => window.removeEventListener("playseed:update-deferred", notifyDeferredUpdate);
  }, []);
  if (query.isLoading) return <div className="page-wrap"><LoadingBlock label="正在准备安全体验环境" /></div>;
  if (query.error || !game) return <div className="page-wrap"><ErrorState message={query.error?.message || "作品不存在"} /></div>;
  return <PlaySurface key={game.id} game={game} stageRef={stageRef} />;
}

function PlaySurface({ game, stageRef }: { game: CatalogGame; stageRef: React.RefObject<HTMLDivElement | null> }) {
  const session = useExperienceSession(game);
  const { launched, loaded, elapsed, completed, frameKey, runtimeError, iframeRef } = session;
  const typeLabel = game.contentKind === "application" ? "应用" : "游戏";
  return <div className="min-h-[calc(100vh-4rem)] bg-[#080808] lg:min-h-[calc(100vh-5rem)]">
    <div className="flex min-h-14 flex-wrap items-center justify-between gap-2 border-b border-[#292929] px-3 py-2 sm:px-5"><div className="flex min-w-0 items-center gap-3"><Button asChild variant="ghost" size="icon" aria-label="返回作品详情"><Link to={`/game/${game.slug}`}><ArrowLeft /></Link></Button><div className="min-w-0"><p className="truncate text-sm font-semibold">{game.title}</p><p className="mono mt-0.5 text-[9px] uppercase tracking-[.1em] text-neutral-500">SECURE RUNTIME · {typeLabel} / {game.genre}</p></div></div><div className="flex items-center gap-2"><span className="mono hidden items-center gap-2 text-[10px] text-neutral-400 sm:flex"><Timer className="size-3 text-[#ee9833]" />{formatDuration(elapsed)}</span><Button variant="ghost" size="icon" onClick={() => void session.share()} aria-label="分享"><Share2 /></Button>{launched && <><Button variant="ghost" size="icon" onClick={session.replay} aria-label="重新开始"><RotateCcw /></Button><Button variant="ghost" size="icon" onClick={() => void stageRef.current?.requestFullscreen?.()} aria-label="全屏体验"><Expand /></Button></>}</div></div>
    <div ref={stageRef} className="relative flex min-h-[calc(100dvh-15.25rem)] items-center justify-center overflow-hidden bg-[#050505] lg:min-h-[calc(100vh-10.5rem)]">
      {!launched ? <div className="absolute inset-0">{game.coverUrl && <img src={game.coverUrl} alt="" className="h-full w-full object-cover opacity-25 blur-sm" />}<div className="absolute inset-0 bg-gradient-to-t from-black via-black/65 to-black/30" /><div className="relative z-10 mx-auto flex min-h-[calc(100dvh-15.25rem)] max-w-xl flex-col items-center justify-center px-6 text-center"><p className="eyebrow">READY / 即点即体验</p><h1 className="display-title mt-5 text-5xl sm:text-6xl">{game.title}</h1><p className="mt-5 max-w-md text-sm leading-7 text-neutral-400">{game.tagline}</p><div className="mono mt-6 flex flex-wrap justify-center gap-4 text-[10px] text-neutral-400"><span>{game.controls}</span><span>约 {game.durationMinutes} 分钟</span></div><Button size="lg" className="mt-9 h-14 rounded-none px-10 text-base font-bold" disabled={session.startPending} onClick={() => void session.launch()}>{session.startPending ? <LoaderCircle className="animate-spin" /> : <PlayIcon className="fill-current" />}{game.contentKind === "application" ? "打开应用" : "开始游戏"}</Button><p className="mono mt-6 text-[9px] uppercase tracking-[.1em] text-neutral-500">免费 · 无下载 · 无充值 · 沙箱隔离运行</p></div></div> : <>
        {!loaded && !runtimeError && <div className="absolute inset-0 z-10 grid place-items-center bg-[#080808]"><div className="text-center"><LoaderCircle className="mx-auto size-7 animate-spin text-[#ee9833]" /><p className="mono mt-4 text-[10px] tracking-[.12em] text-neutral-400">LOADING EXPERIENCE ASSETS…</p></div></div>}
        {runtimeError ? <div className="relative z-20 p-8 text-center"><WifiOff className="mx-auto size-8 text-neutral-400" /><h2 className="mt-4 text-xl font-semibold">{typeLabel}资源加载失败</h2><p className="mt-2 text-sm text-neutral-400">请检查网络，或重新加载当前版本。</p><Button className="mt-6" onClick={session.replay}>重新加载</Button></div> : <iframe key={frameKey} ref={iframeRef} src={`/api/runtime/${game.currentVersionId}/index.html`} title={`${game.title}${typeLabel}运行区域`} className="h-[calc(100dvh-15.25rem)] w-full border-0 bg-white lg:h-[calc(100vh-10.5rem)]" sandbox="allow-scripts allow-pointer-lock" allow="fullscreen; gamepad; autoplay" onLoad={() => session.setLoaded(true)} onError={() => session.setRuntimeError(true)} />}
        {completed && <div className="pointer-events-none absolute left-1/2 top-5 z-30 flex -translate-x-1/2 items-center gap-2 border border-[#ee9833] bg-[#17130c]/95 px-4 py-3 text-xs text-[#ee9833] shadow-xl"><Check className="size-4" />{game.contentKind === "application" ? "任务完成，已记录" : "完赛已记录，还可以再玩一局"}</div>}
      </>}
    </div>
    <div className="flex flex-col justify-between gap-3 border-t border-[#292929] px-4 py-3 text-[11px] text-neutral-400 sm:flex-row sm:items-center sm:px-5"><div className="flex items-center gap-2"><span className={`size-1.5 rounded-full ${elapsed >= 30 ? "bg-[#ee9833]" : "bg-neutral-600"}`} />{elapsed >= 30 ? "已计为有效体验" : launched ? `再体验 ${Math.max(0, 30 - elapsed)} 秒计为有效体验` : "启动后开始记录体验时长"}</div>{game.orientation !== "any" && <div className="flex items-center gap-2"><Smartphone className="size-3" />{game.orientation === "portrait" ? "竖屏体验更佳" : "横屏体验更佳"}</div>}<div className="flex flex-wrap items-center gap-x-4 gap-y-2"><span>操作：{game.controls}</span>{game.sourceType === "open_source" && game.sourceUrl?.startsWith("https://github.com/") && <a href={game.sourceUrl} target="_blank" rel="noreferrer noopener" className="flex items-center gap-1.5 text-neutral-300 hover:text-[#ee9833]"><Github className="size-3" />开源原作 · {game.sourceLicense}</a>}</div></div>
  </div>;
}
