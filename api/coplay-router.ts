import { z } from "zod";
import { TRPCError } from "@trpc/server";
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
import { authedQuery, createRouter, publicQuery } from "./middleware";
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
} from "./services/coplay-service";

function rethrowAsTrpcError(error: unknown): never {
  if (error instanceof CoplayServiceError) {
    const code =
      error.status === 401
        ? "UNAUTHORIZED"
        : error.status === 403
          ? "FORBIDDEN"
          : error.status === 404
            ? "NOT_FOUND"
            : "BAD_REQUEST";
    throw new TRPCError({
      code,
      message: error.message,
      cause: error,
    });
  }
  throw error;
}

export const coplayRouter = createRouter({
  access: publicQuery
    .input(
      z.object({
        gameId: z.number().int().positive(),
        sessionId: z.string().trim().min(1).max(128).optional(),
      }),
    )
    .query(async ({ ctx, input }) => {
      try {
        return await getCoplayAccess({
          gameId: input.gameId,
          user: ctx.user ?? null,
          sessionId: input.sessionId ?? null,
        });
      } catch (error) {
        rethrowAsTrpcError(error);
      }
    }),

  checkout: authedQuery
    .input(checkoutInputSchema)
    .mutation(async ({ ctx, input }) => {
      try {
        return await checkoutCoplay(ctx.user, input);
      } catch (error) {
        rethrowAsTrpcError(error);
      }
    }),

  hub: publicQuery
    .input(
      z
        .object({
          gameId: z.number().int().positive().optional(),
        })
        .optional(),
    )
    .query(async ({ ctx, input }) => {
      try {
        return await getCoplayHub({
          user: ctx.user ?? null,
          gameId: input?.gameId ?? null,
        });
      } catch (error) {
        rethrowAsTrpcError(error);
      }
    }),

  createPlaytestReport: authedQuery
    .input(createPlaytestReportInputSchema)
    .mutation(async ({ ctx, input }) => {
      try {
        return await createPlaytestReport(ctx.user, input);
      } catch (error) {
        rethrowAsTrpcError(error);
      }
    }),

  pledgeCampaign: authedQuery
    .input(pledgeCampaignInputSchema)
    .mutation(async ({ ctx, input }) => {
      try {
        return await pledgeCampaign(ctx.user, input);
      } catch (error) {
        rethrowAsTrpcError(error);
      }
    }),

  createPartnerRole: authedQuery
    .input(createPartnerRoleInputSchema)
    .mutation(async ({ ctx, input }) => {
      try {
        return await createPartnerRole(ctx.user, input);
      } catch (error) {
        rethrowAsTrpcError(error);
      }
    }),

  applyPartnerRole: authedQuery
    .input(applyPartnerRoleInputSchema)
    .mutation(async ({ ctx, input }) => {
      try {
        return await applyPartnerRole(ctx.user, input);
      } catch (error) {
        rethrowAsTrpcError(error);
      }
    }),

  decidePartnerApplication: authedQuery
    .input(decidePartnerApplicationInputSchema)
    .mutation(async ({ ctx, input }) => {
      try {
        return await decidePartnerApplication(ctx.user, input);
      } catch (error) {
        rethrowAsTrpcError(error);
      }
    }),

  createPromoClip: authedQuery
    .input(createPromoClipInputSchema)
    .mutation(async ({ ctx, input }) => {
      try {
        return await createPromoClip(ctx.user, input);
      } catch (error) {
        rethrowAsTrpcError(error);
      }
    }),

  enterContest: authedQuery
    .input(enterContestInputSchema)
    .mutation(async ({ ctx, input }) => {
      try {
        return await enterBrandContest(ctx.user, input);
      } catch (error) {
        rethrowAsTrpcError(error);
      }
    }),
});
