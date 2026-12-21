import { useEffect } from "react";
import { Link } from "react-router";
import { ArrowRight, Play } from "lucide-react";
import { trpc } from "@/providers/trpc";
import { EmptyState, ErrorState, LoadingBlock, PageHeading } from "@/components/PageStates";
import { Button } from "@/components/ui/button";
import { compactNumber } from "@/lib/format";

export default function Series() {
  const query = trpc.catalog.series.useQuery();
  useEffect(() => { document.title = "系列宇宙｜Arkhe Coplay"; }, []);
  return <div className="page-wrap">
    <PageHeading eyebrow="SERIES / 轻 IP 宇宙" title="同一个角色，下一集见。" description="把零散的灵感变成可持续的系列。固定角色、连续开发日志与逐集体验数据，让创作者和玩家一起见证 IP 生长。" />
    <div className="mt-10">{query.isLoading ? <LoadingBlock /> : query.error ? <ErrorState message={query.error.message} retry={() => void query.refetch()} /> : query.data?.length ? <div className="space-y-16">{query.data.map((item, seriesIndex) => <section key={item.id} className="border-t border-[#2c2c2c] pt-8 first:border-t-0 first:pt-0">
      <div className="grid gap-7 lg:grid-cols-[.7fr_1.3fr] lg:gap-12">
        <div data-preserve-dark="true" className="relative min-h-72 overflow-hidden rounded-[12px] border border-[#E3DDD3] bg-[#121212] text-[#F5F3EE] lg:min-h-[360px]">{item.coverUrl ? <img src={item.coverUrl} alt={`${item.title}系列封面`} className="absolute inset-0 h-full w-full object-cover" /> : <div className="grid-texture absolute inset-0" />}<div className="media-gradient absolute inset-0" /><span className="mono absolute left-5 top-5 rounded-[6px] bg-black/75 px-2.5 py-1 text-[10px] text-[#F3A46F]">SERIES {String(seriesIndex + 1).padStart(2, "0")}</span><div className="absolute bottom-5 left-5 right-5"><p className="mono text-[10px] uppercase tracking-[.1em] text-[#F3A46F]">{item.characterName || "原创角色"}</p><p className="mt-2 text-xs text-[#E5E2DA]">{item.games.length} 集已开放</p></div></div>
        <div className="flex flex-col justify-center"><p className="eyebrow">{item.characterName ? `STARRING / ${item.characterName}` : "ORIGINAL SERIES"}</p><h2 className="display-title mt-4 text-4xl md:text-5xl">{item.title}</h2><p className="mt-4 text-base font-medium text-neutral-200">{item.logline}</p><p className="mt-3 max-w-2xl text-sm leading-7 text-neutral-500">{item.description || "创作者正在用连续作品扩展这个世界。关注系列，下一集不要错过。"}</p>
          <div className="mt-8 grid gap-4 sm:grid-cols-2">{item.games.map(game => <Link key={game.id} to={`/game/${game.slug}`} className="group flex min-w-0 items-center gap-4 border border-[#2c2c2c] bg-[#101010] p-3 transition-colors hover:border-[#ee9833]"><div className="relative size-20 shrink-0 overflow-hidden bg-[#1b1b1b]">{game.coverUrl && <img src={game.coverUrl} alt="" className="h-full w-full object-cover" />}<span className="absolute inset-0 grid place-items-center bg-black/25 opacity-0 transition-opacity group-hover:opacity-100"><Play className="size-5 fill-[#ee9833] text-[#ee9833]" /></span></div><div className="min-w-0"><p className="mono text-[9px] text-[#ee9833]">EP.{String(game.episodeNo).padStart(2, "0")}</p><h3 className="mt-1 truncate font-semibold group-hover:text-[#ee9833]">{game.title}</h3><p className="mono mt-2 text-[9px] text-neutral-500">{compactNumber(game.plays)} PLAYS · {game.genre}</p></div></Link>)}</div>
          {!item.games.length && <p className="mt-8 border border-dashed border-[#333] p-5 text-sm text-neutral-500">系列第一集正在制作中。</p>}
        </div>
      </div>
    </section>)}</div> : <EmptyState title="第一个系列还在酝酿" description="创作者可以从后台建立系列，把同一角色和世界观的作品串起来。" actionHref="/studio" actionLabel="创建我的系列" />}</div>
    <div className="mt-20 flex flex-col items-start justify-between gap-6 border border-[#343434] bg-[#111] p-7 sm:flex-row sm:items-center"><div><p className="eyebrow">YOUR UNIVERSE</p><h2 className="mt-2 text-2xl font-bold">你的角色，也值得一个宇宙。</h2></div><Button asChild><Link to="/studio">开始系列创作<ArrowRight /></Link></Button></div>
  </div>;
}
