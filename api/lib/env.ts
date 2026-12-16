import { oauthEndpoints } from "./oauth-env";
import "dotenv/config";

export const DEFAULT_APP_SECRET =
  "arkhe-coplay-local-secret-change-in-production";

export const env = {
  appId: process.env.APP_ID || "arkhe-coplay-local",
  appSecret: process.env.APP_SECRET || DEFAULT_APP_SECRET,
  isProduction: process.env.NODE_ENV === "production",
  databaseUrl: process.env.DATABASE_URL || "./data/coplay.sqlite",
  port: Number(process.env.PORT || 3300),
  host: process.env.HOST || "127.0.0.1",
  storageDriver: (process.env.STORAGE_DRIVER || "LOCAL_FS").toLowerCase(),
  storageLocalDir: process.env.STORAGE_LOCAL_DIR || "./data/storage",
  storagePublicBaseUrl: (process.env.STORAGE_PUBLIC_BASE_URL || "").replace(/\/+$/, ""),
  storagePresignTtlSec: Number(process.env.STORAGE_PRESIGN_TTL_SEC || 3600),
  allowDevQuickLogin: process.env.ALLOW_DEV_QUICK_LOGIN !== "false",
  kimiAuthUrl: oauthEndpoints.KIMI_AUTH_URL ?? process.env.KIMI_AUTH_URL ?? "",
  kimiOpenUrl: oauthEndpoints.KIMI_OPEN_URL ?? process.env.KIMI_OPEN_URL ?? "",
  ownerUnionId: process.env.OWNER_UNION_ID ?? "",
};
