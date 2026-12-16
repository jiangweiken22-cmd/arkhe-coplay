import { describe, expect, it, vi } from "vitest";
import {
  OUTRO_DURATION_SECONDS,
  PROMO_HEIGHT,
  PROMO_WIDTH,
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
    });
    expect(res.isOutro).toBe(true);
    expect(res.outroAlpha).toBeGreaterThan(0.9);
    expect(fillTexts.some((t) => t.includes("CO-BRANDED OUTRO"))).toBe(true);
    expect(fillTexts.some((t) => t.includes("ArkheCoplay｜扫码/搜同款刷到即玩"))).toBe(true);
    expect(fillTexts.some((t) => t.includes("#star-beacon"))).toBe(true);
  });
});
