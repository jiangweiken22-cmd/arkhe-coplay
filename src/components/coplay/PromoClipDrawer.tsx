import { useEffect, useMemo, useRef, useState } from "react";
import {
  Check,
  Copy,
  Download,
  Film,
  LoaderCircle,
  QrCode,
  Send,
  Sparkles,
  Square,
  Video,
} from "lucide-react";
import { toast } from "sonner";
import { buildRefCode } from "@contracts/coplay";
import { useAuth } from "@/hooks/useAuth";
import { LoginDialog } from "@/components/LoginDialog";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { copyText } from "@/lib/format";
import { useCoplayHub, useRegisterPromoClip } from "@/lib/coplay-client";
import {
  PROMO_HEIGHT,
  PROMO_WIDTH,
  drawPromoFrame,
  generateSocialCopyPack,
  startPromoClipRecording,
  type RecordPromoClipController,
  type RecordedPromoClip,
  type SocialChannel,
} from "@/lib/promo-recorder";
import { encodeQrMatrix, qrMatrixToSvgDataUrl } from "@/lib/qr-matrix";
import type { CatalogGame } from "@/lib/types";
import { cn } from "@/lib/utils";

const CHANNELS: Array<{ id: SocialChannel; label: string }> = [
  { id: "douyin", label: "抖音短视频" },
  { id: "xiaohongshu", label: "小红书笔记" },
  { id: "bilibili", label: "B站动态/专栏" },
];

const DURATIONS = [6, 10, 15] as const;

export function PromoClipDrawer({
  open,
  onOpenChange,
  game,
  iframeRef,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  game: Pick<CatalogGame, "id" | "slug" | "title" | "tagline" | "creatorName" | "genre" | "contentKind" | "coverUrl">;
  iframeRef?: React.RefObject<HTMLIFrameElement | null>;
}) {
  const { user } = useAuth();
  const [loginOpen, setLoginOpen] = useState(false);
  const [duration, setDuration] = useState<number>(10);
  const [channel, setChannel] = useState<SocialChannel>("douyin");
  const [recording, setRecording] = useState(false);
  const [progress, setProgress] = useState(0);
  const [recorded, setRecorded] = useState<RecordedPromoClip | null>(null);
  const [copied, setCopied] = useState(false);
  const [registeredBadge, setRegisteredBadge] = useState<string | null>(null);

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const controllerRef = useRef<RecordPromoClipController | null>(null);
  const registerClip = useRegisterPromoClip();
  const hubQuery = useCoplayHub(game.id, open && Boolean(user));

  const activeRefCode = useMemo(() => {
    if (hubQuery.hub.mySummary.refCode) return hubQuery.hub.mySummary.refCode;
    if (user?.id) return buildRefCode(user.id, "clip");
    return null;
  }, [hubQuery.hub.mySummary.refCode, user?.id]);

  const copyPack = useMemo(
    () =>
      generateSocialCopyPack({
        title: game.title,
        slug: game.slug,
        tagline: game.tagline,
        creatorName: game.creatorName,
        genre: game.genre,
        contentKind: game.contentKind === "application" ? "application" : "game",
        channel,
        refCode: activeRefCode,
      }),
    [game.title, game.slug, game.tagline, game.creatorName, game.genre, game.contentKind, channel, activeRefCode],
  );

  const qrPreviewUrl = useMemo(() => {
    const matrix = encodeQrMatrix(copyPack.shareUrl, { truncate: true });
    return qrMatrixToSvgDataUrl(matrix, { quietZoneModules: 2, darkColor: "#16161A", lightColor: "#FFFFFF" });
  }, [copyPack.shareUrl]);

  const [captionText, setCaptionText] = useState(copyPack.fullText);

  useEffect(() => {
    setCaptionText(copyPack.fullText);
  }, [copyPack.fullText]);

  // Draw initial static preview frame when drawer opens
  useEffect(() => {
    if (!open || recording || recorded) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    canvas.width = PROMO_WIDTH;
    canvas.height = PROMO_HEIGHT;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let cancelled = false;
    const renderPreview = (img?: HTMLImageElement | null) => {
      if (cancelled) return;
      drawPromoFrame(ctx, {
        width: PROMO_WIDTH,
        height: PROMO_HEIGHT,
        elapsedSeconds: 1.2,
        totalDurationSeconds: duration,
        title: game.title,
        tagline: game.tagline,
        creatorName: game.creatorName,
        genre: game.genre,
        slug: game.slug,
        contentKind: game.contentKind === "application" ? "application" : "game",
        refCode: activeRefCode,
        coverImage: img ?? null,
        coverWidth: img?.naturalWidth,
        coverHeight: img?.naturalHeight,
      });
    };

    renderPreview(null);
    if (game.coverUrl) {
      const img = new Image();
      img.crossOrigin = "anonymous";
      img.onload = () => renderPreview(img);
      img.src = game.coverUrl;
    }
    return () => {
      cancelled = true;
    };
  }, [open, recording, recorded, duration, game, activeRefCode]);

  // Clean up object URL on unmount or re-record
  useEffect(() => {
    return () => {
      if (recorded?.url) URL.revokeObjectURL(recorded.url);
    };
  }, [recorded]);

  // Stop recording if drawer closes
  useEffect(() => {
    if (!open && controllerRef.current) {
      controllerRef.current.stopEarly();
      controllerRef.current = null;
      setRecording(false);
    }
  }, [open]);

  const handleStartRecord = async () => {
    const canvas = canvasRef.current;
    if (!canvas || recording) return;
    if (recorded?.url) URL.revokeObjectURL(recorded.url);
    setRecorded(null);
    setRegisteredBadge(null);
    setProgress(0);
    setRecording(true);

    const controller = startPromoClipRecording({
      canvas,
      durationSeconds: duration,
      title: game.title,
      tagline: game.tagline,
      creatorName: game.creatorName,
      genre: game.genre,
      slug: game.slug,
      contentKind: game.contentKind === "application" ? "application" : "game",
      refCode: activeRefCode,
      coverUrl: game.coverUrl,
      iframe: iframeRef?.current ?? null,
      onProgress: (elapsed, total) => setProgress(Math.min(1, elapsed / total)),
    });
    controllerRef.current = controller;

    try {
      const clip = await controller.promise;
      setRecorded(clip);
      toast.success(
        `9:16 联名短片已合成（${clip.durationSeconds}s · .${clip.extension}），片尾已嵌入真实可扫码二维码`,
      );
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "浏览器原生录屏失败");
    } finally {
      controllerRef.current = null;
      setRecording(false);
      setProgress(1);
    }
  };

  const handleStopEarly = () => {
    controllerRef.current?.stopEarly();
  };

  const handleDownload = () => {
    if (!recorded) return;
    const a = document.createElement("a");
    a.href = recorded.url;
    a.download = `arkhe-coplay-${game.slug}-9x16.${recorded.extension}`;
    a.click();
    toast.success(`已开始下载 arkhe-coplay-${game.slug}-9x16.${recorded.extension}`);
  };

  const handleCopyCaption = async () => {
    await copyText(captionText);
    setCopied(true);
    toast.success(
      activeRefCode
        ? `带量归因文案已复制（ref=${activeRefCode} · 5% 流量红利已绑定）`
        : "双发种草文案与归因链接已复制",
    );
    window.setTimeout(() => setCopied(false), 1800);
  };

  const handleRegister = async () => {
    if (!user) {
      setLoginOpen(true);
      return;
    }
    try {
      const result = await registerClip.mutateAsync({
        gameId: game.id,
        channel,
        durationSeconds: recorded?.durationSeconds ?? duration,
        captionText,
        assetKey: recorded ? `native-9x16-${game.slug}.${recorded.extension}` : undefined,
      });
      setRegisteredBadge(`${result.coBrandBadge} · 归因链接 ${result.shareUrl}`);
      toast.success(`已登记到创作者发行台（内容编号 #${result.contentItemId}）`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "发行台登记失败");
    }
  };

  return (
    <>
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent
          data-surface="paper"
          data-testid="promo-clip-drawer"
          className="max-h-[92dvh] overflow-y-auto rounded-[14px] border-[#E3DDD3] bg-[#FAF7F2] p-0 text-[#16161A] shadow-2xl sm:max-w-4xl"
        >
          <div className="border-b border-[#E3DDD3] bg-[#FFFFFF] px-6 py-5">
            <DialogHeader>
              <div className="flex flex-wrap items-center gap-2">
                <span className="mono inline-flex items-center gap-1 rounded-[6px] bg-[#FBE9DC] px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-[#A84910]">
                  <Film className="size-3" />
                  BROWSER NATIVE 9:16 RECORDER
                </span>
                <span className="mono rounded-[6px] bg-[#E4F2EA] px-2 py-0.5 text-[10px] font-medium text-[#1F8A5B]">
                  100% 浏览器原生 · 真实可扫码 QR v1–v6
                </span>
              </div>
              <DialogTitle className="mt-2 text-2xl font-bold text-[#16161A]">
                一键录 9:16 联名推广片 ·《{game.title}》
              </DialogTitle>
              <DialogDescription className="text-xs leading-6 text-[#55565E]">
                纯浏览器 Canvas2D + MediaRecorder 30fps 合成：末 1.8 秒自动叠入带真实可扫码 QR 码的「创作者 × 源创 · ArkheCoplay」片尾卡，自动写入你的带量归因码。
              </DialogDescription>
            </DialogHeader>
          </div>

          <div className="grid gap-6 p-5 sm:p-6 md:grid-cols-[252px_minmax(0,1fr)]">
            {/* Left: 9:16 Live Preview Canvas / Recorded Video */}
            <div className="flex flex-col items-center gap-3">
              <div className="relative aspect-[9/16] w-full max-w-[252px] overflow-hidden rounded-[14px] border border-[#E3DDD3] bg-[#111113] shadow-lg">
                <canvas
                  ref={canvasRef}
                  className={cn("h-full w-full object-contain", recorded && !recording && "hidden")}
                />
                {recorded && !recording && (
                  <video
                    src={recorded.url}
                    controls
                    loop
                    playsInline
                    className="h-full w-full object-contain bg-[#111113]"
                  />
                )}
                {recording && (
                  <div className="absolute inset-x-3 bottom-3 rounded-full bg-[#111113]/85 px-3 py-1.5 backdrop-blur-sm">
                    <div className="flex items-center justify-between text-[10px] text-[#F5F3EE]">
                      <span className="mono flex items-center gap-1.5">
                        <span className="size-2 animate-pulse rounded-full bg-[#D96B27]" />
                        正在合成 9:16
                      </span>
                      <span className="mono">{Math.round(progress * 100)}%</span>
                    </div>
                    <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-white/20">
                      <div
                        className="h-full bg-[#D96B27] transition-all"
                        style={{ width: `${Math.round(progress * 100)}%` }}
                      />
                    </div>
                  </div>
                )}
              </div>

              <div className="flex w-full max-w-[252px] flex-col gap-2">
                {!recording ? (
                  <Button
                    type="button"
                    data-testid="promo-start-record"
                    onClick={() => void handleStartRecord()}
                    className="h-10 w-full rounded-[10px] bg-[#D96B27] font-semibold text-white hover:bg-[#C25B1B]"
                  >
                    <Video className="size-4" />
                    {recorded ? `重新录制 ${duration}s 联名片` : `开始录制 ${duration}s 联名片`}
                  </Button>
                ) : (
                  <Button
                    type="button"
                    variant="destructive"
                    onClick={handleStopEarly}
                    className="h-10 w-full rounded-[10px]"
                  >
                    <Square className="size-4 fill-current" />
                    提前结束并生成视频
                  </Button>
                )}

                {recorded && !recording && (
                  <Button
                    type="button"
                    variant="outline"
                    onClick={handleDownload}
                    className="h-10 w-full rounded-[10px] border-[#C9C2B6] bg-[#FFFFFF]"
                  >
                    <Download className="size-4 text-[#D96B27]" />
                    下载本地视频 (.{recorded.extension})
                  </Button>
                )}
              </div>
            </div>

            {/* Right: Attribution QR Banner, Duration, Social Copy Pack & Distribution Hub */}
            <div className="min-w-0 space-y-4">
              {/* Promoter 5% Attribution + Live Scannable QR Card */}
              <div
                data-testid="promo-attribution-banner"
                className="flex items-center justify-between gap-3 rounded-[12px] border border-[#B5DFC9] bg-[#E4F2EA]/70 p-3.5 sm:gap-4"
              >
                <div className="min-w-0 flex-1 space-y-1">
                  <p className="flex items-center gap-1.5 text-xs font-bold text-[#1F8A5B]">
                    <QrCode className="size-3.5 shrink-0" />
                    {activeRefCode
                      ? "带量分红 5%（500 bps）归因链已绑定"
                      : "登录后自动绑定带量分红 5%（500 bps）归因链"}
                  </p>
                  <p className="mono truncate text-[11px] text-[#16161A]">
                    {activeRefCode ? `归因码：${activeRefCode} · ` : ""}
                    {copyPack.shareUrl}
                  </p>
                  <p className="text-[11px] text-[#55565E]">
                    右侧与片尾水印均采用纯 TS 标准 QR Code Model 2 矩阵，手机扫码直达本作并自动追踪 30 天归因分账。
                  </p>
                </div>
                <img
                  src={qrPreviewUrl}
                  alt={`扫码试玩 ${game.title}`}
                  className="size-20 shrink-0 rounded-[8px] border border-[#E3DDD3] bg-white p-1"
                />
              </div>

              {/* Duration Picker */}
              <div className="rounded-[12px] border border-[#E3DDD3] bg-[#FFFFFF] p-4">
                <p className="mono text-[10px] font-semibold uppercase tracking-wider text-[#6E6F76]">
                  1. 切片时长（末 1.8s 自动叠入真二维码联名片尾）
                </p>
                <div className="mt-3 flex flex-wrap gap-2">
                  {DURATIONS.map((sec) => (
                    <button
                      key={sec}
                      type="button"
                      disabled={recording}
                      onClick={() => setDuration(sec)}
                      className={cn(
                        "rounded-[8px] border px-4 py-2 text-xs font-semibold transition-colors",
                        duration === sec
                          ? "border-[#D96B27] bg-[#FBE9DC] text-[#A84910]"
                          : "border-[#E3DDD3] bg-[#FAF7F2] text-[#55565E] hover:border-[#C9C2B6]",
                      )}
                    >
                      {sec} 秒高光切片
                    </button>
                  ))}
                </div>
              </div>

              {/* Social Copy Pack */}
              <div className="rounded-[12px] border border-[#E3DDD3] bg-[#FFFFFF] p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="mono text-[10px] font-semibold uppercase tracking-wider text-[#6E6F76]">
                    2. 抖音 / 小红书 / B站 双发种草文案包
                  </p>
                  <div className="flex gap-1.5">
                    {CHANNELS.map((c) => (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() => setChannel(c.id)}
                        className={cn(
                          "rounded-[6px] border px-2.5 py-1 text-[11px] font-medium transition-colors",
                          channel === c.id
                            ? "border-[#16161A] bg-[#16161A] text-white"
                            : "border-[#E3DDD3] bg-[#FAF7F2] text-[#55565E] hover:text-[#16161A]",
                        )}
                      >
                        {c.label}
                      </button>
                    ))}
                  </div>
                </div>

                <Textarea
                  value={captionText}
                  onChange={(e) => setCaptionText(e.target.value)}
                  className="mt-3 min-h-32 rounded-[8px] border-[#C9C2B6] bg-[#FAF7F2] text-xs leading-6 text-[#16161A]"
                />

                <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap gap-1.5">
                    {copyPack.hashtags.map((tag) => (
                      <span
                        key={tag}
                        className="mono rounded-[6px] bg-[#F2EDE4] px-2 py-0.5 text-[10px] text-[#55565E]"
                      >
                        {tag}
                      </span>
                    ))}
                  </div>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => void handleCopyCaption()}
                    className="rounded-[8px]"
                  >
                    {copied ? <Check className="size-3.5 text-[#1F8A5B]" /> : <Copy className="size-3.5" />}
                    {copied ? "已复制" : "一键复制带量文案"}
                  </Button>
                </div>
              </div>

              {/* Register to Creator Distribution Hub */}
              <div className="rounded-[12px] border border-[#E3DDD3] bg-[#FFFFFF] p-4">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <p className="flex items-center gap-1.5 text-sm font-semibold text-[#16161A]">
                      <Sparkles className="size-4 text-[#D96B27]" />
                      登记到源创创作者发行台
                    </p>
                    <p className="mt-1 text-xs text-[#55565E]">
                      自动生成带来源归因的分享短链，记录外部社媒引流转化与分红数据。
                    </p>
                  </div>
                  <Button
                    type="button"
                    data-testid="promo-register-btn"
                    disabled={registerClip.isPending}
                    onClick={() => void handleRegister()}
                    className="shrink-0 rounded-[10px] bg-[#16161A] text-white hover:bg-[#2E2E34]"
                  >
                    {registerClip.isPending ? (
                      <LoaderCircle className="size-4 animate-spin" />
                    ) : (
                      <Send className="size-4" />
                    )}
                    {user ? "一键登记发行台" : "登录后登记"}
                  </Button>
                </div>
                {registeredBadge && (
                  <p className="mono mt-3 rounded-[8px] border border-[#B5DFC9] bg-[#E4F2EA] px-3 py-2 text-[11px] text-[#1F8A5B]">
                    ✓ {registeredBadge}
                  </p>
                )}
              </div>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      <LoginDialog open={loginOpen} onOpenChange={setLoginOpen} showTrigger={false} />
    </>
  );
}
