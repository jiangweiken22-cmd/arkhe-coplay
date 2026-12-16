import type { Hono } from "hono";
import type { HttpBindings } from "@hono/node-server";
import { serveStatic } from "@hono/node-server/serve-static";
import fs from "node:fs";
import path from "node:path";

type App = Hono<{ Bindings: HttpBindings }>;

export function serveStaticFiles(app: App) {
  const cwdDist = path.resolve(process.cwd(), "dist/public");
  const siblingDist = path.resolve(import.meta.dirname, "public");
  const parentDist = path.resolve(import.meta.dirname, "../dist/public");
  const distPath = fs.existsSync(cwdDist)
    ? cwdDist
    : fs.existsSync(siblingDist)
      ? siblingDist
      : parentDist;
  const relativeRoot = path.relative(process.cwd(), distPath) || ".";

  app.use("*", serveStatic({ root: relativeRoot }));

  app.notFound((c) => {
    if (c.req.path.startsWith("/api/")) {
      return c.json({ error: "Not Found" }, 404);
    }
    const accept = c.req.header("accept") ?? "";
    if (!accept.includes("text/html") && !accept.includes("*/*")) {
      return c.json({ error: "Not Found" }, 404);
    }
    const indexPath = path.resolve(distPath, "index.html");
    const content = fs.readFileSync(indexPath, "utf-8");
    return c.html(content);
  });
}
