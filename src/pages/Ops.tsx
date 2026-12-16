import { useEffect, useState } from "react";
import { trpc } from "@/providers/trpc";
import { ErrorState, LoadingBlock, Metric, PageHeading } from "@/components/PageStates";
import { GameModeration } from "@/components/ops/GameModeration";
import { ComplaintManager } from "@/components/ops/ComplaintManager";
import { IpManager } from "@/components/ops/IpManager";
import { BrandManager } from "@/components/ops/BrandManager";
import { ContentModeration } from "@/components/ops/ContentModeration";
import { RevenueManager } from "@/components/ops/RevenueManager";
import { formatDate } from "@/lib/format";
import { cn } from "@/lib/utils";

const tabs = [{ id: "games", label: "作品审核" }, { id: "economy", label: "订单与分成" }, { id: "ip", label: "IP 孵化" }, { id: "brands", label: "品牌项目" }, { id: "complaints", label: "投诉处理" }, { id: "content", label: "内容审核" }, { id: "logs", label: "审计日志" }];
export default function Ops() {
  const query = trpc.admin.overview.useQuery();
  const [tab, setTab] = useState("games");
  useEffect(() => { document.title = "运营中枢｜Arkhe Coplay"; }, []);
  const data = query.data;
  return <div className="page-wrap"><PageHeading eyebrow="OPERATIONS / 平台运营中枢" title="每一次判断，都有依据和记录。" description="管理游戏与应用上架、投诉、IP 权属、品牌交付和内容发行。所有关键操作写入审计日志。" />
    {query.isLoading ? <LoadingBlock /> : query.error ? <div className="mt-8"><ErrorState message={query.error.message} retry={() => void query.refetch()} /></div> : data && <>
      <section className="mt-8 grid grid-cols-2 gap-y-8 border-y border-[#303030] py-7 md:grid-cols-3 xl:grid-cols-6"><Metric label="待审作品" value={data.totals.pending} /><Metric label="已上架" value={data.totals.published} /><Metric label="开放投诉" value={data.totals.openComplaints} /><Metric label="累计启动" value={data.totals.plays} /><Metric label="有效体验率" value={`${data.totals.effectiveRate}%`} /><Metric label="进行中品牌" value={data.totals.activeBriefs} /></section>
      <div className="no-scrollbar mt-8 flex gap-1 overflow-x-auto border-b border-[#303030]">{tabs.map(item => <button key={item.id} onClick={() => setTab(item.id)} className={cn("relative min-h-11 shrink-0 px-4 py-3 text-sm text-neutral-500 hover:text-white", tab === item.id && "text-[#ee9833] after:absolute after:inset-x-0 after:bottom-[-1px] after:h-0.5 after:bg-[#ee9833]")}>{item.label}{item.id === "games" && data.totals.pending > 0 && <span className="mono ml-2 bg-amber-300 px-1.5 text-[9px] text-black">{data.totals.pending}</span>}{item.id === "complaints" && data.totals.openComplaints > 0 && <span className="mono ml-2 bg-red-400 px-1.5 text-[9px] text-black">{data.totals.openComplaints}</span>}</button>)}</div>
      <div className="mt-7">{tab === "games" && <GameModeration games={data.games} />}{tab === "economy" && <RevenueManager />}{tab === "ip" && <IpManager rows={data.ipProjects} series={data.series} />}{tab === "brands" && <BrandManager rows={data.briefs} series={data.series} />}{tab === "complaints" && <ComplaintManager rows={data.complaints} />}{tab === "content" && <ContentModeration rows={data.content} />}{tab === "logs" && <div className="border border-[#303030]">{data.logs.length ? data.logs.map(({ log, actorName }) => <div key={log.id} className="grid gap-3 border-b border-[#292929] p-5 last:border-b-0 md:grid-cols-[160px_1fr_180px]"><div><p className="mono text-[10px] text-[#ee9833]">{log.action}</p><p className="mono mt-1 text-[9px] text-neutral-600">LOG / {log.id}</p></div><div><p className="text-sm text-neutral-300">{log.entityType} · {log.entityId}</p>{log.detail && <p className="mt-2 break-words text-xs leading-5 text-neutral-500">{log.detail}</p>}</div><div className="text-xs text-neutral-500 md:text-right"><p>{actorName || `用户 ${log.actorId}`}</p><p className="mono mt-2 text-[9px] text-neutral-600">{formatDate(log.createdAt, true)}</p></div></div>) : <p className="p-8 text-center text-sm text-neutral-500">还没有审计记录。</p>}</div>}</div>
    </>}
  </div>;
}
