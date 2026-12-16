import { ArrowUpRight, Play, Star } from "lucide-react";
import { Link } from "react-router";
import type { CatalogGame } from "@/lib/types";
import { compactNumber } from "@/lib/format";
import { cn } from "@/lib/utils";
import { graphicsRequirement } from "@/hooks/useGraphicsCapability";

export function GameCard({ game, index = 0, large = false, className }: { game: CatalogGame; index?: number; large?: boolean; className?: string }) {
  const requirement = graphicsRequirement(game.engine);
  const isApplication = game.contentKind === "application";
  return (
    <article className={cn("group min-w-0", className)}>
      <Link to={`/game/${game.slug}`} className="block focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#ee9833] focus-visible:ring-offset-4 focus-visible:ring-offset-[#0a0a0a]">
        <div className={cn("relative overflow-hidden border border-[#2b2b2b] bg-[#151515] transition-colors duration-300 group-hover:border-[#ee9833]", large ? "aspect-[16/11]" : "aspect-[16/10]")}>
          {game.coverUrl ? <img src={game.coverUrl} alt={`${game.title}${isApplication ? "应用" : "游戏"}封面`} className="h-full w-full object-cover transition-transform duration-500 ease-out group-hover:scale-[1.025]" loading={index < 3 ? "eager" : "lazy"} /> : <div className="grid-texture grid h-full place-items-center text-5xl font-black text-neutral-800">{game.title.slice(0, 1)}</div>}
          <div className="media-gradient absolute inset-0" />
          <div className="absolute left-4 top-4 flex items-center gap-2">
            <span className="mono bg-[#ee9833] px-2 py-1 text-[9px] uppercase tracking-[.08em] text-black">{isApplication ? "应用" : "游戏"}</span>
            <span className="mono bg-black/75 px-2 py-1 text-[9px] uppercase tracking-[.08em] text-white backdrop-blur-sm">{game.genre}</span>
            {requirement !== "html5" && <span className="mono bg-white px-2 py-1 text-[9px] uppercase text-black">{requirement === "webgpu" ? "WebGPU" : "WebGL2"}</span>}
            {game.zone === "incubation" && <span className="mono bg-[#ee9833] px-2 py-1 text-[9px] uppercase tracking-[.08em] text-black">孵化池</span>}
            {game.sourceType === "open_source" && <span className="mono bg-white px-2 py-1 text-[9px] uppercase tracking-[.08em] text-black">开源精选</span>}
          </div>
          <div className="absolute bottom-4 right-4 grid size-11 translate-y-2 place-items-center bg-[#ee9833] text-black opacity-0 transition-all duration-300 group-hover:translate-y-0 group-hover:opacity-100 group-focus-within:translate-y-0 group-focus-within:opacity-100"><Play className="ml-0.5 size-5 fill-current" /></div>
          <div className="absolute bottom-4 left-4 flex items-center gap-3 text-[11px] text-neutral-300">
            <span className="mono">{compactNumber(game.plays)} 次体验</span>
            {game.rating > 0 && <span className="flex items-center gap-1"><Star className="size-3 fill-[#ee9833] text-[#ee9833]" />{game.rating.toFixed(1)}</span>}
          </div>
        </div>
        <div className="flex items-start justify-between gap-4 pt-4">
          <div className="min-w-0">
            <h3 className={cn("truncate font-semibold tracking-[-.03em] transition-colors group-hover:text-[#ee9833]", large ? "text-2xl" : "text-lg")}>{game.title}</h3>
            <p className="mt-1 truncate text-xs text-neutral-500">{game.creatorName}{game.seriesTitle ? ` · ${game.seriesTitle}` : ""}</p>
          </div>
          <ArrowUpRight className="mt-1 size-4 shrink-0 text-neutral-600 transition-all group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-[#ee9833]" />
        </div>
        {!large && <p className="mt-2 line-clamp-2 min-h-10 text-sm leading-5 text-neutral-400">{game.tagline}</p>}
      </Link>
    </article>
  );
}
