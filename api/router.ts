import { authRouter } from "./auth-router";
import { createRouter, publicQuery } from "./middleware";
import { catalogRouter, brandRouter } from "./catalog-router";
import { playerRouter } from "./player-router";
import { trackingRouter } from "./tracking-router";
import { creatorRouter } from "./creator-router";
import { adminRouter } from "./admin-router";
import { fileRouter } from "./file-router";
import { aiRouter } from "./ai-router";
import { economyRouter } from "./economy-router";
import { interactionRouter } from "./interaction-router";
import { adminEconomyRouter } from "./admin-economy-router";
import { coplayRouter } from "./coplay-router";

export const appRouter = createRouter({
  ping: publicQuery.query(() => ({ ok: true, ts: Date.now() })),
  auth: authRouter,
  catalog: catalogRouter,
  brand: brandRouter,
  player: playerRouter,
  tracking: trackingRouter,
  creator: creatorRouter,
  admin: adminRouter,
  files: fileRouter,
  ai: aiRouter,
  economy: economyRouter,
  interaction: interactionRouter,
  adminEconomy: adminEconomyRouter,
  coplay: coplayRouter,
});

export type AppRouter = typeof appRouter;
