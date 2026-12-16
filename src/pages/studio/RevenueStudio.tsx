import { useEffect, useState } from "react";
import { ArrowRight, CheckCircle2, Download, FileCheck2, Landmark, ReceiptText, X } from "lucide-react";
import { toast } from "sonner";
import { trpc } from "@/providers/trpc";
import { EmptyState, ErrorState, LoadingBlock, Metric, PageHeading, StatusBadge } from "@/components/PageStates";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { formatDate, formatDateTime, formatRmb } from "@/lib/format";
import { downloadCsv } from "@/lib/download";
import { DEFAULT_DEVELOPER_BPS, nextCreatorAction, orderStatusLabels, settlementStatusLabels, type OrderStatus } from "@contracts/economy";
import type { CreatorOrderView } from "@/lib/types";

const statusFlow: OrderStatus[] = ["inquiry", "confirmed", "in_delivery", "delivered", "completed"];

export default function RevenueStudio() {
  const [statusFilter, setStatusFilter] = useState("all");
  const [confirmOrder, setConfirmOrder] = useState<CreatorOrderView | null>(null);
  const [agreedAmount, setAgreedAmount] = useState("0");
  const [cancelOrder, setCancelOrder] = useState<CreatorOrderView | null>(null);
  const utils = trpc.useUtils();
  const orders = trpc.economy.orders.useQuery(undefined, { refetchInterval: 15000 });
  const earnings = trpc.economy.earnings.useQuery();
  useEffect(() => { document.title = "订单与分成｜Arkhe Coplay"; }, []);

  const invalidate = async () => {
    await Promise.all([
      utils.economy.orders.invalidate(),
      utils.economy.earnings.invalidate(),
      utils.economy.analytics.invalidate(),
      utils.interaction.mine.invalidate(),
    ]);
  };
  const update = trpc.economy.updateOrder.useMutation({
    onSuccess: async (_, input) => {
      toast.success(`订单已更新为“${orderStatusLabels[input.status]}”`);
      setConfirmOrder(null);
      setCancelOrder(null);
      await invalidate();
    },
    onError: error => toast.error(error.message),
  });
  const advance = (order: CreatorOrderView) => {
    const next = nextCreatorAction(order.status);
    if (!next) return;
    if (next.to === "confirmed") {
      setAgreedAmount(String(order.agreedAmount || order.budgetAmount));
      setConfirmOrder(order);
    } else {
      update.mutate({ id: order.id, status: next.to });
    }
  };
  const visibleOrders = orders.data?.filter(order => statusFilter === "all" || order.status === statusFilter) ?? [];
  const exportSettlements = () => {
    if (!earnings.data?.settlements.length) {
      toast.error("还没有可导出的结算账单");
      return;
    }
    downloadCsv(`Arkhe Coplay分成台账-${new Date().toISOString().slice(0, 10)}.csv`, earnings.data.settlements.map(({ settlement: item, orderNo, orderTitle }) => ({
      账单号: item.settlementNo,
      订单号: orderNo,
      订单: orderTitle,
      外部回款_人民币: item.grossReceipt,
      退款_人民币: item.refundAmount,
      净回款_人民币: item.netReceipt,
      开发者基点: item.developerBps,
      开发者分成_人民币: item.developerAmount,
      平台分成_人民币: item.platformAmount,
      状态: settlementStatusLabels[item.status],
      外部回款凭证: item.externalReceiptRef,
      外部付款凭证: item.externalPayoutRef ?? "",
      确认时间: formatDateTime(item.confirmedAt),
      外部付款登记时间: item.paidAt ? formatDateTime(item.paidAt) : "",
    })));
    toast.success("分成台账已导出");
  };

  return <div className="page-wrap" data-testid="revenue-studio">
    <PageHeading eyebrow="ORDERS & REVENUE SHARE / 订单与分成" title="交付有进度，分成有凭证。" description="推进服务／定制／合作意向，查看外部回款对应的分成台账。平台不代收、不打款；运营只登记真实外部凭证。" action={<Button variant="outline" onClick={exportSettlements}><Download />导出分成台账</Button>} />
    {earnings.isLoading ? <div className="mt-8"><LoadingBlock /></div> : earnings.error ? <div className="mt-8"><ErrorState message={earnings.error.message} retry={() => void earnings.refetch()} /></div> : earnings.data && <>
      <section className="mt-7 grid grid-cols-2 gap-y-8 border-y border-[#303030] py-7 lg:grid-cols-4">
        <Metric label="累计净回款" value={formatRmb(earnings.data.totals.netReceipt)} note="外部回款减退款，不含作废账单" />
        <Metric label="应计开发者分成" value={formatRmb(earnings.data.totals.accruedDeveloperAmount)} note="按每单规则快照计算" />
        <Metric label="待外部付款" value={formatRmb(earnings.data.totals.unpaidDeveloperAmount)} note="不是平台账户余额" />
        <Metric label="已登记外部付款" value={formatRmb(earnings.data.totals.paidDeveloperAmount)} note={`${earnings.data.settlements.filter(item => item.settlement.status !== "void").length} 笔有效账单`} />
      </section>
      <section className="mt-6 border border-[#303030] p-5 sm:p-6">
        <div className="grid gap-6 md:grid-cols-[1fr_auto] md:items-center">
          <div><p className="eyebrow">CURRENT SHARE RULE / 当前规则</p><h2 className="mt-3 text-2xl font-bold">开发者 {earnings.data.activeRule ? earnings.data.activeRule.developerBps / 100 : DEFAULT_DEVELOPER_BPS / 100}% <span className="text-neutral-600">/</span> 平台 {earnings.data.activeRule ? earnings.data.activeRule.platformBps / 100 : 20}%</h2><p className="mt-3 max-w-3xl text-sm leading-7 text-neutral-400">{earnings.data.activeRule?.note ?? "默认规则：开发者 80%，平台 20%。只有玩家验收完成且运营登记真实外部回款后，才生成账单。"}</p></div>
          <div className="mono border-[#303030] text-[10px] leading-6 text-neutral-500 md:border-l md:pl-6">RULE #{earnings.data.activeRule?.id ?? "DEFAULT"}<br />快照写入历史账单<br />后续调整不回溯</div>
        </div>
        {earnings.data.ruleHistory.length > 0 && <div className="mt-6 border-t border-[#292929] pt-5"><p className="mono text-[9px] text-neutral-600">RULE HISTORY / 规则历史</p><div className="mt-3 grid gap-3 md:grid-cols-2 xl:grid-cols-4">{earnings.data.ruleHistory.slice(0, 4).map(rule => <div key={rule.id} className="border-l border-[#3a3a3a] pl-3 text-xs"><p className={rule.active ? "text-[#ee9833]" : "text-neutral-400"}>#{rule.id} · 开发者 {rule.developerBps / 100}% {rule.active ? "· 当前" : "· 已停用"}</p><p className="mono mt-1 text-[9px] text-neutral-600">{formatDate(rule.createdAt)}</p></div>)}</div></div>}
      </section>
    </>}

    <section className="section-space">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#303030] pb-5"><div><p className="eyebrow">DELIVERY PIPELINE / 交付进度</p><h2 className="mt-3 text-3xl font-bold">意向订单</h2></div><Select value={statusFilter} onValueChange={setStatusFilter}><SelectTrigger className="w-44 rounded-none border-[#333]"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="all">全部状态</SelectItem>{Object.entries(orderStatusLabels).map(([value, label]) => <SelectItem key={value} value={value}>{label}</SelectItem>)}</SelectContent></Select></div>
      {orders.isLoading ? <div className="mt-6"><LoadingBlock label="正在读取订单" /></div> : orders.error ? <div className="mt-6"><ErrorState message={orders.error.message} retry={() => void orders.refetch()} /></div> : !visibleOrders.length ? <div className="mt-6"><EmptyState title={statusFilter === "all" ? "还没有意向订单" : "该状态下没有订单"} description="玩家可从已公开游戏或应用详情页提交真实服务／定制／合作意向。新订单会在这里出现。" /></div> : <div className="divide-y divide-[#303030]">
        {visibleOrders.map(order => {
          const next = nextCreatorAction(order.status);
          const currentIndex = statusFlow.indexOf(order.status);
          return <article key={order.id} className="grid gap-5 py-7 xl:grid-cols-[minmax(0,1fr)_330px] xl:items-center" data-order-id={order.id}>
            <div>
              <div className="flex flex-wrap items-center gap-3"><StatusBadge tone={order.status === "completed" ? "lime" : order.status === "cancelled" ? "danger" : "warning"}>{orderStatusLabels[order.status]}</StatusBadge><span className="mono text-[10px] text-neutral-600">{order.orderNo}</span><span className="text-xs text-neutral-500">来自 {order.buyerName}</span></div>
              <h3 className="mt-3 text-xl font-bold">{order.title}</h3><p className="mt-1 text-xs text-neutral-500">关联：{order.targetTitle}</p>
              <p className="mt-4 max-w-3xl whitespace-pre-wrap text-sm leading-7 text-neutral-300">{order.requirement}</p>
              <div className="mt-6 flex items-center gap-1 overflow-x-auto pb-2">{statusFlow.map((status, index) => <div key={status} className="flex min-w-0 flex-1 items-center gap-1"><div className="min-w-14 text-center"><span className={`mono mx-auto grid size-6 place-items-center rounded-full text-[9px] ${index <= currentIndex && order.status !== "cancelled" ? "bg-[#ee9833] text-black" : "bg-[#202020] text-neutral-500"}`}>{index + 1}</span><p className="mt-2 whitespace-nowrap text-[10px] text-neutral-500">{orderStatusLabels[status]}</p></div>{index < statusFlow.length - 1 && <div className={`mb-5 h-px min-w-3 flex-1 ${index < currentIndex && order.status !== "cancelled" ? "bg-[#ee9833]" : "bg-[#303030]"}`} />}</div>)}</div>
            </div>
            <div className="border-t border-[#303030] pt-5 xl:border-l xl:border-t-0 xl:pl-6 xl:pt-0">
              <div className="grid grid-cols-2 gap-4"><div><p className="mono text-[9px] text-neutral-600">沟通预算</p><p className="mono mt-2 text-lg">{formatRmb(order.budgetAmount)}</p></div><div><p className="mono text-[9px] text-neutral-600">约定金额</p><p className="mono mt-2 text-lg text-[#ee9833]">{order.agreedAmount ? formatRmb(order.agreedAmount) : "待确认"}</p></div></div>
              <p className="mt-4 text-xs text-neutral-600">创建于 {formatDate(order.createdAt)}{order.completedAt ? ` · 验收于 ${formatDate(order.completedAt)}` : ""}</p>
              {next && <Button className="mt-5 w-full" disabled={update.isPending} onClick={() => advance(order)}>{next.label}<ArrowRight /></Button>}
              {["inquiry", "confirmed"].includes(order.status) && <Button variant="ghost" className="mt-2 w-full text-neutral-500" disabled={update.isPending} onClick={() => setCancelOrder(order)}><X />取消早期意向</Button>}
              {order.status === "completed" && <p className="mt-5 flex items-center gap-2 text-sm text-[#ee9833]"><CheckCircle2 className="size-4" />玩家已确认真实交付，双方订单积分已按唯一来源入账。</p>}
            </div>
          </article>;
        })}
      </div>}
    </section>

    {earnings.data && <section className="section-space">
      <div className="mb-6 flex items-end justify-between gap-4"><div><p className="eyebrow">SETTLEMENT LEDGER / 分成台账</p><h2 className="mt-3 text-3xl font-bold">每一笔钱，都保留当时的比例。</h2></div><Landmark className="size-7 text-[#ee9833]" /></div>
      {earnings.data.settlements.length ? <div className="overflow-x-auto border border-[#303030]"><table className="w-full min-w-[1050px] text-left text-sm"><thead className="bg-[#141414] text-xs text-neutral-500"><tr><th className="px-4 py-4 font-normal">账单 / 订单</th><th className="px-4 py-4 font-normal">净回款</th><th className="px-4 py-4 font-normal">比例快照</th><th className="px-4 py-4 font-normal">开发者分成</th><th className="px-4 py-4 font-normal">状态</th><th className="px-4 py-4 font-normal">外部凭证</th></tr></thead><tbody>
        {earnings.data.settlements.map(({ settlement: item, orderNo, orderTitle }) => <tr key={item.id} className="border-t border-[#292929]"><td className="px-4 py-4"><p className="font-medium">{orderTitle}</p><p className="mono mt-2 text-[9px] text-neutral-600">{item.settlementNo}<br />{orderNo}</p></td><td className="mono px-4 py-4">{formatRmb(item.netReceipt)}<p className="mt-1 text-[9px] text-neutral-600">回款 {item.grossReceipt} / 退款 {item.refundAmount}</p></td><td className="mono px-4 py-4">{item.developerBps / 100}%<p className="mt-1 text-[9px] text-neutral-600">RULE #{item.ruleId ?? "DEFAULT"}</p></td><td className="mono px-4 py-4 text-lg text-[#ee9833]">{formatRmb(item.developerAmount)}</td><td className="px-4 py-4"><StatusBadge tone={item.status === "paid" ? "lime" : item.status === "void" ? "danger" : "warning"}>{settlementStatusLabels[item.status]}</StatusBadge><p className="mono mt-2 text-[9px] text-neutral-600">{formatDateTime(item.confirmedAt)}</p></td><td className="max-w-64 px-4 py-4 text-xs leading-6 text-neutral-400"><p>回款：{item.externalReceiptRef}</p><p>付款：{item.externalPayoutRef ?? "—"}</p></td></tr>)}
      </tbody></table></div> : <EmptyState title="还没有分成账单" description="完成订单验收后，由运营根据已确认的外部真实回款和凭证生成账单。" />}
      <div className="mt-5 grid gap-4 md:grid-cols-2"><div className="border-t border-[#303030] pt-4 text-xs leading-6 text-neutral-500"><ReceiptText className="mb-3 size-5 text-[#ee9833]" />“待外部付款”只表示分成金额已确认，不表示平台持有资金或已经打款。</div><div className="border-t border-[#303030] pt-4 text-xs leading-6 text-neutral-500"><FileCheck2 className="mb-3 size-5 text-[#ee9833]" />已登记外部付款的账单不能直接改写或作废，避免凭证与金额不一致。</div></div>
    </section>}

    <Dialog open={!!confirmOrder} onOpenChange={open => !open && setConfirmOrder(null)}><DialogContent className="rounded-none border-[#333] bg-[#111]"><DialogHeader><DialogTitle>确认需求与约定金额</DialogTitle><DialogDescription>金额使用人民币整数，仅作为线下真实结算依据；页面内不会收款。</DialogDescription></DialogHeader><div className="space-y-5"><div><Label htmlFor="agreed-amount">约定金额（元）</Label><Input id="agreed-amount" className="mono mt-2 rounded-none border-[#333] text-xl" type="number" min="1" step="1" value={agreedAmount} onChange={event => setAgreedAmount(event.target.value)} /></div><div className="border border-[#303030] p-4 text-xs leading-6 text-neutral-400">确认后进入“已确认需求”。后续请按约定开始交付，只有完成真实交付后才能提交玩家验收。</div><Button className="w-full" disabled={update.isPending || !Number.isSafeInteger(Number(agreedAmount)) || Number(agreedAmount) <= 0} onClick={() => confirmOrder && update.mutate({ id: confirmOrder.id, status: "confirmed", agreedAmount: Number(agreedAmount) })}>确认需求，开始协作<ArrowRight /></Button></div></DialogContent></Dialog>
    <AlertDialog open={!!cancelOrder} onOpenChange={open => !open && setCancelOrder(null)}><AlertDialogContent className="rounded-none border-[#333] bg-[#111]"><AlertDialogHeader><AlertDialogTitle>取消这个早期意向？</AlertDialogTitle><AlertDialogDescription>只有尚未进入交付的意向可取消。取消后保留订单记录，但不会生成结算或订单积分。</AlertDialogDescription></AlertDialogHeader><AlertDialogFooter><AlertDialogCancel className="rounded-none">返回</AlertDialogCancel><AlertDialogAction className="rounded-none bg-red-400 text-black hover:bg-red-300" onClick={() => cancelOrder && update.mutate({ id: cancelOrder.id, status: "cancelled" })}>确认取消</AlertDialogAction></AlertDialogFooter></AlertDialogContent></AlertDialog>
  </div>;
}
