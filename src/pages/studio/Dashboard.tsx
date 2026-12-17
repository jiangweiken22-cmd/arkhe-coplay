import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router";
import { ArrowRight, Edit3, Gamepad2, Plus, Shapes, UploadCloud } from "lucide-react";
import { toast } from "sonner";
import { trpc } from "@/providers/trpc";
import { GameForm } from "@/components/studio/GameForm";
import { PlaytestTicketsPanel } from "@/components/studio/PlaytestTicketsPanel";
import { EmptyState, ErrorState, LoadingBlock, Metric, PageHeading, StatusBadge } from "@/components/PageStates";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { compactNumber } from "@/lib/format";
import { gameStatusLabels } from "@contracts/domain";

export default function StudioDashboard() {
  const dashboard = trpc.creator.dashboard.useQuery();
  const series = trpc.creator.mySeries.useQuery();
  const [createOpen, setCreateOpen] = useState(false);
  const navigate = useNavigate();
  const create = trpc.creator.createGame.useMutation({ onSuccess: async result => { await dashboard.refetch(); setCreateOpen(false); toast.success("作品档案已创建，接着上传封面和可运行包"); navigate(`/studio/games/${result.id}`); }, onError: error => toast.error(error.message) });
  useEffect(() => { document.title = "创作者中心｜Arkhe Coplay"; }, []);
  return <div className="page-wrap"><PageHeading eyebrow="CREATOR STUDIO / 创作中枢" title={`继续生长吧，${dashboard.data?.profile.displayName || "创作者"}。`} description="从游戏或应用的档案、运行包和版本，到真实体验数据、内容发行与合作项目，都在这里持续推进。" action={<Button onClick={() => setCreateOpen(true)}><Plus />创建新作品</Button>} />
    {dashboard.isLoading ? <LoadingBlock /> : dashboard.error ? <div className="mt-8"><ErrorState message={dashboard.error.message} retry={() => void dashboard.refetch()} /></div> : dashboard.data && <>
      <section className="mt-8 grid grid-cols-2 gap-y-8 border-y border-[#303030] py-7 md:grid-cols-4"><Metric label="全部作品" value={dashboard.data.counts.total} /><Metric label="已上架" value={dashboard.data.counts.published} /><Metric label="累计启动" value={compactNumber(dashboard.data.counts.plays)} /><Metric label="有效体验率" value={`${dashboard.data.counts.effectiveRate}%`} /></section>
      <section className="section-space"><div className="mb-6 flex items-end justify-between"><div><p className="eyebrow">WORKS / 我的作品</p><h2 className="mt-3 text-2xl font-bold">每一版，都有记录。</h2></div><span className="mono text-[10px] text-neutral-500">{dashboard.data.games.length} ITEMS</span></div>
        {dashboard.data.games.length ? <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">{dashboard.data.games.map(game => <article key={game.id} className="group border border-[#2e2e2e] bg-[#101010] transition-colors hover:border-[#4b4b4b]"><Link to={`/studio/games/${game.id}`} className="block"><div className="relative aspect-[16/9] overflow-hidden bg-[#181818]">{game.coverUrl ? <img src={game.coverUrl} alt="" className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.02]" /> : <div className="grid-texture grid h-full place-items-center"><UploadCloud className="size-8 text-neutral-700" /></div>}<div className="absolute left-3 top-3 flex gap-2"><StatusBadge tone="neutral">{game.contentKind === "application" ? "应用" : "游戏"}</StatusBadge><StatusBadge tone={game.status === "published" ? "lime" : game.status === "pending" ? "warning" : game.status === "rejected" ? "danger" : "neutral"}>{gameStatusLabels[game.status]}</StatusBadge></div></div><div className="p-5"><div className="flex items-start justify-between gap-3"><div className="min-w-0"><h3 className="truncate text-lg font-semibold">{game.title}</h3><p className="mt-1 truncate text-xs text-neutral-500">{game.tagline}</p></div><Edit3 className="mt-1 size-4 shrink-0 text-neutral-600" /></div><div className="mono mt-5 grid grid-cols-3 gap-2 border-t border-[#292929] pt-4 text-[10px] text-neutral-500"><span>{game.plays} 启动</span><span>{game.effectivePlays} 有效</span><span>{game.avgDuration}s 均时</span></div>{game.moderationNote && <p className="mt-4 border-l-2 border-red-400 pl-3 text-xs leading-5 text-red-300">{game.moderationNote}</p>}</div></Link></article>)}</div> : <EmptyState title="第一款作品，从一个档案开始" description="先填写玩法或任务与权属信息，再上传封面和 HTML5 运行包。保存后不会自动公开，提交审核才会进入上架流程。" actionLabel="创建新作品" onAction={() => setCreateOpen(true)} />}
      </section>
      <PlaytestTicketsPanel
        creatorGameIds={dashboard.data.games.map((g) => g.id)}
        title="试玩官评测收件箱 & 迭代工单"
      />
      <section className="section-space grid gap-5 lg:grid-cols-2"><Link to="/studio/series" className="group border border-[#303030] bg-[#111] p-7 hover:border-[#ee9833]"><div className="flex items-start justify-between"><Shapes className="size-6 text-[#ee9833]" /><ArrowRight className="size-5 text-neutral-600 transition-transform group-hover:translate-x-1" /></div><h2 className="mt-8 text-2xl font-bold">系列与角色</h2><p className="mt-3 text-sm leading-6 text-neutral-500">{series.data?.length ? `已建立 ${series.data.length} 个系列，继续整理角色、集数与世界观。` : "把相同角色或世界观的作品串联起来，为轻 IP 孵化建立基础。"}</p></Link><Link to="/studio/content" className="group border border-[#303030] bg-[#111] p-7 hover:border-[#ee9833]"><div className="flex items-start justify-between"><Gamepad2 className="size-6 text-[#ee9833]" /><ArrowRight className="size-5 text-neutral-600 transition-transform group-hover:translate-x-1" /></div><h2 className="mt-8 text-2xl font-bold">让好作品被看见</h2><p className="mt-3 text-sm leading-6 text-neutral-500">创建视频选题与脚本，管理剪辑、审核、发布链接和传播数据。</p></Link></section>
    </>}
    <Dialog open={createOpen} onOpenChange={setCreateOpen}><DialogContent className="thin-scrollbar max-h-[90vh] max-w-3xl overflow-y-auto rounded-none border-[#333]"><DialogHeader><DialogTitle className="text-2xl">创建作品档案</DialogTitle><DialogDescription>这些信息会出现在作品详情页。创建后还需要上传可运行的 HTML5 游戏或应用包与封面。</DialogDescription></DialogHeader><GameForm series={series.data ?? []} pending={create.isPending} submitLabel="创建并进入上传" onSubmit={values => create.mutate(values)} /></DialogContent></Dialog>
  </div>;
}
