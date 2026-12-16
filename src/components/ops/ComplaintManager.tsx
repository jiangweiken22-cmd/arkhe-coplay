import { useState } from "react";
import { Check, ShieldAlert, X } from "lucide-react";
import { toast } from "sonner";
import { trpc } from "@/providers/trpc";
import type { AdminData } from "@/lib/types";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { StatusBadge } from "@/components/PageStates";
import { formatDate } from "@/lib/format";

export function ComplaintManager({ rows }: { rows: AdminData["complaints"] }) {
  const utils = trpc.useUtils();
  const [selected, setSelected] = useState<number | null>(null);
  const [status, setStatus] = useState<"resolved" | "dismissed">("resolved");
  const [resolution, setResolution] = useState("");
  const mutation = trpc.admin.handleComplaint.useMutation({ onSuccess: async () => { await utils.admin.overview.invalidate(); setSelected(null); setResolution(""); toast.success("投诉处理结果已保存并写入审计日志"); }, onError: error => toast.error(error.message) });
  if (!rows.length) return <p className="border border-dashed border-[#333] p-10 text-center text-sm text-neutral-500">没有投诉记录。</p>;
  return <><div className="space-y-3">{rows.map(({ complaint, gameTitle }) => <article key={complaint.id} className="border border-[#303030] bg-[#101010] p-5"><div className="flex flex-wrap items-center justify-between gap-3"><div className="flex items-center gap-3"><ShieldAlert className="size-5 text-red-300" /><div><h2 className="font-semibold">{complaint.reason}</h2><p className="mt-1 text-xs text-neutral-500">《{gameTitle}》 · {formatDate(complaint.createdAt, true)}</p></div></div><StatusBadge tone={complaint.status === "open" ? "danger" : complaint.status === "resolved" ? "lime" : "neutral"}>{complaint.status === "open" ? "待处理" : complaint.status === "resolved" ? "已解决" : "已驳回"}</StatusBadge></div><p className="mt-4 whitespace-pre-wrap text-sm leading-7 text-neutral-400">{complaint.detail}</p>{complaint.resolution && <p className="mt-4 border-l-2 border-[#ee9833] pl-4 text-xs leading-6 text-neutral-500">处理说明：{complaint.resolution}</p>}{complaint.status === "open" && <div className="mt-5 flex gap-2"><Button size="sm" onClick={() => { setSelected(complaint.id); setStatus("resolved"); }}><Check />核查并解决</Button><Button size="sm" variant="outline" onClick={() => { setSelected(complaint.id); setStatus("dismissed"); }}><X />驳回投诉</Button></div>}</article>)}</div><Dialog open={selected !== null} onOpenChange={open => { if (!open) setSelected(null); }}><DialogContent className="rounded-none"><DialogHeader><DialogTitle>{status === "resolved" ? "记录投诉解决结果" : "记录投诉驳回依据"}</DialogTitle><DialogDescription>请填写可复核的处理说明，不能用无依据的结论替代核查。</DialogDescription></DialogHeader><Textarea value={resolution} onChange={event => setResolution(event.target.value)} className="min-h-36 rounded-none" placeholder={status === "resolved" ? "例如：已核验素材授权并下架争议版本，替换后重新审核通过。" : "例如：已核对原始授权文件与游戏内容，未发现投诉所述情况。"} /><DialogFooter><Button variant="outline" onClick={() => setSelected(null)}>取消</Button><Button disabled={!selected || resolution.trim().length < 2 || mutation.isPending} onClick={() => selected && mutation.mutate({ id: selected, status, resolution })}>保存处理结果</Button></DialogFooter></DialogContent></Dialog></>;
}
