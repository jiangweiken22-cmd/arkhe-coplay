import { storage } from "../lib/storage";

export async function signedUrls(keys: Array<string | null | undefined>) {
  const unique = [...new Set(keys.filter((key): key is string => Boolean(key)))];
  if (!unique.length) return new Map<string, string>();
  const result = await storage.getPresignedUrls({ keys: unique });
  return new Map(result.urls.map((item) => [item.key, item.url]));
}

export async function signedUrl(key: string | null | undefined) {
  if (!key) return null;
  return (await storage.getPresignedUrl({ key })).url;
}

const RUNTIME_MIME_WHITELIST: Record<string, string> = {
  html: "text/html; charset=utf-8",
  htm: "text/html; charset=utf-8",
  js: "text/javascript; charset=utf-8",
  mjs: "text/javascript; charset=utf-8",
  css: "text/css; charset=utf-8",
  json: "application/json; charset=utf-8",
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  webp: "image/webp",
  gif: "image/gif",
  svg: "image/svg+xml",
  ico: "image/x-icon",
  wasm: "application/wasm",
  mp3: "audio/mpeg",
  ogg: "audio/ogg",
  wav: "audio/wav",
  mp4: "video/mp4",
  webm: "video/webm",
  glb: "model/gltf-binary",
  gltf: "model/gltf+json",
  woff: "font/woff",
  woff2: "font/woff2",
  ttf: "font/ttf",
  otf: "font/otf",
  eot: "application/vnd.ms-fontobject",
  txt: "text/plain; charset=utf-8",
  xml: "application/xml; charset=utf-8",
  bin: "application/octet-stream",
  data: "application/octet-stream",
  pck: "application/octet-stream",
  pak: "application/octet-stream",
  mem: "application/octet-stream",
  bundle: "application/octet-stream",
  unityweb: "application/octet-stream",
};

export function mimeForPath(filePath: string) {
  const lower = filePath.toLowerCase();
  if (lower.endsWith(".symbols.json")) return "application/json; charset=utf-8";
  const ext = lower.split(".").pop();
  return RUNTIME_MIME_WHITELIST[ext ?? ""] ?? "application/octet-stream";
}
