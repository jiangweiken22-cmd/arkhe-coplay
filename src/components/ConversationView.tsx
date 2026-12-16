import { useState, type FormEvent } from "react";
import { Link } from "react-router";
import { CheckCheck, Radio, Send } from "lucide-react";
import { toast } from "sonner";
import { trpc } from "@/providers/trpc";
import { useAuth } from "@/hooks/useAuth";
import { LOGIN_PATH } from "@/const";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { ErrorState, LoadingBlock, StatusBadge } from "@/components/PageStates";
import { formatDate } from "@/lib/format";
import { interactionStatusLabels } from "@contracts/economy";
import { cn } from "@/lib/utils";

export function ConversationView({ threadId }: { threadId: number | null }) {
  const { user } = useAuth();
  const utils = trpc.useUtils();
  const [body, setBody] = useState("");
  const query = trpc.interaction.detail.useQuery({ id: threadId ?? 0 }, { enabled: threadId !== null, refetchInterval: 10000 });
  const refresh = async () => { await utils.interaction.invalidate(); };
  const reply = trpc.interaction.reply.useMutation({ onSuccess: async () => { setBody(""); await refresh(); }, onError: error => toast.error(error.message) });
  const resolve = trpc.interaction.resolve.useMutation({ onSuccess: async () => { toast.success("话题已标记解决"); await refresh(); }, onError: error => toast.error(error.message) });
  if (threadId === null) return <div className="grid min-h-[420px] place-items-center border border-dashed border-[#333] p-8 text-center text-sm text-neutral-500">选择一条话题，查看完整对话并回复。</div>;
  if (query.isLoading) return <LoadingBlock label="正在载入对话" />;
  if (query.error || !query.data) return <ErrorState message={query.error?.message} retry={() => void query.refetch()} />;
  const { thread, messages, viewerRole, target } = query.data;
  const participant = viewerRole === "creator" || viewerRole === "player";
  const submit = (event: FormEvent) => { event.preventDefault(); reply.mutate({ threadId: thread.id, body }); };
  return <section className="flex min-h-[540px] flex-col border border-[#303030] bg-[#0d0d0d]">
    <header className="border-b border-[#303030] p-5">
      <div className="flex flex-wrap items-center gap-2"><StatusBadge tone={thread.status === "open" ? "warning" : thread.status === "answered" ? "lime" : "neutral"}>{interactionStatusLabels[thread.status]}</StatusBadge><span className="mono text-[9px] text-neutral-600">{target.title}</span><span className="mono ml-auto flex items-center gap-1.5 text-[9px] text-neutral-500"><Radio className="size-3 text-[#ee9833]" />每 10 秒自动更新</span></div>
      <h2 className="mt-4 text-xl font-semibold">{thread.title}</h2><p className="mt-2 text-xs text-neutral-500">{thread.playerName} 发起 · 公开互动 · 请勿发送隐私或支付信息</p>
      {participant && thread.status !== "resolved" && <Button variant="ghost" size="sm" className="mt-3 px-0 text-neutral-400" disabled={resolve.isPending} onClick={() => resolve.mutate({ threadId: thread.id })}><CheckCheck />标记为已解决</Button>}
    </header>
    <div className="thin-scrollbar max-h-[480px] flex-1 space-y-6 overflow-y-auto p-5" aria-live="polite">
      {messages.map(message => <article key={message.id} className={cn("max-w-[88%]", message.senderRole === "creator" ? "ml-auto" : "mr-auto")}>
        <div className="flex items-center gap-2 text-xs"><span className={message.senderRole === "creator" ? "text-[#ee9833]" : "text-sky-300"}>{message.senderRole === "creator" ? "创作者" : "玩家"} · {message.senderName}</span><span className="mono text-[9px] text-neutral-600">{formatDate(message.createdAt, true)}</span></div>
        <p className={cn("mt-2 whitespace-pre-wrap border-l-2 py-2 pl-4 text-sm leading-7", message.senderRole === "creator" ? "border-[#ee9833] bg-[#141a0e] text-neutral-200" : "border-sky-400 bg-[#10171b] text-neutral-300")}>{message.body}</p>
      </article>)}
    </div>
    <div className="border-t border-[#303030] p-5">
      {participant ? <form onSubmit={submit}><label htmlFor={`reply-${thread.id}`} className="text-xs text-neutral-400">{thread.status === "resolved" ? "继续回复会重新打开这个话题" : "写下你的回复"}</label><Textarea id={`reply-${thread.id}`} value={body} onChange={event => setBody(event.target.value)} minLength={2} maxLength={5000} className="mt-2 min-h-24 rounded-none border-[#333] bg-[#090909]" placeholder="回应问题、补充进展或说明下一步……" /><div className="mt-3 flex justify-end"><Button type="submit" disabled={body.trim().length < 2 || reply.isPending}><Send />{reply.isPending ? "发送中" : "发送回复"}</Button></div></form> : !user ? <Button asChild variant="outline"><Link to={LOGIN_PATH}>登录后参与互动</Link></Button> : <p className="text-xs leading-6 text-neutral-500">你可以阅读这条公开对话；只有发起玩家和对应创作者可以回复。</p>}
    </div>
  </section>;
}
