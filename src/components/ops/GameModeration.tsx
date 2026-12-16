import { useState } from "react";
import { Check, Eye, FlaskConical, Star, X } from "lucide-react";
import { toast } from "sonner";
import { Link } from "react-router";
import { trpc } from "@/providers/trpc";
import type { AdminData } from "@/lib/types";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { StatusBadge } from "@/components/PageStates";
import { gameStatusLabels } from "@contracts/domain";
import { formatDate } from "@/lib/format";

export function GameModeration({ games }: { games: AdminData["games"] }) {
  const utils = trpc.useUtils();
  const [rejectId, setRejectId] = useState<number | null>(null);
  const [note, setNote] = useState("");
  const changed = async () => { await utils.admin.overview.invalidate(); setRejectId(null); setNote(""); };
  const moderate = trpc.admin.moderateGame.useMutation({ onSuccess: async () => { await changed(); toast.success("审核状态已更新并通知创作者"); }, onError: error => toast.error(error.message) });
  const flags = trpc.admin.updateGameFlags.useMutation({ onSuccess: async () => { await utils.admin.overview.invalidate(); toast.success("推荐与分区标记已更新"); }, onError: error => toast.error(error.message) });
  return <>
    <div className="space-y-3">{games.map(game => <article key={game.id} className="grid gap-4 border border-[#303030] bg-[#101010] p-4 xl:grid-cols-[130px_1fr_auto] xl:items-center"><div className="relative aspect-[16/9] overflow-hidden bg-[#1a1a1a] xl:aspect-[16/10]">{game.coverUrl ? <img src={game.coverUrl} alt="" className="h-full w-full object-cover" /> : <div className="grid-texture h-full" />}</div><div className="min-w-0"><div className="flex flex-wrap items-center gap-2"><StatusBadge tone={game.status === "published" ? "lime" : game.status === "pending" ? "warning" : game.status === "rejected" ? "danger" : "neutral"}>{gameStatusLabels[game.status]}</StatusBadge>{game.featured && <StatusBadge tone="lime">精选</StatusBadge>}<StatusBadge tone={game.zone === "incubation" ? "blue" : "neutral"}>{game.zone === "incubation" ? "孵化池" : "开放区"}</StatusBadge></div><h2 className="mt-3 truncate text-lg font-semibold">{game.title}</h2><p className="mt-1 text-xs text-neutral-500">{game.creatorName} · {game.genre} · 更新于 {formatDate(game.updatedAt)}</p>{game.moderationNote && <p className="mt-2 text-xs leading-5 text-red-300">最近意见：{game.moderationNote}</p>}<div className="mt-3 flex flex-wrap gap-2"><Button variant="outline" size="sm" onClick={() => flags.mutate({ id: game.id, featured: !game.featured })} disabled={flags.isPending}><Star />{game.featured ? "取消精选" : "设为精选"}</Button><Button variant="outline" size="sm" onClick={() => flags.mutate({ id: game.id, zone: game.zone === "incubation" ? "open" : "incubation" })} disabled={flags.isPending}><FlaskConical />{game.zone === "incubation" ? "移出孵化池" : "转入孵化池"}</Button>{game.currentVersionId && <Button asChild variant="ghost" size="sm"><a href={`/api/runtime/${game.currentVersionId}/index.html`} target="_blank" rel="noreferrer"><Eye />运行包</a></Button>}{game.status === "published" && <Button asChild variant="ghost" size="sm"><Link to={`/game/${game.slug}`}>玩家页</Link></Button>}</div></div><div className="flex flex-wrap gap-2 xl:max-w-52 xl:justify-end">{game.status !== "published" && <Button size="sm" disabled={moderate.isPending} onClick={() => moderate.mutate({ id: game.id, status: "published", featured: game.featured })}><Check />通过上架</Button>}{game.status !== "rejected" && <Button size="sm" variant="outline" onClick={() => setRejectId(game.id)}><X />驳回</Button>}{game.status !== "archived" && game.status !== "pending" && <Button size="sm" variant="ghost" onClick={() => moderate.mutate({ id: game.id, status: "archived", note: "运营归档" })}>归档</Button>}</div></article>)}</div>
    <Dialog open={rejectId !== null} onOpenChange={open => { if (!open) { setRejectId(null); setNote(""); } }}><DialogContent className="rounded-none"><DialogHeader><DialogTitle>驳回作品并说明原因</DialogTitle><DialogDescription>意见会展示给创作者，帮助其修改后重新提交。</DialogDescription></DialogHeader><Textarea value={note} onChange={event => setNote(event.target.value)} className="min-h-36 rounded-none" placeholder="例如：首屏在移动端无法正常点击，请修复触控区域后重新上传版本。" /><DialogFooter><Button variant="outline" onClick={() => setRejectId(null)}>取消</Button><Button variant="destructive" disabled={!rejectId || note.trim().length < 2 || moderate.isPending} onClick={() => rejectId && moderate.mutate({ id: rejectId, status: "rejected", note })}>确认驳回</Button></DialogFooter></DialogContent></Dialog>
  </>;
}
