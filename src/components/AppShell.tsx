import { useEffect, useState, type ReactNode } from "react";
import { Link, NavLink, useLocation, useNavigate } from "react-router";
import {
  BarChart3, Bell, Bookmark, BriefcaseBusiness, Check, ChevronRight, Coins, Compass, Gamepad2,
  HandCoins, LayoutDashboard, Library, LogOut, MessageSquareText, MessagesSquare,
  PanelsTopLeft, Play, Plus, Repeat, Settings2, Shapes, ShieldCheck, Sparkles, UserRound, Video,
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
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel,
  DropdownMenuSeparator, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";

const playerNav = [
  { to: "/", label: "滑动发现", icon: Play, end: true },
  { to: "/discover", label: "全部游戏与应用", icon: Compass },
  { to: "/series", label: "系列宇宙", icon: Shapes },
  { to: "/library", label: "我的收藏", icon: Library },
  { to: "/interactions", label: "互动与订单", icon: MessageSquareText },
  { to: "/rewards", label: "非现金积分", icon: Coins },
  { to: "/brand", label: "品牌互动合作", icon: BriefcaseBusiness },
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

const QUICK_SWITCH_ITEMS: Array<{ key: DevRoleKey; label: string; email: string; icon: typeof UserRound }> = [
  { key: "player", label: "切换：普通试玩玩家", email: "player@arkhe.local", icon: UserRound },
  { key: "creator", label: "切换：独立创作者", email: "creator@arkhe.local", icon: Sparkles },
  { key: "admin", label: "切换：平台管理员", email: "admin@arkhe.local", icon: ShieldCheck },
];

function UserMenu() {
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
          <Avatar className="size-9 rounded-[3px] border border-[#333]">
            <AvatarFallback className="rounded-[3px] bg-[#1c1c1c] text-xs text-[#ee9833]">{(user.name || "A").slice(0, 1)}</AvatarFallback>
          </Avatar>
          <span className="hidden max-w-28 truncate text-sm xl:block">{user.name || "创作者"}</span>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-64 border-[#333] bg-[#111]">
          <DropdownMenuLabel>
            <span className="block truncate">{user.name || "Arkhe 用户"}</span>
            {user.email && <span className="mono mt-0.5 block truncate text-[10px] font-normal text-neutral-400">{user.email}</span>}
            <span className="mono mt-1 block text-[10px] font-normal uppercase text-[#ee9833]">{user.role === "admin" ? "平台管理员 (ADMIN)" : "创作者 / 玩家"}</span>
          </DropdownMenuLabel>
          <DropdownMenuSeparator />
          <DropdownMenuItem onClick={() => navigate("/library")}><Bookmark />收藏与通知</DropdownMenuItem>
          <DropdownMenuItem onClick={() => navigate("/interactions")}><MessageSquareText />互动与订单</DropdownMenuItem>
          <DropdownMenuItem onClick={() => navigate("/rewards")}><Coins />非现金积分</DropdownMenuItem>
          <DropdownMenuItem onClick={() => navigate("/studio")}><Settings2 />创作者中心</DropdownMenuItem>
          {user.role === "admin" && <DropdownMenuItem onClick={() => navigate("/ops")}><Gamepad2 />运营中枢</DropdownMenuItem>}
          {devAccounts.data?.enabled && (
            <>
              <DropdownMenuSeparator />
              <DropdownMenuLabel className="mono text-[10px] uppercase tracking-wider text-neutral-500">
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
                    <Icon className="text-[#ee9833]" />
                    <span className="flex-1 truncate">{item.label}</span>
                    {active && <Check className="size-3.5 text-[#ee9833]" />}
                  </DropdownMenuItem>
                );
              })}
              <DropdownMenuItem onClick={() => setLoginOpen(true)}>
                <Repeat />其他账号登录 / 注册
              </DropdownMenuItem>
            </>
          )}
          <DropdownMenuSeparator />
          <DropdownMenuItem onClick={() => void logout()}><LogOut />退出登录</DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <LoginDialog open={loginOpen} onOpenChange={setLoginOpen} showTrigger={false} />
    </>
  );
}

function Sidebar() {
  const { user } = useAuth();
  return (
    <aside className="fixed inset-y-0 left-0 z-40 hidden w-[272px] flex-col border-r border-[#242424] bg-[#0d0d0d] lg:flex">
      <div className="flex h-24 items-center px-7"><BrandMark /></div>
      <nav className="thin-scrollbar flex-1 overflow-y-auto px-4 pb-8" aria-label="主导航">
        <p className="mono px-3 pb-3 pt-4 text-[10px] tracking-[.18em] text-neutral-600">EXPLORE / 发现</p>
        <div className="space-y-1">{playerNav.map(item => <SideLink key={item.to} {...item} />)}</div>
        <p className="mono px-3 pb-3 pt-8 text-[10px] tracking-[.18em] text-neutral-600">CREATE / 创作者</p>
        <div className="space-y-1">{creatorNav.map(item => <SideLink key={item.to} {...item} />)}</div>
        {user?.role === "admin" && <><p className="mono px-3 pb-3 pt-8 text-[10px] tracking-[.18em] text-neutral-600">OPERATE / 平台</p><SideLink to="/ops" label="运营中枢" icon={Gamepad2} /></>}
        <Link to="/studio" className="mt-8 flex min-h-11 items-center justify-between border border-[#ee9833] bg-[#ee9833] px-4 py-3 text-sm font-semibold text-black transition-colors hover:bg-[#f3ac55]">
          <span className="flex items-center gap-2"><Plus className="size-4" />发布游戏或应用</span><ChevronRight className="size-4" />
        </Link>
      </nav>
      <div className="border-t border-[#242424] p-6">
        <div className="mb-4 flex items-center gap-2 text-xs text-neutral-400"><span className="live-dot size-1.5 rounded-full bg-[#ee9833]" />开放体验区运行中</div>
        <p className="mono text-[9px] leading-5 tracking-[.1em] text-neutral-600">GAMES + APPS · NO DOWNLOAD<br />NO PAYMENT · NO WALLET</p>
      </div>
    </aside>
  );
}

function SideLink({ to, label, icon: Icon, end }: { to: string; label: string; icon: typeof Compass; end?: boolean }) {
  return <NavLink to={to} end={end} className={({ isActive }) => cn("group flex h-11 items-center gap-3 rounded-[3px] px-3 text-sm text-neutral-400 transition-colors hover:bg-[#181818] hover:text-white", isActive && "bg-[#1b1b1b] font-medium text-[#ee9833]")}><Icon className="size-[18px]" strokeWidth={1.6} /><span>{label}</span></NavLink>;
}

const mobileNav = [
  { to: "/", label: "发现", icon: Play },
  { to: "/discover", label: "全部", icon: Compass },
  { to: "/series", label: "系列", icon: Shapes },
  { to: "/studio", label: "创作", icon: Plus },
  { to: "/library", label: "收藏", icon: Bookmark },
];

export function AppShell({ children }: { children: ReactNode }) {
  const location = useLocation();
  useEffect(() => { window.scrollTo({ top: 0, behavior: "instant" }); }, [location.pathname]);
  return (
    <div className="min-h-screen bg-[#0a0a0a]">
      <Sidebar />
      <div className="min-h-screen lg:pl-[272px]">
        <header className="sticky top-0 z-40 flex h-16 items-center justify-between border-b border-[#242424] bg-[#0a0a0a]/95 px-4 backdrop-blur-md lg:h-20 lg:justify-end lg:px-10">
          <div className="lg:hidden"><BrandMark compact /></div>
          <div className="hidden items-center gap-3 text-xs text-neutral-500 md:flex lg:mr-auto"><span className="mono text-[#ee9833]">ARKHE COPLAY / 01</span><span>滑动发现，亲手体验每一款游戏与应用</span></div>
          <div className="flex items-center gap-3"><Link to="/library?tab=notifications" aria-label="查看通知" className="grid size-11 place-items-center text-neutral-400 hover:text-white"><Bell className="size-[18px]" /></Link><UserMenu /></div>
        </header>
        <main className="min-h-[calc(100vh-4rem)] pb-20 lg:pb-0">{children}</main>
      </div>
      <nav className="safe-bottom fixed inset-x-0 bottom-0 z-40 grid grid-cols-5 border-t border-[#2b2b2b] bg-[#0d0d0d]/97 px-2 pt-2 backdrop-blur-lg lg:hidden" aria-label="移动端导航">
        {mobileNav.map(item => <NavLink key={item.to} to={item.to} className={({ isActive }) => cn("flex min-h-12 flex-col items-center justify-center gap-1 text-[10px] text-neutral-500", isActive && "text-[#ee9833]")}><item.icon className="size-5" strokeWidth={1.7} /><span>{item.label}</span></NavLink>)}
      </nav>
    </div>
  );
}

export function RequireAuth({ children, admin = false }: { children: ReactNode; admin?: boolean }) {
  const { user, isLoading } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  useEffect(() => {
    if (!isLoading && !user) {
      const target = `${location.pathname}${location.search}`;
      navigate(`${LOGIN_PATH}?redirect=${encodeURIComponent(target)}`, { replace: true });
    }
  }, [isLoading, user, navigate, location.pathname, location.search]);
  if (isLoading) return <div className="page-wrap"><div className="skeleton h-8 w-48" /><div className="skeleton mt-10 h-72 w-full" /></div>;
  if (!user) return null;
  if (admin && user.role !== "admin") return <div className="page-wrap"><p className="eyebrow">403 / PERMISSION</p><h1 className="mt-4 text-3xl font-bold">这里仅限平台运营人员</h1><p className="mt-4 text-neutral-400">你的账号没有运营后台权限，可在右上角一键切换为平台管理员体验账号，或返回创作者中心。</p><Button asChild className="mt-8"><Link to="/studio">返回创作者中心</Link></Button></div>;
  return children;
}
