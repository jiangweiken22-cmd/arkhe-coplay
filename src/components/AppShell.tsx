import { useEffect, useState, type ReactNode } from "react";
import { Link, NavLink, useLocation, useNavigate } from "react-router";
import {
  BarChart3,
  Bell,
  Bookmark,
  BriefcaseBusiness,
  Check,
  ChevronRight,
  Coins,
  Compass,
  Gamepad2,
  HandCoins,
  LayoutDashboard,
  Library,
  LogOut,
  MessageSquareText,
  MessagesSquare,
  PanelsTopLeft,
  Play,
  Plus,
  Repeat,
  Settings2,
  Shapes,
  ShieldCheck,
  Sparkles,
  UserRound,
  Users,
  Video,
} from "lucide-react";
import { toast } from "sonner";
import { trpc } from "@/providers/trpc";
import { useAuth } from "@/hooks/useAuth";
import { LOGIN_PATH } from "@/const";
import { BrandMark } from "@/components/BrandMark";
import { LoginDialog } from "@/components/LoginDialog";
import type { DevRoleKey } from "@/components/LocalAuthPanel";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";

const playerNav = [
  { to: "/", label: "高光刷流即玩", icon: Play, end: true },
  { to: "/coplay", label: "共创飞轮（三角色）", icon: Users },
  { to: "/discover", label: "全部游戏与应用", icon: Compass },
  { to: "/series", label: "系列宇宙", icon: Shapes },
  { to: "/library", label: "我的收藏", icon: Library },
  { to: "/interactions", label: "互动与订单", icon: MessageSquareText },
  { to: "/rewards", label: "非现金积分", icon: Coins },
  { to: "/brand", label: "IP 赛事与品牌联名", icon: BriefcaseBusiness },
];

const creatorNav = [
  { to: "/studio", label: "创作者中心", icon: LayoutDashboard, end: true },
  { to: "/studio/content", label: "内容生产与发行", icon: Video },
  { to: "/studio/business", label: "经营数据后台", icon: BarChart3 },
  { to: "/studio/revenue", label: "订单与分成", icon: HandCoins },
  { to: "/studio/interactions", label: "玩家在线互动", icon: MessagesSquare },
  { to: "/studio/analytics", label: "体验数据分析", icon: BarChart3 },
  { to: "/studio/collaborations", label: "品牌合作项目", icon: PanelsTopLeft },
];

const QUICK_SWITCH_ITEMS: Array<{
  key: DevRoleKey;
  label: string;
  email: string;
  icon: typeof UserRound;
}> = [
  { key: "player", label: "切换：普通试玩玩家", email: "player@arkhe.local", icon: UserRound },
  { key: "creator", label: "切换：独立创作者", email: "creator@arkhe.local", icon: Sparkles },
  { key: "admin", label: "切换：平台管理员", email: "admin@arkhe.local", icon: ShieldCheck },
];

function UserMenu({ isStage = false }: { isStage?: boolean }) {
  const { user, isLoading, logout } = useAuth();
  const navigate = useNavigate();
  const utils = trpc.useUtils();
  const [loginOpen, setLoginOpen] = useState(false);
  const devAccounts = trpc.auth.devAccounts.useQuery(undefined, { staleTime: 60_000 });
  const quickSwitch = trpc.auth.devQuickLogin.useMutation({
    onSuccess: async (res) => {
      await utils.invalidate();
      toast.success(`已切换身份为：${res.user.name}`);
    },
    onError: (err) => toast.error(err.message || "角色切换失败"),
  });

  if (isLoading) return <div className="skeleton size-9 rounded-full" aria-label="正在读取账户" />;
  if (!user) return <LoginDialog open={loginOpen} onOpenChange={setLoginOpen} />;

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger className="flex min-h-11 items-center gap-2 rounded-full outline-none">
          <Avatar
            className={cn(
              "size-9 rounded-[8px] border",
              isStage ? "border-white/20" : "border-[#E3DDD3]",
            )}
          >
            <AvatarFallback className="rounded-[8px] bg-[#FBE9DC] text-xs font-semibold text-[#A84910]">
              {(user.name || "源").slice(0, 1)}
            </AvatarFallback>
          </Avatar>
          <span
            className={cn(
              "hidden max-w-28 truncate text-sm font-medium xl:block",
              isStage ? "text-[#F5F3EE]" : "text-[#16161A]",
            )}
          >
            {user.name || "创作者"}
          </span>
        </DropdownMenuTrigger>
        <DropdownMenuContent
          align="end"
          className="w-64 rounded-[10px] border-[#E3DDD3] bg-[#FFFFFF] text-[#16161A] shadow-lg"
        >
          <DropdownMenuLabel>
            <span className="block truncate font-semibold text-[#16161A]">
              {user.name || "源创用户"}
            </span>
            {user.email && (
              <span className="mono mt-0.5 block truncate text-[10px] font-normal text-[#6E6F76]">
                {user.email}
              </span>
            )}
            <span className="mono mt-1 block text-[10px] font-semibold uppercase text-[#A84910]">
              {user.role === "admin" ? "平台管理员 (ADMIN)" : "创作者 / 共创玩家"}
            </span>
          </DropdownMenuLabel>
          <DropdownMenuSeparator />
          <DropdownMenuItem onClick={() => navigate("/coplay")}>
            <Users className="text-[#D96B27]" />
            共创飞轮三角色大厅
          </DropdownMenuItem>
          <DropdownMenuItem onClick={() => navigate("/library")}>
            <Bookmark />
            收藏与通知
          </DropdownMenuItem>
          <DropdownMenuItem onClick={() => navigate("/interactions")}>
            <MessageSquareText />
            互动与订单
          </DropdownMenuItem>
          <DropdownMenuItem onClick={() => navigate("/rewards")}>
            <Coins />
            非现金积分
          </DropdownMenuItem>
          <DropdownMenuItem onClick={() => navigate("/studio")}>
            <Settings2 />
            创作者中心
          </DropdownMenuItem>
          {user.role === "admin" && (
            <DropdownMenuItem onClick={() => navigate("/ops")}>
              <Gamepad2 />
              运营中枢
            </DropdownMenuItem>
          )}
          {devAccounts.data?.enabled && (
            <>
              <DropdownMenuSeparator />
              <DropdownMenuLabel className="mono text-[10px] uppercase tracking-wider text-[#6E6F76]">
                DEV / 一键切换体验角色
              </DropdownMenuLabel>
              {QUICK_SWITCH_ITEMS.map((item) => {
                const Icon = item.icon;
                const active = user.email === item.email;
                return (
                  <DropdownMenuItem
                    key={item.key}
                    disabled={quickSwitch.isPending}
                    onClick={() => quickSwitch.mutate({ role: item.key })}
                  >
                    <Icon className="text-[#D96B27]" />
                    <span className="flex-1 truncate">{item.label}</span>
                    {active && <Check className="size-3.5 text-[#1F8A5B]" />}
                  </DropdownMenuItem>
                );
              })}
              <DropdownMenuItem onClick={() => setLoginOpen(true)}>
                <Repeat />
                其他账号登录 / 注册
              </DropdownMenuItem>
            </>
          )}
          <DropdownMenuSeparator />
          <DropdownMenuItem onClick={() => void logout()}>
            <LogOut />
            退出登录
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <LoginDialog open={loginOpen} onOpenChange={setLoginOpen} showTrigger={false} />
    </>
  );
}

function Sidebar({ isStage }: { isStage: boolean }) {
  const { user } = useAuth();
  return (
    <aside
      className={cn(
        "fixed inset-y-0 left-0 z-40 hidden w-[268px] flex-col border-r lg:flex",
        isStage
          ? "border-white/10 bg-[#141417] text-[#F5F3EE]"
          : "border-[#E3DDD3] bg-[#F3EFE7] text-[#16161A]",
      )}
    >
      <div className="flex h-20 items-center px-6">
        <BrandMark surface={isStage ? "stage" : "paper"} />
      </div>
      <nav className="thin-scrollbar flex-1 overflow-y-auto px-3.5 pb-6" aria-label="主导航">
        <p
          className={cn(
            "mono px-3 pb-2.5 pt-3 text-[10px] tracking-[.16em]",
            isStage ? "text-[#8F8C84]" : "text-[#6E6F76]",
          )}
        >
          EXPLORE / 发现与共创
        </p>
        <div className="space-y-1">
          {playerNav.map((item) => (
            <SideLink key={item.to} {...item} isStage={isStage} />
          ))}
        </div>
        <p
          className={cn(
            "mono px-3 pb-2.5 pt-7 text-[10px] tracking-[.16em]",
            isStage ? "text-[#8F8C84]" : "text-[#6E6F76]",
          )}
        >
          CREATE / 创作者工坊
        </p>
        <div className="space-y-1">
          {creatorNav.map((item) => (
            <SideLink key={item.to} {...item} isStage={isStage} />
          ))}
        </div>
        {user?.role === "admin" && (
          <>
            <p
              className={cn(
                "mono px-3 pb-2.5 pt-7 text-[10px] tracking-[.16em]",
                isStage ? "text-[#8F8C84]" : "text-[#6E6F76]",
              )}
            >
              OPERATE / 平台
            </p>
            <SideLink to="/ops" label="运营中枢" icon={Gamepad2} isStage={isStage} />
          </>
        )}
        <Link
          to="/studio"
          className="mt-7 flex min-h-11 items-center justify-between rounded-[10px] bg-[#D96B27] px-4 py-2.5 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-[#C25B1B]"
        >
          <span className="flex items-center gap-2">
            <Plus className="size-4" />
            发布游戏或应用
          </span>
          <ChevronRight className="size-4" />
        </Link>
      </nav>
      <div
        className={cn(
          "border-t p-5",
          isStage ? "border-white/10" : "border-[#E3DDD3]",
        )}
      >
        <div
          className={cn(
            "mb-2.5 flex items-center gap-2 text-xs font-medium",
            isStage ? "text-[#D5D2C9]" : "text-[#55565E]",
          )}
        >
          <span className="live-dot size-2 rounded-full bg-[#1F8A5B]" />
          源创双态共创飞轮运行中
        </div>
        <p
          className={cn(
            "mono text-[9px] leading-5 tracking-[.08em]",
            isStage ? "text-[#8F8C84]" : "text-[#6E6F76]",
          )}
        >
          30S INSTANT TRIAL · 10000 BPS SPLIT
          <br />
          NATIVE 9:16 REEL · ZERO DOWNLOAD
        </p>
      </div>
    </aside>
  );
}

function SideLink({
  to,
  label,
  icon: Icon,
  end,
  isStage,
}: {
  to: string;
  label: string;
  icon: typeof Compass;
  end?: boolean;
  isStage: boolean;
}) {
  return (
    <NavLink
      to={to}
      end={end}
      className={({ isActive }) =>
        cn(
          "group flex h-10 items-center gap-3 rounded-[8px] px-3 text-sm transition-colors",
          isStage
            ? "text-[#B8B5AD] hover:bg-white/5 hover:text-[#F5F3EE]"
            : "text-[#55565E] hover:bg-[#E7E1D6]/70 hover:text-[#16161A]",
          isActive &&
            (isStage
              ? "bg-[#D96B27]/15 font-semibold text-[#F3A46F]"
              : "bg-[#FBE9DC] font-semibold text-[#A84910]"),
        )
      }
    >
      <Icon className="size-[17px]" strokeWidth={1.7} />
      <span className="truncate">{label}</span>
    </NavLink>
  );
}

const mobileNav = [
  { to: "/", label: "刷流", icon: Play },
  { to: "/coplay", label: "共创", icon: Users },
  { to: "/discover", label: "发现", icon: Compass },
  { to: "/studio", label: "创作", icon: Plus },
  { to: "/library", label: "收藏", icon: Bookmark },
];

export function AppShell({ children }: { children: ReactNode }) {
  const location = useLocation();
  const isStage = location.pathname.startsWith("/play/");

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: "instant" });
  }, [location.pathname]);

  useEffect(() => {
    const surface = isStage ? "stage" : "paper";
    document.documentElement.setAttribute("data-surface", surface);
    document.body.style.background = isStage ? "#111113" : "#FAF7F2";
    document.body.style.color = isStage ? "#F5F3EE" : "#16161A";
  }, [isStage]);

  return (
    <div
      data-surface={isStage ? "stage" : "paper"}
      className={cn(
        "min-h-screen",
        isStage ? "bg-[#111113] text-[#F5F3EE]" : "bg-[#FAF7F2] text-[#16161A]",
      )}
    >
      <Sidebar isStage={isStage} />
      <div className="min-h-screen lg:pl-[268px]">
        <header
          className={cn(
            "sticky top-0 z-40 flex h-16 items-center justify-between border-b px-4 backdrop-blur-md lg:h-[72px] lg:justify-end lg:px-10",
            isStage
              ? "border-white/10 bg-[#111113]/90 text-[#F5F3EE]"
              : "border-[#E3DDD3] bg-[#FAF7F2]/95 text-[#16161A]",
          )}
        >
          <div className="lg:hidden">
            <BrandMark compact surface={isStage ? "stage" : "paper"} />
          </div>
          <div
            className={cn(
              "hidden items-center gap-3 text-xs md:flex lg:mr-auto",
              isStage ? "text-[#B8B5AD]" : "text-[#55565E]",
            )}
          >
            <span
              className={cn(
                "mono rounded-[6px] px-2 py-0.5 text-[10px] font-semibold",
                isStage ? "bg-[#D96B27]/20 text-[#F3A46F]" : "bg-[#FBE9DC] text-[#A84910]",
              )}
            >
              源创 · ARKHE COPLAY
            </span>
            <span>刷到即玩 · 30s 免费试玩 · 三角色透明基点共创飞轮</span>
          </div>
          <div className="flex items-center gap-2.5">
            <Link
              to="/coplay"
              className={cn(
                "hidden h-9 items-center gap-1.5 rounded-[8px] border px-3 text-xs font-medium transition-colors sm:inline-flex",
                isStage
                  ? "border-white/15 bg-white/5 text-[#F5F3EE] hover:border-[#D96B27]"
                  : "border-[#E3DDD3] bg-[#FFFFFF] text-[#16161A] hover:border-[#D96B27] hover:text-[#A84910]",
              )}
            >
              <Users className="size-3.5 text-[#D96B27]" />
              共创飞轮
            </Link>
            <Link
              to="/library?tab=notifications"
              aria-label="查看通知"
              className={cn(
                "grid size-10 place-items-center rounded-[8px] transition-colors",
                isStage
                  ? "text-[#B8B5AD] hover:bg-white/10 hover:text-white"
                  : "text-[#55565E] hover:bg-[#E7E1D6]/70 hover:text-[#16161A]",
              )}
            >
              <Bell className="size-[18px]" />
            </Link>
            <UserMenu isStage={isStage} />
          </div>
        </header>
        <main className="min-h-[calc(100vh-4rem)] pb-20 lg:pb-0">{children}</main>
      </div>
      <nav
        className={cn(
          "safe-bottom fixed inset-x-0 bottom-0 z-40 grid grid-cols-5 border-t px-2 pt-2 backdrop-blur-lg lg:hidden",
          isStage
            ? "border-white/15 bg-[#141417]/95"
            : "border-[#E3DDD3] bg-[#FAF7F2]/95",
        )}
        aria-label="移动端导航"
      >
        {mobileNav.map((item) => (
          <NavLink
            key={item.to}
            to={item.to}
            className={({ isActive }) =>
              cn(
                "flex min-h-12 flex-col items-center justify-center gap-1 text-[10px]",
                isStage ? "text-[#B8B5AD]" : "text-[#6E6F76]",
                isActive && (isStage ? "font-semibold text-[#F3A46F]" : "font-semibold text-[#A84910]"),
              )
            }
          >
            <item.icon className="size-5" strokeWidth={1.7} />
            <span>{item.label}</span>
          </NavLink>
        ))}
      </nav>
    </div>
  );
}

export function RequireAuth({
  children,
  admin = false,
}: {
  children: ReactNode;
  admin?: boolean;
}) {
  const { user, isLoading } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  useEffect(() => {
    if (!isLoading && !user) {
      const target = `${location.pathname}${location.search}`;
      navigate(`${LOGIN_PATH}?redirect=${encodeURIComponent(target)}`, { replace: true });
    }
  }, [isLoading, user, navigate, location.pathname, location.search]);
  if (isLoading)
    return (
      <div className="page-wrap">
        <div className="skeleton h-8 w-48" />
        <div className="skeleton mt-10 h-72 w-full" />
      </div>
    );
  if (!user) return null;
  if (admin && user.role !== "admin")
    return (
      <div className="page-wrap">
        <p className="eyebrow">403 / PERMISSION</p>
        <h1 className="mt-4 text-3xl font-bold text-[#16161A]">这里仅限平台运营人员</h1>
        <p className="mt-4 text-[#55565E]">
          你的账号没有运营后台权限，可在右上角一键切换为平台管理员体验账号，或返回创作者中心。
        </p>
        <Button asChild className="mt-8">
          <Link to="/studio">返回创作者中心</Link>
        </Button>
      </div>
    );
  return children;
}
