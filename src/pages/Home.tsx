import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router";
import { ArrowDown, ArrowUpRight, Check, ChevronDown, ChevronUp, Clock3, Gamepad2, Info, LayoutGrid, LoaderCircle, Mouse, Play, RotateCcw, Share2, Smartphone, Square, Timer, Upload, WifiOff } from "lucide-react";
import { trpc } from "@/providers/trpc";
import type { CatalogGame } from "@/lib/types";
import { compactNumber, formatDuration } from "@/lib/format";
import { cn } from "@/lib/utils";
import { BrandMark } from "@/components/BrandMark";
import { LoginDialog } from "@/components/LoginDialog";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useExperienceSession } from "@/hooks/useExperienceSession";
import { ErrorState } from "@/components/PageStates";

type KindFilter = "all" | "game" | "application";
const kindLabels: Record<KindFilter, string> = { all: "全部", game: "游戏", application: "应用" };

export default function Home() {
  const [params, setParams] = useSearchParams();
  const requestedKind = params.get("kind");
  const kind: KindFilter = requestedKind === "game" || requestedKind === "application" ? requestedKind : "all";
  const query = trpc.catalog.list.useQuery({ sort: "new", kind: kind === "all" ? undefined : kind });
  const games = useMemo(() => query.data ?? [], [query.data]);
  const [activeIndex, setActiveIndex] = useState(0);
  const [introSlug, setIntroSlug] = useState<string | null>(null);
  const [runRequest, setRunRequest] = useState<{ slug: string; nonce: number } | null>(null);
  const consumeRunRequest = useCallback((slug: string) => {
    setRunRequest(current => current?.slug === slug ? null : current);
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
  const reducedMotion = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  useEffect(() => { document.title = "Arkhe Coplay｜滑动发现，亲手体验"; }, []);
  useEffect(() => { activeRef.current = activeIndex; }, [activeIndex]);
  useEffect(() => { gamesRef.current = games; }, [games]);

  const updateProjectUrl = useCallback((game: CatalogGame | undefined) => {
    if (!game) return;
    setParams(current => {
      const next = new URLSearchParams(current);
      next.set("project", game.slug);
      if (kind === "all") next.delete("kind"); else next.set("kind", kind);
      return next;
    }, { replace: true });
  }, [kind, setParams]);

  const goTo = useCallback((index: number) => {
    const list = gamesRef.current;
    if (!list.length) return;
    const next = Math.max(0, Math.min(index, list.length - 1));
    const node = feedRef.current;
    programmaticTargetRef.current = next;
    setActiveIndex(next);
    activeRef.current = next;
    updateProjectUrl(list[next]);
    if (node) {
      node.style.scrollSnapType = "none";
      node.scrollTo({ top: node.scrollTop, behavior: "auto" });
      node.scrollTo({ top: next * node.clientHeight, behavior: reducedMotion() ? "auto" : "smooth" });
    }
  }, [updateProjectUrl]);
  const goToRef = useRef(goTo);
  useEffect(() => { goToRef.current = goTo; }, [goTo]);

  useEffect(() => {
    if (!games.length) return;
    const requested = initializedRef.current && !pendingFirstRef.current ? null : params.get("project");
    const requestedIndex = requested ? games.findIndex(game => game.slug === requested) : -1;
    const next = pendingFirstRef.current ? 0 : requestedIndex >= 0 ? requestedIndex : Math.min(activeRef.current, games.length - 1);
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
    // The query result and filter define the collection; active scrolling is handled separately.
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
        slides.forEach(slide => {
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
    return () => { node.removeEventListener("scroll", onScroll); cancelAnimationFrame(scrollFrameRef.current); };
  }, [query.data, updateProjectUrl]);

  useEffect(() => {
    const node = feedRef.current;
    if (!node) return;
    let locked = false;
    let accumulated = 0;
    let unlock = 0;
    const onWheel = (event: WheelEvent) => {
      if (introOpen || event.ctrlKey || Math.abs(event.deltaY) < 4) return;
      event.preventDefault();
      if (locked) return;
      accumulated += event.deltaY;
      if (Math.abs(accumulated) < 28) return;
      const direction = accumulated > 0 ? 1 : -1;
      accumulated = 0;
      goToRef.current(activeRef.current + direction);
      locked = true;
      window.clearTimeout(unlock);
      unlock = window.setTimeout(() => { locked = false; }, reducedMotion() ? 80 : 620);
    };
    node.addEventListener("wheel", onWheel, { passive: false });
    return () => { node.removeEventListener("wheel", onWheel); window.clearTimeout(unlock); };
  }, [introOpen, query.data]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (introOpen || event.altKey || event.ctrlKey || event.metaKey) return;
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
  }, [introOpen]);

  const changeKind = (nextKind: KindFilter) => {
    pendingFirstRef.current = true;
    programmaticTargetRef.current = null;
    setActiveIndex(0);
    activeRef.current = 0;
    const next = new URLSearchParams(params);
    if (nextKind === "all") next.delete("kind"); else next.set("kind", nextKind);
    next.delete("project");
    setParams(next, { replace: true });
    if (feedRef.current) {
      feedRef.current.style.scrollSnapType = "";
      feedRef.current.scrollTo({ top: 0, behavior: "auto" });
    }
  };

  return <div className="discovery-shell">
    <a href="#discovery-feed" className="discovery-skip">跳到作品内容</a>
    <header className="discovery-header">
      <BrandMark className="discovery-brand" />
      <nav className="discovery-filters" aria-label="作品类型筛选">
        {(Object.keys(kindLabels) as KindFilter[]).map(item => <button key={item} type="button" data-kind={item} aria-pressed={kind === item} onClick={() => changeKind(item)}>{kindLabels[item]}</button>)}
      </nav>
      <nav className="discovery-links" aria-label="快捷入口">
        <Link to="/discover"><LayoutGrid />全部作品</Link>
        <Link to="/studio"><Upload />发布作品</Link>
        <LoginDialog compactTrigger />
      </nav>
    </header>

    <main id="discovery-feed" ref={feedRef} className="discovery-feed" aria-label="纵向滑动发现流" tabIndex={-1} onTouchStart={() => { programmaticTargetRef.current = null; if (feedRef.current) feedRef.current.style.scrollSnapType = ""; }}>
      {query.isLoading && <div className="discovery-message"><LoaderCircle className="animate-spin" /><p>正在准备游戏与应用</p></div>}
      {query.error && <div className="discovery-message"><ErrorState message={query.error.message} retry={() => void query.refetch()} /></div>}
      {!query.isLoading && !query.error && !games.length && <div className="discovery-message"><Gamepad2 /><h1>这个分类还没有作品</h1><p>切换到全部，继续浏览已上架的游戏与应用。</p><Button onClick={() => changeKind("all")}>查看全部</Button></div>}
      {games.map((game, index) => <FeedSlide key={game.id} game={game} index={index} total={games.length} active={index === activeIndex && !introOpen} runSignal={runRequest?.slug === game.slug && index === activeIndex ? runRequest.nonce : 0} onRunConsumed={consumeRunRequest} onDetails={() => setIntroSlug(game.slug)} />)}
    </main>

    {games.length > 0 && <div className="discovery-pagination" aria-label="发现流导航">
      <button type="button" onClick={() => goTo(activeIndex - 1)} disabled={activeIndex === 0} aria-label="上一个项目"><ChevronUp /></button>
      <span data-testid="feed-position"><strong>{String(activeIndex + 1).padStart(2, "0")}</strong> / {String(games.length).padStart(2, "0")}</span>
      <button type="button" onClick={() => goTo(activeIndex + 1)} disabled={activeIndex === games.length - 1} aria-label="下一个项目"><ChevronDown /></button>
    </div>}
    {games.length > 1 && <div className="discovery-hint"><Mouse /><span>滑动 / 滚轮 / ↑↓</span><ArrowDown /></div>}

    {introSlug && <ProjectIntro slug={introSlug} fallback={games.find(game => game.slug === introSlug)} onClose={() => setIntroSlug(null)} onStart={() => { const slug = introSlug; setIntroSlug(null); setRunRequest(current => ({ slug, nonce: (current?.nonce ?? 0) + 1 })); }} />}
    {activeGame && <span className="sr-only" aria-live="polite">当前项目：{activeGame.title}，第 {activeIndex + 1} 个，共 {games.length} 个</span>}
  </div>;
}

function FeedSlide({ game, index, total, active, runSignal, onRunConsumed, onDetails }: { game: CatalogGame; index: number; total: number; active: boolean; runSignal: number; onRunConsumed: (slug: string) => void; onDetails: () => void }) {
  const session = useExperienceSession(game, active);
  const { launched, loaded, elapsed, completed, frameKey, runtimeError, iframeRef, launch } = session;
  const consumedRunRef = useRef(0);
  useEffect(() => {
    if (!active || runSignal <= 0 || consumedRunRef.current === runSignal) return;
    consumedRunRef.current = runSignal;
    onRunConsumed(game.slug);
    void launch();
  }, [active, runSignal, game.slug, onRunConsumed, launch]);
  const typeLabel = game.contentKind === "application" ? "应用" : "游戏";
  return <section className={cn("discovery-slide", active && "is-active", launched && "is-running")} data-feed-slide data-project={game.slug} aria-label={`${index + 1} / ${total}：${game.title}`}>
    <div className="discovery-meta">
      <div className="discovery-index"><span>{String(index + 1).padStart(2, "0")}</span><span>{typeLabel} / {game.genre}</span></div>
      <div className="discovery-meta-main">
        <p className="discovery-series">{game.seriesTitle || "独立作品"}</p>
        <h1>{game.title}</h1>
        <p className="discovery-tagline">{game.tagline}</p>
        <p className="discovery-creator">BY {game.creatorName}</p>
        <div className="discovery-stats"><span>{compactNumber(game.plays)} 次启动</span><span>约 {game.durationMinutes} 分钟</span>{game.rating > 0 && <span>★ {game.rating.toFixed(1)}</span>}</div>
        {!launched ? <div className="discovery-primary-actions"><Button size="lg" data-testid="start-experience" disabled={!active || session.startPending} onClick={() => void session.launch()}>{session.startPending ? <LoaderCircle className="animate-spin" /> : <Play className="fill-current" />}{game.contentKind === "application" ? "打开应用" : "立即试玩"}</Button><Button size="lg" variant="outline" onClick={onDetails}><Info />项目介绍</Button></div> : <div className="discovery-primary-actions"><Button size="lg" variant="outline" onClick={session.stop}><Square />结束体验</Button><Button size="lg" variant="outline" onClick={onDetails}><Info />项目介绍</Button></div>}
      </div>
      <div className="discovery-meta-foot"><span>免费 · 无需安装</span><span>真实行为统计</span></div>
    </div>

    <div className="discovery-stage">
      {!launched && <div className="discovery-cover" aria-hidden="true">{game.coverUrl ? <img src={game.coverUrl} alt="" loading={index < 2 ? "eager" : "lazy"} /> : <div className="discovery-cover-fallback">{game.title.slice(0, 1)}</div>}</div>}
      {!launched && <div className="discovery-shade" />}
      <div className="discovery-stage-label"><span>{typeLabel} · {game.genre}</span><span>ARKHE SELECTION</span></div>
      <div className="discovery-mobile-copy"><p>{game.seriesTitle || "独立作品"}</p><h2>{game.title}</h2><span>{game.tagline}</span></div>
      {launched && <div className="discovery-runtime">
        {!loaded && !runtimeError && <div className="discovery-loading"><LoaderCircle className="animate-spin" /><span>正在载入安全运行环境</span></div>}
        {runtimeError ? <div className="discovery-runtime-error"><WifiOff /><h2>资源加载失败</h2><p>请检查网络，或重新加载当前版本。</p><Button onClick={session.replay}>重新加载</Button></div> : <iframe key={frameKey} ref={iframeRef} data-testid="runtime-frame" src={`/api/runtime/${game.currentVersionId}/index.html`} title={`${game.title}${typeLabel}运行区域`} sandbox="allow-scripts allow-pointer-lock" allow="fullscreen; gamepad; autoplay" onLoad={() => session.setLoaded(true)} onError={() => session.setRuntimeError(true)} />}
        <div className="discovery-runtime-status"><span className={elapsed >= 30 ? "is-effective" : ""}><Timer />{formatDuration(elapsed)} · {elapsed >= 30 ? "已计为有效体验" : `再体验 ${Math.max(0, 30 - elapsed)} 秒计为有效`}</span><span>{game.contentKind === "application" ? "完成任务后自动记录" : "真实完赛后自动记录"}</span></div>
        {completed && <div className="discovery-complete"><Check />{game.contentKind === "application" ? "任务完成，已记录" : "完赛已记录，还可以再玩一局"}</div>}
      </div>}
      <div className="discovery-rail" aria-label={`${game.title}操作`}>
        {!launched ? <button type="button" className="rail-primary" disabled={!active || session.startPending} onClick={() => void session.launch()} aria-label={game.contentKind === "application" ? `打开${game.title}` : `试玩${game.title}`}><Play /></button> : <><button type="button" onClick={session.replay} aria-label="重新开始"><RotateCcw /></button><button type="button" onClick={session.stop} aria-label="结束体验"><Square /></button></>}
        <button type="button" data-testid="open-intro" onClick={onDetails} aria-label={`查看${game.title}项目介绍`}><Info /></button>
        <button type="button" onClick={() => void session.share()} aria-label={`分享${game.title}`}><Share2 /></button>
        <Link to={`/game/${game.slug}`} aria-label={`打开${game.title}完整档案`}><ArrowUpRight /></Link>
      </div>
      {!launched && <button type="button" className="discovery-mobile-start" disabled={!active || session.startPending} onClick={() => void session.launch()}><Play />{game.contentKind === "application" ? "打开应用" : "立即试玩"}</button>}
    </div>
  </section>;
}

function ProjectIntro({ slug, fallback, onClose, onStart }: { slug: string; fallback?: CatalogGame; onClose: () => void; onStart: () => void }) {
  const query = trpc.catalog.detail.useQuery({ slug }, { retry: false });
  const game = query.data?.game ?? fallback;
  if (!game) return null;
  const typeLabel = game.contentKind === "application" ? "应用" : "游戏";
  return <Dialog open onOpenChange={open => { if (!open) onClose(); }}>
    <DialogContent className="discovery-dialog" data-testid="project-intro">
      <div className="discovery-dialog-cover">{game.coverUrl ? <img src={game.coverUrl} alt={`${game.title}封面`} /> : <div />}<span>{typeLabel} / {game.genre}</span></div>
      <div className="discovery-dialog-body">
        <DialogHeader><p className="discovery-series">{game.seriesTitle || "独立作品"} · {game.creatorName}</p><DialogTitle>{game.title}</DialogTitle><DialogDescription>{game.tagline}</DialogDescription></DialogHeader>
        <p className="discovery-description">{game.description}</p>
        <dl className="discovery-facts"><div><dt><Gamepad2 />操作</dt><dd>{game.controls}</dd></div><div><dt><Clock3 />时长</dt><dd>约 {game.durationMinutes} 分钟</dd></div><div><dt><Smartphone />屏幕</dt><dd>{game.orientation === "portrait" ? "竖屏优先" : game.orientation === "landscape" ? "横屏优先" : "横竖屏均可"}</dd></div></dl>
        <div className="discovery-tags">{game.tags.split(/[,，]/).map(tag => tag.trim()).filter(Boolean).map(tag => <span key={tag}>#{tag}</span>)}</div>
        {query.isLoading && <p className="discovery-log-loading"><LoaderCircle className="animate-spin" />正在读取完整项目档案</p>}
        {query.error && <p className="discovery-log-error">完整档案暂未载入，当前介绍仍可阅读。</p>}
        {!!query.data?.devlogs.length && <section className="discovery-devlogs"><h3>创作与版本记录</h3>{query.data.devlogs.slice(0, 2).map(log => <article key={log.id}><h4>{log.title}</h4><p>{log.content}</p></article>)}</section>}
        {game.sourceType === "open_source" && <p className="discovery-license">开源原作：{game.sourceAuthor} · {game.sourceLicense}<br />固定版本：{game.sourceCommit}</p>}
        <div className="discovery-dialog-actions"><Button size="lg" onClick={onStart}><Play className="fill-current" />{game.contentKind === "application" ? "在当前页打开应用" : "在当前页开始试玩"}</Button><Button asChild size="lg" variant="outline"><Link to={`/game/${game.slug}`}>完整作品档案<ArrowUpRight /></Link></Button></div>
      </div>
    </DialogContent>
  </Dialog>;
}
