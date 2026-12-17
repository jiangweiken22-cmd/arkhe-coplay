import { useEffect, useRef, useState } from "react";
import { Aperture, Camera, Crosshair, LoaderCircle, RotateCcw, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { PlaytestAnnotation } from "@/lib/coplay-client";
import { captureSingleSandboxFrame } from "@/lib/promo-recorder";

const BOARD_W = 560;
const BOARD_H = 315;

export function PlaytestAnnotator({
  coverUrl,
  gameTitle,
  annotations,
  onChange,
  onSnapshotChange,
  iframeRef,
}: {
  coverUrl?: string | null;
  gameTitle: string;
  annotations: PlaytestAnnotation[];
  onChange: (next: PlaytestAnnotation[]) => void;
  onSnapshotChange: (dataUrl: string | null) => void;
  iframeRef?: React.RefObject<HTMLIFrameElement | null>;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const bgImgRef = useRef<HTMLImageElement | null>(null);
  const [labelText, setLabelText] = useState("此处操作热区/反馈可优化");
  const [draftBox, setDraftBox] = useState<{ x: number; y: number; w: number; h: number } | null>(null);
  const dragStartRef = useRef<{ x: number; y: number } | null>(null);
  const [imgVersion, setImgVersion] = useState(0);
  const [liveFrameUrl, setLiveFrameUrl] = useState<string | null>(null);
  const [capturing, setCapturing] = useState(false);

  const activeBgUrl = liveFrameUrl || coverUrl || null;

  useEffect(() => {
    bgImgRef.current = null;
    if (!activeBgUrl) {
      setImgVersion((v) => v + 1);
      return;
    }
    const img = new Image();
    if (!activeBgUrl.startsWith("data:")) {
      img.crossOrigin = "anonymous";
    }
    img.onload = () => {
      bgImgRef.current = img;
      setImgVersion((v) => v + 1);
    };
    img.onerror = () => {
      bgImgRef.current = null;
      setImgVersion((v) => v + 1);
    };
    img.src = activeBgUrl;
  }, [activeBgUrl]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    ctx.clearRect(0, 0, BOARD_W, BOARD_H);
    ctx.fillStyle = "#19191C";
    ctx.fillRect(0, 0, BOARD_W, BOARD_H);

    if (bgImgRef.current) {
      const img = bgImgRef.current;
      const scale = Math.max(BOARD_W / img.naturalWidth, BOARD_H / img.naturalHeight);
      const dw = img.naturalWidth * scale;
      const dh = img.naturalHeight * scale;
      ctx.drawImage(img, (BOARD_W - dw) / 2, (BOARD_H - dh) / 2, dw, dh);
      ctx.fillStyle = liveFrameUrl ? "rgba(17, 17, 19, 0.12)" : "rgba(17, 17, 19, 0.24)";
      ctx.fillRect(0, 0, BOARD_W, BOARD_H);
    } else {
      ctx.fillStyle = "#F5F3EE";
      ctx.font = "600 18px sans-serif";
      ctx.fillText(`《${gameTitle}》实机标注画板`, 24, 48);
      ctx.fillStyle = "#B8B5AD";
      ctx.font = "400 13px sans-serif";
      ctx.fillText("按住鼠标拖拽框选需要优化的界面/关卡区域", 24, 76);
    }

    // Draw saved annotations
    annotations.forEach((box, idx) => {
      const rx = box.x * BOARD_W;
      const ry = box.y * BOARD_H;
      const rw = box.w * BOARD_W;
      const rh = box.h * BOARD_H;

      ctx.strokeStyle = "#D96B27";
      ctx.lineWidth = 2.5;
      ctx.strokeRect(rx, ry, rw, rh);
      ctx.fillStyle = "rgba(217, 107, 39, 0.16)";
      ctx.fillRect(rx, ry, rw, rh);

      const tag = `#${idx + 1} ${box.label.slice(0, 18)}`;
      ctx.font = "600 11px sans-serif";
      const tw = ctx.measureText(tag).width + 12;
      const ty = Math.max(20, ry - 6);
      ctx.fillStyle = "#D96B27";
      ctx.fillRect(rx, ty - 16, tw, 18);
      ctx.fillStyle = "#FFFFFF";
      ctx.fillText(tag, rx + 6, ty - 3);
    });

    // Draw active drag rectangle
    if (draftBox) {
      ctx.strokeStyle = "#F5F3EE";
      ctx.setLineDash([5, 4]);
      ctx.lineWidth = 2;
      ctx.strokeRect(
        draftBox.x * BOARD_W,
        draftBox.y * BOARD_H,
        draftBox.w * BOARD_W,
        draftBox.h * BOARD_H,
      );
      ctx.setLineDash([]);
    }

    try {
      const shouldEmit = annotations.length > 0 || Boolean(liveFrameUrl);
      onSnapshotChange(shouldEmit ? canvas.toDataURL("image/png") : null);
    } catch {
      onSnapshotChange(null);
    }
  }, [annotations, draftBox, gameTitle, imgVersion, liveFrameUrl, onSnapshotChange]);

  const handleCaptureLiveFrame = async () => {
    if (capturing) return;
    setCapturing(true);
    try {
      const frame = await captureSingleSandboxFrame(iframeRef?.current ?? null, 800);
      if (frame) {
        setLiveFrameUrl(frame);
        toast.success("已抓取当前沙箱实机运行帧作为标注底图！");
      } else {
        setLiveFrameUrl(null);
        toast.info("当前无活跃沙箱 Canvas 帧，已优雅回退至作品封面底图");
      }
    } finally {
      setCapturing(false);
    }
  };

  const toNormalized = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = Math.min(1, Math.max(0, (e.clientX - rect.left) / Math.max(1, rect.width)));
    const y = Math.min(1, Math.max(0, (e.clientY - rect.top) / Math.max(1, rect.height)));
    return { x, y };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    const pt = toNormalized(e);
    dragStartRef.current = pt;
    setDraftBox({ x: pt.x, y: pt.y, w: 0, h: 0 });
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!dragStartRef.current) return;
    const pt = toNormalized(e);
    const start = dragStartRef.current;
    setDraftBox({
      x: Math.min(start.x, pt.x),
      y: Math.min(start.y, pt.y),
      w: Math.abs(pt.x - start.x),
      h: Math.abs(pt.y - start.y),
    });
  };

  const handlePointerUp = () => {
    if (!dragStartRef.current || !draftBox) {
      dragStartRef.current = null;
      setDraftBox(null);
      return;
    }
    dragStartRef.current = null;
    if (draftBox.w >= 0.04 && draftBox.h >= 0.04) {
      onChange([
        ...annotations,
        {
          x: Number(draftBox.x.toFixed(3)),
          y: Number(draftBox.y.toFixed(3)),
          w: Number(draftBox.w.toFixed(3)),
          h: Number(draftBox.h.toFixed(3)),
          label: labelText.trim() || "试玩问题标注",
        },
      ]);
    }
    setDraftBox(null);
  };

  return (
    <div className="space-y-3 rounded-[12px] border border-[#E3DDD3] bg-[#FAF7F2] p-3.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="flex items-center gap-1.5 text-xs font-semibold text-[#16161A]">
          <Camera className="size-3.5 text-[#D96B27]" />
          原生 Canvas2D 截图标注画板（拖拽框选问题区域）
        </p>
        <div className="flex flex-wrap items-center gap-2">
          {liveFrameUrl && (
            <span className="mono rounded bg-[#E4F2EA] px-2 py-0.5 text-[10px] font-semibold text-[#1F8A5B]">
              实机帧已就绪
            </span>
          )}
          <Button
            type="button"
            variant="outline"
            size="sm"
            data-testid="capture-live-frame-btn"
            disabled={capturing}
            onClick={() => void handleCaptureLiveFrame()}
            className="h-7 rounded-[7px] border-[#D96B27]/50 bg-[#FFFFFF] px-2.5 text-[11px] font-semibold text-[#A84910] hover:bg-[#FBE9DC]"
          >
            {capturing ? <LoaderCircle className="size-3 animate-spin" /> : <Aperture className="size-3" />}
            截取当前实机画面
          </Button>
          {liveFrameUrl && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => setLiveFrameUrl(null)}
              className="h-7 px-2 text-[11px] text-[#6E6F76]"
            >
              <RotateCcw className="size-3" />
              封面
            </Button>
          )}
          <span className="mono text-[10px] text-[#6E6F76]">已标注 {annotations.length} 处</span>
        </div>
      </div>

      <div className="flex flex-col gap-2 sm:flex-row">
        <Input
          value={labelText}
          onChange={(e) => setLabelText(e.target.value)}
          placeholder="先输入下一处框选批注文字…"
          className="h-9 rounded-[8px] border-[#C9C2B6] bg-[#FFFFFF] text-xs"
          maxLength={60}
        />
        {annotations.length > 0 && (
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => onChange([])}
            className="h-9 shrink-0 rounded-[8px]"
          >
            <Trash2 className="size-3.5" />
            清空标注
          </Button>
        )}
      </div>

      <div className="relative overflow-hidden rounded-[10px] border border-[#C9C2B6] bg-[#19191C]">
        <canvas
          ref={canvasRef}
          width={BOARD_W}
          height={BOARD_H}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          className="block aspect-video w-full cursor-crosshair touch-none"
        />
        <span className="mono pointer-events-none absolute bottom-2 right-2 inline-flex items-center gap-1 rounded bg-[#111113]/80 px-2 py-0.5 text-[10px] text-[#F5F3EE]">
          <Crosshair className="size-3 text-[#D96B27]" />
          {liveFrameUrl ? "实机画面底图 · 拖拽画框" : "拖拽画框添加批注"}
        </span>
      </div>

      {annotations.length > 0 && (
        <ul className="space-y-1.5">
          {annotations.map((box, idx) => (
            <li
              key={`${box.x}-${box.y}-${idx}`}
              className="flex items-center justify-between gap-2 rounded-[8px] border border-[#E3DDD3] bg-[#FFFFFF] px-3 py-1.5 text-xs"
            >
              <span className="truncate text-[#16161A]">
                <strong className="mono mr-1.5 text-[#A84910]">#{idx + 1}</strong>
                {box.label}
              </span>
              <button
                type="button"
                onClick={() => onChange(annotations.filter((_, i) => i !== idx))}
                className="text-[#6E6F76] hover:text-[#C53838]"
                aria-label={`删除第 ${idx + 1} 条标注`}
              >
                <Trash2 className="size-3.5" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
