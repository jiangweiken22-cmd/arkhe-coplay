import { describe, expect, it, vi } from "vitest";
import {
  OUTRO_DURATION_SECONDS,
  PROMO_HEIGHT,
  PROMO_WIDTH,
  buildPromoShareUrl,
  createIframeFrameBridge,
  drawPromoFrame,
  generateSocialCopyPack,
  selectSupportedRecorderMimeType,
} from "@/lib/promo-recorder";

function createMockCanvas2DContext() {
  const fillTexts: string[] = [];
  const ctx = {
    fillStyle: "",
    strokeStyle: "",
    lineWidth: 1,
    font: "",
    globalAlpha: 1,
    fillRect: vi.fn(),
    strokeRect: vi.fn(),
    beginPath: vi.fn(),
    closePath: vi.fn(),
    moveTo: vi.fn(),
    lineTo: vi.fn(),
    quadraticCurveTo: vi.fn(),
    arc: vi.fn(),
    fill: vi.fn(),
    stroke: vi.fn(),
    clip: vi.fn(),
    save: vi.fn(),
    restore: vi.fn(),
    drawImage: vi.fn(),
    fillText: vi.fn((text: string) => {
      fillTexts.push(text);
    }),
  };
  return { ctx: ctx as unknown as CanvasRenderingContext2D, fillTexts };
}

describe("promo-recorder MIME selection", () => {
  it("prefers H.264 mp4 when supported", () => {
    const res = selectSupportedRecorderMimeType((mime) => mime.includes("avc1"));
    expect(res).toEqual({ mimeType: "video/mp4;codecs=avc1.42E01E", extension: "mp4" });
  });

  it("falls back cleanly to vp9 webm when mp4 is unavailable", () => {
    const res = selectSupportedRecorderMimeType((mime) => mime === "video/webm;codecs=vp9");
    expect(res).toEqual({ mimeType: "video/webm;codecs=vp9", extension: "webm" });
  });

  it("returns safe default webm extension when no MIME type matches", () => {
    const res = selectSupportedRecorderMimeType(() => false);
    expect(res).toEqual({ mimeType: "", extension: "webm" });
  });
});

describe("promo-recorder social copy packs", () => {
  it("generates Douyin, Xiaohongshu and Bilibili copy packs with brand hashtags and attribution URL", () => {
    for (const channel of ["douyin", "xiaohongshu", "bilibili"] as const) {
      const pack = generateSocialCopyPack({
        title: "霓虹弹珠工坊",
        slug: "neon-pinball",
        tagline: "物理碰撞解压弹球",
        creatorName: "林深 Studio",
        genre: "动作",
        contentKind: "game",
        channel,
        origin: "https://coplay.arkhe.app",
      });
      expect(pack.channel).toBe(channel);
      expect(pack.hashtags).toContain("#源创ArkheCoplay");
      expect(pack.hashtags).toContain("#刷到即玩");
      expect(pack.shareUrl).toBe("https://coplay.arkhe.app/?project=neon-pinball&from=coplay_clip");
      expect(pack.fullText).toContain("霓虹弹珠工坊");
      expect(pack.fullText).toContain(pack.shareUrl);
    }
  });

  it("appends promoter ref attribution code to shareUrl and copy packs when provided", () => {
    const url = buildPromoShareUrl({
      slug: "neon-pinball",
      origin: "https://coplay.arkhe.app",
      refCode: "cp12x7f3a9",
    });
    expect(url).toBe("https://coplay.arkhe.app/?project=neon-pinball&from=coplay_clip&ref=cp12x7f3a9");

    const pack = generateSocialCopyPack({
      title: "霓虹弹珠工坊",
      slug: "neon-pinball",
      tagline: "物理碰撞解压弹球",
      creatorName: "林深 Studio",
      genre: "动作",
      contentKind: "game",
      channel: "douyin",
      origin: "https://coplay.arkhe.app",
      refCode: "cp12x7f3a9",
    });
    expect(pack.shareUrl).toContain("&ref=cp12x7f3a9");
    expect(pack.fullText).toContain("&ref=cp12x7f3a9");
  });
});

describe("promo-recorder 9:16 frame & outro compositor", () => {
  it("renders main gameplay/fallback stage without outro before final 1.8s", () => {
    const { ctx, fillTexts } = createMockCanvas2DContext();
    const res = drawPromoFrame(ctx, {
      width: PROMO_WIDTH,
      height: PROMO_HEIGHT,
      elapsedSeconds: 3.0,
      totalDurationSeconds: 10,
      title: "星际信号塔",
      tagline: "30秒解谜频率同步",
      creatorName: "林深 Studio",
      genre: "解谜",
      slug: "star-beacon",
      contentKind: "game",
    });
    expect(res.isOutro).toBe(false);
    expect(res.outroAlpha).toBe(0);
    expect(fillTexts.some((t) => t.includes("源创 · ArkheCoplay"))).toBe(true);
    expect(fillTexts.some((t) => t.includes("CO-BRANDED OUTRO"))).toBe(false);
  });

  it("automatically overlays co-branded outro watermark card during the final 1.8s", () => {
    const { ctx, fillTexts } = createMockCanvas2DContext();
    const total = 10;
    const res = drawPromoFrame(ctx, {
      width: PROMO_WIDTH,
      height: PROMO_HEIGHT,
      elapsedSeconds: total - OUTRO_DURATION_SECONDS + 0.6,
      totalDurationSeconds: total,
      title: "星际信号塔",
      tagline: "30秒解谜频率同步",
      creatorName: "林深 Studio",
      genre: "解谜",
      slug: "star-beacon",
      contentKind: "game",
      origin: "https://coplay.arkhe.app",
      refCode: "cp9a8b7c",
    });
    expect(res.isOutro).toBe(true);
    expect(res.outroAlpha).toBeGreaterThan(0.9);
    expect(res.shareUrl).toBe("https://coplay.arkhe.app/?project=star-beacon&from=coplay_clip&ref=cp9a8b7c");
    expect(fillTexts.some((t) => t.includes("CO-BRANDED OUTRO"))).toBe(true);
    expect(fillTexts.some((t) => t.includes("ArkheCoplay｜扫码/搜同款刷到即玩"))).toBe(true);
    expect(fillTexts.some((t) => t.includes("#star-beacon"))).toBe(true);
    expect(fillTexts.some((t) => t.includes("带量 5%"))).toBe(true);
    // Real QR code renders hundreds of high-contrast module rectangles (replaces fake 5x5 grid)
    expect((ctx.fillRect as ReturnType<typeof vi.fn>).mock.calls.length).toBeGreaterThan(200);
  });
});

describe("promo-recorder cross-sandbox arkhe:frame bridge", () => {
  it("requests frames via postMessage, decodes into reused HTMLImageElement, and cleans up on dispose", () => {
    const posted: unknown[] = [];
    const mockIframeWin = {
      postMessage: vi.fn((payload: unknown) => {
        posted.push(payload);
      }),
    } as unknown as Window;
    const mockIframe = { contentWindow: mockIframeWin } as unknown as HTMLIFrameElement;

    const listeners = new Set<EventListenerOrEventListenerObject>();
    const mockHostWindow = {
      addEventListener: vi.fn((type: string, listener: EventListenerOrEventListenerObject) => {
        if (type === "message") listeners.add(listener);
      }),
      removeEventListener: vi.fn((type: string, listener: EventListenerOrEventListenerObject) => {
        if (type === "message") listeners.delete(listener);
      }),
    };

    let currentSrc = "";
    const fakeImageState = {
      complete: false,
      naturalWidth: 0,
      naturalHeight: 0,
      onload: null as (() => void) | null,
      onerror: null as (() => void) | null,
      get src() {
        return currentSrc;
      },
      set src(val: string) {
        currentSrc = val;
        fakeImageState.complete = true;
        fakeImageState.naturalWidth = 480;
        fakeImageState.naturalHeight = 854;
        fakeImageState.onload?.();
      },
    };
    const fakeImage = fakeImageState as unknown as HTMLImageElement;

    const bridge = createIframeFrameBridge(mockIframe, {
      intervalMs: 90,
      targetWindow: mockHostWindow as unknown as Pick<Window, "addEventListener" | "removeEventListener">,
      createImage: () => fakeImage,
    });
    expect(bridge).not.toBeNull();
    expect(listeners.size).toBe(1);

    // First poll triggers capture request #1, no decoded frame yet
    expect(bridge!.pollFrame(100)).toBeNull();
    expect(posted).toEqual([{ type: "arkhe:capture-frame", requestId: 1 }]);
    expect(bridge!.hasLiveFrame()).toBe(false);

    // Polling while in-flight before stale timeout does not spam postMessage
    expect(bridge!.pollFrame(150)).toBeNull();
    expect(posted).toHaveLength(1);

    const dispatchHostMessage = (source: unknown, data: unknown) => {
      for (const fn of listeners) {
        if (typeof fn === "function") fn({ source, data } as MessageEvent);
      }
    };

    // Ignore frames from foreign windows
    dispatchHostMessage({ other: true }, { type: "arkhe:frame", requestId: 1, dataUrl: "data:image/jpeg;base64,BAD" });
    expect(bridge!.hasLiveFrame()).toBe(false);

    // Accept frame from our sandbox iframe
    dispatchHostMessage(mockIframeWin, {
      type: "arkhe:frame",
      requestId: 1,
      dataUrl: "data:image/jpeg;base64,LIVEGAMEFRAME",
    });
    expect(bridge!.hasLiveFrame()).toBe(true);

    // Poll after 90ms returns the decoded live image and requests frame #2
    const frame = bridge!.pollFrame(200);
    expect(frame).toBe(fakeImage);
    expect(posted).toEqual([
      { type: "arkhe:capture-frame", requestId: 1 },
      { type: "arkhe:capture-frame", requestId: 2 },
    ]);

    // Pure DOM micro-app returning dataUrl: null resets in-flight without breaking
    dispatchHostMessage(mockIframeWin, { type: "arkhe:frame", requestId: 2, dataUrl: null });
    expect(bridge!.pollFrame(300)).toBe(fakeImage);
    expect(posted).toHaveLength(3);

    // Dispose removes window message listener cleanly
    bridge!.dispose();
    expect(listeners.size).toBe(0);
    expect(bridge!.hasLiveFrame()).toBe(false);
    expect(bridge!.pollFrame(500)).toBeNull();
    expect(posted).toHaveLength(3);
  });
});
