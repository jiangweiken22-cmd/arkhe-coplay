import { useEffect } from "react";
import { Link, useNavigate, useSearchParams } from "react-router";
import { ArrowLeft, LogOut } from "lucide-react";
import { BrandMark } from "@/components/BrandMark";
import { LocalAuthPanel, type DevRoleKey } from "@/components/LocalAuthPanel";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/hooks/useAuth";

function resolveSafeRedirect(
  rawRedirect: string | null,
  role: "user" | "admin",
  roleKey?: DevRoleKey,
): string {
  if (rawRedirect && rawRedirect.startsWith("/") && !rawRedirect.startsWith("//")) {
    return rawRedirect;
  }
  if (roleKey === "admin" || role === "admin") return "/ops";
  if (roleKey === "creator") return "/studio";
  return "/";
}

export default function Login() {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const redirectParam = params.get("redirect");
  const { user, logout } = useAuth();

  useEffect(() => {
    document.title = "本地登录与体验角色切换｜源创 · ArkheCoplay";
    document.documentElement.setAttribute("data-surface", "paper");
  }, []);

  return (
    <div data-surface="paper" className="min-h-screen bg-[#FAF7F2] text-[#16161A]">
      <div className="mx-auto flex min-h-screen max-w-5xl flex-col justify-between px-5 py-8 sm:px-10">
        <header className="flex items-center justify-between border-b border-[#E3DDD3] pb-6">
          <BrandMark surface="paper" />
          <Button asChild variant="outline" size="sm" className="rounded-[8px]">
            <Link to="/">
              <ArrowLeft className="size-4" />
              返回高光刷流
            </Link>
          </Button>
        </header>

        <main className="my-10 grid items-start gap-10 lg:grid-cols-[0.9fr_1.1fr]">
          <section className="space-y-5">
            <p className="eyebrow">源创 · ARKHE COPLAY / LOCAL ACCESS</p>
            <h1 className="display-title text-4xl text-[#16161A] sm:text-5xl">
              本地直连登录，
              <br />
              零外部云依赖。
            </h1>
            <p className="text-sm leading-7 text-[#55565E]">
              当前工作区采用本地 SQLite 与 JWT Session Cookie 鉴权，不依赖任何第三方 OAuth 网关。你可以一键体验普通试玩玩家、独立创作者与平台管理员三种角色，畅享 30 秒试玩墙解锁、9:16 联名录屏发行与三角色共创飞轮。
            </p>
            {user && (
              <div className="rounded-[12px] border border-[#E3DDD3] bg-[#FFFFFF] p-4 shadow-xs">
                <p className="mono text-[10px] font-semibold uppercase text-[#A84910]">
                  CURRENT SESSION / 当前已登录
                </p>
                <p className="mt-1.5 text-sm font-semibold text-[#16161A]">
                  {user.name || "源创用户"}{" "}
                  <span className="mono text-xs font-normal text-[#6E6F76]">
                    ({user.email || user.unionId})
                  </span>
                </p>
                <div className="mt-3 flex flex-wrap gap-2">
                  <Button
                    size="sm"
                    className="rounded-[8px] bg-[#D96B27] text-white hover:bg-[#C25B1B]"
                    onClick={() =>
                      navigate(resolveSafeRedirect(redirectParam, user.role))
                    }
                  >
                    继续前往目标页
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    className="rounded-[8px]"
                    onClick={() => void logout()}
                  >
                    <LogOut className="size-3.5" />
                    退出当前会话
                  </Button>
                </div>
              </div>
            )}
          </section>

          <section className="rounded-[14px] border border-[#E3DDD3] bg-[#FFFFFF] p-6 shadow-xs sm:p-8">
            <LocalAuthPanel
              onSuccess={(role, roleKey) => {
                navigate(resolveSafeRedirect(redirectParam, role, roleKey), {
                  replace: true,
                });
              }}
            />
          </section>
        </main>

        <footer className="border-t border-[#E3DDD3] pt-5 text-xs text-[#6E6F76]">
          <span className="mono">
            源创 · ARKHE COPLAY · LOCAL SQLITE + LOCAL_FS STORAGE · ZERO-SANDBOX BOOT
          </span>
        </footer>
      </div>
    </div>
  );
}
