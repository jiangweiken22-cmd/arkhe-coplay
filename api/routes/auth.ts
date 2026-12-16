import { Hono } from "hono";
import type { ContentfulStatusCode } from "hono/utils/http-status";
import { authenticateRequest } from "../kimi/auth";
import {
  type DevQuickRole,
  LocalAuthError,
  buildClearSessionCookieHeader,
  buildSessionSetCookieHeader,
  devQuickLoginUser,
  getPublicDevAccounts,
  loginLocalUser,
  registerLocalUser,
} from "../services/local-auth";

export const authRoutes = new Hono();

authRoutes.get("/me", async (c) => {
  try {
    const user = await authenticateRequest(c.req.raw.headers);
    return c.json({ user });
  } catch {
    return c.json({ user: null });
  }
});

authRoutes.get("/dev-accounts", (c) => {
  return c.json(getPublicDevAccounts());
});

authRoutes.post("/register", async (c) => {
  try {
    const body = (await c.req.json()) as {
      email?: string;
      password?: string;
      name?: string;
    };
    const user = await registerLocalUser({
      email: String(body.email ?? ""),
      password: String(body.password ?? ""),
      name: String(body.name ?? ""),
    });
    const setCookie = await buildSessionSetCookieHeader(c.req.raw.headers, user);
    c.header("Set-Cookie", setCookie);
    return c.json({ user }, 201);
  } catch (error) {
    if (error instanceof LocalAuthError) {
      return c.json({ error: error.message, code: error.code }, error.status as ContentfulStatusCode);
    }
    return c.json(
      { error: error instanceof Error ? error.message : "注册失败" },
      400,
    );
  }
});

authRoutes.post("/login", async (c) => {
  try {
    const body = (await c.req.json()) as {
      email?: string;
      password?: string;
    };
    const user = await loginLocalUser({
      email: String(body.email ?? ""),
      password: String(body.password ?? ""),
    });
    const setCookie = await buildSessionSetCookieHeader(c.req.raw.headers, user);
    c.header("Set-Cookie", setCookie);
    return c.json({ user }, 200);
  } catch (error) {
    if (error instanceof LocalAuthError) {
      return c.json({ error: error.message, code: error.code }, error.status as ContentfulStatusCode);
    }
    return c.json(
      { error: error instanceof Error ? error.message : "登录失败" },
      400,
    );
  }
});

authRoutes.post("/quick-login", async (c) => {
  try {
    const body = (await c.req.json()) as { role?: string };
    const role = String(body.role ?? "") as DevQuickRole;
    if (!["player", "creator", "admin"].includes(role)) {
      return c.json({ error: "role 必须为 player、creator 或 admin" }, 400);
    }
    const user = await devQuickLoginUser(role);
    const setCookie = await buildSessionSetCookieHeader(c.req.raw.headers, user);
    c.header("Set-Cookie", setCookie);
    return c.json({ user }, 200);
  } catch (error) {
    if (error instanceof LocalAuthError) {
      return c.json({ error: error.message, code: error.code }, error.status as ContentfulStatusCode);
    }
    return c.json(
      { error: error instanceof Error ? error.message : "一键体验登录失败" },
      400,
    );
  }
});

authRoutes.post("/logout", (c) => {
  c.header("Set-Cookie", buildClearSessionCookieHeader(c.req.raw.headers));
  return c.json({ success: true }, 200);
});
