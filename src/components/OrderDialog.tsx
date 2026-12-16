import { useState, type FormEvent } from "react";
import { useNavigate } from "react-router";
import { BriefcaseBusiness } from "lucide-react";
import { toast } from "sonner";
import { trpc } from "@/providers/trpc";
import { useAuth } from "@/hooks/useAuth";
import { LOGIN_PATH } from "@/const";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

export function OrderDialog({
  targetType,
  targetId,
  targetTitle,
  triggerLabel,
  defaultTitle,
  className,
}: {
  targetType: "game";
  targetId: number;
  targetTitle: string;
  triggerLabel: string;
  defaultTitle: string;
  className?: string;
}) {
  const { user } = useAuth();
  const navigate = useNavigate();
  const utils = trpc.useUtils();
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState(defaultTitle);
  const [requirement, setRequirement] = useState("");
  const [budget, setBudget] = useState("0");
  const create = trpc.economy.createOrder.useMutation({
    onSuccess: async (result) => {
      toast.success(`意向订单 ${result.orderNo} 已提交，创作者会在线回应`);
      setOpen(false);
      setRequirement("");
      await Promise.all([utils.economy.myOrders.invalidate(), utils.economy.analytics.invalidate()]);
    },
    onError: (error) => toast.error(error.message),
  });
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (!user) {
      setOpen(false);
      navigate(LOGIN_PATH);
      return;
    }
    create.mutate({ targetType, targetId, title, requirement, budgetAmount: Number(budget), source: "detail" });
  };
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button
          variant="outline"
          className={className}
          onClick={() => {
            if (!user) {
              navigate(LOGIN_PATH);
              return;
            }
            setTitle(defaultTitle);
          }}
        >
          <BriefcaseBusiness />
          {triggerLabel}
        </Button>
      </DialogTrigger>
      <DialogContent
        data-surface="paper"
        className="rounded-[14px] border-[#E3DDD3] bg-[#FFFFFF] text-[#16161A] sm:max-w-2xl"
      >
        <DialogHeader>
          <DialogTitle className="text-2xl text-[#16161A]">提交服务／合作意向</DialogTitle>
          <DialogDescription className="text-[#55565E]">
            对象：{targetTitle}。预算仅用于沟通；创作者确认后，双方按平台里程碑完成约定、交付与验收。
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="space-y-5">
          <div>
            <Label htmlFor={`order-title-${targetId}`}>需求标题</Label>
            <Input
              id={`order-title-${targetId}`}
              value={title}
              onChange={(event) => setTitle(event.target.value)}
              minLength={4}
              maxLength={140}
              required
              className="mt-2 rounded-[8px] border-[#C9C2B6] bg-[#FAF7F2]"
            />
          </div>
          <div>
            <Label htmlFor={`order-requirement-${targetId}`}>具体需求与验收结果</Label>
            <Textarea
              id={`order-requirement-${targetId}`}
              value={requirement}
              onChange={(event) => setRequirement(event.target.value)}
              minLength={20}
              maxLength={5000}
              required
              placeholder="请说明使用场景、交付物、期望时间和可以验收的结果，至少 20 个字。"
              className="mt-2 min-h-36 rounded-[8px] border-[#C9C2B6] bg-[#FAF7F2]"
            />
          </div>
          <div>
            <Label htmlFor={`order-budget-${targetId}`}>预算假设（人民币整数）</Label>
            <Input
              id={`order-budget-${targetId}`}
              type="number"
              min={0}
              max={100000000}
              step={1}
              value={budget}
              onChange={(event) => setBudget(event.target.value)}
              required
              className="mt-2 rounded-[8px] border-[#C9C2B6] bg-[#FAF7F2]"
            />
            <p className="mt-2 text-xs leading-5 text-[#6E6F76]">
              0 表示尚未确定。创作者确认订单时会填写实际约定金额。
            </p>
          </div>
          <div className="flex flex-col-reverse gap-2 border-t border-[#E3DDD3] pt-5 sm:flex-row sm:justify-end">
            <Button type="button" variant="ghost" onClick={() => setOpen(false)}>
              取消
            </Button>
            <Button
              type="submit"
              className="bg-[#D96B27] text-white hover:bg-[#C25B1B]"
              disabled={title.trim().length < 4 || requirement.trim().length < 20 || budget === "" || create.isPending}
            >
              {create.isPending ? "正在提交" : "提交意向订单"}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
