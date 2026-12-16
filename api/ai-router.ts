import { z } from "zod";
import { and, eq } from "drizzle-orm";
import { generateObject } from "ai";
import { TRPCError } from "@trpc/server";
import { createRouter, authedQuery } from "./middleware";
import { getDb } from "./queries/connection";
import { games, series } from "@db/schema";
import { kimiGw } from "./ai/provider";
import { AiMisconfigured, AiTransient, AiUnavailable, ContentRejected, classifyAiError, listModels } from "./ai/ai-client";

const draftSchema = z.object({
  title: z.string().min(2).max(140),
  script: z.string().min(20).max(12000),
  alternativeTitles: z.array(z.string().min(2).max(140)).min(2).max(3),
  editingNotes: z.string().max(1200),
});

function userMessage(error: unknown) {
  const classified = classifyAiError(error);
  if (classified instanceof AiUnavailable) return "额度耗尽或权益不可用，AI 辅助暂不可用。请管理员在 Kimi 充值；手工编辑不受影响。";
  if (classified instanceof AiMisconfigured) return "AI 配置异常，需重新部署站点；手工编辑仍可正常使用。";
  if (classified instanceof ContentRejected) return "这段需求未通过内容安全检查，请调整表述后重试。";
  if (classified instanceof AiTransient) return "AI 服务暂时繁忙，请稍后由你主动重试。系统没有自动重复调用，手工编辑不受影响。";
  return "AI 请求参数异常，请缩短输入或调整关联作品后重试。";
}

export const aiRouter = createRouter({
  contentDraft: authedQuery.input(z.object({
    gameId: z.number().int().positive().nullable().optional(),
    seriesId: z.number().int().positive().nullable().optional(),
    channel: z.enum(["douyin", "bilibili", "xiaohongshu", "other"]),
    format: z.enum(["script", "video", "post"]),
    brief: z.string().trim().min(4).max(2000),
  })).mutation(async ({ ctx, input }) => {
    const db = getDb();
    const [game] = input.gameId ? await db.select().from(games).where(and(eq(games.id, input.gameId), eq(games.creatorId, ctx.user.id))).limit(1) : [];
    const [seriesItem] = input.seriesId ? await db.select().from(series).where(and(eq(series.id, input.seriesId), eq(series.creatorId, ctx.user.id))).limit(1) : [];
    if (input.gameId && !game) throw new TRPCError({ code: "FORBIDDEN", message: "无权使用该作品生成内容" });
    if (input.seriesId && !seriesItem) throw new TRPCError({ code: "FORBIDDEN", message: "无权使用该系列生成内容" });
    try {
      const { defaultModelId } = await listModels();
      const result = await generateObject({
        model: kimiGw(defaultModelId),
        schema: draftSchema,
        system: "你是中文轻量网页游戏的内容策划。输出可供创作者人工修改的真实、具体、克制的脚本草稿。不得编造播放量、玩家评价、商业成果、外部平台已发布状态、奖励或付费承诺。不得把平台写成会自动向外部渠道发布。重点展示实际玩法、角色冲突与视觉画面，避免空泛营销词。脚本须包含开头钩子、分镜或段落、试玩号召；使用中文全角标点。",
        prompt: JSON.stringify({
          channel: input.channel,
          format: input.format,
          creatorBrief: input.brief,
          game: game ? { title: game.title, tagline: game.tagline, description: game.description, genre: game.genre, controls: game.controls, durationMinutes: game.durationMinutes } : null,
          series: seriesItem ? { title: seriesItem.title, characterName: seriesItem.characterName, logline: seriesItem.logline, description: seriesItem.description } : null,
        }),
        providerOptions: { "kimi-gw": { max_completion_tokens: 2600 } },
      });
      return result.object;
    } catch (error) {
      throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: userMessage(error) });
    }
  }),
});
