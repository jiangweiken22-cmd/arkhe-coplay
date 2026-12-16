import "dotenv/config";
import { generateObject, streamText } from "ai";
import { z } from "zod";
import { kimiGw } from "../../api/ai/provider";
import { AiUnavailable, listModels, mapAiError } from "../../api/ai/ai-client";

const originalFetch = globalThis.fetch;
let attributed: string | null = null;
globalThis.fetch = async (input, init) => {
  const headers = new Headers(input instanceof Request ? input.headers : undefined);
  if (init?.headers) new Headers(init.headers).forEach((value, key) => headers.set(key, value));
  attributed = headers.get("x-kimi-app-id") ?? attributed;
  return originalFetch(input, init);
};

const models = await listModels();
if (!models.defaultModelId) throw new Error("No default model");
const model = kimiGw(models.defaultModelId);
const structured = await generateObject({
  model,
  schema: z.object({ title: z.string(), script: z.string().min(10) }),
  prompt: "为一款 30 秒躲避周报的中文网页游戏写一条短视频草稿。只写标题和两句真实玩法文案，不编造数据。",
  providerOptions: { "kimi-gw": { max_completion_tokens: 500 } },
});
const stream = streamText({ model, messages: [{ role: "user", content: "用一句中文说明：网页游戏试玩结束后为什么要记录真实完赛数据？" }] });
let streamedText = "";
for await (const chunk of stream.textStream) streamedText += chunk;
const finishReason = await stream.finishReason;
const degradation = mapAiError(403, { error: { type: "access_terminated_error" } }, "");
const result = {
  modelDiscovered: Boolean(models.defaultModelId),
  structuredTitle: structured.object.title.length >= 2,
  structuredScript: structured.object.script.length >= 10,
  streamCompleted: streamedText.trim().length > 0 && finishReason !== "error",
  finishReason,
  quotaDegradation: degradation instanceof AiUnavailable,
  attributionMatches: attributed === process.env.APP_ID,
};
if (Object.values(result).some(value => value === false)) throw new Error(`AI probe failed: ${JSON.stringify(result)}`);
console.log(JSON.stringify(result, null, 2));
