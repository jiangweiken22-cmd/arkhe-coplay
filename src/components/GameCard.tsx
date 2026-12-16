import { ArrowUpRight, Play, Star } from "lucide-react";
import { Link } from "react-router";
import type { CatalogGame } from "@/lib/types";
import { compactNumber } from "@/lib/format";
import { cn } from "@/lib/utils";
import { graphicsRequirement } from "@/hooks/useGraphicsCapability";

export function GameCard({
  game,
  index = 0,
  large = false,
  className,
}: {
  game: CatalogGame;
  index?: number;
  large?: boolean;
  className?: string;
}) {
  const requirement = graphicsRequirement(game.engine);
  const isApplication = game.contentKind === "application";
  return (
    <article
      className={cn(
        "group min-w-0 rounded-[14px] border border-[#E3DDD3] bg-[#FFFFFF] p-3 transition-all duration-200 hover:-translate-y-0.5 hover:border-[#D96B27]/60 hover:shadow-[0_12px_30px_rgba(22,22,26,0.06)]",
        className,
      )}
    >
      <Link
        to={`/game/${game.slug}`}
        className="block focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D96B27] focus-visible:ring-offset-4 focus-visible:ring-offset-[#FAF7F2]"
      >
        <div
          data-preserve-dark="true"
          className={cn(
            "relative overflow-hidden rounded-[10px] border border-[#E3DDD3] bg-[#19191C]",
            large ? "aspect-[16/11]" : "aspect-[16/10]",
          )}
        >
          {game.coverUrl ? (
            <img
              src={game.coverUrl}
              alt={`${game.title}${isApplication ? "应用" : "游戏"}封面`}
              className="h-full w-full object-cover transition-transform duration-500 ease-out group-hover:scale-[1.03]"
              loading={index < 3 ? "eager" : "lazy"}
            />
          ) : (
            <div className="grid h-full place-items-center bg-[#202024] text-5xl font-black text-white/15">
              {game.title.slice(0, 1)}
            </div>
          )}
          <div className="media-gradient absolute inset-0" />
          <div className="absolute left-3 top-3 flex flex-wrap items-center gap-1.5">
            <span className="mono rounded-[6px] bg-[#D96B27] px-2 py-1 text-[9px] font-semibold uppercase tracking-[.08em] text-white">
              {isApplication ? "应用" : "游戏"}
            </span>
            <span className="mono rounded-[6px] bg-[#111113]/80 px-2 py-1 text-[9px] uppercase tracking-[.08em] text-[#F5F3EE] backdrop-blur-sm">
              {game.genre}
            </span>
            {requirement !== "html5" && (
              <span className="mono rounded-[6px] bg-white/95 px-2 py-1 text-[9px] font-semibold uppercase text-[#16161A]">
                {requirement === "webgpu" ? "WebGPU" : "WebGL2"}
              </span>
            )}
            {game.zone === "incubation" && (
              <span className="mono rounded-[6px] bg-[#1F8A5B] px-2 py-1 text-[9px] font-semibold uppercase tracking-[.08em] text-white">
                孵化池
              </span>
            )}
            {game.sourceType === "open_source" && (
              <span className="mono rounded-[6px] bg-[#FAF7F2]/95 px-2 py-1 text-[9px] font-semibold uppercase tracking-[.06em] text-[#16161A]">
                开源精选
              </span>
            )}
          </div>
          <div className="absolute bottom-3 right-3 grid size-10 translate-y-1.5 place-items-center rounded-[10px] bg-[#D96B27] text-white opacity-0 shadow-md transition-all duration-200 group-hover:translate-y-0 group-hover:opacity-100 group-focus-within:translate-y-0 group-focus-within:opacity-100">
            <Play className="ml-0.5 size-4.5 fill-current" />
          </div>
          <div className="absolute bottom-3 left-3 flex items-center gap-3 text-[11px] text-[#F5F3EE]">
            <span className="mono">{compactNumber(game.plays)} 次体验</span>
            {game.rating > 0 && (
              <span className="flex items-center gap-1">
                <Star className="size-3 fill-[#E89B4C] text-[#E89B4C]" />
                {game.rating.toFixed(1)}
              </span>
            )}
          </div>
        </div>
        <div className="flex items-start justify-between gap-3 px-1 pt-3.5">
          <div className="min-w-0">
            <h3
              className={cn(
                "truncate font-semibold tracking-[-.025em] text-[#16161A] transition-colors group-hover:text-[#A84910]",
                large ? "text-xl" : "text-base",
              )}
            >
              {game.title}
            </h3>
            <p className="mt-1 truncate text-xs text-[#6E6F76]">
              {game.creatorName}
              {game.seriesTitle ? ` · ${game.seriesTitle}` : ""}
            </p>
          </div>
          <ArrowUpRight className="mt-1 size-4 shrink-0 text-[#6E6F76] transition-all group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-[#D96B27]" />
        </div>
        {!large && (
          <p className="mt-2 line-clamp-2 min-h-10 px-1 pb-1 text-xs leading-5 text-[#55565E]">
            {game.tagline}
          </p>
        )}
      </Link>
    </article>
  );
}
