/* ==========================================================================
   源创 · ArkheCoplay 纯 TypeScript 零依赖标准 QR Code 编码引擎
   ISO/IEC 18004 QR Code Model 2 · Version 1–6 · Byte Mode · ECC Level L
   含 Finder Patterns / Timing Patterns / Alignment Patterns / Format Info /
   Reed-Solomon GF(256) 纠错码 / 8 掩码自动罚分择优
   100% 自主编写，零第三方依赖，零 GPL/MPL 传染
   ========================================================================== */

export interface QrMatrixResult {
  version: number;
  size: number;
  mask: number;
  modules: boolean[][];
}

export interface EncodeQrOptions {
  /** 输入超过 Version 6 ECC-L 容量（134 字节）时自动截断而不是抛错 */
  truncate?: boolean;
}

export interface DrawQrOptions {
  quietZoneModules?: number;
  darkColor?: string;
  lightColor?: string;
}

interface QrVersionSpec {
  version: number;
  size: number;
  totalCodewords: number;
  dataCodewords: number;
  ecCodewordsPerBlock: number;
  numBlocks: number;
  alignmentCenters: readonly number[];
  remainderBits: number;
}

/**
 * ISO/IEC 18004 Version 1–6 ECC Level L 参数表
 * Byte Mode 最大字节容量 = dataCodewords - 2 (4-bit mode + 8-bit length = 12 bits)
 */
const QR_V1_TO_V6_L: readonly QrVersionSpec[] = [
  {
    version: 1,
    size: 21,
    totalCodewords: 26,
    dataCodewords: 19,
    ecCodewordsPerBlock: 7,
    numBlocks: 1,
    alignmentCenters: [],
    remainderBits: 0,
  },
  {
    version: 2,
    size: 25,
    totalCodewords: 44,
    dataCodewords: 34,
    ecCodewordsPerBlock: 10,
    numBlocks: 1,
    alignmentCenters: [6, 18],
    remainderBits: 7,
  },
  {
    version: 3,
    size: 29,
    totalCodewords: 70,
    dataCodewords: 55,
    ecCodewordsPerBlock: 15,
    numBlocks: 1,
    alignmentCenters: [6, 22],
    remainderBits: 7,
  },
  {
    version: 4,
    size: 33,
    totalCodewords: 100,
    dataCodewords: 80,
    ecCodewordsPerBlock: 20,
    numBlocks: 1,
    alignmentCenters: [6, 26],
    remainderBits: 7,
  },
  {
    version: 5,
    size: 37,
    totalCodewords: 134,
    dataCodewords: 108,
    ecCodewordsPerBlock: 26,
    numBlocks: 1,
    alignmentCenters: [6, 30],
    remainderBits: 7,
  },
  {
    version: 6,
    size: 41,
    totalCodewords: 172,
    dataCodewords: 136,
    ecCodewordsPerBlock: 18,
    numBlocks: 2,
    alignmentCenters: [6, 34],
    remainderBits: 7,
  },
] as const;

export const QR_MAX_BYTE_CAPACITY_L = 134;

// ---------------------------------------------------------------------------
// GF(256) Arithmetic & Reed-Solomon Error Correction (primitive poly 0x11d)
// ---------------------------------------------------------------------------

const GF_EXP = new Uint8Array(512);
const GF_LOG = new Uint8Array(256);

(() => {
  let x = 1;
  for (let i = 0; i < 255; i += 1) {
    GF_EXP[i] = x;
    GF_LOG[x] = i;
    x <<= 1;
    if (x & 0x100) x ^= 0x11d;
  }
  for (let i = 255; i < 512; i += 1) {
    GF_EXP[i] = GF_EXP[i - 255]!;
  }
})();

function gfMul(a: number, b: number): number {
  if (a === 0 || b === 0) return 0;
  return GF_EXP[GF_LOG[a]! + GF_LOG[b]!]!;
}

function buildRsGeneratorPoly(degree: number): Uint8Array {
  let poly = new Uint8Array([1]);
  for (let i = 0; i < degree; i += 1) {
    const next = new Uint8Array(poly.length + 1);
    const factor = GF_EXP[i]!;
    for (let j = 0; j < poly.length; j += 1) {
      next[j] = (next[j]! ^ poly[j]!) & 0xff;
      next[j + 1] = (next[j + 1]! ^ gfMul(poly[j]!, factor)) & 0xff;
    }
    poly = next;
  }
  return poly;
}

export function computeReedSolomonEcc(data: Uint8Array, ecCount: number): Uint8Array {
  const generator = buildRsGeneratorPoly(ecCount);
  const remainder = new Uint8Array(ecCount);
  for (let i = 0; i < data.length; i += 1) {
    const factor = data[i]! ^ remainder[0]!;
    for (let j = 0; j < ecCount - 1; j += 1) {
      remainder[j] = remainder[j + 1]!;
    }
    remainder[ecCount - 1] = 0;
    if (factor !== 0) {
      for (let j = 0; j < ecCount; j += 1) {
        remainder[j] = remainder[j]! ^ gfMul(generator[j + 1]!, factor);
      }
    }
  }
  return remainder;
}

// ---------------------------------------------------------------------------
// Data Bitstream & Interleaving
// ---------------------------------------------------------------------------

function utf8Bytes(text: string): Uint8Array {
  if (typeof TextEncoder !== "undefined") {
    return new TextEncoder().encode(text);
  }
  const out: number[] = [];
  for (let i = 0; i < text.length; i += 1) {
    const code = text.charCodeAt(i);
    if (code < 0x80) {
      out.push(code);
    } else if (code < 0x800) {
      out.push(0xc0 | (code >> 6), 0x80 | (code & 0x3f));
    } else {
      out.push(0xe0 | (code >> 12), 0x80 | ((code >> 6) & 0x3f), 0x80 | (code & 0x3f));
    }
  }
  return new Uint8Array(out);
}

function selectVersion(byteLength: number): QrVersionSpec {
  for (const spec of QR_V1_TO_V6_L) {
    const maxBytes = spec.dataCodewords - 2;
    if (byteLength <= maxBytes) return spec;
  }
  throw new Error(
    `QR 内容长度 ${byteLength} 字节超过 Version 1–6 ECC-L 上限 (${QR_MAX_BYTE_CAPACITY_L} 字节)`,
  );
}

function pushBits(target: number[], value: number, bitCount: number) {
  for (let i = bitCount - 1; i >= 0; i -= 1) {
    target.push((value >>> i) & 1);
  }
}

function buildCodewordBitStream(bytes: Uint8Array, spec: QrVersionSpec): number[] {
  const dataBits: number[] = [];
  // Byte mode indicator: 0100
  pushBits(dataBits, 0b0100, 4);
  // Character count indicator (8 bits for V1-V9 Byte mode)
  pushBits(dataBits, bytes.length, 8);
  for (let i = 0; i < bytes.length; i += 1) {
    pushBits(dataBits, bytes[i]!, 8);
  }

  const totalDataBits = spec.dataCodewords * 8;
  // Terminator (up to 4 zero bits)
  const terminatorLen = Math.min(4, totalDataBits - dataBits.length);
  for (let i = 0; i < terminatorLen; i += 1) dataBits.push(0);

  // Align to 8-bit boundary
  while (dataBits.length % 8 !== 0) dataBits.push(0);

  // Convert bits to data codewords and pad with alternating 0xEC / 0x11
  const dataCodewords = new Uint8Array(spec.dataCodewords);
  const usedBytes = dataBits.length / 8;
  for (let i = 0; i < usedBytes; i += 1) {
    let val = 0;
    for (let b = 0; b < 8; b += 1) {
      val = (val << 1) | dataBits[i * 8 + b]!;
    }
    dataCodewords[i] = val;
  }
  for (let i = usedBytes; i < spec.dataCodewords; i += 1) {
    dataCodewords[i] = (i - usedBytes) % 2 === 0 ? 0xec : 0x11;
  }

  // Split into equal blocks (V1-V5: 1 block, V6: 2 equal blocks of 68 data + 18 EC)
  const blockDataLen = spec.dataCodewords / spec.numBlocks;
  const dataBlocks: Uint8Array[] = [];
  const ecBlocks: Uint8Array[] = [];
  for (let b = 0; b < spec.numBlocks; b += 1) {
    const slice = dataCodewords.subarray(b * blockDataLen, (b + 1) * blockDataLen);
    dataBlocks.push(slice);
    ecBlocks.push(computeReedSolomonEcc(slice, spec.ecCodewordsPerBlock));
  }

  // Interleave data codewords, then EC codewords
  const finalBits: number[] = [];
  for (let i = 0; i < blockDataLen; i += 1) {
    for (let b = 0; b < spec.numBlocks; b += 1) {
      pushBits(finalBits, dataBlocks[b]![i]!, 8);
    }
  }
  for (let i = 0; i < spec.ecCodewordsPerBlock; i += 1) {
    for (let b = 0; b < spec.numBlocks; b += 1) {
      pushBits(finalBits, ecBlocks[b]![i]!, 8);
    }
  }
  for (let i = 0; i < spec.remainderBits; i += 1) {
    finalBits.push(0);
  }
  return finalBits;
}

// ---------------------------------------------------------------------------
// Function Patterns, Data Placement, Masking & Format Info
// ---------------------------------------------------------------------------

function createGrid(size: number): boolean[][] {
  return Array.from({ length: size }, () => Array.from({ length: size }, () => false));
}

function setFunctionModule(
  modules: boolean[][],
  reserved: boolean[][],
  r: number,
  c: number,
  dark: boolean,
) {
  if (r < 0 || c < 0 || r >= modules.length || c >= modules.length) return;
  modules[r]![c] = dark;
  reserved[r]![c] = true;
}

function placeFinderWithSeparator(
  modules: boolean[][],
  reserved: boolean[][],
  topRow: number,
  leftCol: number,
) {
  for (let dr = -1; dr <= 7; dr += 1) {
    for (let dc = -1; dc <= 7; dc += 1) {
      const r = topRow + dr;
      const c = leftCol + dc;
      if (r < 0 || c < 0 || r >= modules.length || c >= modules.length) continue;
      const inFinder = dr >= 0 && dr <= 6 && dc >= 0 && dc <= 6;
      const dark =
        inFinder &&
        (dr === 0 ||
          dr === 6 ||
          dc === 0 ||
          dc === 6 ||
          (dr >= 2 && dr <= 4 && dc >= 2 && dc <= 4));
      setFunctionModule(modules, reserved, r, c, dark);
    }
  }
}

function placeAlignmentPatterns(
  modules: boolean[][],
  reserved: boolean[][],
  centers: readonly number[],
) {
  for (const rCenter of centers) {
    for (const cCenter of centers) {
      // Skip if overlapping any finder + separator area
      let overlaps = false;
      for (let dr = -2; dr <= 2 && !overlaps; dr += 1) {
        for (let dc = -2; dc <= 2; dc += 1) {
          if (reserved[rCenter + dr]?.[cCenter + dc]) {
            overlaps = true;
            break;
          }
        }
      }
      if (overlaps) continue;
      for (let dr = -2; dr <= 2; dr += 1) {
        for (let dc = -2; dc <= 2; dc += 1) {
          const dist = Math.max(Math.abs(dr), Math.abs(dc));
          setFunctionModule(modules, reserved, rCenter + dr, cCenter + dc, dist !== 1);
        }
      }
    }
  }
}

function reserveFormatAreas(modules: boolean[][], reserved: boolean[][]) {
  const size = modules.length;
  for (let i = 0; i <= 8; i += 1) {
    if (i !== 6) {
      reserved[8]![i] = true;
      reserved[i]![8] = true;
    }
  }
  for (let i = size - 8; i < size; i += 1) {
    reserved[8]![i] = true;
  }
  for (let i = size - 7; i < size; i += 1) {
    reserved[i]![8] = true;
  }
}

/**
 * ISO/IEC 18004 Format Information (15 bits):
 * Level L = 01 (2 bits) + mask (3 bits) -> BCH(15,5) with poly 0x537 -> XOR 0x5412
 */
export function computeFormatBitsLevelL(mask: number): number {
  const data = (0b01 << 3) | (mask & 0b111);
  let rem = data << 10;
  for (let i = 14; i >= 10; i -= 1) {
    if ((rem >>> i) & 1) {
      rem ^= 0x537 << (i - 10);
    }
  }
  return ((data << 10) | rem) ^ 0x5412;
}

function writeFormatInfo(modules: boolean[][], mask: number) {
  const size = modules.length;
  const bits = computeFormatBitsLevelL(mask);
  const bitAt = (idx: number) => ((bits >>> idx) & 1) === 1;

  // Copy 1 around top-left finder (bit 14 -> bit 0)
  const copy1: Array<[number, number]> = [
    [8, 0],
    [8, 1],
    [8, 2],
    [8, 3],
    [8, 4],
    [8, 5],
    [8, 7],
    [8, 8],
    [7, 8],
    [5, 8],
    [4, 8],
    [3, 8],
    [2, 8],
    [1, 8],
    [0, 8],
  ];
  for (let i = 0; i < 15; i += 1) {
    const [r, c] = copy1[i]!;
    modules[r]![c] = bitAt(14 - i);
  }

  // Copy 2 along bottom-left (bits 14..8) and top-right (bits 7..0)
  for (let i = 0; i < 7; i += 1) {
    modules[size - 1 - i]![8] = bitAt(14 - i);
  }
  for (let i = 0; i < 8; i += 1) {
    modules[8]![size - 8 + i] = bitAt(7 - i);
  }
}

function maskCondition(mask: number, r: number, c: number): boolean {
  switch (mask) {
    case 0:
      return (r + c) % 2 === 0;
    case 1:
      return r % 2 === 0;
    case 2:
      return c % 3 === 0;
    case 3:
      return (r + c) % 3 === 0;
    case 4:
      return (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0;
    case 5:
      return ((r * c) % 2) + ((r * c) % 3) === 0;
    case 6:
      return (((r * c) % 2) + ((r * c) % 3)) % 2 === 0;
    case 7:
      return (((r + c) % 2) + ((r * c) % 3)) % 2 === 0;
    default:
      return false;
  }
}

function evaluatePenalty(modules: boolean[][]): number {
  const size = modules.length;
  let penalty = 0;

  // N1: 5+ consecutive same-colored modules in row/column
  for (let r = 0; r < size; r += 1) {
    let runColor = modules[r]![0]!;
    let runLen = 1;
    for (let c = 1; c < size; c += 1) {
      if (modules[r]![c] === runColor) {
        runLen += 1;
      } else {
        if (runLen >= 5) penalty += 3 + (runLen - 5);
        runColor = modules[r]![c]!;
        runLen = 1;
      }
    }
    if (runLen >= 5) penalty += 3 + (runLen - 5);
  }
  for (let c = 0; c < size; c += 1) {
    let runColor = modules[0]![c]!;
    let runLen = 1;
    for (let r = 1; r < size; r += 1) {
      if (modules[r]![c] === runColor) {
        runLen += 1;
      } else {
        if (runLen >= 5) penalty += 3 + (runLen - 5);
        runColor = modules[r]![c]!;
        runLen = 1;
      }
    }
    if (runLen >= 5) penalty += 3 + (runLen - 5);
  }

  // N2: 2x2 blocks of same color
  for (let r = 0; r < size - 1; r += 1) {
    for (let c = 0; c < size - 1; c += 1) {
      const color = modules[r]![c];
      if (
        color === modules[r]![c + 1] &&
        color === modules[r + 1]![c] &&
        color === modules[r + 1]![c + 1]
      ) {
        penalty += 3;
      }
    }
  }

  // N3: Finder-like 1:1:3:1:1 patterns preceded/followed by 4 light modules
  const isPattern = (line: boolean[], i: number) => {
    // 10111010000 or 00001011101
    const a =
      line[i] &&
      !line[i + 1] &&
      line[i + 2] &&
      line[i + 3] &&
      line[i + 4] &&
      !line[i + 5] &&
      line[i + 6] &&
      !line[i + 7] &&
      !line[i + 8] &&
      !line[i + 9] &&
      !line[i + 10];
    const b =
      !line[i] &&
      !line[i + 1] &&
      !line[i + 2] &&
      !line[i + 3] &&
      line[i + 4] &&
      !line[i + 5] &&
      line[i + 6] &&
      line[i + 7] &&
      line[i + 8] &&
      !line[i + 9] &&
      line[i + 10];
    return a || b;
  };
  for (let r = 0; r < size; r += 1) {
    const row = modules[r]!;
    for (let c = 0; c <= size - 11; c += 1) {
      if (isPattern(row, c)) penalty += 40;
    }
  }
  const colBuf = new Array<boolean>(size);
  for (let c = 0; c < size; c += 1) {
    for (let r = 0; r < size; r += 1) colBuf[r] = modules[r]![c]!;
    for (let r = 0; r <= size - 11; r += 1) {
      if (isPattern(colBuf, r)) penalty += 40;
    }
  }

  // N4: Dark module ratio deviation from 50%
  let darkCount = 0;
  for (let r = 0; r < size; r += 1) {
    for (let c = 0; c < size; c += 1) {
      if (modules[r]![c]) darkCount += 1;
    }
  }
  const total = size * size;
  const k = Math.floor(Math.abs(darkCount * 20 - total * 10) / total);
  penalty += k * 10;

  return penalty;
}

/**
 * 将 UTF-8 文本编码为标准可扫码 QR Code Model 2（Version 1–6，Byte Mode，ECC-L）矩阵
 */
export function encodeQrMatrix(text: string, options?: EncodeQrOptions): QrMatrixResult {
  let bytes = utf8Bytes(text);
  if (bytes.length > QR_MAX_BYTE_CAPACITY_L) {
    if (options?.truncate) {
      bytes = bytes.subarray(0, QR_MAX_BYTE_CAPACITY_L);
    } else {
      selectVersion(bytes.length);
    }
  }

  const spec = selectVersion(bytes.length);
  const size = spec.size;
  const baseModules = createGrid(size);
  const reserved = createGrid(size);

  // 1. Finder patterns + 1-module separators
  placeFinderWithSeparator(baseModules, reserved, 0, 0);
  placeFinderWithSeparator(baseModules, reserved, 0, size - 7);
  placeFinderWithSeparator(baseModules, reserved, size - 7, 0);

  // 2. Alignment patterns (Version 2–6)
  placeAlignmentPatterns(baseModules, reserved, spec.alignmentCenters);

  // 3. Timing patterns
  for (let i = 8; i < size - 8; i += 1) {
    const dark = i % 2 === 0;
    if (!reserved[6]![i]) setFunctionModule(baseModules, reserved, 6, i, dark);
    if (!reserved[i]![6]) setFunctionModule(baseModules, reserved, i, 6, dark);
  }

  // 4. Mandatory dark module at (4 * version + 9, 8)
  setFunctionModule(baseModules, reserved, 4 * spec.version + 9, 8, true);

  // 5. Reserve format information modules
  reserveFormatAreas(baseModules, reserved);

  // 6. Place interleaved data + Reed-Solomon ECC bits in zigzag columns
  const bits = buildCodewordBitStream(bytes, spec);
  let bitIdx = 0;
  let upward = true;
  for (let rightCol = size - 1; rightCol >= 1; rightCol -= 2) {
    if (rightCol === 6) rightCol = 5;
    for (let step = 0; step < size; step += 1) {
      const r = upward ? size - 1 - step : step;
      for (let dc = 0; dc < 2; dc += 1) {
        const c = rightCol - dc;
        if (reserved[r]![c]) continue;
        baseModules[r]![c] = bitIdx < bits.length ? bits[bitIdx]! === 1 : false;
        bitIdx += 1;
      }
    }
    upward = !upward;
  }

  // 7. Evaluate all 8 masks and choose the lowest ISO penalty
  let bestMask = 0;
  let bestPenalty = Number.POSITIVE_INFINITY;
  let bestModules = baseModules;

  for (let mask = 0; mask < 8; mask += 1) {
    const candidate = baseModules.map((row, r) =>
      row.map((val, c) => (!reserved[r]![c] && maskCondition(mask, r, c) ? !val : val)),
    );
    writeFormatInfo(candidate, mask);
    const penalty = evaluatePenalty(candidate);
    if (penalty < bestPenalty) {
      bestPenalty = penalty;
      bestMask = mask;
      bestModules = candidate;
    }
  }

  return {
    version: spec.version,
    size,
    mask: bestMask,
    modules: bestModules,
  };
}

/**
 * 将 QR 矩阵以高对比度、带标准安静区（Quiet Zone）绘制到 Canvas 2D
 */
export function drawQrToCanvas(
  ctx: CanvasRenderingContext2D,
  matrix: QrMatrixResult,
  x: number,
  y: number,
  drawSize: number,
  options?: DrawQrOptions,
): void {
  const quiet = options?.quietZoneModules ?? 2;
  const darkColor = options?.darkColor ?? "#16161A";
  const lightColor = options?.lightColor ?? "#FFFFFF";
  const totalModules = matrix.size + quiet * 2;
  const cell = drawSize / totalModules;

  ctx.fillStyle = lightColor;
  ctx.fillRect(x, y, drawSize, drawSize);

  ctx.fillStyle = darkColor;
  for (let r = 0; r < matrix.size; r += 1) {
    const row = matrix.modules[r]!;
    for (let c = 0; c < matrix.size; c += 1) {
      if (!row[c]) continue;
      const rx = x + (c + quiet) * cell;
      const ry = y + (r + quiet) * cell;
      // Slightly overlap by 0.25px to prevent hairline anti-aliasing gaps
      ctx.fillRect(rx, ry, cell + 0.25, cell + 0.25);
    }
  }
}

/**
 * 将 QR 矩阵导出为轻量级 SVG Data URL（可用于抽屉/卡片内直接扫码展示）
 */
export function qrMatrixToSvgDataUrl(matrix: QrMatrixResult, options?: DrawQrOptions): string {
  const quiet = options?.quietZoneModules ?? 2;
  const darkColor = options?.darkColor ?? "#16161A";
  const lightColor = options?.lightColor ?? "#FFFFFF";
  const total = matrix.size + quiet * 2;
  const rects: string[] = [];
  for (let r = 0; r < matrix.size; r += 1) {
    const row = matrix.modules[r]!;
    for (let c = 0; c < matrix.size; c += 1) {
      if (row[c]) {
        rects.push(`<rect x="${c + quiet}" y="${r + quiet}" width="1" height="1"/>`);
      }
    }
  }
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${total} ${total}" shape-rendering="crispEdges"><rect width="${total}" height="${total}" fill="${lightColor}"/><g fill="${darkColor}">${rects.join("")}</g></svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}
