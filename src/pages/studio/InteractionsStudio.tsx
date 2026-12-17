import { useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router";
import { ArrowUpRight, CheckCheck, MessageSquareReply, Radio, Search } from "lucide-react";
import { trpc } from "@/providers/trpc";
import { ConversationView } from "@/components/ConversationView";
import { PlaytestTicketsPanel } from "@/components/studio/PlaytestTicketsPanel";
import { EmptyState, ErrorState, LoadingBlock, Metric, PageHeading, StatusBadge } from "@/components/PageStates";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { formatDate } from "@/lib/format";
import { interactionStatusLabels } from "@contracts/economy";
import { cn } from "@/lib/utils";

export default function InteractionsStudio() {
  const [params, setParams] = useSearchParams();
  const [filter, setFilter] = useState("all");
  const [keyword, setKeyword] = useState("");
  const inbox = trpc.interaction.creatorInbox.useQuery(undefined, { refetchInterval: 15000 });
  useEffect(() => { document.title = "玩家互动后台｜Arkhe Coplay"; }, []);
  const visible = useMemo(() => inbox.data?.filter(thread => {
    if (filter !== "all" && thread.status !== filter) return false;
    const term = keyword.trim().toLowerCase();
    return !term || `${thread.title} ${thread.playerName} ${thread.targetTitle} ${thread.preview}`.toLowerCase().includes(term);
  }) ?? [], [inbox.data, filter, keyword]);
  const selectedId = Number(params.get("thread")) || visible[0]?.id || inbox.data?.[0]?.id || null;
  const counts = {
    open: inbox.data?.filter(item => item.status === "open").length ?? 0,
    answered: inbox.data?.filter(item => item.status === "answered").length ?? 0,
    resolved: inbox.data?.filter(item => item.status === "resolved").length ?? 0,
  };
  return <div className="page-wrap" data-testid="interactions-studio">
    <PageHeading eyebrow="PLAYER INBOX / 玩家在线互动" title="让每个具体问题，都有认真下文。" description="集中处理游戏与应用的公开玩家话题。列表每 15 秒、对话每 10 秒自动更新；这里不伪造实时在线状态。" action={<div className="mono flex items-center gap-2 text-[10px] text-neutral-500"><Radio className="size-3 text-[#ee9833]" />PUBLIC THREADS / AUTO REFRESH</div>} />
    <section className="mt-7 grid grid-cols-3 gap-y-8 border-y border-[#303030] py-7"><Metric label="等待回复" value={counts.open} note="玩家最后发言或新话题" /><Metric label="已经回应" value={counts.answered} note="创作者最后发言" /><Metric label="标记解决" value={counts.resolved} note="继续回复会重新打开" /></section>
    <section className="mt-7 flex flex-col gap-3 border-b border-[#303030] pb-6 sm:flex-row"><div className="relative flex-1"><Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-neutral-600" /><Input value={keyword} onChange={event => setKeyword(event.target.value)} placeholder="搜索话题、玩家、内容或首条问题" className="rounded-none border-[#333] pl-10" aria-label="搜索互动话题" /></div><Select value={filter} onValueChange={value => { setFilter(value); setParams({}); }}><SelectTrigger className="rounded-none border-[#333] sm:w-48"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="all">全部话题</SelectItem><SelectItem value="open">等待回复</SelectItem><SelectItem value="answered">已经回应</SelectItem><SelectItem value="resolved">已解决</SelectItem></SelectContent></Select></section>
    {inbox.isLoading ? <div className="mt-8"><LoadingBlock label="正在读取玩家话题" /></div> : inbox.error ? <div className="mt-8"><ErrorState message={inbox.error.message} retry={() => void inbox.refetch()} /></div> : !inbox.data?.length ? <div className="mt-8"><EmptyState title="互动收件箱还是空的" description="玩家可从已公开游戏或应用详情页发起话题。公开页和本后台都会保留完整对话。" actionHref="/studio/business" actionLabel="查看经营数据" /></div> : !visible.length ? <div className="mt-8"><EmptyState title="没有符合条件的话题" description="更换状态筛选或清空搜索词后再查看。" /></div> : <div className="section-space grid items-start gap-6 xl:grid-cols-[350px_minmax(0,1fr)]">
      <aside className="border border-[#303030] bg-[#0c0c0c]"><div className="flex items-center justify-between border-b border-[#303030] p-4"><p className="eyebrow">INBOX / {visible.length} 条</p><MessageSquareReply className="size-4 text-[#ee9833]" /></div><div className="thin-scrollbar max-h-[680px] overflow-y-auto">{visible.map(thread => <div key={thread.id} className={cn("border-b border-[#292929] last:border-b-0", selectedId === thread.id && "bg-[#171d11]")}><button onClick={() => setParams({ thread: String(thread.id) })} className="w-full p-4 text-left hover:bg-[#141414] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#ee9833]"><div className="flex flex-wrap items-center justify-between gap-2"><StatusBadge tone={thread.status === "open" ? "warning" : thread.status === "answered" ? "lime" : "neutral"}>{interactionStatusLabels[thread.status]}</StatusBadge><span className="mono text-[9px] text-neutral-600">{formatDate(thread.lastMessageAt, true)}</span></div><h2 className="mt-3 line-clamp-2 text-sm font-semibold">{thread.title}</h2><p className="mt-2 text-xs text-neutral-500">{thread.playerName} · {thread.targetTitle}</p><p className="mt-3 line-clamp-2 text-xs leading-5 text-neutral-600">{thread.preview}</p><p className="mono mt-3 text-[9px] text-neutral-600">{thread.messageCount} 条消息</p></button>{thread.targetSlug && <Link to={`/game/${thread.targetSlug}`} className="mx-4 mb-4 flex items-center gap-1 text-[10px] text-neutral-500 hover:text-[#ee9833]">查看公开内容<ArrowUpRight className="size-3" /></Link>}</div>)}</div></aside>
      <div><ConversationView threadId={selectedId} /><div className="mt-4 flex items-start gap-3 text-xs leading-6 text-neutral-600"><CheckCheck className="mt-1 size-4 shrink-0 text-[#ee9833]" /><p>只有发起玩家和你可以回复当前对话，其他登录用户仅可阅读。首次回复每个话题获得 4 积分，重复回复不会重复加分。</p></div></div>
    </div>}
    <PlaytestTicketsPanel title="试玩官 60s 评测收件箱 & 迭代工单" />
  </div>;
}
