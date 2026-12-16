import { useEffect, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router";
import { ArrowLeft, ArrowRight, Bookmark, CalendarDays, Clock3, ExternalLink, Flag, Gamepad2, GitCommitHorizontal, Github, Monitor, Play, Scale, Share2, Star } from "lucide-react";
import { toast } from "sonner";
import { trpc } from "@/providers/trpc";
import { useAuth } from "@/hooks/useAuth";
import { LOGIN_PATH } from "@/const";
import { GameCard } from "@/components/GameCard";
import { OrderDialog } from "@/components/OrderDialog";
import { CommunityBoard } from "@/components/CommunityBoard";
import { EmptyState, ErrorState, LoadingBlock, StatusBadge } from "@/components/PageStates";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { compactNumber, copyText, formatDate } from "@/lib/format";
import { playSessionId, sourceFromLocation } from "@/lib/session";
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
  const favorite = trpc.player.toggleFavorite.useMutation({ onSuccess: async result => { await utils.catalog.detail.invalidate({ slug }); toast.success(result.favorite ? "已加入你的作品库" : "已取消收藏"); }, onError: error => toast.error(error.message) });
  const tracked = useRef(false);
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState("");
  const [complaintOpen, setComplaintOpen] = useState(false);
  const [reason, setReason] = useState("侵权或权属问题");
  const [detail, setDetail] = useState("");
  const review = trpc.player.review.useMutation({ onSuccess: async result => { setComment(""); await Promise.all([utils.catalog.detail.invalidate({ slug }), utils.economy.myPoints.invalidate()]); toast.success(result.pointsAwarded ? `评价已发布，非现金积分 +${result.pointsAwarded}` : "评价已更新；同一作品的评价积分不会重复发放"); }, onError: error => toast.error(error.message) });
  const complain = trpc.player.complain.useMutation({ onSuccess: () => { setComplaintOpen(false); setDetail(""); toast.success("投诉已提交，运营团队会核查处理"); }, onError: error => toast.error(error.message) });
  useEffect(() => { if (query.data) document.title = `${query.data.game.title}｜Arkhe Coplay`; }, [query.data]);
  useEffect(() => {
    const game = query.data?.game;
    if (!game || tracked.current) return;
    tracked.current = true;
    reportImpression({ gameId: game.id, sessionId: playSessionId(game.id), source: sourceFromLocation() });
  }, [query.data?.game, reportImpression]);
  if (query.isLoading) return <div className="page-wrap"><LoadingBlock label="正在打开作品档案" /></div>;
  if (query.error || !query.data) return <div className="page-wrap"><ErrorState message={query.error?.message || "作品不存在"} retry={() => void query.refetch()} /><Button asChild variant="outline" className="mt-6"><Link to="/discover"><ArrowLeft />返回发现页</Link></Button></div>;
  const { game, devlogs, reviews, related, isFavorite } = query.data;
  const isApplication = game.contentKind === "application";
  const repositoryUrl = game.sourceUrl?.startsWith("https://github.com/") ? game.sourceUrl : null;
  const requireLogin = () => { if (!user) { navigate(LOGIN_PATH); return true; } return false; };
  const share = async () => {
    const url = `${window.location.origin}/game/${game.slug}?from=share`;
    try {
      if (navigator.share) await navigator.share({ title: game.title, text: `${game.tagline}｜来 Arkhe Coplay 免费${isApplication ? "试用" : "试玩"}`, url }); else { await copyText(url); toast.success("体验链接已复制"); }
      shareEvent.mutate({ gameId: game.id, sessionId: playSessionId(game.id), source: sourceFromLocation(), type: "share", durationSeconds: 0 });
    } catch (error) { if ((error as Error).name !== "AbortError") toast.error("分享未完成，请复制浏览器地址"); }
  };
  return <div>
    <section className="relative min-h-[590px] overflow-hidden border-b border-[#292929] lg:min-h-[680px]">
      {game.coverUrl ? <img src={game.coverUrl} alt="" className="absolute inset-0 h-full w-full scale-105 object-cover blur-sm opacity-45" /> : <div className="grid-texture absolute inset-0" />}
      <div className="absolute inset-0 bg-gradient-to-r from-[#0a0a0a] via-[#0a0a0a]/85 to-[#0a0a0a]/25" /><div className="absolute inset-0 bg-gradient-to-t from-[#0a0a0a] via-transparent to-black/30" />
      <div className="relative mx-auto flex min-h-[590px] max-w-[1600px] flex-col justify-end px-5 py-12 sm:px-10 lg:min-h-[680px] lg:px-12 lg:py-16">
        <Link to="/discover" className="absolute left-5 top-7 flex items-center gap-2 text-xs text-neutral-400 hover:text-[#ee9833] sm:left-10 lg:left-12"><ArrowLeft className="size-4" />返回作品库</Link>
        <div className="max-w-4xl animate-enter"><div className="flex flex-wrap items-center gap-3"><StatusBadge tone="lime">{isApplication ? "应用" : "游戏"}</StatusBadge><StatusBadge tone="neutral">{game.genre}</StatusBadge>{game.sourceType === "open_source" && <StatusBadge tone="blue">开源精选</StatusBadge>}{requirement !== "html5" && <StatusBadge tone="blue">{requirement === "webgpu" ? "WebGPU" : "WebGL2"}</StatusBadge>}{game.seriesTitle && <Link to="/series" className="text-xs text-neutral-300 hover:text-[#ee9833]">{game.seriesTitle} · 第 {game.episodeNo} 集</Link>}</div>
          <h1 className="display-title mt-6 text-5xl sm:text-6xl lg:text-8xl">{game.title}</h1><p className="mt-6 max-w-2xl text-balance text-lg leading-8 text-neutral-300">{game.tagline}</p>
          <div className="mono mt-6 flex flex-wrap gap-x-6 gap-y-2 text-[10px] uppercase tracking-[.08em] text-neutral-400"><span>{game.sourceType === "open_source" ? "CURATED BY" : "BY"} {game.creatorName}</span><span>{compactNumber(game.plays)} 次体验</span>{game.rating > 0 && <span className="text-[#ee9833]">★ {game.rating.toFixed(1)} / 5</span>}</div>
          <div className="mt-9 flex flex-wrap gap-3"><Button asChild size="lg" className="h-13 rounded-none px-8 text-base font-bold"><Link to={`/play/${game.slug}`}><Play className="fill-current" />{isApplication ? "立即免费试用" : "立即免费试玩"}</Link></Button><Button variant="outline" size="lg" className="h-13 rounded-none bg-black/30" disabled={favorite.isPending} onClick={() => { if (!requireLogin()) favorite.mutate({ gameId: game.id }); }}><Bookmark className={cn(isFavorite && "fill-[#ee9833] text-[#ee9833]")} />{isFavorite ? "已收藏" : "收藏"}</Button>{user?.id !== game.creatorId && <OrderDialog targetType="game" targetId={game.id} targetTitle={game.title} triggerLabel="定制／合作意向" defaultTitle={`关于《${game.title}》的定制合作`} className="h-13 rounded-none bg-black/30 px-6" />}<Button variant="outline" size="icon" className="size-13 rounded-none bg-black/30" onClick={() => void share()} aria-label={`分享${isApplication ? "应用" : "游戏"}`}><Share2 /></Button></div>
        </div>
      </div>
    </section>

    <div className="page-wrap">
      <div className="grid gap-12 lg:grid-cols-[1.45fr_.55fr] lg:gap-16">
        <div>
          <section><p className="eyebrow">ABOUT / 关于这一集</p><h2 className="mt-4 text-3xl font-bold tracking-[-.04em]">这不是视频，<br />你可以亲手{isApplication ? "用" : "玩"}。</h2><p className="mt-6 whitespace-pre-wrap text-base leading-8 text-neutral-400">{game.description}</p><div className="mt-6 flex flex-wrap gap-2">{game.tags.split(/[,，]/).map(tag => tag.trim()).filter(Boolean).map(tag => <span key={tag} className="border border-[#333] px-3 py-1 text-xs text-neutral-400">#{tag}</span>)}</div></section>
          {game.sourceType === "open_source" && <section aria-label="开源原作与许可证" className="mt-8 border border-[#35452a] bg-[#10150c] p-5 sm:p-7"><div className="flex items-start gap-4"><span className="grid size-11 shrink-0 place-items-center bg-[#ee9833] text-black"><Github className="size-5" /></span><div><p className="eyebrow">OPEN SOURCE / 原作与许可</p><h2 className="mt-2 text-2xl font-bold tracking-[-.035em]">开源原作，来源可查。</h2></div></div><p className="mt-5 text-sm leading-7 text-neutral-400"><strong className="text-neutral-200">{game.creatorName}</strong> 负责发行策展与运行适配，不是原作作者。原作者为 <strong className="text-neutral-200">{game.sourceAuthor}</strong>；原作规则、美术与音频保留，修改内容记录在运行包内。</p><dl className="mt-6 grid gap-4 sm:grid-cols-2"><div className="border-t border-[#35452a] pt-4"><dt className="flex items-center gap-2 text-xs text-neutral-500"><Scale className="size-3.5 text-[#ee9833]" />开源许可证</dt><dd className="mono mt-2 text-sm text-neutral-200">{game.sourceLicense}</dd></div><div className="border-t border-[#35452a] pt-4"><dt className="flex items-center gap-2 text-xs text-neutral-500"><GitCommitHorizontal className="size-3.5 text-[#ee9833]" />固定上游 COMMIT</dt><dd className="mono mt-2 break-all text-xs text-neutral-200">{game.sourceCommit}</dd></div></dl>{repositoryUrl && <Button asChild variant="outline" className="mt-6 rounded-none"><a href={repositoryUrl} target="_blank" rel="noreferrer noopener">查看 GitHub 源仓库<ExternalLink /></a></Button>}<p className="mono mt-5 text-[9px] uppercase leading-5 tracking-[.08em] text-neutral-600">PACKAGE INCLUDES LICENSE.txt · ATTRIBUTION.txt · SOURCE / ADAPTATION.txt</p></section>}
          <section className="section-space"><div className="mb-7 flex items-end justify-between"><div><p className="eyebrow">PLAYER NOTES / 用户反馈</p><h2 className="mt-3 text-3xl font-bold">体验完之后，说点真的。</h2></div><span className="mono text-xs text-neutral-500">{reviews.length} 条</span></div>
            <div className="border border-[#303030] bg-[#101010] p-5 sm:p-6"><div className="flex items-center justify-between gap-4"><p className="text-sm font-medium">你的评分</p><div className="flex gap-1">{[1, 2, 3, 4, 5].map(value => <button key={value} onClick={() => setRating(value)} aria-label={`${value} 星`} aria-pressed={rating === value} className="p-1"><Star className={cn("size-5", value <= rating ? "fill-[#ee9833] text-[#ee9833]" : "text-neutral-600")} /></button>)}</div></div><Textarea value={comment} onChange={event => setComment(event.target.value)} placeholder={isApplication ? "哪里好用？哪里还想再改进？（至少 2 个字）" : "哪里有趣？哪里还想再改进？（至少 2 个字）"} className="mt-4 min-h-24 rounded-none border-[#333] bg-[#0a0a0a]" maxLength={2000} /><div className="mt-4 flex justify-end"><Button disabled={comment.trim().length < 2 || review.isPending} onClick={() => { if (!requireLogin()) review.mutate({ gameId: game.id, rating, comment }); }}>{review.isPending ? "发布中" : "发布评价"}<ArrowRight /></Button></div></div>
            <div className="mt-5 space-y-3">{reviews.map(({ review: item, userName }) => <article key={item.id} className="border-b border-[#292929] py-5"><div className="flex items-center justify-between gap-4"><div className="flex items-center gap-3"><span className="grid size-8 place-items-center bg-[#1d1d1d] text-xs text-[#ee9833]">{(userName || "玩家").slice(0, 1)}</span><div><p className="text-sm font-medium">{userName || "匿名玩家"}</p><p className="mono mt-1 text-[9px] text-neutral-600">{formatDate(item.createdAt)}</p></div></div><span className="mono text-xs text-[#ee9833]">★ {item.rating}.0</span></div><p className="mt-4 whitespace-pre-wrap text-sm leading-7 text-neutral-300">{item.comment}</p></article>)}{!reviews.length && <p className="py-8 text-center text-sm text-neutral-500">还没有评价。第一条真实反馈，对创作者很重要。</p>}</div>
          </section>
        </div>
        <aside className="space-y-8 lg:pt-16">
          <div className="border-y border-[#303030] py-6"><p className="mono text-[10px] tracking-[.12em] text-neutral-500">{isApplication ? "HOW TO USE" : "HOW TO PLAY"}</p><dl className="mt-5 space-y-5 text-sm">{[[Gamepad2, "操作方式", game.controls], [Clock3, isApplication ? "预计用时" : "单局时长", `约 ${game.durationMinutes} 分钟`], [Monitor, "屏幕方向", game.orientation === "portrait" ? "竖屏体验更佳" : game.orientation === "landscape" ? "横屏体验更佳" : "横竖屏均可"], [CalendarDays, "上架时间", formatDate(game.publishedAt)]].map(([Icon, label, value]) => { const I = Icon as typeof Gamepad2; return <div key={String(label)} className="flex gap-3"><I className="mt-0.5 size-4 shrink-0 text-[#ee9833]" /><div><dt className="text-xs text-neutral-500">{String(label)}</dt><dd className="mt-1 text-neutral-200">{String(value)}</dd></div></div>; })}</dl>{requirement !== "html5" && <div className={cn("mt-6 border-l-2 p-3 text-xs leading-5", !graphics.checked ? "border-neutral-500 text-neutral-400" : graphics[requirement] ? "border-[#ee9833] bg-[#11170b] text-neutral-300" : "border-amber-300 bg-[#19140b] text-amber-100/75")} aria-live="polite"><p className="mono text-[9px] uppercase">{requirement === "webgpu" ? "WebGPU" : "WebGL2"} CAPABILITY</p><p className="mt-2">{!graphics.checked ? "正在检测当前浏览器与设备……" : graphics[requirement] ? `当前环境已满足 ${requirement === "webgpu" ? "WebGPU 适配器" : "WebGL2"} 要求。` : `当前环境未满足 ${requirement === "webgpu" ? "WebGPU 适配器" : "WebGL2"} 要求，作品可能无法启动；请尝试最新版浏览器或更换设备。`}</p></div>}</div>
          <div className="panel p-5"><div className="flex items-center gap-3"><span className="grid size-10 place-items-center bg-[#ee9833] font-bold text-black">{game.creatorName.slice(0, 1)}</span><div><p className="text-sm font-semibold">{game.creatorName}</p><p className="mt-1 text-xs text-neutral-500">{game.sourceType === "open_source" ? "开源发行策展方" : "个人开发者"}</p></div></div><p className="mt-4 text-xs leading-6 text-neutral-500">{game.sourceType === "open_source" ? "负责许可核查、运行适配与版本发行；原作作者和许可证以上方来源档案为准。" : "持续更新作品与开发日志。你的体验和反馈会直接进入创作者的数据看板。"}</p></div>
          <Dialog open={complaintOpen} onOpenChange={setComplaintOpen}><DialogTrigger asChild><button className="flex items-center gap-2 text-xs text-neutral-600 hover:text-red-300"><Flag className="size-3" />投诉侵权、违规或安全问题</button></DialogTrigger><DialogContent className="rounded-none border-[#333]"><DialogHeader><DialogTitle>提交作品投诉</DialogTitle><DialogDescription>请提供可核查的具体情况，平台会保留处理记录。</DialogDescription></DialogHeader><Select value={reason} onValueChange={setReason}><SelectTrigger className="w-full rounded-none"><SelectValue /></SelectTrigger><SelectContent>{["侵权或权属问题", "不适龄或违规内容", "恶意代码或安全风险", "虚假宣传", "其他问题"].map(item => <SelectItem key={item} value={item}>{item}</SelectItem>)}</SelectContent></Select><Textarea value={detail} onChange={event => setDetail(event.target.value)} className="min-h-32 rounded-none" placeholder="请描述具体位置、问题和相关依据（至少 10 个字）" /><DialogFooter><Button variant="outline" onClick={() => setComplaintOpen(false)}>取消</Button><Button variant="destructive" disabled={detail.trim().length < 10 || complain.isPending} onClick={() => { if (!requireLogin()) complain.mutate({ gameId: game.id, reason, detail }); }}>提交投诉</Button></DialogFooter></DialogContent></Dialog>
        </aside>
      </div>
      <section className="section-space"><div className="mb-7"><p className="eyebrow">DEVLOG / 开发日志</p><h2 className="mt-3 text-3xl font-bold">作品背后的生长记录</h2></div>{devlogs.length ? <div className="border-t border-[#303030]">{devlogs.map((log, index) => <article key={log.id} className="grid gap-4 border-b border-[#303030] py-7 md:grid-cols-[120px_1fr]"><div><span className="mono text-xs text-[#ee9833]">LOG {String(devlogs.length - index).padStart(2, "0")}</span><p className="mono mt-2 text-[9px] text-neutral-600">{formatDate(log.createdAt)}</p></div><div><h3 className="text-xl font-semibold">{log.title}</h3><p className="mt-3 whitespace-pre-wrap text-sm leading-7 text-neutral-400">{log.content}</p></div></article>)}</div> : <EmptyState title="作者还没有公开日志" description="下一次机制调整、角色变化与版本进展会记录在这里。" />}</section>
      <CommunityBoard targetType="game" targetId={game.id} targetTitle={game.title} />
      {related.length > 0 && <section className="section-space"><div className="mb-7"><p className="eyebrow">NEXT / 接着体验</p><h2 className="mt-3 text-3xl font-bold">你可能也喜欢</h2></div><div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-4">{related.map((item, index) => <GameCard key={item.id} game={item} index={index} />)}</div></section>}
    </div>
  </div>;
}
