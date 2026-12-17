import { Hono, type Context } from "hono";
import { eq } from "drizzle-orm";
import { getDb } from "../queries/connection";
import { games, gameVersions } from "@db/schema";
import { StorageError, storage } from "../lib/storage";
import { authenticateRequest } from "../kimi/auth";
import { mimeForPath } from "../services/assets";

export const runtimeRoutes = new Hono();

export function buildSandboxDocumentCsp(requestUrl: string): string {
  let reqOrigin = "";
  try {
    const parsed = new URL(requestUrl);
    if (parsed.protocol === "http:" || parsed.protocol === "https:") {
      reqOrigin = parsed.origin;
    }
  } catch {
    reqOrigin = "";
  }
  const originToken = reqOrigin ? ` ${reqOrigin}` : "";
  return [
    "sandbox allow-scripts allow-pointer-lock allow-forms allow-modals",
    `default-src 'self'${originToken} http: https: data: blob:`,
    `script-src 'self'${originToken} http: https: 'unsafe-inline' 'unsafe-eval' blob:`,
    `style-src 'self'${originToken} http: https: 'unsafe-inline'`,
    `img-src 'self'${originToken} http: https: data: blob:`,
    `media-src 'self'${originToken} http: https: data: blob:`,
    `connect-src 'self'${originToken} http: https: ws: wss:`,
    `font-src 'self'${originToken} http: https: data:`,
    `worker-src 'self'${originToken} http: https: blob:`,
    `frame-src 'self'${originToken} http: https:`,
  ].join("; ");
}

const ARKHE_RUNTIME_BRIDGE_SCRIPT = `<script data-arkhe-runtime-bridge>
(function () {
  if (window.__arkheRuntimeBridgeInstalled) return;
  window.__arkheRuntimeBridgeInstalled = true;

  var KEY_MAP = {
    up: { key: "ArrowUp", code: "ArrowUp", keyCode: 38 },
    down: { key: "ArrowDown", code: "ArrowDown", keyCode: 40 },
    left: { key: "ArrowLeft", code: "ArrowLeft", keyCode: 37 },
    right: { key: "ArrowRight", code: "ArrowRight", keyCode: 39 },
    action: { key: " ", code: "Space", keyCode: 32 },
    secondary: { key: "Enter", code: "Enter", keyCode: 13 },
    pause: { key: "Escape", code: "Escape", keyCode: 27 }
  };

  // WebGL 作品若未开启 preserveDrawingBuffer，渲染循环后缓冲被清空，toDataURL 抓到黑帧。
  // 在作品创建上下文前补齐该属性，让高光流截帧与 9:16 录屏对 WebGL 作品同样有效。
  // ponytail: 补默认属性即可，代价是 WebGL 少一点交换优化；preserveDrawingBuffer: false 显式传入者仍尊重其选择。
  try {
    var proto = window.HTMLCanvasElement && window.HTMLCanvasElement.prototype;
    if (proto && typeof proto.getContext === "function" && !proto.__arkhePatchedGetContext) {
      var nativeGetContext = proto.getContext;
      proto.getContext = function (contextType, contextAttributes) {
        if (contextType === "webgl" || contextType === "webgl2" || contextType === "experimental-webgl") {
          var attrs = contextAttributes || {};
          if (attrs.preserveDrawingBuffer === undefined) {
            attrs.preserveDrawingBuffer = true;
          }
          return nativeGetContext.call(this, contextType, attrs);
        }
        return nativeGetContext.call(this, contextType, contextAttributes);
      };
      proto.__arkhePatchedGetContext = true;
    }
  } catch (_) {}

  function postToParent(payload) {
    try {
      if (window.parent && window.parent !== window) {
        window.parent.postMessage(payload, "*");
      }
    } catch (_) {}
  }

  function notifyReady() {
    postToParent({ type: "arkhe:ready" });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", notifyReady, { once: true });
  } else {
    notifyReady();
  }

  function createSyntheticKeyEvent(eventType, mapped) {
    var ev = new KeyboardEvent(eventType, {
      key: mapped.key,
      code: mapped.code,
      keyCode: mapped.keyCode,
      which: mapped.keyCode,
      bubbles: true,
      cancelable: true
    });
    try {
      Object.defineProperty(ev, "keyCode", {
        configurable: true,
        get: function () { return mapped.keyCode; }
      });
      Object.defineProperty(ev, "which", {
        configurable: true,
        get: function () { return mapped.keyCode; }
      });
    } catch (_) {}
    return ev;
  }

  function dispatchVirtualInput(action, pressed) {
    var mapped = KEY_MAP[action];
    if (!mapped) return;
    var eventType = pressed ? "keydown" : "keyup";
    var ev = createSyntheticKeyEvent(eventType, mapped);
    var active = document.activeElement;
    if (
      active &&
      active !== document &&
      active !== window &&
      typeof active.dispatchEvent === "function" &&
      (!document.contains || document.contains(active))
    ) {
      active.dispatchEvent(ev);
      return;
    }
    if (document && typeof document.dispatchEvent === "function") {
      document.dispatchEvent(ev);
      return;
    }
    window.dispatchEvent(ev);
  }

  function captureLargestCanvasFrame(requestId) {
    var canvases = document.querySelectorAll("canvas");
    var best = null;
    var bestArea = 0;
    for (var i = 0; i < canvases.length; i += 1) {
      var c = canvases[i];
      if (c && c.width > 0 && c.height > 0) {
        var area = c.width * c.height;
        if (area > bestArea) {
          best = c;
          bestArea = area;
        }
      }
    }
    var dataUrl = null;
    if (best) {
      try {
        dataUrl = best.toDataURL("image/jpeg", 0.72);
      } catch (_) {
        dataUrl = null;
      }
    }
    postToParent({ type: "arkhe:frame", requestId: requestId, dataUrl: dataUrl });
  }

  window.addEventListener("message", function (event) {
    var data = event && event.data;
    if (!data || typeof data !== "object") return;
    if (data.type === "arkhe-input") {
      dispatchVirtualInput(data.action, Boolean(data.pressed));
    } else if (data.type === "arkhe:capture-frame") {
      captureLargestCanvasFrame(data.requestId);
    }
  });
})();
</script>`;

export function injectArkheRuntimeBridge(html: string): string {
  if (html.includes("data-arkhe-runtime-bridge")) {
    return html;
  }
  // 必须抢在作品脚本创建 WebGL 上下文之前执行，否则 getContext 补丁对已建上下文无效，
  // 因此优先注入到 <head> 开标签之后；没有 head 时才回落到 </body> 前或末尾追加。
  const headOpen = html.match(/<head[^>]*>/i);
  if (headOpen && typeof headOpen.index === "number") {
    const at = headOpen.index + headOpen[0].length;
    return `${html.slice(0, at)}\n${ARKHE_RUNTIME_BRIDGE_SCRIPT}${html.slice(at)}`;
  }
  const closeBodyMatches = [...html.matchAll(/<\/body>/gi)];
  const lastMatch = closeBodyMatches[closeBodyMatches.length - 1];
  if (lastMatch && typeof lastMatch.index === "number") {
    return `${html.slice(0, lastMatch.index)}${ARKHE_RUNTIME_BRIDGE_SCRIPT}\n${html.slice(lastMatch.index)}`;
  }
  return `${html}\n${ARKHE_RUNTIME_BRIDGE_SCRIPT}`;
}

export function runtimeRequestedPath(fullPath: string, versionId: string, entryFile: string) {
  const base = `/api/runtime/${versionId}`;
  if (fullPath === base || fullPath === `${base}/`) return entryFile;
  if (!fullPath.startsWith(`${base}/`)) return "";
  try {
    return decodeURIComponent(fullPath.slice(base.length + 1));
  } catch {
    return "";
  }
}

async function serveRuntime(c: Context) {
  const versionIdParam = c.req.param("versionId") ?? "";
  const versionId = Number(versionIdParam);
  if (!Number.isInteger(versionId) || versionId <= 0) {
    return c.json({ error: "Invalid version" }, 400);
  }
  const [row] = await getDb()
    .select({ version: gameVersions, game: games })
    .from(gameVersions)
    .innerJoin(games, eq(gameVersions.gameId, games.id))
    .where(eq(gameVersions.id, versionId))
    .limit(1);
  if (!row) return c.json({ error: "Version not found" }, 404);

  if (row.game.status !== "published") {
    let allowed = false;
    try {
      const user = await authenticateRequest(c.req.raw.headers);
      allowed = user.role === "admin" || user.id === row.game.creatorId;
    } catch {
      allowed = false;
    }
    if (!allowed) return c.json({ error: "Game is not published" }, 403);
  }

  const requested = runtimeRequestedPath(c.req.path, versionIdParam, row.version.entryFile);
  if (
    !requested ||
    requested.includes("..") ||
    requested.includes("\\") ||
    requested.startsWith("/") ||
    requested.split("/").some((seg) => seg === "." || seg === ".." || !seg)
  ) {
    return c.json({ error: "Invalid path" }, 400);
  }

  const key = row.version.manifest[requested];
  if (!key && requested === "index.html" && row.version.entryFile !== "index.html") {
    const nestedKey = row.version.manifest[row.version.entryFile];
    if (nestedKey) {
      return c.redirect(`/api/runtime/${versionId}/${row.version.entryFile}`, 302);
    }
  }
  if (!key) return c.json({ error: "Asset not found" }, 404);

  let bytes: Uint8Array;
  try {
    bytes = await storage.readFile({ fileKey: key });
  } catch (err) {
    if (err instanceof StorageError && err.code === "STORAGE_OBJECT_NOT_FOUND") {
      return c.json({ error: "Asset not found" }, 404);
    }
    throw err;
  }

  // Opaque-origin sandbox static serving: strict whitelisted MIME, nosniff, no credentials injected.
  const isPublished = row.game.status === "published";
  c.header("Access-Control-Allow-Origin", "*");
  c.header("Cross-Origin-Resource-Policy", "cross-origin");
  c.header("Cross-Origin-Opener-Policy", "same-origin");
  c.header("X-Content-Type-Options", "nosniff");
  c.header("Referrer-Policy", "no-referrer");
  c.header(
    "Permissions-Policy",
    "camera=(), microphone=(), geolocation=(), payment=(), usb=()",
  );

  if (/\.(html?|svg|xml)$/i.test(requested)) {
    c.header("Content-Security-Policy", buildSandboxDocumentCsp(c.req.url));
  }

  if (/\.html?$/i.test(requested)) {
    const html = injectArkheRuntimeBridge(Buffer.from(bytes).toString("utf8"));
    c.header("Content-Type", "text/html; charset=utf-8");
    c.header("Cache-Control", isPublished ? "no-store" : "private, no-store");
    if (!isPublished) c.header("Vary", "Cookie");
    return c.body(html);
  }

  c.header("Content-Type", mimeForPath(requested));
  if (isPublished) {
    c.header("Cache-Control", "public, max-age=3600");
  } else {
    c.header("Cache-Control", "private, no-store");
    c.header("Vary", "Cookie");
  }
  return c.body(Buffer.from(bytes));
}

runtimeRoutes.get("/:versionId", serveRuntime);
runtimeRoutes.get("/:versionId/*", serveRuntime);
