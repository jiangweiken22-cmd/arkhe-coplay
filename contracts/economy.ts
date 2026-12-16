export const ORDER_STATUSES = ["inquiry", "confirmed", "in_delivery", "delivered", "completed", "cancelled"] as const;
export const SETTLEMENT_STATUSES = ["pending", "confirmed", "paid", "void"] as const;
export const INTERACTION_STATUSES = ["open", "answered", "resolved"] as const;

export type OrderStatus = typeof ORDER_STATUSES[number];
export type SettlementStatus = typeof SETTLEMENT_STATUSES[number];
export type InteractionStatus = typeof INTERACTION_STATUSES[number];
export type OrderActor = "creator" | "player";

export const orderStatusLabels: Record<OrderStatus, string> = {
  inquiry: "意向待确认",
  confirmed: "已确认需求",
  in_delivery: "交付中",
  delivered: "待玩家验收",
  completed: "已完成",
  cancelled: "已取消",
};

export const settlementStatusLabels: Record<SettlementStatus, string> = {
  pending: "待确认",
  confirmed: "待外部付款",
  paid: "外部付款已登记",
  void: "已作废",
};

export const interactionStatusLabels: Record<InteractionStatus, string> = {
  open: "等待创作者回复",
  answered: "创作者已回复",
  resolved: "已解决",
};

export const DEFAULT_DEVELOPER_BPS = 8000;

export const pointRuleDefinitions = [
  { sourceKey: "effective_play", title: "认真体验", description: "每款游戏或应用首次达到 30 秒有效体验", delta: 5 },
  { sourceKey: "complete", title: "完整完成", description: "每款游戏首次真实完赛，或每款应用首次真实完成任务", delta: 10 },
  { sourceKey: "review", title: "留下真实评价", description: "每款作品首次发布或更新评价", delta: 8 },
  { sourceKey: "thread", title: "提出具体问题", description: "每个新互动话题仅奖励一次", delta: 3 },
  { sourceKey: "creator_reply", title: "回应玩家", description: "创作者在每个话题首次回复", delta: 4 },
  { sourceKey: "order_player", title: "完成服务验收", description: "玩家每个完成订单仅奖励一次", delta: 20 },
  { sourceKey: "order_creator", title: "完成真实交付", description: "创作者每个完成订单仅奖励一次", delta: 30 },
] as const;

export type PointSourceKey = typeof pointRuleDefinitions[number]["sourceKey"];

export function pointsForSource(sourceKey: PointSourceKey) {
  return pointRuleDefinitions.find(rule => rule.sourceKey === sourceKey)?.delta ?? 0;
}

export function calculateRevenueShare(input: {
  grossReceipt: number;
  refundAmount?: number;
  developerBps?: number;
}) {
  const grossReceipt = input.grossReceipt;
  const refundAmount = input.refundAmount ?? 0;
  const developerBps = input.developerBps ?? DEFAULT_DEVELOPER_BPS;
  if (!Number.isSafeInteger(grossReceipt) || grossReceipt < 0) throw new Error("外部回款必须是非负整数");
  if (!Number.isSafeInteger(refundAmount) || refundAmount < 0) throw new Error("退款必须是非负整数");
  if (!Number.isSafeInteger(developerBps) || developerBps < 0 || developerBps > 10000) throw new Error("分成比例必须在 0 到 10000 基点之间");
  if (refundAmount > grossReceipt) throw new Error("退款不能超过外部回款");
  const netReceipt = grossReceipt - refundAmount;
  const developerAmount = Math.floor(netReceipt / 10000) * developerBps + Math.floor((netReceipt % 10000) * developerBps / 10000);
  if (!Number.isSafeInteger(developerAmount)) throw new Error("分成金额超出安全整数计算范围");
  return {
    netReceipt,
    developerBps,
    platformBps: 10000 - developerBps,
    developerAmount,
    platformAmount: netReceipt - developerAmount,
  };
}

const creatorTransitions: Record<OrderStatus, readonly OrderStatus[]> = {
  inquiry: ["confirmed", "cancelled"],
  confirmed: ["in_delivery", "cancelled"],
  in_delivery: ["delivered"],
  delivered: [],
  completed: [],
  cancelled: [],
};

const playerTransitions: Record<OrderStatus, readonly OrderStatus[]> = {
  inquiry: ["cancelled"],
  confirmed: ["cancelled"],
  in_delivery: [],
  delivered: ["completed"],
  completed: [],
  cancelled: [],
};

export function canTransitionOrder(actor: OrderActor, from: OrderStatus, to: OrderStatus) {
  return (actor === "creator" ? creatorTransitions[from] : playerTransitions[from]).includes(to);
}

export function nextCreatorAction(status: OrderStatus): { to: OrderStatus; label: string } | null {
  if (status === "inquiry") return { to: "confirmed", label: "确认需求与金额" };
  if (status === "confirmed") return { to: "in_delivery", label: "开始交付" };
  if (status === "in_delivery") return { to: "delivered", label: "提交玩家验收" };
  return null;
}
