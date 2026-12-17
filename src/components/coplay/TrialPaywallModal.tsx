import { useMemo, useState } from "react";
import { Check, Crown, LoaderCircle, Lock, Share2, ShieldCheck, Sparkles, Unlock } from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/hooks/useAuth";
import { LoginDialog } from "@/components/LoginDialog";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  COPLAY_PROVIDER_OPTIONS,
  applyPromoterToSplitPreview,
  computeSplitAmounts,
  formatBps,
  formatCents,
  roleLabel,
  useCoplayCheckout,
  type CoplayAccessResponse,
  type CoplayProvider,
  type SplitRecipientRole,
} from "@/lib/coplay-client";
import { getActiveRefCode } from "@/lib/session";
import { cn } from "@/lib/utils";

const ROLE_BAR_COLORS: Record<SplitRecipientRole, string> = {
  creator: "bg-[#D96B27]",
  partner: "bg-[#1F8A5B]",
  promoter: "bg-[#C87D12]",
  platform: "bg-[#6E6F76]",
};

export function TrialPaywallModal({
  open,
  onOpenChange,
  gameId,
  gameTitle,
  access,
  elapsedSeconds,
  onUnlocked,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  gameId: number;
  gameTitle: string;
  access: CoplayAccessResponse;
  elapsedSeconds: number;
  onUnlocked: () => void;
}) {
  const { user } = useAuth();
  const [mode, setMode] = useState<"single_game" | "monthly_pass">("single_game");
  const [provider, setProvider] = useState<CoplayProvider>("mock_instant");
  const [loginOpen, setLoginOpen] = useState(false);
  const checkout = useCoplayCheckout();

  const activeRef = open ? getActiveRefCode() : null;

  const amountCents =
    mode === "single_game" ? access.singleUnlockPriceCents : access.passMonthlyPriceCents;

  const effectiveSplitPreview = useMemo(
    () => applyPromoterToSplitPreview(access.splitPreview, activeRef, user?.id),
    [access.splitPreview, activeRef, user?.id],
  );

  const hasPromoterSplit = effectiveSplitPreview.some((item) => item.role === "promoter");

  const splitBreakdown = useMemo(
    () => computeSplitAmounts(amountCents, effectiveSplitPreview),
    [amountCents, effectiveSplitPreview],
  );

  const handleCheckout = async () => {
    if (!user) {
      setLoginOpen(true);
      return;
    }
    try {
      const result = await checkout.mutateAsync({
        mode,
        gameId,
        provider,
        idempotencyKey: `coplay-${mode}-${gameId}-${Date.now()}`,
        ref: activeRef ?? undefined,
      });
      toast.success(
        mode === "monthly_pass"
          ? `Coplay Pass 已开通（订单 ${result.orderNo}），全站免试玩墙畅玩！`
          : `《${gameTitle}》已永久解锁（订单 ${result.orderNo}），无缝继续游玩！`,
      );
      onUnlocked();
      onOpenChange(false);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "解锁结算失败，请重试");
    }
  };

  return (
    <>
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent
          data-surface="paper"
          data-testid="trial-paywall-modal"
          className="max-h-[92dvh] overflow-y-auto rounded-[14px] border-[#E3DDD3] bg-[#FAF7F2] p-0 text-[#16161A] shadow-2xl sm:max-w-xl"
        >
          {/* Editorial top banner */}
          <div className="border-b border-[#E3DDD3] bg-[#FFFFFF] px-6 py-5">
            <DialogHeader>
              <div className="flex flex-wrap items-center gap-2">
                <span className="mono inline-flex items-center gap-1 rounded-[6px] bg-[#FBE9DC] px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-[#A84910]">
                  <Lock className="size-3" />
                  30S TRIAL WALL
                </span>
                <span className="mono text-[10px] text-[#6E6F76]">
                  已试玩 {elapsedSeconds}s / {access.freeTrialSeconds}s
                </span>
                {hasPromoterSplit && activeRef && (
                  <span className="mono inline-flex items-center gap-1 rounded-[6px] bg-[#FBF3DF] px-2 py-0.5 text-[10px] font-semibold text-[#9A6008]">
                    <Share2 className="size-3" />
                    推广归因 {activeRef}
                  </span>
                )}
              </div>
              <DialogTitle className="mt-2 text-2xl font-bold tracking-[-.03em] text-[#16161A]">
                源创 · 30秒试玩墙与透明分账收银台
              </DialogTitle>
              <DialogDescription className="text-xs leading-6 text-[#55565E]">
                你在《{gameTitle}》中的实时进度已完整保留。解锁后立即关闭试玩墙并无缝续玩，每一分钱均按 10000 基点实时写账拆给主创、开发搭子、推广人与平台。
              </DialogDescription>
            </DialogHeader>
          </div>

          <div className="space-y-5 p-6">
            {/* Plan A / Plan B */}
            <div className="grid gap-3 sm:grid-cols-2">
              <button
                type="button"
                data-testid="paywall-plan-single"
                onClick={() => setMode("single_game")}
                className={cn(
                  "flex flex-col justify-between rounded-[12px] border p-4 text-left transition-all",
                  mode === "single_game"
                    ? "border-[#D96B27] bg-[#FFFFFF] ring-2 ring-[#D96B27]/20"
                    : "border-[#E3DDD3] bg-[#FFFFFF]/70 hover:border-[#C9C2B6]",
                )}
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="mono text-[10px] font-semibold uppercase text-[#A84910]">
                      方案 A · 单作微付费
                    </span>
                    {mode === "single_game" && (
                      <span className="grid size-5 place-items-center rounded-full bg-[#D96B27] text-white">
                        <Check className="size-3" />
                      </span>
                    )}
                  </div>
                  <p className="mt-2 text-2xl font-bold text-[#16161A]">
                    {formatCents(access.singleUnlockPriceCents)}
                  </p>
                  <p className="mt-1 text-xs font-medium text-[#16161A]">永久畅玩本作</p>
                </div>
                <p className="mt-3 text-[11px] leading-5 text-[#55565E]">
                  买断《{gameTitle}》免试玩墙体验，后续版本更新免费同步解锁。
                </p>
              </button>

              <button
                type="button"
                data-testid="paywall-plan-pass"
                onClick={() => setMode("monthly_pass")}
                className={cn(
                  "relative flex flex-col justify-between rounded-[12px] border p-4 text-left transition-all",
                  mode === "monthly_pass"
                    ? "border-[#D96B27] bg-[#FFFFFF] ring-2 ring-[#D96B27]/20"
                    : "border-[#E3DDD3] bg-[#FFFFFF]/70 hover:border-[#C9C2B6]",
                )}
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="mono inline-flex items-center gap-1 rounded-[6px] bg-[#FBE9DC] px-1.5 py-0.5 text-[10px] font-semibold uppercase text-[#A84910]">
                      <Crown className="size-3" />
                      方案 B · COPLAY PASS
                    </span>
                    {mode === "monthly_pass" && (
                      <span className="grid size-5 place-items-center rounded-full bg-[#D96B27] text-white">
                        <Check className="size-3" />
                      </span>
                    )}
                  </div>
                  <p className="mt-2 text-2xl font-bold text-[#16161A]">
                    {formatCents(access.passMonthlyPriceCents)}
                    <span className="ml-1 text-xs font-normal text-[#6E6F76]">/ 30 天</span>
                  </p>
                  <p className="mt-1 text-xs font-medium text-[#16161A]">全站免试玩墙无限畅玩</p>
                </div>
                <p className="mt-3 text-[11px] leading-5 text-[#55565E]">
                  畅玩全站游戏与微应用，首单归因直达本作创作者分账池并享 1.2x 试玩官权益。
                </p>
              </button>
            </div>

            {/* Payment & split provider selector */}
            <div className="space-y-2">
              <p className="mono text-[10px] font-semibold uppercase tracking-wider text-[#6E6F76]">
                支付与实时分账通道
              </p>
              <div className="grid grid-cols-2 gap-2">
                {COPLAY_PROVIDER_OPTIONS.map((item) => (
                  <button
                    key={item.value}
                    type="button"
                    onClick={() => setProvider(item.value)}
                    className={cn(
                      "flex items-center justify-between rounded-[8px] border px-3 py-2 text-left text-xs transition-colors",
                      provider === item.value
                        ? "border-[#D96B27] bg-[#FBE9DC]/65 font-semibold text-[#16161A]"
                        : "border-[#E3DDD3] bg-[#FFFFFF] text-[#55565E] hover:border-[#C9C2B6]",
                    )}
                  >
                    <span className="truncate">{item.shortLabel}</span>
                    <span className="mono text-[9px] text-[#6E6F76]">{item.badge}</span>
                  </button>
                ))}
              </div>
            </div>

            {/* 10000 bps Transparent 4-Role Revenue Split Preview Bar */}
            <div className="rounded-[12px] border border-[#E3DDD3] bg-[#FFFFFF] p-4">
              <div className="flex items-center justify-between gap-2">
                <p className="flex items-center gap-1.5 text-xs font-semibold text-[#16161A]">
                  <Sparkles className="size-3.5 text-[#D96B27]" />
                  本单透明 10000 基点实时分账预览{hasPromoterSplit ? "（含推广人流量红利）" : ""}
                </p>
                <span className="mono text-[11px] font-semibold text-[#A84910]">
                  合计 {formatCents(amountCents)}
                </span>
              </div>

              {/* Stacked bar */}
              <div className="mt-3 flex h-3 w-full overflow-hidden rounded-full bg-[#E7E1D6]">
                {splitBreakdown.map((item, idx) => (
                  <div
                    key={`${item.role}-${item.userId ?? idx}`}
                    style={{ width: `${Math.max(2, item.bps / 100)}%` }}
                    className={cn(ROLE_BAR_COLORS[item.role], "h-full transition-all")}
                    title={`${item.displayName}: ${formatBps(item.bps)}`}
                  />
                ))}
              </div>

              {/* Legend rows */}
              <div className="mt-3 space-y-1.5">
                {splitBreakdown.map((item, idx) => (
                  <div
                    key={`${item.role}-${item.userId ?? idx}`}
                    className="flex items-center justify-between text-xs"
                  >
                    <div className="flex min-w-0 items-center gap-2">
                      <span className={cn("size-2.5 shrink-0 rounded-full", ROLE_BAR_COLORS[item.role])} />
                      <span className="truncate font-medium text-[#16161A]">{item.displayName}</span>
                      <span
                        className={cn(
                          "mono rounded px-1.5 py-0.5 text-[9px]",
                          item.role === "promoter"
                            ? "bg-[#FBF3DF] font-semibold text-[#9A6008]"
                            : "bg-[#F2EDE4] text-[#55565E]",
                        )}
                      >
                        {roleLabel(item.role)}
                      </span>
                    </div>
                    <div className="mono flex shrink-0 items-center gap-3 text-[11px]">
                      <span className="text-[#6E6F76]">
                        {formatBps(item.bps)} ({item.bps} bps)
                      </span>
                      <span className="font-semibold text-[#16161A]">
                        {formatCents(item.amountCents)}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Submit button */}
            <div className="flex flex-col gap-2.5">
              <Button
                type="button"
                size="lg"
                data-testid="paywall-confirm-checkout"
                disabled={checkout.isPending}
                onClick={() => void handleCheckout()}
                className="h-12 w-full rounded-[10px] bg-[#D96B27] text-sm font-bold text-white hover:bg-[#C25B1B]"
              >
                {checkout.isPending ? (
                  <LoaderCircle className="size-4 animate-spin" />
                ) : (
                  <Unlock className="size-4" />
                )}
                {user
                  ? `立即支付 ${formatCents(amountCents)} · 无缝解锁继续玩`
                  : `登录后支付 ${formatCents(amountCents)}（保留当前游玩进度）`}
              </Button>
              <p className="flex items-center justify-center gap-1.5 text-center text-[11px] text-[#6E6F76]">
                <ShieldCheck className="size-3.5 text-[#1F8A5B]" />
                复式整数分账防丢分校验（主创 + 搭子 + 推广人 + 平台 = 10000 bps）
              </p>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      <LoginDialog open={loginOpen} onOpenChange={setLoginOpen} showTrigger={false} />
    </>
  );
}
