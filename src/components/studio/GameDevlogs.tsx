import { useState } from "react";
import { Edit3, FileText, Plus } from "lucide-react";
import { toast } from "sonner";
import { trpc } from "@/providers/trpc";
import { EmptyState, StatusBadge } from "@/components/PageStates";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { formatDate } from "@/lib/format";

export function GameDevlogs({ gameId, gameTitle }: { gameId: number; gameTitle: string }) {
  const query = trpc.creator.myDevlogs.useQuery();
  const [open, setOpen] = useState(false);
  const [editingId, setEditingId] = useState<number | undefined>();
  const [title, setTitle] = useState("");
  const [content, setContent] = useState("");
  const [status, setStatus] = useState<"draft" | "published">("draft");
  const reset = () => { setEditingId(undefined); setTitle(""); setContent(""); setStatus("draft"); };
  const saved = async () => { await query.refetch(); setOpen(false); reset(); toast.success("开发日志已保存"); };
  const create = trpc.creator.createDevlog.useMutation({ onSuccess: saved, onError: error => toast.error(error.message) });
  const update = trpc.creator.updateDevlog.useMutation({ onSuccess: saved, onError: error => toast.error(error.message) });
  const logs = query.data?.filter(row => row.devlog.gameId === gameId) ?? [];
  const edit = (id: number) => { const log = logs.find(row => row.devlog.id === id)?.devlog; if (!log) return; setEditingId(id); setTitle(log.title); setContent(log.content); setStatus(log.status); setOpen(true); };
  const save = () => { if (editingId) update.mutate({ id: editingId, title, content, status }); else create.mutate({ gameId, title, content, status }); };
  return <section className="section-space"><div className="mb-6 flex items-end justify-between gap-4"><div><p className="eyebrow">DEVLOG / 开发日志</p><h2 className="mt-3 text-2xl font-bold">让玩家看见《{gameTitle}》的变化</h2></div><Button variant="outline" onClick={() => { reset(); setOpen(true); }}><Plus />写日志</Button></div>
    {logs.length ? <div className="space-y-3">{logs.map(({ devlog }) => <article key={devlog.id} className="border border-[#303030] bg-[#101010] p-5"><div className="flex flex-wrap items-center justify-between gap-3"><div className="flex items-center gap-3"><StatusBadge tone={devlog.status === "published" ? "lime" : "neutral"}>{devlog.status === "published" ? "公开" : "草稿"}</StatusBadge><span className="mono text-[9px] text-neutral-600">{formatDate(devlog.createdAt, true)}</span></div><Button variant="ghost" size="sm" onClick={() => edit(devlog.id)}><Edit3 />编辑</Button></div><h3 className="mt-4 text-lg font-semibold">{devlog.title}</h3><p className="mt-2 line-clamp-3 whitespace-pre-wrap text-sm leading-6 text-neutral-500">{devlog.content}</p></article>)}</div> : <EmptyState title="还没有开发日志" description="记录一次机制调整、美术变化或真实玩家反馈，公开展示作品的持续生长。" />}
    <Dialog open={open} onOpenChange={value => { setOpen(value); if (!value) reset(); }}><DialogContent className="max-w-2xl rounded-none border-[#333]"><DialogHeader><DialogTitle>{editingId ? "编辑开发日志" : "写一篇开发日志"}</DialogTitle></DialogHeader><div className="space-y-5"><Label className="block text-xs text-neutral-400"><span className="mb-2 block">标题</span><Input value={title} onChange={event => setTitle(event.target.value)} minLength={2} className="rounded-none" placeholder="例如：我们把一周目的节奏改快了" /></Label><Label className="block text-xs text-neutral-400"><span className="mb-2 block">正文</span><Textarea value={content} onChange={event => setContent(event.target.value)} className="min-h-56 rounded-none" placeholder="具体记录改动原因、过程和下一步……（至少 10 字）" /></Label><Label className="block text-xs text-neutral-400"><span className="mb-2 block">可见状态</span><Select value={status} onValueChange={value => setStatus(value as typeof status)}><SelectTrigger className="w-full rounded-none"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="draft">草稿，仅自己可见</SelectItem><SelectItem value="published">公开，展示在作品详情页</SelectItem></SelectContent></Select></Label><Button className="w-full" disabled={title.trim().length < 2 || content.trim().length < 10 || create.isPending || update.isPending} onClick={save}><FileText />{create.isPending || update.isPending ? "保存中……" : "保存日志"}</Button></div></DialogContent></Dialog>
  </section>;
}
