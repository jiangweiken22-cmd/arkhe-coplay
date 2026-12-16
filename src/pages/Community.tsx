import { useEffect } from "react";
import { Link, useParams, useSearchParams } from "react-router";
import { ArrowLeft, Radio } from "lucide-react";
import { trpc } from "@/providers/trpc";
import { ConversationView } from "@/components/ConversationView";
import { CreateThreadDialog } from "@/components/CreateThreadDialog";
import { ErrorState, LoadingBlock, PageHeading, StatusBadge } from "@/components/PageStates";
import { formatDate } from "@/lib/format";
import { interactionStatusLabels } from "@contracts/economy";
import { cn } from "@/lib/utils";

export default function Community() {
  const params = useParams();
  const targetType = params.targetType === "game" ? "game" : null;
  const targetId = Number(params.targetId);
  const [search, setSearch] = useSearchParams();
  const query = trpc.interaction.list.useQuery({ targetType: targetType ?? "game", targetId }, { enabled: targetType !== null && Number.isInteger(targetId) && targetId > 0, refetchInterval: 20000, retry: false });
  const selectedId = Number(search.get("thread")) || query.data?.threads[0]?.id || null;
  useEffect(() => { if (query.data) document.title = `${query.data.target.title}在线互动｜Arkhe Coplay`; }, [query.data]);
  if (!targetType || !Number.isInteger(targetId) || targetId <= 0) return <div className="page-wrap"><ErrorState message="互动对象地址无效" /></div>;
  const targetPath = `/game/${query.data?.target.slug ?? ""}`;
  return <div className="page-wrap"><Link to={targetPath} className="mb-6 inline-flex items-center gap-2 text-xs text-neutral-500 hover:text-[#ee9833]"><ArrowLeft className="size-4" />返回内容详情</Link><PageHeading eyebrow="PUBLIC CONVERSATION / 玩家与创作者" title={query.data ? `围绕《${query.data.target.title}》，把问题说透。` : "正在打开在线互动页"} description="所有话题公开可见，只有发起玩家和对应创作者可以回复。列表每 20 秒、对话每 10 秒自动更新，不需要刷新整页。" action={query.data && <CreateThreadDialog targetType={targetType} targetId={targetId} targetTitle={query.data.target.title} onCreated={id => setSearch({ thread: String(id) })} />} />
    {query.isLoading ? <div className="mt-8"><LoadingBlock /></div> : query.error ? <div className="mt-8"><ErrorState message={query.error.message} retry={() => void query.refetch()} /></div> : query.data && <div className="mt-8 grid items-start gap-6 xl:grid-cols-[380px_minmax(0,1fr)]">
      <aside className="border border-[#303030] bg-[#0d0d0d]"><div className="flex items-center justify-between border-b border-[#303030] p-4"><span className="mono text-[10px] text-neutral-500">{query.data.threads.length} 个公开话题</span><span className="mono flex items-center gap-1.5 text-[9px] text-[#ee9833]"><Radio className="size-3" />AUTO</span></div>{query.data.threads.length ? <div className="thin-scrollbar max-h-[680px] overflow-y-auto">{query.data.threads.map(thread => <button key={thread.id} onClick={() => setSearch({ thread: String(thread.id) })} className={cn("w-full border-b border-[#292929] p-4 text-left transition-colors hover:bg-[#151515] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#ee9833]", selectedId === thread.id && "bg-[#181d12]")}><StatusBadge tone={thread.status === "open" ? "warning" : thread.status === "answered" ? "lime" : "neutral"}>{interactionStatusLabels[thread.status]}</StatusBadge><h2 className="mt-3 text-sm font-semibold">{thread.title}</h2><p className="mt-2 line-clamp-2 text-xs leading-5 text-neutral-500">{thread.preview}</p><p className="mono mt-3 text-[9px] text-neutral-600">{thread.playerName} · {formatDate(thread.lastMessageAt, true)}</p></button>)}</div> : <p className="p-8 text-center text-sm leading-6 text-neutral-500">还没有话题。点击上方“发起新话题”，开始第一条公开讨论。</p>}</aside>
      <ConversationView threadId={selectedId} />
    </div>}
  </div>;
}
