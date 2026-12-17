/* ==========================================================================
   源创 · ArkheCoplay 浏览器原生 9:16 联名推广录屏切片引擎
   100% 纯浏览器原生 Web API（HTMLCanvasElement + captureStream + MediaRecorder）
   内置纯 TS 标准可扫码 QR Code Model 2（V1–V6 ECC-L）+ 推广人 ref 归因链
   零第三方风险依赖（无 GPL/MPL/Remotion/ffmpeg-static）
   ========================================================================== */

import { REF_QUERY_PARAM } from "@contracts/coplay";
import { drawQrToCanvas, encodeQrMatrix } from "@/lib/qr-matrix";

export const PROMO_WIDTH = 540;
export const PROMO_HEIGHT = 960;
export const OUTRO_DURATION_SECONDS = 1.8;

export type SocialChannel = "douyin" | "xiaohongshu" | "bilibili";

export interface RecorderMimeSelection {
  mimeType: string;
  extension: "mp4" | "webm";
}

export interface PromoFrameDrawOptions {
  width: number;
  height: number;
  elapsedSeconds: number;
  totalDurationSeconds: number;
  title: string;
  tagline: string;
  creatorName: string;
  genre: string;
  slug: string;
  contentKind: "game" | "application";
  origin?: string;
  refCode?: string | null;
  sourceCanvas?: CanvasImageSource | null;
  coverImage?: CanvasImageSource | null;
  coverWidth?: number;
  coverHeight?: number;
}

export interface SocialCopyPackInput {
  title: string;
  slug: string;
  tagline: string;
  creatorName: string;
  genre: string;
  contentKind: "game" | "application";
  channel: SocialChannel;
  origin?: string;
  refCode?: string | null;
}

export interface SocialCopyPack {
  channel: SocialChannel;
  channelLabel: string;
  headline: string;
  hook: string;
  hashtags: string[];
  shareUrl: string;
  fullText: string;
}

export interface RecordedPromoClip {
  blob: Blob;
  url: string;
  mimeType: string;
  extension: "mp4" | "webm";
  durationSeconds: number;
  usedLiveCanvas: boolean;
}

/**
 * 构建带可选推广人 ref 归因参数的直达即玩链接
 */
export function buildPromoShareUrl(params: {
  slug: string;
  origin?: string;
  from?: string;
  refCode?: string | null;
}): string {
  const origin = (
    params.origin ??
    (typeof window !== "undefined" ? window.location.origin : "https://coplay.arkhe.app")
  ).replace(/\/$/, "");
  const from = params.from ?? "coplay_clip";
  const base = `${origin}/?project=${encodeURIComponent(params.slug)}&from=${encodeURIComponent(from)}`;
  const cleanRef = params.refCode?.trim();
  if (cleanRef) {
    return `${base}&${REF_QUERY_PARAM}=${encodeURIComponent(cleanRef)}`;
  }
  return base;
}

/**
 * 探测浏览器原生 MediaRecorder 支持的最佳视频编码（优先 mp4，其次 vp9/vp8 webm）
 */
export function selectSupportedRecorderMimeType(
  isTypeSupported?: (mime: string) => boolean,
): RecorderMimeSelection {
  const checker =
    isTypeSupported ??
    ((mime: string) =>
      typeof MediaRecorder !== "undefined" &&
      typeof MediaRecorder.isTypeSupported === "function" &&
      MediaRecorder.isTypeSupported(mime));

  const candidates: RecorderMimeSelection[] = [
    { mimeType: "video/mp4;codecs=avc1.42E01E", extension: "mp4" },
    { mimeType: "video/mp4", extension: "mp4" },
    { mimeType: "video/webm;codecs=vp9", extension: "webm" },
    { mimeType: "video/webm;codecs=vp8", extension: "webm" },
    { mimeType: "video/webm", extension: "webm" },
  ];

  for (const item of candidates) {
    try {
      if (checker(item.mimeType)) return item;
    } catch {
      // ignore unsupported query
    }
  }
  return { mimeType: "", extension: "webm" };
}

/**
 * 生成抖音 / 小红书 / B站 双发种草文案包与归因链接
 */
export function generateSocialCopyPack(input: SocialCopyPackInput): SocialCopyPack {
  const shareUrl = buildPromoShareUrl({
    slug: input.slug,
    origin: input.origin,
    from: "coplay_clip",
    refCode: input.refCode,
  });
  const kindWord = input.contentKind === "application" ? "宝藏微应用" : "独立小游戏";
  const baseTags = ["#源创ArkheCoplay", "#刷到即玩", `#${input.genre.replace(/\s+/g, "")}`, "#独立游戏共创"];

  if (input.channel === "xiaohongshu") {
    const headline = `被这款${kindWord}硬控了！打开浏览器 3 秒开玩｜《${input.title}》`;
    const hook = `不用下载不用等更新！创作者「${input.creatorName}」做的《${input.title}》——${input.tagline}。前 30 秒免费实机试玩，还能当认证试玩官领积分、当开发搭子按基点分成！`;
    const hashtags = [...baseTags, "#摸鱼神器", "#独立开发者"];
    return {
      channel: "xiaohongshu",
      channelLabel: "小红书种草笔记",
      headline,
      hook,
      hashtags,
      shareUrl,
      fullText: `${headline}\n\n${hook}\n\n直达即玩：${shareUrl}\n${hashtags.join(" ")}`,
    };
  }

  if (input.channel === "bilibili") {
    const headline = `【刷到即玩】不用下载！实机体验《${input.title}》(${input.creatorName} 出品)`;
    const hook = `本期带来 源创 · ArkheCoplay 的高光实机切片：《${input.title}》！${input.tagline}。支持浏览器沙箱 30s 免费试玩，欢迎在评论区或共创飞轮里一起给主创提建议！`;
    const hashtags = [...baseTags, "#独立游戏推荐", "#Web游戏"];
    return {
      channel: "bilibili",
      channelLabel: "B站动态 / 专栏文案",
      headline,
      hook,
      hashtags,
      shareUrl,
      fullText: `${headline}\n${hook}\n在线即玩传送门：${shareUrl}\n${hashtags.join(" ")}`,
    };
  }

  const headline = `别划走！这 15 秒就能上手的《${input.title}》点开直接玩！`;
  const hook = `${input.tagline} —— 来自创作者「${input.creatorName}」，零下载即点即玩，上源创 · ArkheCoplay 搜「${input.title}」同款开局！`;
  const hashtags = [...baseTags, "#上头小游戏", "#即点即玩"];
  return {
    channel: "douyin",
    channelLabel: "抖音短视频爆款文案",
    headline,
    hook,
    hashtags,
    shareUrl,
    fullText: `${headline}\n${hook}\n同款即玩：${shareUrl}\n${hashtags.join(" ")}`,
  };
}

/**
 * 安全尝试捕获同源沙箱 iframe 内的游戏 <canvas>
 */
export function tryFindIframeCanvas(iframe: HTMLIFrameElement | null): HTMLCanvasElement | null {
  if (!iframe) return null;
  try {
    const doc = iframe.contentDocument;
    if (!doc) return null;
    const canvases = Array.from(doc.querySelectorAll("canvas"));
    const best = canvases.find((c) => c.width > 0 && c.height > 0);
    return best ?? null;
  } catch {
    return null;
  }
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

/**
 * 绘制单帧 9:16 联名推广画面（支持纯 Canvas2D 与测试 Mock Context）
 * 最后 1.8 秒自动叠入「创作者 × 源创 · ArkheCoplay｜扫码/搜同款刷到即玩」联名片尾水印卡与真实可扫码 QR 码
 */
export function drawPromoFrame(
  ctx: CanvasRenderingContext2D,
  options: PromoFrameDrawOptions,
): { isOutro: boolean; outroAlpha: number; shareUrl: string } {
  const {
    width,
    height,
    elapsedSeconds,
    totalDurationSeconds,
    title,
    tagline,
    creatorName,
    genre,
    slug,
    contentKind,
    origin,
    refCode,
    sourceCanvas,
    coverImage,
    coverWidth,
    coverHeight,
  } = options;

  const shareUrl = buildPromoShareUrl({ slug, origin, from: "coplay_clip", refCode });
  const progress = Math.min(1, Math.max(0, elapsedSeconds / Math.max(0.1, totalDurationSeconds)));
  const remaining = Math.max(0, totalDurationSeconds - elapsedSeconds);
  const isOutro = remaining <= OUTRO_DURATION_SECONDS;
  const outroAlpha = isOutro
    ? Math.min(1, Math.max(0, (OUTRO_DURATION_SECONDS - remaining) / 0.45))
    : 0;

  // 1. Warm charcoal theater background (#111113)
  ctx.fillStyle = "#111113";
  ctx.fillRect(0, 0, width, height);

  const topH = Math.round(height * 0.13);
  const stageY = topH + 10;
  const stageH = Math.round(height * 0.65);
  const stagePad = Math.round(width * 0.045);
  const stageW = width - stagePad * 2;

  // 2. Top Editorial Co-Brand Header
  ctx.fillStyle = "#19191C";
  ctx.fillRect(0, 0, width, topH);
  ctx.fillStyle = "#D96B27";
  ctx.fillRect(0, topH - 2, width, 2);

  // Brand pill badge
  drawRoundedRect(ctx, stagePad, 24, 34, 34, 8);
  ctx.fillStyle = "#D96B27";
  ctx.fill();
  ctx.fillStyle = "#FFFFFF";
  ctx.font = "700 18px sans-serif";
  ctx.fillText("▶", stagePad + 10, 47);

  ctx.fillStyle = "#F5F3EE";
  ctx.font = "700 20px sans-serif";
  ctx.fillText("源创 · ArkheCoplay", stagePad + 46, 42);
  ctx.fillStyle = "#B8B5AD";
  ctx.font = "500 13px sans-serif";
  ctx.fillText(`× ${creatorName} 联名实机切片`, stagePad + 46, 62);

  // REC live indicator pill
  drawRoundedRect(ctx, width - stagePad - 104, 28, 104, 28, 14);
  ctx.fillStyle = "rgba(217, 107, 39, 0.2)";
  ctx.fill();
  ctx.fillStyle = "#D96B27";
  ctx.beginPath();
  ctx.arc(width - stagePad - 88, 42, 4.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#F5F3EE";
  ctx.font = "600 12px monospace";
  ctx.fillText(`REC ${elapsedSeconds.toFixed(1)}s`, width - stagePad - 76, 46);

  // 3. Center Live Stage Frame (live iframe canvas OR kinetic cover + dynamic HUD)
  ctx.save();
  drawRoundedRect(ctx, stagePad, stageY, stageW, stageH, 16);
  ctx.clip();

  ctx.fillStyle = "#19191C";
  ctx.fillRect(stagePad, stageY, stageW, stageH);

  let drewLive = false;
  if (sourceCanvas) {
    try {
      ctx.drawImage(sourceCanvas, stagePad, stageY, stageW, stageH);
      drewLive = true;
    } catch {
      drewLive = false;
    }
  }

  if (!drewLive && coverImage) {
    try {
      const iw = coverWidth || stageW;
      const ih = coverHeight || stageH;
      const scale = Math.max(stageW / iw, stageH / ih) * (1.03 + Math.sin(elapsedSeconds * 0.9) * 0.03);
      const dw = iw * scale;
      const dh = ih * scale;
      const dx = stagePad + (stageW - dw) / 2 + Math.cos(elapsedSeconds * 0.7) * 8;
      const dy = stageY + (stageH - dh) / 2;
      ctx.drawImage(coverImage, dx, dy, dw, dh);
    } catch {
      // fallback gradient
    }
  }

  // Dynamic gameplay telemetry overlay when using fallback cover
  if (!drewLive) {
    ctx.fillStyle = "rgba(17, 17, 19, 0.34)";
    ctx.fillRect(stagePad, stageY, stageW, stageH);

    const bars = 24;
    const barBaseY = stageY + stageH - 36;
    const barStartX = stagePad + 24;
    const barGap = (stageW - 48) / bars;
    for (let i = 0; i < bars; i += 1) {
      const h = 14 + Math.abs(Math.sin(elapsedSeconds * 4.2 + i * 0.45)) * 42;
      ctx.fillStyle = i % 4 === 0 ? "#D96B27" : "rgba(245, 243, 238, 0.45)";
      ctx.fillRect(barStartX + i * barGap, barBaseY - h, Math.max(4, barGap - 5), h);
    }

    drawRoundedRect(ctx, stagePad + 20, stageY + 20, 176, 30, 8);
    ctx.fillStyle = "rgba(17, 17, 19, 0.78)";
    ctx.fill();
    ctx.fillStyle = "#F5F3EE";
    ctx.font = "600 12px monospace";
    ctx.fillText(
      `LIVE REEL · ${contentKind === "application" ? "APP" : "GAME"} · ${genre}`,
      stagePad + 30,
      stageY + 39,
    );
  }
  ctx.restore();

  // Stage border stroke
  drawRoundedRect(ctx, stagePad, stageY, stageW, stageH, 16);
  ctx.strokeStyle = "rgba(245, 243, 238, 0.16)";
  ctx.lineWidth = 1.5;
  ctx.stroke();

  // 4. Bottom Editorial Caption & Progress Bar
  const footY = stageY + stageH + 22;
  ctx.fillStyle = "#F5F3EE";
  ctx.font = "700 24px sans-serif";
  ctx.fillText(title.slice(0, 18), stagePad, footY + 20);

  ctx.fillStyle = "#B8B5AD";
  ctx.font = "400 14px sans-serif";
  ctx.fillText(tagline.slice(0, 32), stagePad, footY + 46);

  const barY = height - 46;
  drawRoundedRect(ctx, stagePad, barY, stageW, 6, 3);
  ctx.fillStyle = "rgba(245, 243, 238, 0.16)";
  ctx.fill();

  drawRoundedRect(ctx, stagePad, barY, Math.max(8, stageW * progress), 6, 3);
  ctx.fillStyle = "#D96B27";
  ctx.fill();

  ctx.fillStyle = "#8F8C84";
  ctx.font = "500 11px monospace";
  const footerRefSuffix = refCode?.trim() ? ` · REF=${refCode.trim()}` : "";
  ctx.fillText(`ARKHE COPLAY · /?project=${slug}${footerRefSuffix}`, stagePad, height - 20);

  // 5. Final 1.8s Automatic Co-Branded Outro Watermark Card with Real Scannable QR Code
  if (isOutro && outroAlpha > 0) {
    ctx.save();
    ctx.globalAlpha = outroAlpha;

    ctx.fillStyle = "rgba(17, 17, 19, 0.90)";
    ctx.fillRect(0, 0, width, height);

    const cardW = width - stagePad * 2;
    const cardH = 368;
    const cardX = stagePad;
    const cardY = Math.round((height - cardH) / 2);

    drawRoundedRect(ctx, cardX, cardY, cardW, cardH, 18);
    ctx.fillStyle = "#FAF7F2";
    ctx.fill();
    ctx.strokeStyle = "#D96B27";
    ctx.lineWidth = 3;
    ctx.stroke();

    // Terracotta top ribbon
    drawRoundedRect(ctx, cardX + 24, cardY + 24, 170, 28, 6);
    ctx.fillStyle = "#FBE9DC";
    ctx.fill();
    ctx.fillStyle = "#A84910";
    ctx.font = "700 12px monospace";
    ctx.fillText("CO-BRANDED OUTRO", cardX + 36, cardY + 42);

    if (refCode?.trim()) {
      drawRoundedRect(ctx, cardX + 206, cardY + 24, cardW - 230, 28, 6);
      ctx.fillStyle = "#E4F2EA";
      ctx.fill();
      ctx.fillStyle = "#1F8A5B";
      ctx.font = "700 11px monospace";
      ctx.fillText(`带量 5% · ${refCode.trim().slice(0, 14)}`, cardX + 216, cardY + 42);
    }

    ctx.fillStyle = "#16161A";
    ctx.font = "700 26px sans-serif";
    ctx.fillText(`${creatorName} × 源创`, cardX + 24, cardY + 92);

    ctx.fillStyle = "#D96B27";
    ctx.font = "700 20px sans-serif";
    ctx.fillText("ArkheCoplay｜扫码/搜同款刷到即玩", cardX + 24, cardY + 126);

    ctx.fillStyle = "#55565E";
    ctx.font = "500 14px sans-serif";
    ctx.fillText(`作品：《${title.slice(0, 18)}》 · 零下载 30s 免费试玩`, cardX + 24, cardY + 160);

    // Real scannable ISO/IEC 18004 QR Code (Model 2 V1–V6 Byte Mode ECC-L)
    const qrSize = 128;
    const qrX = cardX + 24;
    const qrY = cardY + 196;
    const qrMatrix = encodeQrMatrix(shareUrl, { truncate: true });
    drawQrToCanvas(ctx, qrMatrix, qrX, qrY, qrSize, {
      quietZoneModules: 2,
      darkColor: "#16161A",
      lightColor: "#FFFFFF",
    });
    ctx.strokeStyle = "#E3DDD3";
    ctx.lineWidth = 1.5;
    ctx.strokeRect(qrX, qrY, qrSize, qrSize);

    const textX = qrX + qrSize + 18;
    ctx.fillStyle = "#16161A";
    ctx.font = "700 15px sans-serif";
    ctx.fillText("扫码直达实机试玩", textX, qrY + 30);
    ctx.fillStyle = "#A84910";
    ctx.font = "700 14px monospace";
    ctx.fillText(`#${slug}`, textX, qrY + 58);
    ctx.fillStyle = "#55565E";
    ctx.font = "500 12px sans-serif";
    ctx.fillText(
      refCode?.trim() ? "归因码已写入二维码（500 bps 分红）" : "打开浏览器即刻试玩 · 参与共创",
      textX,
      qrY + 86,
    );
    ctx.fillStyle = "#6E6F76";
    ctx.font = "500 11px monospace";
    ctx.fillText(`QR v${qrMatrix.version} · ECC-L`, textX, qrY + 112);

    ctx.restore();
  }

  return { isOutro, outroAlpha, shareUrl };
}

async function loadCoverImage(url: string | null | undefined): Promise<HTMLImageElement | null> {
  if (!url) return null;
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = url;
  });
}

export interface RecordPromoClipController {
  promise: Promise<RecordedPromoClip>;
  stopEarly: () => void;
}

export interface IframeFrameBridgeOptions {
  intervalMs?: number;
  staleTimeoutMs?: number;
  targetWindow?: Pick<Window, "addEventListener" | "removeEventListener">;
  createImage?: () => HTMLImageElement;
}

export interface IframeFrameBridge {
  pollFrame: (now: number) => HTMLImageElement | null;
  hasLiveFrame: () => boolean;
  dispose: () => void;
}

/**
 * 跨不透明沙箱 iframe 的实时画面帧捕获桥（通过 postMessage 请求 arkhe:capture-frame / 接收 arkhe:frame）
 * 解码至复用的 HTMLImageElement，录制结束或提前停止时彻底移除监听，零内存泄漏。
 */
export function createIframeFrameBridge(
  iframe: HTMLIFrameElement | null | undefined,
  options?: IframeFrameBridgeOptions,
): IframeFrameBridge | null {
  const iframeWin = iframe?.contentWindow;
  if (!iframeWin) return null;

  const hostWindow = options?.targetWindow ?? (typeof window !== "undefined" ? window : null);
  if (!hostWindow) return null;

  const intervalMs = options?.intervalMs ?? 90;
  const staleTimeoutMs = options?.staleTimeoutMs ?? 450;
  const liveBridgeImage = options?.createImage ? options.createImage() : new Image();

  let disposed = false;
  let hasDecodedFrame = false;
  let inFlight = false;
  let lastRequestAt = -Infinity;
  let requestSeq = 0;

  liveBridgeImage.onload = () => {
    if (disposed) return;
    hasDecodedFrame = true;
    inFlight = false;
  };
  liveBridgeImage.onerror = () => {
    if (disposed) return;
    inFlight = false;
  };

  const onMessage = (event: MessageEvent) => {
    if (disposed) return;
    if (event.source !== iframeWin) return;
    const data = event.data as { type?: unknown; requestId?: unknown; dataUrl?: unknown } | null;
    if (!data || typeof data !== "object" || data.type !== "arkhe:frame") return;

    const dataUrl = typeof data.dataUrl === "string" ? data.dataUrl : null;
    if (dataUrl && dataUrl.startsWith("data:image/")) {
      liveBridgeImage.src = dataUrl;
      if (liveBridgeImage.complete && liveBridgeImage.naturalWidth > 0) {
        hasDecodedFrame = true;
        inFlight = false;
      }
    } else {
      inFlight = false;
    }
  };

  hostWindow.addEventListener("message", onMessage);

  const pollFrame = (now: number): HTMLImageElement | null => {
    if (disposed) return null;
    const stale = inFlight && now - lastRequestAt >= staleTimeoutMs;
    if ((!inFlight || stale) && now - lastRequestAt >= intervalMs) {
      requestSeq += 1;
      inFlight = true;
      lastRequestAt = now;
      try {
        iframeWin.postMessage({ type: "arkhe:capture-frame", requestId: requestSeq }, "*");
      } catch {
        inFlight = false;
      }
    }
    if (hasDecodedFrame && liveBridgeImage.complete && liveBridgeImage.naturalWidth > 0) {
      return liveBridgeImage;
    }
    return null;
  };

  const hasLiveFrame = () =>
    !disposed && hasDecodedFrame && liveBridgeImage.complete && liveBridgeImage.naturalWidth > 0;

  const dispose = () => {
    if (disposed) return;
    disposed = true;
    inFlight = false;
    hostWindow.removeEventListener("message", onMessage);
    liveBridgeImage.onload = null;
    liveBridgeImage.onerror = null;
  };

  return { pollFrame, hasLiveFrame, dispose };
}

/**
 * 单次抓拍活跃沙箱实机运行帧（优先同源 Canvas，否则跨沙箱 postMessage 请求 arkhe:capture-frame）
 */
export async function captureSingleSandboxFrame(
  iframe: HTMLIFrameElement | null | undefined,
  timeoutMs = 750,
): Promise<string | null> {
  if (!iframe) return null;
  const directCanvas = tryFindIframeCanvas(iframe);
  if (directCanvas) {
    try {
      const url = directCanvas.toDataURL("image/png");
      if (url.startsWith("data:image/")) return url;
    } catch {
      // fall through to postMessage bridge
    }
  }

  const iframeWin = iframe.contentWindow;
  if (!iframeWin || typeof window === "undefined") return null;

  return new Promise((resolve) => {
    const requestId = `snap-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    let settled = false;
    const finish = (value: string | null) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      window.removeEventListener("message", onMessage);
      resolve(value);
    };
    const onMessage = (event: MessageEvent) => {
      if (event.source !== iframeWin) return;
      const data = event.data as { type?: unknown; requestId?: unknown; dataUrl?: unknown } | null;
      if (!data || typeof data !== "object" || data.type !== "arkhe:frame") return;
      if (data.requestId !== undefined && data.requestId !== requestId) return;
      const dataUrl = typeof data.dataUrl === "string" && data.dataUrl.startsWith("data:image/") ? data.dataUrl : null;
      finish(dataUrl);
    };
    const timer = window.setTimeout(() => finish(null), timeoutMs);
    window.addEventListener("message", onMessage);
    try {
      iframeWin.postMessage({ type: "arkhe:capture-frame", requestId }, "*");
    } catch {
      finish(null);
    }
  });
}

/**
 * 启动浏览器原生 9:16 联名录屏（6~15秒），通过 canvas.captureStream(30) + MediaRecorder 输出本地视频 Blob
 */
export function startPromoClipRecording(params: {
  canvas: HTMLCanvasElement;
  durationSeconds: number;
  title: string;
  tagline: string;
  creatorName: string;
  genre: string;
  slug: string;
  contentKind: "game" | "application";
  origin?: string;
  refCode?: string | null;
  coverUrl?: string | null;
  iframe?: HTMLIFrameElement | null;
  onProgress?: (elapsed: number, total: number) => void;
}): RecordPromoClipController {
  let stopped = false;
  let mediaRecorder: MediaRecorder | null = null;
  let rafId = 0;
  let frameBridge: IframeFrameBridge | null = null;

  const cleanupBridge = () => {
    if (frameBridge) {
      frameBridge.dispose();
      frameBridge = null;
    }
  };

  const stopEarly = () => {
    stopped = true;
    if (rafId) cancelAnimationFrame(rafId);
    cleanupBridge();
    if (mediaRecorder && mediaRecorder.state === "recording") {
      try {
        mediaRecorder.stop();
      } catch {
        // ignore
      }
    }
  };

  const promise = (async (): Promise<RecordedPromoClip> => {
    const duration = Math.min(15, Math.max(6, Math.round(params.durationSeconds)));
    const canvas = params.canvas;
    canvas.width = PROMO_WIDTH;
    canvas.height = PROMO_HEIGHT;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("当前浏览器不支持 Canvas 2D 合成");
    if (typeof MediaRecorder === "undefined" || typeof canvas.captureStream !== "function") {
      throw new Error("当前浏览器不支持原生 MediaRecorder / captureStream 录屏");
    }

    const coverImg = await loadCoverImage(params.coverUrl);
    const { mimeType, extension } = selectSupportedRecorderMimeType();
    const stream = canvas.captureStream(30);
    const chunks: BlobPart[] = [];

    if (!tryFindIframeCanvas(params.iframe ?? null) && params.iframe?.contentWindow) {
      frameBridge = createIframeFrameBridge(params.iframe);
    }

    try {
      mediaRecorder = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream);
      mediaRecorder.ondataavailable = (event) => {
        if (event.data && event.data.size > 0) chunks.push(event.data);
      };

      const completedPromise = new Promise<Blob>((resolve, reject) => {
        if (!mediaRecorder) return reject(new Error("录屏初始化失败"));
        mediaRecorder.onstop = () => {
          const finalType = mimeType || "video/webm";
          resolve(new Blob(chunks, { type: finalType }));
        };
        mediaRecorder.onerror = () => reject(new Error("原生录屏编码发生异常"));
      });

      const startTime = performance.now();
      let usedLiveCanvas = false;
      let finalElapsed = 0;
      mediaRecorder.start(250);

      const tick = (now: number) => {
        if (stopped) return;
        const elapsed = (now - startTime) / 1000;
        finalElapsed = Math.min(duration, elapsed);
        const directCanvas = tryFindIframeCanvas(params.iframe ?? null);
        let liveSource: CanvasImageSource | null = directCanvas;
        if (!liveSource) {
          if (!frameBridge && params.iframe?.contentWindow) {
            frameBridge = createIframeFrameBridge(params.iframe);
          }
          liveSource = frameBridge?.pollFrame(now) ?? null;
        }
        if (liveSource) usedLiveCanvas = true;

        drawPromoFrame(ctx, {
          width: canvas.width,
          height: canvas.height,
          elapsedSeconds: finalElapsed,
          totalDurationSeconds: duration,
          title: params.title,
          tagline: params.tagline,
          creatorName: params.creatorName,
          genre: params.genre,
          slug: params.slug,
          contentKind: params.contentKind,
          origin: params.origin,
          refCode: params.refCode,
          sourceCanvas: liveSource,
          coverImage: coverImg,
          coverWidth: coverImg?.naturalWidth,
          coverHeight: coverImg?.naturalHeight,
        });

        params.onProgress?.(finalElapsed, duration);

        if (elapsed >= duration) {
          stopEarly();
          return;
        }
        rafId = requestAnimationFrame(tick);
      };

      rafId = requestAnimationFrame(tick);
      const blob = await completedPromise;
      const url = URL.createObjectURL(blob);

      return {
        blob,
        url,
        mimeType: blob.type || mimeType || "video/webm",
        extension,
        durationSeconds: Math.max(1, Math.round(finalElapsed)),
        usedLiveCanvas,
      };
    } finally {
      cleanupBridge();
      stream.getTracks().forEach((track) => track.stop());
    }
  })();

  return { promise, stopEarly };
}
