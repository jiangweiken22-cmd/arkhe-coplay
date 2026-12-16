import { Hono, type Context } from "hono";
import type { ContentfulStatusCode } from "hono/utils/http-status";
import { ZodError } from "zod";
import type { PublicUser } from "@db/schema";
import {
  applyPartnerRoleInputSchema,
  checkoutInputSchema,
  createPartnerRoleInputSchema,
  createPlaytestReportInputSchema,
  createPromoClipInputSchema,
  decidePartnerApplicationInputSchema,
  enterContestInputSchema,
  pledgeCampaignInputSchema,
} from "@contracts/coplay";
import { authenticateRequest } from "../kimi/auth";
import {
  CoplayServiceError,
  applyPartnerRole,
  checkoutCoplay,
  createPartnerRole,
  createPlaytestReport,
  createPromoClip,
  decidePartnerApplication,
  enterBrandContest,
  getCoplayAccess,
  getCoplayHub,
  pledgeCampaign,
} from "../services/coplay-service";

export const coplayRoutes = new Hono();

async function getOptionalUser(c: Context): Promise<PublicUser | null> {
  try {
    return await authenticateRequest(c.req.raw.headers);
  } catch {
    return null;
  }
}

async function requireUser(c: Context): Promise<PublicUser> {
  try {
    return await authenticateRequest(c.req.raw.headers);
  } catch {
    throw new CoplayServiceError(401, "UNAUTHORIZED", "请先登录后再执行此操作");
  }
}

async function parseJsonBody(c: Context): Promise<unknown> {
  try {
    return await c.req.json();
  } catch {
    throw new CoplayServiceError(400, "INVALID_JSON", "请求体必须是合法 JSON");
  }
}

function handleError(c: Context, error: unknown) {
  if (error instanceof CoplayServiceError) {
    return c.json(
      {
        error: error.message,
        code: error.code,
        ...(error.details !== undefined ? { details: error.details } : {}),
      },
      error.status as ContentfulStatusCode,
    );
  }
  if (error instanceof ZodError) {
    const firstIssue = error.issues[0];
    return c.json(
      {
        error: firstIssue?.message || "请求参数校验失败",
        code: "VALIDATION_ERROR",
        details: error.flatten(),
      },
      400,
    );
  }
  return c.json(
    {
      error: error instanceof Error ? error.message : "请求处理失败",
      code: "BAD_REQUEST",
    },
    400,
  );
}

// 2.1 GET /api/coplay/access/:gameId
coplayRoutes.get("/access/:gameId", async (c) => {
  try {
    const gameId = Number(c.req.param("gameId"));
    if (!Number.isInteger(gameId) || gameId <= 0) {
      return c.json({ error: "gameId 必须是正整数", code: "INVALID_GAME_ID" }, 400);
    }
    const user = await getOptionalUser(c);
    const sessionId = c.req.query("sessionId") || null;
    const result = await getCoplayAccess({ gameId, user, sessionId });
    return c.json(result, 200);
  } catch (error) {
    return handleError(c, error);
  }
});

// 2.2 POST /api/coplay/checkout
coplayRoutes.post("/checkout", async (c) => {
  try {
    const user = await requireUser(c);
    const body = await parseJsonBody(c);
    const input = checkoutInputSchema.parse(body);
    const result = await checkoutCoplay(user, input);
    return c.json(result, 200);
  } catch (error) {
    return handleError(c, error);
  }
});

// 2.3 GET /api/coplay/hub
coplayRoutes.get("/hub", async (c) => {
  try {
    const user = await getOptionalUser(c);
    const gameIdRaw = c.req.query("gameId");
    let gameId: number | null = null;
    if (gameIdRaw !== undefined && gameIdRaw !== "") {
      const parsed = Number(gameIdRaw);
      if (!Number.isInteger(parsed) || parsed <= 0) {
        return c.json({ error: "gameId 必须是正整数", code: "INVALID_GAME_ID" }, 400);
      }
      gameId = parsed;
    }
    const result = await getCoplayHub({ user, gameId });
    return c.json(result, 200);
  } catch (error) {
    return handleError(c, error);
  }
});

// 2.4 POST /api/coplay/playtest-reports
coplayRoutes.post("/playtest-reports", async (c) => {
  try {
    const user = await requireUser(c);
    const body = await parseJsonBody(c);
    const input = createPlaytestReportInputSchema.parse(body);
    const result = await createPlaytestReport(user, input);
    return c.json(result, 201);
  } catch (error) {
    return handleError(c, error);
  }
});

// 2.5 POST /api/coplay/campaigns/pledge
coplayRoutes.post("/campaigns/pledge", async (c) => {
  try {
    const user = await requireUser(c);
    const body = await parseJsonBody(c);
    const input = pledgeCampaignInputSchema.parse(body);
    const result = await pledgeCampaign(user, input);
    return c.json(result, 200);
  } catch (error) {
    return handleError(c, error);
  }
});

// 2.6a POST /api/coplay/partners/roles
coplayRoutes.post("/partners/roles", async (c) => {
  try {
    const user = await requireUser(c);
    const body = await parseJsonBody(c);
    const input = createPartnerRoleInputSchema.parse(body);
    const result = await createPartnerRole(user, input);
    return c.json(result, 201);
  } catch (error) {
    return handleError(c, error);
  }
});

// 2.6b POST /api/coplay/partners/apply
coplayRoutes.post("/partners/apply", async (c) => {
  try {
    const user = await requireUser(c);
    const body = await parseJsonBody(c);
    const input = applyPartnerRoleInputSchema.parse(body);
    const result = await applyPartnerRole(user, input);
    return c.json(result, 201);
  } catch (error) {
    return handleError(c, error);
  }
});

// 2.6c POST /api/coplay/partners/decide
coplayRoutes.post("/partners/decide", async (c) => {
  try {
    const user = await requireUser(c);
    const body = await parseJsonBody(c);
    const input = decidePartnerApplicationInputSchema.parse(body);
    const result = await decidePartnerApplication(user, input);
    return c.json(result, 200);
  } catch (error) {
    return handleError(c, error);
  }
});

// 2.7 POST /api/coplay/promo-clips
coplayRoutes.post("/promo-clips", async (c) => {
  try {
    const user = await requireUser(c);
    const body = await parseJsonBody(c);
    const input = createPromoClipInputSchema.parse(body);
    const result = await createPromoClip(user, input);
    return c.json(result, 201);
  } catch (error) {
    return handleError(c, error);
  }
});

// 2.8 POST /api/coplay/contests/enter
coplayRoutes.post("/contests/enter", async (c) => {
  try {
    const user = await requireUser(c);
    const body = await parseJsonBody(c);
    const input = enterContestInputSchema.parse(body);
    const result = await enterBrandContest(user, input);
    return c.json(result, 201);
  } catch (error) {
    return handleError(c, error);
  }
});
