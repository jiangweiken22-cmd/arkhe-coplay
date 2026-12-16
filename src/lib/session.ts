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

export function sourceFromLocation() {
  const params = new URLSearchParams(window.location.search);
  const allowed = ["direct", "douyin", "bilibili", "xiaohongshu", "search", "share", "coplay_clip"];
  const value = params.get("from")?.toLowerCase();
  return allowed.includes(value ?? "") ? value! : "direct";
}
