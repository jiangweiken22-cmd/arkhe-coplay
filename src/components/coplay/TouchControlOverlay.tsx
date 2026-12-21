import { useState } from "react";
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, Gamepad2, X } from "lucide-react";
import type { VirtualInputAction } from "@/hooks/useExperienceSession";
import { cn } from "@/lib/utils";

export function TouchControlOverlay({
  onInput,
  className,
}: {
  onInput: (action: VirtualInputAction, pressed: boolean) => void;
  className?: string;
}) {
  const [expanded, setExpanded] = useState(false);
  const [pressedKey, setPressedKey] = useState<VirtualInputAction | null>(null);

  const bindPress = (action: VirtualInputAction) => ({
    onPointerDown: (e: React.PointerEvent) => {
      e.preventDefault();
      e.stopPropagation();
      setPressedKey(action);
      onInput(action, true);
    },
    onPointerUp: (e: React.PointerEvent) => {
      e.preventDefault();
      e.stopPropagation();
      setPressedKey(null);
      onInput(action, false);
    },
    onPointerLeave: () => {
      if (pressedKey === action) {
        setPressedKey(null);
        onInput(action, false);
      }
    },
    onPointerCancel: () => {
      if (pressedKey === action) {
        setPressedKey(null);
        onInput(action, false);
      }
    },
  });

  if (!expanded) {
    return (
      <button
        type="button"
        onClick={() => setExpanded(true)}
        data-testid="touch-pad-toggle"
        className={cn(
          "inline-flex h-9 items-center gap-1.5 rounded-full border border-white/20 bg-[#111113]/85 px-3 text-xs font-medium text-[#F5F3EE] backdrop-blur-md transition-colors hover:border-[#D96B27] hover:text-[#F3A46F]",
          className,
        )}
        aria-label="展开虚拟触控手柄"
      >
        <Gamepad2 className="size-3.5 text-[#D96B27]" />
        <span>虚拟手柄</span>
      </button>
    );
  }

  const btnBase =
    "grid place-items-center rounded-[10px] border border-white/20 bg-[#19191C]/90 text-[#F5F3EE] select-none touch-none transition-colors active:bg-[#D96B27] active:border-[#D96B27]";

  return (
    <div
      className={cn(
        "flex flex-col gap-2 rounded-[14px] border border-white/20 bg-[#111113]/90 p-3 text-[#F5F3EE] shadow-2xl backdrop-blur-md",
        className,
      )}
      aria-label="虚拟触控输入桥"
    >
      <div className="flex items-center justify-between gap-4">
        <span className="mono flex items-center gap-1.5 text-[10px] uppercase tracking-wider text-[#B8B5AD]">
          <Gamepad2 className="size-3 text-[#D96B27]" />
          ARKHE INPUT BRIDGE
        </span>
        <button
          type="button"
          onClick={() => setExpanded(false)}
          className="grid size-6 place-items-center rounded-full bg-white/10 text-[#F5F3EE] hover:bg-white/20"
          aria-label="收起虚拟手柄"
        >
          <X className="size-3.5" />
        </button>
      </div>
      <div className="flex items-center gap-4">
        {/* D-Pad */}
        <div className="grid grid-cols-3 gap-1">
          <div />
          <button
            type="button"
            aria-label="方向上"
            className={cn(btnBase, "size-10", pressedKey === "up" && "border-[#D96B27] bg-[#D96B27]")}
            {...bindPress("up")}
          >
            <ArrowUp className="size-4" />
          </button>
          <div />
          <button
            type="button"
            aria-label="方向左"
            className={cn(btnBase, "size-10", pressedKey === "left" && "border-[#D96B27] bg-[#D96B27]")}
            {...bindPress("left")}
          >
            <ArrowLeft className="size-4" />
          </button>
          <button
            type="button"
            aria-label="方向下"
            className={cn(btnBase, "size-10", pressedKey === "down" && "border-[#D96B27] bg-[#D96B27]")}
            {...bindPress("down")}
          >
            <ArrowDown className="size-4" />
          </button>
          <button
            type="button"
            aria-label="方向右"
            className={cn(btnBase, "size-10", pressedKey === "right" && "border-[#D96B27] bg-[#D96B27]")}
            {...bindPress("right")}
          >
            <ArrowRight className="size-4" />
          </button>
        </div>

        {/* Action Buttons */}
        <div className="flex flex-col gap-2">
          <button
            type="button"
            aria-label="主动作键 A"
            className={cn(
              btnBase,
              "h-10 w-16 rounded-full border-[#D96B27]/60 bg-[#D96B27]/85 text-xs font-bold text-white",
              pressedKey === "action" && "bg-[#C25B1B]",
            )}
            {...bindPress("action")}
          >
            动作 A
          </button>
          <button
            type="button"
            aria-label="副动作键 B"
            className={cn(
              btnBase,
              "h-9 w-16 rounded-full text-xs font-semibold",
              pressedKey === "secondary" && "border-[#D96B27] bg-[#D96B27]",
            )}
            {...bindPress("secondary")}
          >
            辅助 B
          </button>
        </div>
      </div>
    </div>
  );
}
