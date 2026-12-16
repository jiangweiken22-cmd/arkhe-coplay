import { Link } from "react-router";
import { Play } from "lucide-react";
import { cn } from "@/lib/utils";

export function BrandMark({ compact = false, className }: { compact?: boolean; className?: string }) {
  return (
    <Link to="/" className={cn("group inline-flex min-h-11 items-center gap-3", className)} aria-label="Arkhe Coplay 首页">
      <span className="relative grid size-10 shrink-0 place-items-center overflow-hidden rounded-xl bg-[#ee9833] text-[#171815] transition-transform duration-200 group-hover:-rotate-3">
        <Play className="ml-0.5 size-5 fill-current" strokeWidth={1.5} />
        <span className="absolute bottom-0 left-0 h-1 w-full bg-black/15" />
      </span>
      {!compact && (
        <span className="leading-none">
          <span className="block text-[21px] font-bold tracking-[-.055em]">Arkhe</span>
          <span className="mono mt-1 block text-[9px] font-semibold tracking-[.24em] text-[#ee9833]">COPLAY</span>
        </span>
      )}
    </Link>
  );
}
