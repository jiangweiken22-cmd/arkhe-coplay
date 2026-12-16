import { BarChart3, Check, ExternalLink, Undo2 } from "lucide-react";
import { toast } from "sonner";
import { trpc } from "@/providers/trpc";
import type { AdminData } from "@/lib/types";
import { Button } from "@/components/ui/button";
import { StatusBadge } from "@/components/PageStates";
import { channelLabels, contentStatusLabels } from "@contracts/domain";
import { compactNumber, formatDate } from "@/lib/format";

export function ContentModeration({ rows }: { rows: AdminData["content"] }) {
  const utils = trpc.useUtils();
  const mutation = trpc.admin.moderateContent.useMutation({ onSuccess: async () => { await utils.admin.overview.invalidate(); toast.success("内容状态已更新并通知创作者"); }, onError: error => toast.error(error.message) });
  if (!rows.length) return <p className="border border-dashed border-[#333] p-10 text-center text-sm text-neutral-500">还没有内容生产任务。</p>;
  return <div className="grid gap-4 lg:grid-cols-2">{rows.map(item => <article key={item.id} className="border border-[#303030] bg-[#101010] p-5"><div className="flex items-center justify-between gap-3"><div className="flex items-center gap-2"><StatusBadge tone={item.status === "published" || item.status === "analyzed" ? "lime" : item.status === "review" ? "warning" : "neutral"}>{contentStatusLabels[item.status]}</StatusBadge><span className="mono text-[9px] text-neutral-600">{channelLabels[item.channel]} · {item.format}</span></div><span className="mono text-[9px] text-neutral-600">CONTENT / {item.id}</span></div><h2 className="mt-4 text-lg font-semibold">{item.title}</h2><p className="mt-3 line-clamp-4 min-h-20 whitespace-pre-wrap text-xs leading-5 text-neutral-500">{item.script || "未填写脚本"}</p><div className="mono mt-4 flex flex-wrap gap-x-4 gap-y-2 border-t border-[#292929] pt-4 text-[9px] text-neutral-600"><span>{compactNumber(item.views)} VIEWS</span><span>{compactNumber(item.likes)} LIKES</span><span>{compactNumber(item.shares)} SHARES</span><span>{item.assetKey ? "素材已关联" : "无素材"}</span></div><div className="mt-4 flex flex-wrap items-center gap-2">{item.status !== "published" && <Button size="sm" disabled={mutation.isPending} onClick={() => mutation.mutate({ id: item.id, status: "published" })}><Check />审核发布</Button>}{item.status === "published" && <Button size="sm" variant="outline" onClick={() => mutation.mutate({ id: item.id, status: "analyzed" })}><BarChart3 />标记已复盘</Button>}{["review", "published", "analyzed"].includes(item.status) && <Button size="sm" variant="ghost" onClick={() => mutation.mutate({ id: item.id, status: "editing" })}><Undo2 />退回修改</Button>}{item.publishUrl && <Button asChild size="sm" variant="ghost"><a href={item.publishUrl} target="_blank" rel="noreferrer"><ExternalLink />发布页</a></Button>}</div><p className="mono mt-4 text-[9px] text-neutral-700">更新于 {formatDate(item.updatedAt, true)}</p></article>)}</div>;
}
