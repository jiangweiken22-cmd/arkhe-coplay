import vm from "node:vm";
import { describe, expect, it, vi } from "vitest";
import { buildSandboxDocumentCsp, injectArkheRuntimeBridge } from "./routes/runtime";

function extractBridgeScript(html: string): string {
  const match = html.match(/<script data-arkhe-runtime-bridge>([\s\S]*?)<\/script>/);
  if (!match?.[1]) {
    throw new Error("Bridge script tag not found");
  }
  return match[1];
}

describe("runtime sandbox CSP builder", () => {
  it("allows local http origin and keeps opaque sandbox without allow-same-origin", () => {
    const csp = buildSandboxDocumentCsp("http://127.0.0.1:3300/api/runtime/1/index.html");
    expect(csp).toContain("sandbox allow-scripts allow-pointer-lock allow-forms allow-modals");
    expect(csp).not.toContain("allow-same-origin");
    expect(csp).toContain("default-src 'self' http://127.0.0.1:3300 http: https: data: blob:");
    expect(csp).toContain("connect-src 'self' http://127.0.0.1:3300 http: https: ws: wss:");
    expect(csp).toContain("script-src 'self' http://127.0.0.1:3300 http: https: 'unsafe-inline' 'unsafe-eval' blob:");
  });

  it("handles https origins cleanly", () => {
    const csp = buildSandboxDocumentCsp("https://coplay.arkhe.app/api/runtime/9/index.html");
    expect(csp).toContain("default-src 'self' https://coplay.arkhe.app http: https: data: blob:");
    expect(csp).not.toContain("allow-same-origin");
  });

  it("falls back safely on invalid or non-http URLs", () => {
    const invalid = buildSandboxDocumentCsp("not-a-valid-url");
    expect(invalid).toContain("default-src 'self' http: https: data: blob:");
    expect(invalid).toContain("connect-src 'self' http: https: ws: wss:");
    expect(invalid).not.toContain("allow-same-origin");

    const jsUrl = buildSandboxDocumentCsp("javascript:alert(1)");
    expect(jsUrl).not.toContain("javascript:");
    expect(jsUrl).toContain("default-src 'self' http: https: data: blob:");
  });
});

describe("runtime HTML bridge injection & execution", () => {
  it("injects before </body>, appends when missing </body>, and stays idempotent", () => {
    const withBody = "<!doctype html><html><body><canvas></canvas></body></html>";
    const injected = injectArkheRuntimeBridge(withBody);
    expect(injected).toContain("<script data-arkhe-runtime-bridge>");
    expect(injected.indexOf("data-arkhe-runtime-bridge")).toBeLessThan(injected.indexOf("</body>"));

    // 有 <head> 时必须抢在作品脚本之前注入，否则 getContext 补丁对已建 WebGL 上下文无效
    const withHead = "<!doctype html><html><head><script src='game.js'></script></head><body><canvas></canvas></body></html>";
    const headInjected = injectArkheRuntimeBridge(withHead);
    expect(headInjected.indexOf("data-arkhe-runtime-bridge")).toBeLessThan(headInjected.indexOf("game.js"));

    const secondPass = injectArkheRuntimeBridge(injected);
    expect(secondPass).toBe(injected);
    expect(secondPass.match(/data-arkhe-runtime-bridge/g)).toHaveLength(1);

    const noBody = "<canvas id='game'></canvas>";
    const appended = injectArkheRuntimeBridge(noBody);
    expect(appended).toContain("<script data-arkhe-runtime-bridge>");
    expect(appended.startsWith(noBody)).toBe(true);
  });

  it("posts arkhe:ready, maps arkhe-input to KeyboardEvent, and captures largest canvas frame", () => {
    const injected = injectArkheRuntimeBridge("<html><body><canvas></canvas></body></html>");
    const scriptCode = extractBridgeScript(injected);

    const parentMessages: unknown[] = [];
    const windowListeners = new Map<string, Array<(ev: unknown) => void>>();
    const dispatchedKeyEvents: Array<{
      target: string;
      type: string;
      key: string;
      code: string;
      keyCode: number;
      which: number;
    }> = [];

    class MockKeyboardEvent {
      type: string;
      key: string;
      code: string;
      keyCode: number;
      which: number;
      bubbles: boolean;
      cancelable: boolean;
      constructor(type: string, init: Record<string, unknown>) {
        this.type = type;
        this.key = String(init.key ?? "");
        this.code = String(init.code ?? "");
        this.keyCode = Number(init.keyCode ?? 0);
        this.which = Number(init.which ?? 0);
        this.bubbles = Boolean(init.bubbles);
        this.cancelable = Boolean(init.cancelable);
      }
    }

    const smallCanvas = {
      width: 64,
      height: 64,
      toDataURL: vi.fn(() => "data:image/jpeg;base64,SMALL"),
    };
    const bigCanvas = {
      width: 640,
      height: 480,
      toDataURL: vi.fn(() => "data:image/jpeg;base64,BIGFRAME"),
    };
    const zeroCanvas = {
      width: 0,
      height: 300,
      toDataURL: vi.fn(() => "data:image/jpeg;base64,ZERO"),
    };

    const activeElement = {
      dispatchEvent: vi.fn((ev: MockKeyboardEvent) => {
        dispatchedKeyEvents.push({
          target: "activeElement",
          type: ev.type,
          key: ev.key,
          code: ev.code,
          keyCode: ev.keyCode,
          which: ev.which,
        });
        return true;
      }),
    };

    const mockDocument = {
      readyState: "complete",
      activeElement,
      contains: vi.fn(() => true),
      addEventListener: vi.fn(),
      dispatchEvent: vi.fn(() => true),
      querySelectorAll: vi.fn(() => [zeroCanvas, smallCanvas, bigCanvas]),
    };

    const mockParent = {
      postMessage: vi.fn((msg: unknown) => {
        parentMessages.push(msg);
      }),
    };

    const mockWindow: Record<string, unknown> = {
      parent: mockParent,
      addEventListener: (type: string, fn: (ev: unknown) => void) => {
        const list = windowListeners.get(type) ?? [];
        list.push(fn);
        windowListeners.set(type, list);
      },
      dispatchEvent: vi.fn(() => true),
    };

    const sandbox = {
      window: mockWindow,
      document: mockDocument,
      KeyboardEvent: MockKeyboardEvent,
    };
    vm.runInNewContext(scriptCode, sandbox);

    // 1. arkhe:ready sent on boot
    expect(parentMessages).toEqual([{ type: "arkhe:ready" }]);

    // 2. Virtual input translation
    const messageHandlers = windowListeners.get("message") ?? [];
    expect(messageHandlers).toHaveLength(1);
    const emitMessage = (data: unknown) => {
      for (const fn of messageHandlers) fn({ data });
    };

    emitMessage({ type: "arkhe-input", action: "up", pressed: true });
    emitMessage({ type: "arkhe-input", action: "action", pressed: false });
    emitMessage({ type: "arkhe-input", action: "pause", pressed: true });

    expect(dispatchedKeyEvents).toEqual([
      { target: "activeElement", type: "keydown", key: "ArrowUp", code: "ArrowUp", keyCode: 38, which: 38 },
      { target: "activeElement", type: "keyup", key: " ", code: "Space", keyCode: 32, which: 32 },
      { target: "activeElement", type: "keydown", key: "Escape", code: "Escape", keyCode: 27, which: 27 },
    ]);

    // 3. Largest canvas frame capture
    emitMessage({ type: "arkhe:capture-frame", requestId: 7 });
    expect(bigCanvas.toDataURL).toHaveBeenCalledWith("image/jpeg", 0.72);
    expect(smallCanvas.toDataURL).not.toHaveBeenCalled();
    expect(parentMessages[1]).toEqual({
      type: "arkhe:frame",
      requestId: 7,
      dataUrl: "data:image/jpeg;base64,BIGFRAME",
    });

    // 4. Graceful fallback when canvas.toDataURL throws
    bigCanvas.toDataURL.mockImplementationOnce(() => {
      throw new Error("Tainted canvas");
    });
    emitMessage({ type: "arkhe:capture-frame", requestId: 8 });
    expect(parentMessages[2]).toEqual({
      type: "arkhe:frame",
      requestId: 8,
      dataUrl: null,
    });
  });

  it("patches getContext so WebGL works keep preserveDrawingBuffer and 2d is untouched", () => {
    const scriptCode = extractBridgeScript(
      injectArkheRuntimeBridge("<html><head></head><body><canvas></canvas></body></html>"),
    );

    const calls: Array<{ type: string; attrs: unknown }> = [];
    const proto: Record<string, unknown> = {
      getContext(type: string, attrs: unknown) {
        calls.push({ type, attrs });
        return { type, attrs };
      },
    };

    vm.runInNewContext(scriptCode, {
      window: {
        parent: { postMessage: vi.fn() },
        addEventListener: vi.fn(),
        dispatchEvent: vi.fn(),
        HTMLCanvasElement: { prototype: proto },
      },
      document: {
        readyState: "complete",
        addEventListener: vi.fn(),
        dispatchEvent: vi.fn(),
        querySelectorAll: vi.fn(() => []),
      },
      KeyboardEvent: class {},
    });

    const getContext = proto.getContext as (t: string, a?: unknown) => unknown;

    // WebGL variants get preserveDrawingBuffer filled in, so toDataURL never grabs a cleared black frame
    for (const type of ["webgl", "webgl2", "experimental-webgl"]) {
      getContext(type);
      expect(calls.at(-1)).toEqual({ type, attrs: { preserveDrawingBuffer: true } });
    }

    // An explicit false is the work's own choice and must survive
    getContext("webgl", { preserveDrawingBuffer: false, antialias: true });
    expect(calls.at(-1)).toEqual({
      type: "webgl",
      attrs: { preserveDrawingBuffer: false, antialias: true },
    });

    // 2d contexts pass through verbatim, including an absent attrs argument
    getContext("2d");
    expect(calls.at(-1)).toEqual({ type: "2d", attrs: undefined });

    // Re-running the bridge must not wrap getContext twice
    const onceWrapped = proto.getContext;
    vm.runInNewContext(scriptCode, {
      window: {
        parent: { postMessage: vi.fn() },
        addEventListener: vi.fn(),
        dispatchEvent: vi.fn(),
        HTMLCanvasElement: { prototype: proto },
      },
      document: {
        readyState: "complete",
        addEventListener: vi.fn(),
        dispatchEvent: vi.fn(),
        querySelectorAll: vi.fn(() => []),
      },
      KeyboardEvent: class {},
    });
    expect(proto.getContext).toBe(onceWrapped);
  });
});
