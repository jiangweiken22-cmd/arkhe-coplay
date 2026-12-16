import { Hono } from "hono";
import { bodyLimit } from "hono/body-limit";
import type { HttpBindings } from "@hono/node-server";
import { fetchRequestHandler } from "@trpc/server/adapters/fetch";
import { bootstrapDatabase } from "@db/bootstrap";
import { appRouter } from "./router";
import { createContext } from "./context";
import { env } from "./lib/env";
import { createOAuthCallbackHandler } from "./kimi/auth";
import { Paths } from "@contracts/constants";
import { log } from "./lib/logger";
import { handleClientLog } from "./lib/clientlog";
import { REQUEST_ID_HEADER, runWithRequestId } from "./lib/requestcontext";
import { authRoutes } from "./routes/auth";
import { storageRoutes } from "./routes/storage";
import { uploadRoutes } from "./routes/uploads";
import { runtimeRoutes } from "./routes/runtime";
import { coplayRoutes } from "./routes/coplay";
import { ensureDevAccounts } from "./services/local-auth";

bootstrapDatabase();
if (env.allowDevQuickLogin) {
  void ensureDevAccounts().catch((error) => {
    log.warn("failed to ensure preset dev accounts", {
      error: error instanceof Error ? error.message : String(error),
    });
  });
}

const app = new Hono<{ Bindings: HttpBindings }>();

app.use("*", async (c, next) => {
  const requestId = crypto.randomUUID();
  if (c.req.path === "/api/log") {
    await next();
    return;
  }
  const start = Date.now();
  await runWithRequestId(requestId, async () => {
    await next();
    c.res.headers.set(REQUEST_ID_HEADER, requestId);
    if (!c.req.path.startsWith("/api/")) return;
    log.info("request", {
      method: c.req.method,
      path: c.req.path,
      status: c.res.status,
      durationMs: Date.now() - start,
    });
  });
});

app.use("/api/trpc/*", bodyLimit({ maxSize: 50 * 1024 * 1024 }));
app.use("/api/coplay/*", bodyLimit({ maxSize: 8 * 1024 * 1024 }));
app.get(Paths.oauthCallback, createOAuthCallbackHandler());
app.route("/api/auth", authRoutes);
app.route("/api/storage", storageRoutes);
app.route("/api/uploads", uploadRoutes);
app.route("/api/runtime", runtimeRoutes);
app.route("/api/coplay", coplayRoutes);
app.use("/api/trpc/*", async (c) => {
  return fetchRequestHandler({
    endpoint: "/api/trpc",
    req: c.req.raw,
    router: appRouter,
    createContext,
  });
});
app.post(
  "/api/log",
  bodyLimit({ maxSize: 64 * 1024, onError: (c) => c.body(null, 413) }),
  handleClientLog,
);
app.all("/api/*", (c) => c.json({ error: "Not Found" }, 404));

app.onError((err, c) => {
  log.error("unhandled request error", {
    method: c.req.method,
    path: c.req.path,
    error: err instanceof Error ? err.message : String(err),
    stack: err instanceof Error ? err.stack : undefined,
  });
  return c.json({ error: "Internal Server Error" }, 500);
});

export default app;

if (env.isProduction) {
  const { serve } = await import("@hono/node-server");
  const { serveStaticFiles } = await import("./lib/vite");
  serveStaticFiles(app);

  const port = Number(process.env.PORT || env.port || 3300);
  const hostname = process.env.HOST || env.host || "127.0.0.1";
  serve({ fetch: app.fetch, port, hostname }, () => {
    log.info(`Server running on http://${hostname}:${port}/`);
  });
}
