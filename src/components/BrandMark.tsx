import { Link } from "react-router";
import { Play } from "lucide-react";
import { cn } from "@/lib/utils";

export function BrandMark({
  compact = false,
  surface = "paper",
  className,
}: {
  compact?: boolean;
  surface?: "paper" | "stage";
  className?: string;
}) {
  const isStage = surface === "stage";
  return (
    <Link
      to="/"
      className={cn("group inline-flex min-h-11 items-center gap-3", className)}
      aria-label="源创 · ArkheCoplay 首页"
    >
      <span
        className={cn(
          "relative grid size-10 shrink-0 place-items-center overflow-hidden rounded-[10px] bg-[#D96B27] text-white shadow-xs transition-transform duration-200 group-hover:-rotate-3",
          isStage && "ring-1 ring-white/15",
        )}
      >
        <Play className="ml-0.5 size-4.5 fill-current" strokeWidth={1.75} />
        <span className="absolute bottom-0 left-0 h-1 w-full bg-black/20" />
      </span>
      {!compact && (
        <span className="leading-none">
          <span
            className={cn(
              "flex items-baseline gap-1.5 text-[19px] font-bold tracking-[-.04em]",
              isStage ? "text-[#F5F3EE]" : "text-[#16161A]",
            )}
          >
            <span>源创</span>
            <span
              className={cn(
                "text-[12px] font-medium tracking-normal",
                isStage ? "text-[#B8B5AD]" : "text-[#6E6F76]",
              )}
            >
              ·
            </span>
            <span className="text-[15px] font-semibold tracking-[-.03em]">ArkheCoplay</span>
          </span>
          <span
            className={cn(
              "mono mt-1 block text-[9px] font-semibold tracking-[.22em]",
              isStage ? "text-[#E6884A]" : "text-[#A84910]",
            )}
          >
            ARKHE COPLAY
          </span>
        </span>
      )}
    </Link>
  );
}
