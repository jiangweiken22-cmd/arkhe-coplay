import {
  REF_ATTRIBUTION_WINDOW_DAYS,
  REF_QUERY_PARAM,
  parseRefCode,
} from "@contracts/coplay";

const REF_STORAGE_KEY = "arkhe:coplay:ref_attribution";
const REF_WINDOW_MS = REF_ATTRIBUTION_WINDOW_DAYS * 24 * 60 * 60 * 1000;

export interface StoredRefAttribution {
  ref: string;
  capturedAt: number;
  expiresAt: number;
  source: string;
  projectSlug: string | null;
}

function randomId() {
  if (typeof crypto !== "undefined" && crypto.randomUUID) return crypto.randomUUID().replaceAll("-", "");
  return `${Date.now().toString(36)}${Math.random().toString(36).slice(2)}${Math.random().toString(36).slice(2)}`;
}

export function playSessionId(gameId: number) {
  const key = `arkhe:session:${gameId}`;
  const existing = sessionStorage.getItem(key);
  if (existing) return existing;
  const legacy = sessionStorage.getItem(`playseed:session:${gameId}`);
  if (legacy) {
    sessionStorage.setItem(key, legacy);
    return legacy;
  }
  const value = randomId();
  sessionStorage.setItem(key, value);
  return value;
}

export function sourceFromLocation(search?: string) {
  const rawSearch = search ?? (typeof window !== "undefined" ? window.location.search : "");
  const params = new URLSearchParams(rawSearch);
  const allowed = ["direct", "douyin", "bilibili", "xiaohongshu", "search", "share", "coplay_clip"];
  const value = params.get("from")?.toLowerCase();
  return allowed.includes(value ?? "") ? value! : "direct";
}

export function isValidRefCode(ref: string | null | undefined): ref is string {
  return parseRefCode(ref) !== null;
}

/**
 * 从 URL query（?ref=cp...）捕获推广归因码并持久化到 localStorage（30 天有效窗口）
 */
export function captureRefFromUrl(search?: string, now = Date.now()): StoredRefAttribution | null {
  const rawSearch = search ?? (typeof window !== "undefined" ? window.location.search : "");
  const params = new URLSearchParams(rawSearch);
  const rawRef = params.get(REF_QUERY_PARAM)?.trim();
  if (!isValidRefCode(rawRef)) return null;

  const record: StoredRefAttribution = {
    ref: rawRef,
    capturedAt: now,
    expiresAt: now + REF_WINDOW_MS,
    source: sourceFromLocation(rawSearch),
    projectSlug: params.get("project")?.trim() || null,
  };
  try {
    if (typeof localStorage !== "undefined") {
      localStorage.setItem(REF_STORAGE_KEY, JSON.stringify(record));
    }
  } catch {
    // ignore storage quota/privacy restrictions
  }
  return record;
}

/**
 * 读取当前仍在 30 天归因有效期内的推广归因记录；过期自动清理。
 */
export function getActiveRefAttribution(now = Date.now()): StoredRefAttribution | null {
  try {
    if (typeof localStorage === "undefined") return null;
    const raw = localStorage.getItem(REF_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<StoredRefAttribution>;
    if (
      !parsed ||
      !isValidRefCode(parsed.ref) ||
      typeof parsed.expiresAt !== "number" ||
      parsed.expiresAt <= now
    ) {
      localStorage.removeItem(REF_STORAGE_KEY);
      return null;
    }
    return {
      ref: parsed.ref,
      capturedAt: typeof parsed.capturedAt === "number" ? parsed.capturedAt : now,
      expiresAt: parsed.expiresAt,
      source: typeof parsed.source === "string" ? parsed.source : "share",
      projectSlug: typeof parsed.projectSlug === "string" ? parsed.projectSlug : null,
    };
  } catch {
    return null;
  }
}

export function getActiveRefCode(now = Date.now()): string | null {
  return getActiveRefAttribution(now)?.ref ?? null;
}

export function clearRefAttribution(): void {
  try {
    if (typeof localStorage !== "undefined") {
      localStorage.removeItem(REF_STORAGE_KEY);
    }
  } catch {
    // ignore
  }
}
