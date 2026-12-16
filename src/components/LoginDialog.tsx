import { useState } from "react";
import { UserRound } from "lucide-react";
import { useAuth } from "@/hooks/useAuth";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { LocalAuthPanel } from "@/components/LocalAuthPanel";

export function LoginDialog({
  open: controlledOpen,
  onOpenChange,
  showTrigger = true,
  compactTrigger = false,
}: {
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  showTrigger?: boolean;
  compactTrigger?: boolean;
}) {
  const [internalOpen, setInternalOpen] = useState(false);
  const { user } = useAuth();
  const open = controlledOpen ?? internalOpen;
  const setOpen = onOpenChange ?? setInternalOpen;

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      {showTrigger && (
        <DialogTrigger asChild>
          {compactTrigger ? (
            <button
              type="button"
              data-testid="home-auth-trigger"
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-[8px] border border-white/15 bg-[#19191C]/80 px-3 text-xs font-semibold text-[#F5F3EE] backdrop-blur-md transition-colors hover:border-[#D96B27] hover:text-[#F3A46F]"
              aria-label={user ? `当前账号：${user.name || user.email}（点击切换角色）` : "登录或切换体验账号"}
            >
              <UserRound className="size-4" />
              <span className="hidden md:inline">
                {user ? user.name || "已登录" : "登录 / 体验"}
              </span>
            </button>
          ) : (
            <Button
              size="sm"
              data-testid="header-login-trigger"
              className="rounded-[8px] bg-[#D96B27] text-white hover:bg-[#C25B1B]"
            >
              <UserRound />
              登录
            </Button>
          )}
        </DialogTrigger>
      )}
      <DialogContent
        data-surface="paper"
        className="max-h-[90dvh] overflow-y-auto rounded-[14px] border-[#E3DDD3] bg-[#FFFFFF] text-[#16161A] shadow-xl sm:max-w-lg"
      >
        <DialogHeader>
          <p className="eyebrow">LOCAL AUTH / 本地零依赖认证</p>
          <DialogTitle className="mt-1 text-2xl font-bold text-[#16161A]">
            登录源创 · ArkheCoplay
          </DialogTitle>
          <DialogDescription className="text-xs leading-6 text-[#55565E]">
            无需外部云 OAuth。可一键切换预置的普通玩家、独立创作者、平台管理员账号，或使用本地邮箱密码注册登录。
          </DialogDescription>
        </DialogHeader>
        <LocalAuthPanel onSuccess={() => setOpen(false)} />
      </DialogContent>
    </Dialog>
  );
}
