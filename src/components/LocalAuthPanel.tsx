import { useState, type FormEvent } from "react";
import { Check, Gamepad2, KeyRound, LoaderCircle, ShieldCheck, Sparkles, UserPlus } from "lucide-react";
import { toast } from "sonner";
import { trpc } from "@/providers/trpc";
import { useAuth } from "@/hooks/useAuth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";

export type DevRoleKey = "player" | "creator" | "admin";

const ROLE_META: Record<
  DevRoleKey,
  { badge: string; label: string; icon: typeof Gamepad2 }
> = {
  player: { badge: "PLAYER", label: "普通试玩玩家", icon: Gamepad2 },
  creator: { badge: "CREATOR", label: "独立创作者", icon: Sparkles },
  admin: { badge: "ADMIN", label: "平台管理员", icon: ShieldCheck },
};

export function LocalAuthPanel({
  onSuccess,
  defaultMode = "login",
}: {
  onSuccess?: (role: "user" | "admin", roleKey?: DevRoleKey) => void;
  defaultMode?: "login" | "register";
}) {
  const { user } = useAuth();
  const utils = trpc.useUtils();
  const devAccountsQuery = trpc.auth.devAccounts.useQuery(undefined, {
    staleTime: 60_000,
  });

  const [mode, setMode] = useState<"login" | "register">(defaultMode);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [activeQuickRole, setActiveQuickRole] = useState<DevRoleKey | null>(null);

  const loginMutation = trpc.auth.login.useMutation({
    onSuccess: async (res) => {
      await utils.invalidate();
      toast.success(`欢迎回来，${res.user.name || res.user.email}`);
      onSuccess?.(res.user.role);
    },
    onError: (err) => toast.error(err.message || "登录失败"),
  });

  const registerMutation = trpc.auth.register.useMutation({
    onSuccess: async (res) => {
      await utils.invalidate();
      toast.success(`注册成功，已登录为 ${res.user.name}`);
      onSuccess?.(res.user.role);
    },
    onError: (err) => toast.error(err.message || "注册失败"),
  });

  const quickLoginMutation = trpc.auth.devQuickLogin.useMutation({
    onSuccess: async (res, vars) => {
      setActiveQuickRole(null);
      await utils.invalidate();
      toast.success(`已切换为体验账号：${res.user.name}`);
      onSuccess?.(res.user.role, vars.role);
    },
    onError: (err) => {
      setActiveQuickRole(null);
      toast.error(err.message || "一键体验登录失败");
    },
  });

  const busy =
    loginMutation.isPending ||
    registerMutation.isPending ||
    quickLoginMutation.isPending;

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    if (busy) return;
    if (mode === "login") {
      loginMutation.mutate({ email: email.trim(), password });
    } else {
      registerMutation.mutate({
        email: email.trim(),
        password,
        name: name.trim(),
      });
    }
  };

  const devEnabled = devAccountsQuery.data?.enabled ?? false;
  const devAccounts = devAccountsQuery.data?.accounts ?? [];

  return (
    <div className="space-y-6">
      {devEnabled && devAccounts.length > 0 && (
        <section aria-label="开发态一键体验登录" className="space-y-3">
          <div className="flex items-center justify-between">
            <p className="mono text-[10px] font-semibold uppercase tracking-[.14em] text-[#A84910]">
              DEV QUICK ACCESS / 三角色一键体验登录
            </p>
            <span className="mono text-[10px] text-[#6E6F76]">LOCAL SESSION</span>
          </div>
          <div className="grid gap-2.5">
            {devAccounts.map((acct) => {
              const roleKey = acct.roleKey as DevRoleKey;
              const meta = ROLE_META[roleKey] ?? ROLE_META.player;
              const Icon = meta.icon;
              const isCurrent = Boolean(user?.email && user.email === acct.email);
              const isPendingThis =
                quickLoginMutation.isPending && activeQuickRole === roleKey;
              return (
                <button
                  key={acct.roleKey}
                  type="button"
                  data-testid={`quick-login-${acct.roleKey}`}
                  disabled={busy}
                  onClick={() => {
                    setActiveQuickRole(roleKey);
                    quickLoginMutation.mutate({ role: roleKey });
                  }}
                  className={cn(
                    "group flex w-full items-start justify-between gap-3 rounded-[10px] border p-3.5 text-left transition-colors",
                    isCurrent
                      ? "border-[#D96B27] bg-[#FBE9DC]/65"
                      : "border-[#E3DDD3] bg-[#FAF7F2] hover:border-[#D96B27]/60 hover:bg-[#FFFFFF]",
                    busy && "opacity-70",
                  )}
                >
                  <div className="flex min-w-0 items-start gap-3">
                    <span
                      className={cn(
                        "mt-0.5 grid size-8 shrink-0 place-items-center rounded-[8px] border",
                        isCurrent
                          ? "border-[#D96B27] bg-[#D96B27] text-white"
                          : "border-[#E3DDD3] bg-[#FFFFFF] text-[#D96B27]",
                      )}
                    >
                      {isPendingThis ? (
                        <LoaderCircle className="size-4 animate-spin" />
                      ) : (
                        <Icon className="size-4" />
                      )}
                    </span>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-semibold text-[#16161A]">
                          {meta.label}
                        </span>
                        <span className="mono rounded-[6px] border border-[#E3DDD3] bg-[#FFFFFF] px-1.5 py-0.5 text-[9px] font-medium text-[#A84910]">
                          {meta.badge}
                        </span>
                        {isCurrent && (
                          <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#1F8A5B]">
                            <Check className="size-3" />
                            当前登录
                          </span>
                        )}
                      </div>
                      <p className="mono mt-0.5 truncate text-[11px] text-[#55565E]">
                        {acct.email}
                      </p>
                      <p className="mt-1 text-xs leading-5 text-[#6E6F76]">
                        {acct.description}
                      </p>
                    </div>
                  </div>
                  <span className="mono shrink-0 self-center rounded-[6px] border border-[#E3DDD3] bg-[#FFFFFF] px-2.5 py-1 text-[10px] font-medium text-[#55565E] group-hover:border-[#D96B27] group-hover:text-[#A84910]">
                    {isCurrent ? "重登" : "一键进入"}
                  </span>
                </button>
              );
            })}
          </div>
        </section>
      )}

      <div className="border-t border-[#E3DDD3] pt-5">
        <div className="mb-4 grid grid-cols-2 rounded-[10px] border border-[#E3DDD3] bg-[#F2EDE4] p-1">
          <button
            type="button"
            data-testid="auth-tab-login"
            onClick={() => setMode("login")}
            className={cn(
              "flex h-9 items-center justify-center gap-1.5 rounded-[7px] text-xs font-semibold transition-colors",
              mode === "login"
                ? "bg-[#FFFFFF] text-[#16161A] shadow-xs"
                : "text-[#55565E] hover:text-[#16161A]",
            )}
          >
            <KeyRound className="size-3.5" />
            邮箱密码登录
          </button>
          <button
            type="button"
            data-testid="auth-tab-register"
            onClick={() => setMode("register")}
            className={cn(
              "flex h-9 items-center justify-center gap-1.5 rounded-[7px] text-xs font-semibold transition-colors",
              mode === "register"
                ? "bg-[#FFFFFF] text-[#16161A] shadow-xs"
                : "text-[#55565E] hover:text-[#16161A]",
            )}
          >
            <UserPlus className="size-3.5" />
            注册本地新账号
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3.5">
          {mode === "register" && (
            <div className="space-y-1.5">
              <Label htmlFor="local-auth-name" className="text-xs text-[#55565E]">
                昵称
              </Label>
              <Input
                id="local-auth-name"
                data-testid="auth-input-name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="例如：阿珂 / 独立开发者"
                className="rounded-[8px] border-[#C9C2B6] bg-[#FFFFFF] text-[#16161A]"
                required
                maxLength={80}
              />
            </div>
          )}

          <div className="space-y-1.5">
            <Label htmlFor="local-auth-email" className="text-xs text-[#55565E]">
              邮箱地址
            </Label>
            <Input
              id="local-auth-email"
              data-testid="auth-input-email"
              type="email"
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@arkhe.local"
              className="rounded-[8px] border-[#C9C2B6] bg-[#FFFFFF] text-[#16161A]"
              required
              maxLength={180}
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="local-auth-password" className="text-xs text-[#55565E]">
              登录密码{mode === "register" ? "（至少 6 位）" : ""}
            </Label>
            <Input
              id="local-auth-password"
              data-testid="auth-input-password"
              type="password"
              autoComplete={mode === "login" ? "current-password" : "new-password"}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="请输入密码"
              className="rounded-[8px] border-[#C9C2B6] bg-[#FFFFFF] text-[#16161A]"
              required
              minLength={mode === "register" ? 6 : 1}
              maxLength={128}
            />
          </div>

          <Button
            type="submit"
            data-testid="auth-submit-button"
            disabled={busy}
            className="mt-2 h-11 w-full rounded-[10px] bg-[#D96B27] font-semibold text-white hover:bg-[#C25B1B]"
          >
            {(loginMutation.isPending || registerMutation.isPending) && (
              <LoaderCircle className="size-4 animate-spin" />
            )}
            {mode === "login" ? "使用邮箱密码登录" : "创建本地账号并登录"}
          </Button>
        </form>
      </div>
    </div>
  );
}
