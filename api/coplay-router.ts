import { z } from "zod";
import { TRPCError } from "@trpc/server";
import {
  applyPartnerRoleInputSchema,
  checkoutInputSchema,
  createCampaignInputSchema,
  createContestInputSchema,
  createPartnerRoleInputSchema,
  createPlaytestReportInputSchema,
  createPromoClipInputSchema,
  decidePartnerApplicationInputSchema,
  deliverMilestoneInputSchema,
  enterContestInputSchema,
  forkGameInputSchema,
  pledgeCampaignInputSchema,
  redeemPointsInputSchema,
  refCodeSchema,
  reportToTicketInputSchema,
  resolveTicketInputSchema,
  sponsorContestInputSchema,
} from "@contracts/coplay";
import { authedQuery, createRouter, publicQuery } from "./middleware";
import {
  CoplayServiceError,
  applyPartnerRole,
  checkoutCoplay,
  createBrandContest,
  createCampaign,
  createIterationTicket,
  createPartnerRole,
  createPlaytestReport,
  createPromoClip,
  decidePartnerApplication,
  deliverMilestone,
  enterBrandContest,
  forkGame,
  getCoplayAccess,
  getCoplayHub,
  pledgeCampaign,
  recordPromoterAttribution,
  redeemPoints,
  resolveIterationTicket,
  settleLedgerEntries,
  sponsorBrandContest,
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

const recordAttributionInputSchema = z.object({
  ref: refCodeSchema,
  gameId: z.number().int().positive().optional().nullable(),
  source: z.string().trim().min(1).max(64).default("link"),
  visitorSessionId: z.string().trim().min(1).max(128).optional().nullable(),
});

const settleLedgerInputSchema = z
  .object({
    entryId: z.number().int().positive().optional(),
    entryIds: z.array(z.number().int().positive()).min(1).max(200).optional(),
    status: z.enum(["reconciled", "paid"]),
  })
  .superRefine((value, ctx) => {
    if (!value.entryId && (!value.entryIds || value.entryIds.length === 0)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["entryIds"],
        message: "请至少提供 entryId 或 entryIds",
      });
    }
  });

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

  recordAttribution: publicQuery
    .input(recordAttributionInputSchema)
    .mutation(async ({ ctx, input }) => {
      try {
        return await recordPromoterAttribution(ctx.user ?? null, input);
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

  createCampaign: authedQuery
    .input(createCampaignInputSchema)
    .mutation(async ({ ctx, input }) => {
      try {
        return await createCampaign(ctx.user, input);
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

  deliverMilestone: authedQuery
    .input(deliverMilestoneInputSchema)
    .mutation(async ({ ctx, input }) => {
      try {
        return await deliverMilestone(ctx.user, input);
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

  createContest: authedQuery
    .input(createContestInputSchema)
    .mutation(async ({ ctx, input }) => {
      try {
        return await createBrandContest(ctx.user, input);
      } catch (error) {
        rethrowAsTrpcError(error);
      }
    }),

  sponsorContest: authedQuery
    .input(sponsorContestInputSchema)
    .mutation(async ({ ctx, input }) => {
      try {
        return await sponsorBrandContest(ctx.user, input);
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

  settleLedger: authedQuery
    .input(settleLedgerInputSchema)
    .mutation(async ({ ctx, input }) => {
      try {
        return await settleLedgerEntries(ctx.user, input);
      } catch (error) {
        rethrowAsTrpcError(error);
      }
    }),

  redeemPoints: authedQuery
    .input(redeemPointsInputSchema)
    .mutation(async ({ ctx, input }) => {
      try {
        return await redeemPoints(ctx.user, input);
      } catch (error) {
        rethrowAsTrpcError(error);
      }
    }),

  createTicket: authedQuery
    .input(reportToTicketInputSchema)
    .mutation(async ({ ctx, input }) => {
      try {
        return await createIterationTicket(ctx.user, input);
      } catch (error) {
        rethrowAsTrpcError(error);
      }
    }),

  resolveTicket: authedQuery
    .input(resolveTicketInputSchema)
    .mutation(async ({ ctx, input }) => {
      try {
        return await resolveIterationTicket(ctx.user, input);
      } catch (error) {
        rethrowAsTrpcError(error);
      }
    }),

  forkGame: authedQuery
    .input(forkGameInputSchema)
    .mutation(async ({ ctx, input }) => {
      try {
        return await forkGame(ctx.user, input);
      } catch (error) {
        rethrowAsTrpcError(error);
      }
    }),
});
