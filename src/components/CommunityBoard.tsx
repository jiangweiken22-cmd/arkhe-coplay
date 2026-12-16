import { Link, useNavigate } from "react-router";
import { ArrowRight, MessageSquareText, Radio } from "lucide-react";
import { trpc } from "@/providers/trpc";
import { CreateThreadDialog } from "@/components/CreateThreadDialog";
import { ErrorState, LoadingBlock, StatusBadge } from "@/components/PageStates";
import { formatDate } from "@/lib/format";
import { interactionStatusLabels } from "@contracts/economy";

export function CommunityBoard({ targetType, targetId, targetTitle }: { targetType: "game"; targetId: number; targetTitle: string }) {
  const navigate = useNavigate();
  const query = trpc.interaction.list.useQuery({ targetType, targetId }, { refetchInterval: 20000 });
  const base = `/community/${targetType}/${targetId}`;
  return <section className="section-space border-y border-[#303030] py-9">
    <div className="flex flex-col justify-between gap-5 md:flex-row md:items-end"><div><p className="eyebrow">LIVE COMMUNITY / 在线互动</p><h2 className="mt-3 text-3xl font-bold tracking-[-.04em]">问题不沉底，创作者亲自回。</h2><p className="mt-3 max-w-2xl text-sm leading-7 text-neutral-500">公开话题与回复会自动更新。讨论真实体验、交付和合作，不交换支付信息。</p></div><div className="flex flex-wrap gap-2"><CreateThreadDialog targetType={targetType} targetId={targetId} targetTitle={targetTitle} onCreated={id => navigate(`${base}?thread=${id}`)} /></div></div>
    <div className="mt-7">{query.isLoading ? <LoadingBlock label="正在载入玩家话题" /> : query.error ? <ErrorState message={query.error.message} retry={() => void query.refetch()} /> : query.data?.threads.length ? <div className="border-t border-[#303030]">{query.data.threads.slice(0, 4).map(thread => <Link key={thread.id} to={`${base}?thread=${thread.id}`} className="group grid gap-3 border-b border-[#303030] py-5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#ee9833] md:grid-cols-[1fr_auto] md:items-center"><div><div className="flex flex-wrap items-center gap-3"><StatusBadge tone={thread.status === "open" ? "warning" : thread.status === "answered" ? "lime" : "neutral"}>{interactionStatusLabels[thread.status]}</StatusBadge><span className="mono text-[9px] text-neutral-600">{thread.messageCount} 条消息 · {formatDate(thread.lastMessageAt, true)}</span></div><h3 className="mt-3 font-semibold group-hover:text-[#ee9833]">{thread.title}</h3><p className="mt-2 line-clamp-2 text-sm leading-6 text-neutral-500">{thread.preview}</p></div><ArrowRight className="size-5 text-neutral-600 transition-transform group-hover:translate-x-1 group-focus-visible:text-[#ee9833]" /></Link>)}</div> : <div className="border border-dashed border-[#333] p-8 text-center"><MessageSquareText className="mx-auto size-7 text-neutral-600" /><p className="mt-4 text-sm text-neutral-500">还没有公开话题。第一个具体问题，会让下一位玩家少走一步弯路。</p></div>}</div>
    {query.data && <div className="mt-6 flex items-center justify-between"><span className="mono flex items-center gap-2 text-[9px] text-neutral-600"><Radio className="size-3 text-[#ee9833]" />ONLINE BOARD / 20S REFRESH</span><Link to={base} className="flex items-center gap-2 text-xs text-[#ee9833]">进入完整互动页<ArrowRight className="size-4" /></Link></div>}
  </section>;
}
