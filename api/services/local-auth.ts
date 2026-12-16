import * as cookie from "cookie";
import { eq } from "drizzle-orm";
import { nanoid } from "nanoid";
import { creatorProfiles, users, type PublicUser } from "@db/schema";
import { Session } from "@contracts/constants";
import { getDb } from "../queries/connection";
import { findUserByEmail, findUserByUnionId, sanitizeUser } from "../queries/users";
import { env } from "../lib/env";
import { getSessionCookieOptions } from "../lib/cookies";
import { hashPassword, verifyPassword } from "../lib/password";
import { signSessionToken } from "../kimi/session";

export type DevQuickRole = "player" | "creator" | "admin";

export interface DevQuickAccountDefinition {
  key: DevQuickRole;
  email: string;
  password: string;
  name: string;
  role: "user" | "admin";
  unionId: string;
  description: string;
  creatorProfile?: {
    handle: string;
    displayName: string;
    bio: string;
    focus: string;
    verified: boolean;
  };
}

export const DEV_QUICK_ACCOUNTS: readonly DevQuickAccountDefinition[] = [
  {
    key: "player",
    email: "player@arkhe.local",
    password: "Coplay123!",
    name: "本地试玩玩家",
    role: "user",
    unionId: "local:dev:player",
    description: "普通玩家视角：试玩、收藏、评价、互动、积分与订单意向",
  },
  {
    key: "creator",
    email: "creator@arkhe.local",
    password: "Coplay123!",
    name: "本地独立创作者",
    role: "user",
    unionId: "local:dev:creator",
    description: "独立创作者视角：上传运行包、管理系列、查看收益与玩家话题",
    creatorProfile: {
      handle: "local-creator",
      displayName: "本地独立创作者",
      bio: "本地开发环境预置独立创作者体验账号。",
      focus: "HTML5 独立游戏 / 轻量微应用",
      verified: true,
    },
  },
  {
    key: "admin",
    email: "admin@arkhe.local",
    password: "Coplay123!",
    name: "Arkhe 管理员",
    role: "admin",
    unionId: "local:dev:admin",
    description: "平台管理员视角：作品审核、投诉处置、IP 孵化、分成与结算",
  },
] as const;

export class LocalAuthError extends Error {
  readonly status: number;
  readonly code: "BAD_REQUEST" | "UNAUTHORIZED" | "FORBIDDEN" | "CONFLICT";

  constructor(
    code: "BAD_REQUEST" | "UNAUTHORIZED" | "FORBIDDEN" | "CONFLICT",
    message: string,
  ) {
    super(message);
    this.name = "LocalAuthError";
    this.code = code;
    this.status =
      code === "UNAUTHORIZED"
        ? 401
        : code === "FORBIDDEN"
          ? 403
          : code === "CONFLICT"
            ? 409
            : 400;
  }
}

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

export async function ensureDevAccount(
  roleKey: DevQuickRole,
): Promise<PublicUser> {
  const def = DEV_QUICK_ACCOUNTS.find((item) => item.key === roleKey);
  if (!def) {
    throw new LocalAuthError("BAD_REQUEST", `不支持的体验角色：${roleKey}`);
  }
  const db = getDb();
  const existing = await findUserByUnionId(def.unionId);
  const now = new Date();

  if (!existing) {
    const emailConflict = await findUserByEmail(def.email);
    if (emailConflict && emailConflict.unionId !== def.unionId) {
      await db
        .update(users)
        .set({ email: `${emailConflict.id}.${emailConflict.email}` })
        .where(eq(users.id, emailConflict.id));
    }
    await db
      .insert(users)
      .values({
        unionId: def.unionId,
        name: def.name,
        email: def.email,
        passwordHash: hashPassword(def.password),
        role: def.role,
        createdAt: now,
        updatedAt: now,
        lastSignInAt: now,
      })
      .onConflictDoUpdate({
        target: users.unionId,
        set: {
          name: def.name,
          email: def.email,
          role: def.role,
          updatedAt: now,
        },
      });
  } else {
    const updates: Partial<typeof users.$inferInsert> = {
      role: def.role,
      updatedAt: now,
    };
    if (!existing.name) updates.name = def.name;
    if (!existing.email) updates.email = def.email;
    if (!existing.passwordHash) {
      updates.passwordHash = hashPassword(def.password);
    }
    await db.update(users).set(updates).where(eq(users.id, existing.id));
  }

  const user = await findUserByUnionId(def.unionId);
  if (!user) {
    throw new Error(`初始化预置体验账号失败：${def.unionId}`);
  }

  if (def.creatorProfile) {
    await db
      .insert(creatorProfiles)
      .values({
        userId: user.id,
        handle: def.creatorProfile.handle,
        displayName: def.creatorProfile.displayName,
        bio: def.creatorProfile.bio,
        focus: def.creatorProfile.focus,
        verified: def.creatorProfile.verified,
        createdAt: now,
        updatedAt: now,
      })
      .onConflictDoUpdate({
        target: creatorProfiles.userId,
        set: {
          displayName: def.creatorProfile.displayName,
          bio: def.creatorProfile.bio,
          focus: def.creatorProfile.focus,
          verified: def.creatorProfile.verified,
          updatedAt: now,
        },
      });
  }

  return sanitizeUser(user);
}

export async function ensureDevAccounts(): Promise<PublicUser[]> {
  const results: PublicUser[] = [];
  for (const account of DEV_QUICK_ACCOUNTS) {
    results.push(await ensureDevAccount(account.key));
  }
  return results;
}

export async function registerLocalUser(input: {
  email: string;
  password: string;
  name: string;
}): Promise<PublicUser> {
  const email = normalizeEmail(input.email);
  const name = input.name.trim();
  const password = input.password;

  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new LocalAuthError("BAD_REQUEST", "请输入有效的邮箱地址");
  }
  if (!name) {
    throw new LocalAuthError("BAD_REQUEST", "请输入昵称");
  }
  if (password.length < 6) {
    throw new LocalAuthError("BAD_REQUEST", "密码至少需要 6 个字符");
  }

  const existing = await findUserByEmail(email);
  if (existing) {
    throw new LocalAuthError("CONFLICT", "该邮箱已被注册，请直接登录");
  }

  const now = new Date();
  const unionId = `local:user:${nanoid(16)}`;
  const role = env.ownerUnionId && env.ownerUnionId === unionId ? "admin" : "user";
  const [created] = await getDb()
    .insert(users)
    .values({
      unionId,
      name,
      email,
      passwordHash: hashPassword(password),
      role,
      createdAt: now,
      updatedAt: now,
      lastSignInAt: now,
    })
    .returning();

  return sanitizeUser(created);
}

export async function loginLocalUser(input: {
  email: string;
  password: string;
}): Promise<PublicUser> {
  const email = normalizeEmail(input.email);
  const user = await findUserByEmail(email);
  if (!user || !verifyPassword(input.password, user.passwordHash)) {
    throw new LocalAuthError("UNAUTHORIZED", "邮箱或密码不正确");
  }
  const now = new Date();
  await getDb()
    .update(users)
    .set({ lastSignInAt: now, updatedAt: now })
    .where(eq(users.id, user.id));
  return sanitizeUser({ ...user, lastSignInAt: now, updatedAt: now });
}

export async function devQuickLoginUser(
  roleKey: DevQuickRole,
): Promise<PublicUser> {
  if (!env.allowDevQuickLogin) {
    throw new LocalAuthError("FORBIDDEN", "当前环境已关闭一键体验登录");
  }
  const user = await ensureDevAccount(roleKey);
  const now = new Date();
  await getDb()
    .update(users)
    .set({ lastSignInAt: now, updatedAt: now })
    .where(eq(users.id, user.id));
  return { ...user, lastSignInAt: now, updatedAt: now };
}

export function getPublicDevAccounts() {
  return {
    enabled: env.allowDevQuickLogin,
    accounts: env.allowDevQuickLogin
      ? DEV_QUICK_ACCOUNTS.map((item) => ({
          roleKey: item.key,
          role: item.role,
          name: item.name,
          email: item.email,
          description: item.description,
        }))
      : [],
  };
}

export async function buildSessionSetCookieHeader(
  headers: Headers,
  user: Pick<PublicUser, "unionId">,
): Promise<string> {
  const token = await signSessionToken({
    unionId: user.unionId,
    clientId: env.appId,
  });
  const opts = getSessionCookieOptions(headers);
  return cookie.serialize(Session.cookieName, token, {
    httpOnly: opts.httpOnly,
    path: opts.path,
    sameSite: opts.sameSite?.toLowerCase() as "lax" | "none" | "strict",
    secure: opts.secure,
    maxAge: Math.floor(Session.maxAgeMs / 1000),
  });
}

export function buildClearSessionCookieHeader(headers: Headers): string {
  const opts = getSessionCookieOptions(headers);
  return cookie.serialize(Session.cookieName, "", {
    httpOnly: opts.httpOnly,
    path: opts.path,
    sameSite: opts.sameSite?.toLowerCase() as "lax" | "none" | "strict",
    secure: opts.secure,
    maxAge: 0,
  });
}
