import { describe, expect, it, vi } from "vitest";
import {
  QR_MAX_BYTE_CAPACITY_L,
  computeFormatBitsLevelL,
  computeReedSolomonEcc,
  drawQrToCanvas,
  encodeQrMatrix,
  qrMatrixToSvgDataUrl,
} from "@/lib/qr-matrix";

function assertFinderPattern(modules: boolean[][], topRow: number, leftCol: number) {
  for (let r = 0; r < 7; r += 1) {
    for (let c = 0; c < 7; c += 1) {
      const expectedDark =
        r === 0 || r === 6 || c === 0 || c === 6 || (r >= 2 && r <= 4 && c >= 2 && c <= 4);
      expect(modules[topRow + r]?.[leftCol + c]).toBe(expectedDark);
    }
  }
}

describe("qr-matrix ISO/IEC 18004 pure TS QR encoder (Version 1–6 ECC-L)", () => {
  it("computes standard ISO format info bits for ECC-L masks", () => {
    // Known ISO/IEC 18004 Table C.1 values for Error Correction Level L (01):
    // mask 0 -> 111011111000100 (0x77c4), mask 1 -> 111001011110011 (0x72f3), mask 7 -> 110100101110110 (0x6976)
    expect(computeFormatBitsLevelL(0)).toBe(0x77c4);
    expect(computeFormatBitsLevelL(1)).toBe(0x72f3);
    expect(computeFormatBitsLevelL(7)).toBe(0x6976);
  });

  it("computes exact ISO/IEC 18004 Reed-Solomon ECC codewords (HELLO WORLD V1-M reference vector)", () => {
    // Standard Thonky / ISO/IEC 18004 HELLO WORLD V1-M 16-byte data -> 10-byte RS ECC
    const data = new Uint8Array([
      32, 91, 11, 120, 209, 114, 220, 77, 67, 64, 236, 17, 236, 17, 236, 17,
    ]);
    const ecc = computeReedSolomonEcc(data, 10);
    expect(ecc).toHaveLength(10);
    expect(Array.from(ecc)).toEqual([196, 35, 39, 119, 235, 215, 231, 226, 93, 23]);
  });

  it("encodes short strings into Version 1 (21x21) with valid 7x7 finder corners, separators, timing & dark module", () => {
    const qr = encodeQrMatrix("https://a.co/x");
    expect(qr.version).toBe(1);
    expect(qr.size).toBe(21);
    expect(qr.modules).toHaveLength(21);
    qr.modules.forEach((row) => expect(row).toHaveLength(21));

    // Three 7x7 finder patterns
    assertFinderPattern(qr.modules, 0, 0);
    assertFinderPattern(qr.modules, 0, qr.size - 7);
    assertFinderPattern(qr.modules, qr.size - 7, 0);

    // Separators around top-left finder
    for (let i = 0; i <= 7; i += 1) {
      expect(qr.modules[7]![i]).toBe(false);
      expect(qr.modules[i]![7]).toBe(false);
    }

    // Timing patterns (row 6 and col 6, alternating dark/light starting dark at index 8)
    for (let i = 8; i < qr.size - 8; i += 1) {
      expect(qr.modules[6]![i]).toBe(i % 2 === 0);
      expect(qr.modules[i]![6]).toBe(i % 2 === 0);
    }

    // Mandatory dark module at (4 * version + 9, 8)
    expect(qr.modules[4 * qr.version + 9]![8]).toBe(true);
  });

  it("selects appropriate versions across Version 1 to Version 6 for real ref attribution URLs", () => {
    const url = "https://coplay.arkhe.app/?project=neon-pinball&from=coplay_clip&ref=cp12x7f3a9";
    const qr = encodeQrMatrix(url);
    expect(qr.version).toBe(4); // 76 bytes -> V4 (capacity 78 bytes, 33x33)
    expect(qr.size).toBe(33);
    assertFinderPattern(qr.modules, 0, 0);
    assertFinderPattern(qr.modules, 0, qr.size - 7);
    assertFinderPattern(qr.modules, qr.size - 7, 0);

    // Alignment pattern at (26, 26) for Version 4: center dark, ring-1 light, ring-2 dark
    expect(qr.modules[26]![26]).toBe(true);
    expect(qr.modules[25]![26]).toBe(false);
    expect(qr.modules[24]![26]).toBe(true);

    // Version 6 (2-block interleaved Reed-Solomon)
    const v6Payload = "https://coplay.arkhe.app/?project=" + "a".repeat(90);
    const qr6 = encodeQrMatrix(v6Payload);
    expect(qr6.version).toBe(6);
    expect(qr6.size).toBe(41);
    assertFinderPattern(qr6.modules, 0, 0);
    assertFinderPattern(qr6.modules, 0, qr6.size - 7);
    assertFinderPattern(qr6.modules, qr6.size - 7, 0);
  });

  it("throws when exceeding V6 ECC-L capacity unless truncate option is enabled", () => {
    const oversized = "x".repeat(QR_MAX_BYTE_CAPACITY_L + 10);
    expect(() => encodeQrMatrix(oversized)).toThrow();
    const truncated = encodeQrMatrix(oversized, { truncate: true });
    expect(truncated.version).toBe(6);
    expect(truncated.size).toBe(41);
  });

  it("renders real high-contrast modules onto Canvas2D and exports valid SVG data URL", () => {
    const qr = encodeQrMatrix("https://coplay.arkhe.app/?project=star-beacon&ref=cp2abc1");
    const fillRect = vi.fn();
    const mockCtx = {
      fillStyle: "",
      fillRect,
    } as unknown as CanvasRenderingContext2D;

    drawQrToCanvas(mockCtx, qr, 10, 20, 128);
    // 1 light background rect + hundreds of dark module rects (far more than the old fake 5x5 grid)
    expect(fillRect.mock.calls.length).toBeGreaterThan(200);

    const svgUrl = qrMatrixToSvgDataUrl(qr);
    expect(svgUrl.startsWith("data:image/svg+xml;charset=utf-8,")).toBe(true);
    expect(decodeURIComponent(svgUrl)).toContain("<rect ");
  });
});
