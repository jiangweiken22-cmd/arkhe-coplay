import { useEffect, useMemo, useRef, useState } from "react";
import { Play, Sparkles, Zap } from "lucide-react";
import type { CatalogGame } from "@/lib/types";
import { cn } from "@/lib/utils";

const AUTO_LAUNCH_MS = 1800;

export function HighlightReelPreview({
  game,
  active,
  autoLaunchEnabled,
  launched,
  loaded,
  onLaunch,
  index,
}: {
  game: CatalogGame;
  active: boolean;
  autoLaunchEnabled: boolean;
  launched: boolean;
  loaded: boolean;
  onLaunch: () => void;
  index: number;
}) {
  const hudCanvasRef = useRef<HTMLCanvasElement>(null);
  const dwellCycleKey = `${game.id}:${active ? 1 : 0}:${autoLaunchEnabled ? 1 : 0}:${launched ? 1 : 0}`;
  const [dwellState, setDwellState] = useState<{ key: string; progress: number }>(() => ({
    key: dwellCycleKey,
    progress: 0,
  }));
  const dwellProgress =
    active && autoLaunchEnabled && !launched && dwellState.key === dwellCycleKey
      ? dwellState.progress
      : 0;
  const [captionIdx, setCaptionIdx] = useState(0);
  const launchedAutoRef = useRef(false);
  const onLaunchRef = useRef(onLaunch);
  useEffect(() => {
    onLaunchRef.current = onLaunch;
  }, [onLaunch]);

  const captions = useMemo(() => {
    const typeText = game.contentKind === "application" ? "交互微应用实机演示" : "60fps 实机高光切片";
    return [
      `${typeText} · ${game.genre}`,
      game.controls ? `推荐操控：${game.controls}` : "点击画面或停留 1.8s 自动切入沙箱真机",
      `主创 ${game.creatorName} · 30s 免费试玩免下载`,
    ];
  }, [game.contentKind, game.genre, game.controls, game.creatorName]);

  // Rotate highlight keyframe subtitle every 2.4s
  useEffect(() => {
    if (!active || launched) return;
    const id = window.setInterval(() => {
      setCaptionIdx((prev) => (prev + 1) % captions.length);
    }, 2400);
    return () => window.clearInterval(id);
  }, [active, launched, captions.length]);

  // 1.8s dwell auto-launch countdown ring
  useEffect(() => {
    launchedAutoRef.current = false;
    if (!active || !autoLaunchEnabled || launched) return;
    const start = performance.now();
    let raf = 0;
    const tick = (now: number) => {
      const elapsed = now - start;
      const pct = Math.min(1, elapsed / AUTO_LAUNCH_MS);
      setDwellState({ key: dwellCycleKey, progress: pct });
      if (pct >= 1) {
        if (!launchedAutoRef.current) {
          launchedAutoRef.current = true;
          onLaunchRef.current();
        }
        return;
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [active, autoLaunchEnabled, launched, dwellCycleKey]);

  // Lightweight 60fps Canvas2D highlight HUD pulse & waveform overlay
  useEffect(() => {
    if (!active || (launched && loaded)) return;
    const canvas = hudCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let raf = 0;
    let frame = 0;

    const render = () => {
      const w = canvas.width;
      const h = canvas.height;
      ctx.clearRect(0, 0, w, h);

      const t = frame * 0.045;
      // Subtle top/bottom vignette telemetry grid
      ctx.strokeStyle = "rgba(245, 243, 238, 0.07)";
      ctx.lineWidth = 1;
      for (let x = 48; x < w; x += 64) {
        ctx.beginPath();
        ctx.moveTo(x, h - 130);
        ctx.lineTo(x, h - 22);
        ctx.stroke();
      }

      // Live audio/action highlight waveform at bottom-left
      const bars = 26;
      const startX = 24;
      const baseY = h - 34;
      for (let i = 0; i < bars; i += 1) {
        const wave = Math.abs(Math.sin(t + i * 0.42) * Math.cos(t * 0.55 - i * 0.21));
        const barH = 8 + wave * 34;
        ctx.fillStyle = i % 5 === 0 ? "rgba(217, 107, 39, 0.92)" : "rgba(245, 243, 238, 0.36)";
        ctx.fillRect(startX + i * 9, baseY - barH, 5, barH);
      }

      // Scanning highlight pulse beam across viewport
      const scanY = ((t * 42) % (h + 120)) - 60;
      const grad = ctx.createLinearGradient(0, scanY - 30, 0, scanY + 30);
      grad.addColorStop(0, "rgba(217, 107, 39, 0)");
      grad.addColorStop(0.5, "rgba(217, 107, 39, 0.14)");
      grad.addColorStop(1, "rgba(217, 107, 39, 0)");
      ctx.fillStyle = grad;
      ctx.fillRect(0, scanY - 30, w, 60);

      // Corner kinetic reticle brackets
      const pulse = 0.55 + Math.sin(t * 1.4) * 0.25;
      ctx.strokeStyle = `rgba(217, 107, 39, ${pulse.toFixed(2)})`;
      ctx.lineWidth = 2;
      const m = 22;
      const len = 18;
      // top-left
      ctx.beginPath();
      ctx.moveTo(m, m + len);
      ctx.lineTo(m, m);
      ctx.lineTo(m + len, m);
      // top-right
      ctx.moveTo(w - m - len, m);
      ctx.lineTo(w - m, m);
      ctx.lineTo(w - m, m + len);
      ctx.stroke();

      frame += 1;
      if (!reduced) {
        raf = requestAnimationFrame(render);
      }
    };

    render();
    return () => cancelAnimationFrame(raf);
  }, [active, launched, loaded]);

  // Keep preview visible as a zero-white-flash mask while iframe is warming up, then fade out in 150ms
  const hiddenAfterLoaded = launched && loaded;
  const ringRadius = 21;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const ringOffset = ringCircumference * (1 - dwellProgress);

  return (
    <div
      className={cn(
        "absolute inset-0 z-[5] transition-opacity duration-150 ease-out",
        hiddenAfterLoaded ? "pointer-events-none opacity-0" : "opacity-100",
      )}
      aria-hidden={hiddenAfterLoaded}
    >
      {/* Kinetic cover layer */}
      <div className={cn("discovery-cover", active && "is-kinetic")}>
        {game.coverUrl ? (
          <img src={game.coverUrl} alt="" loading={index < 2 ? "eager" : "lazy"} />
        ) : (
          <div className="discovery-cover-fallback">{game.title.slice(0, 1)}</div>
        )}
      </div>
      <div className="discovery-shade" />

      {/* 60fps Canvas2D highlight telemetry layer */}
      <canvas
        ref={hudCanvasRef}
        width={720}
        height={480}
        className="pointer-events-none absolute inset-0 h-full w-full opacity-90"
      />

      {/* Interactive click-to-play center overlay (only before launch) */}
      {!launched && (
        <div className="absolute inset-0 z-10 flex flex-col items-center justify-center pb-44 pl-5 pr-16 text-center md:p-6">
          <button
            type="button"
            onClick={onLaunch}
            className="group relative flex max-w-full flex-col items-center gap-2.5 rounded-[14px] border border-white/20 bg-[#111113]/85 px-5 py-4 text-[#F5F3EE] shadow-2xl backdrop-blur-md transition-all hover:scale-[1.02] hover:border-[#D96B27]/80 hover:bg-[#111113]/95 md:gap-3 md:px-7 md:py-5"
            aria-label={`点击秒切真机体验 ${game.title}`}
          >
            <div className="relative grid size-14 place-items-center">
              <svg className="absolute inset-0 size-14 -rotate-90" viewBox="0 0 48 48">
                <circle
                  cx="24"
                  cy="24"
                  r={ringRadius}
                  fill="none"
                  stroke="rgba(245,243,238,0.18)"
                  strokeWidth="2.5"
                />
                {autoLaunchEnabled && active && (
                  <circle
                    cx="24"
                    cy="24"
                    r={ringRadius}
                    fill="none"
                    stroke="#D96B27"
                    strokeWidth="2.8"
                    strokeLinecap="round"
                    strokeDasharray={ringCircumference}
                    strokeDashoffset={ringOffset}
                  />
                )}
              </svg>
              <span className="grid size-10 place-items-center rounded-full bg-[#D96B27] text-white transition-transform group-hover:scale-105">
                <Play className="ml-0.5 size-4.5 fill-current" />
              </span>
            </div>
            <div className="space-y-1">
              <p className="flex items-center justify-center gap-1.5 text-sm font-bold text-[#F5F3EE]">
                <Zap className="size-3.5 text-[#E89B4C]" />
                {autoLaunchEnabled && active
                  ? `实机高光预览 · ${Math.max(0.1, ((1 - dwellProgress) * AUTO_LAUNCH_MS) / 1000).toFixed(1)}s 后秒切真机`
                  : "点击立即秒切沙箱真机"}
              </p>
              <p className="mono flex items-center justify-center gap-1.5 text-[10px] text-[#B8B5AD]">
                <Sparkles className="size-3 text-[#D96B27]" />
                {captions[captionIdx]}
              </p>
            </div>
          </button>
        </div>
      )}
    </div>
  );
}
