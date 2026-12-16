import { TRPCError } from "@trpc/server";
import { z } from "zod";
import { createRouter, publicQuery } from "./middleware";
import {
  LocalAuthError,
  buildClearSessionCookieHeader,
  buildSessionSetCookieHeader,
  devQuickLoginUser,
  getPublicDevAccounts,
  loginLocalUser,
  registerLocalUser,
} from "./services/local-auth";

function toTrpcAuthError(error: unknown): TRPCError {
  if (error instanceof LocalAuthError) {
    return new TRPCError({
      code: error.code,
      message: error.message,
    });
  }
  return new TRPCError({
    code: "INTERNAL_SERVER_ERROR",
    message: error instanceof Error ? error.message : "认证服务异常",
  });
}

export const authRouter = createRouter({
  me: publicQuery.query(({ ctx }) => ctx.user ?? null),

  devAccounts: publicQuery.query(() => getPublicDevAccounts()),

  register: publicQuery
    .input(
      z.object({
        email: z.string().trim().email("请输入有效的邮箱地址").max(180),
        password: z.string().min(6, "密码至少需要 6 个字符").max(128),
        name: z.string().trim().min(1, "请输入昵称").max(80),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      try {
        const user = await registerLocalUser(input);
        const setCookie = await buildSessionSetCookieHeader(ctx.req.headers, user);
        ctx.resHeaders.append("set-cookie", setCookie);
        return { user };
      } catch (error) {
        throw toTrpcAuthError(error);
      }
    }),

  login: publicQuery
    .input(
      z.object({
        email: z.string().trim().email("请输入有效的邮箱地址").max(180),
        password: z.string().min(1, "请输入密码").max(128),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      try {
        const user = await loginLocalUser(input);
        const setCookie = await buildSessionSetCookieHeader(ctx.req.headers, user);
        ctx.resHeaders.append("set-cookie", setCookie);
        return { user };
      } catch (error) {
        throw toTrpcAuthError(error);
      }
    }),

  devQuickLogin: publicQuery
    .input(
      z.object({
        role: z.enum(["player", "creator", "admin"]),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      try {
        const user = await devQuickLoginUser(input.role);
        const setCookie = await buildSessionSetCookieHeader(ctx.req.headers, user);
        ctx.resHeaders.append("set-cookie", setCookie);
        return { user };
      } catch (error) {
        throw toTrpcAuthError(error);
      }
    }),

  logout: publicQuery.mutation(async ({ ctx }) => {
    ctx.resHeaders.append(
      "set-cookie",
      buildClearSessionCookieHeader(ctx.req.headers),
    );
    return { success: true };
  }),
});
