import { useEffect } from "react";
import { Link } from "react-router";
import { ArrowRight, Award, Coins, ShieldCheck } from "lucide-react";
import { trpc } from "@/providers/trpc";
import { EmptyState, ErrorState, LoadingBlock, Metric, PageHeading } from "@/components/PageStates";
import { Button } from "@/components/ui/button";
import { formatDate } from "@/lib/format";

export default function Rewards() {
  const query = trpc.economy.myPoints.useQuery();
  useEffect(() => { document.title = "积分奖励｜Arkhe Coplay"; }, []);
  return <div className="page-wrap"><PageHeading eyebrow="ARKHE POINTS / 非现金激励" title="认真参与，留下可见的成长。" description="积分来自有效体验、真实完赛或任务完成、真实评价、公开互动和完成交付。同一行为来源只入账一次，积分不能购买、充值、提现或兑换现金。" action={<Button asChild><Link to="/discover">去认真体验一款<ArrowRight /></Link></Button>} />
    {query.isLoading ? <div className="mt-8"><LoadingBlock /></div> : query.error ? <div className="mt-8"><ErrorState message={query.error.message} retry={() => void query.refetch()} /></div> : query.data && <>
      <section className="mt-8 grid grid-cols-2 gap-y-8 border-y border-[#303030] py-7 md:grid-cols-4"><Metric label="当前积分" value={query.data.account.balance} note="非现金、不可提现" /><Metric label="累计获得" value={query.data.account.lifetimeEarned} note="来自唯一有效行为" /><Metric label="入账记录" value={query.data.ledger.length} note="最近 100 条可见" /><Metric label="兑换现金" value="不支持" note="也不构成收益或债权" /></section>
      <section className="section-space grid gap-10 xl:grid-cols-[.85fr_1.15fr]">
        <div><p className="eyebrow">EARN / 获取规则</p><h2 className="mt-3 text-2xl font-bold">只奖励真实动作，不奖励刷屏。</h2><div className="mt-6 border-t border-[#303030]">{query.data.rules.map(rule => <div key={rule.sourceKey} className="grid grid-cols-[1fr_auto] gap-4 border-b border-[#303030] py-5"><div><h3 className="font-semibold">{rule.title}</h3><p className="mt-2 text-xs leading-6 text-neutral-500">{rule.description}</p></div><span className="mono text-xl text-[#ee9833]">+{rule.delta}</span></div>)}</div><div className="mt-6 flex gap-3 border-l-2 border-[#ee9833] bg-[#11160c] p-4"><ShieldCheck className="mt-0.5 size-5 shrink-0 text-[#ee9833]" /><p className="text-xs leading-6 text-neutral-400">创作者不能通过自己的内容下单、评价或发起玩家话题来刷分。积分与开发者分成完全独立，不按比例折算为现金。</p></div></div>
        <div><div className="flex items-end justify-between"><div><p className="eyebrow">LEDGER / 积分流水</p><h2 className="mt-3 text-2xl font-bold">每一分，都有来源。</h2></div><Coins className="size-7 text-[#ee9833]" /></div><div className="mt-6">{query.data.ledger.length ? <div className="border-t border-[#303030]">{query.data.ledger.map(entry => { const rule = query.data.rules.find(item => item.sourceKey === entry.sourceKey); return <div key={entry.id} className="grid gap-3 border-b border-[#303030] py-5 sm:grid-cols-[1fr_auto]"><div><div className="flex flex-wrap items-center gap-3"><h3 className="text-sm font-semibold">{rule?.title ?? entry.sourceKey}</h3><span className="mono text-[9px] text-neutral-600">{entry.sourceKey} / {entry.sourceId}</span></div><p className="mt-2 text-xs leading-6 text-neutral-500">{entry.note}</p><p className="mono mt-2 text-[9px] text-neutral-600">{formatDate(entry.createdAt, true)} · 入账后余额 {entry.balanceAfter}</p></div><span className="mono text-xl text-[#ee9833]">+{entry.delta}</span></div>; })}</div> : <EmptyState title="还没有积分流水" description="完成一次 30 秒有效体验，就会产生第一条可核查的积分记录。" actionHref="/discover" actionLabel="开始试玩" />}</div></div>
      </section>
      <div className="mt-14 flex items-center gap-3 border-t border-[#292929] pt-6 text-xs text-neutral-600"><Award className="size-4" />积分用于记录平台参与和成长，不是虚拟币、预付价值或金融产品。</div>
    </>}
  </div>;
}
