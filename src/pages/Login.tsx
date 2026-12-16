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
    document.title = "本地登录与体验角色切换｜Arkhe Coplay";
  }, []);

  return (
    <div className="min-h-screen bg-[#0a0a0a] text-neutral-100">
      <div className="mx-auto flex min-h-screen max-w-5xl flex-col justify-between px-5 py-8 sm:px-10">
        <header className="flex items-center justify-between border-b border-[#242424] pb-6">
          <BrandMark />
          <Button asChild variant="outline" size="sm" className="rounded-none">
            <Link to="/">
              <ArrowLeft className="size-4" />
              返回发现流
            </Link>
          </Button>
        </header>

        <main className="my-10 grid items-start gap-10 lg:grid-cols-[0.9fr_1.1fr]">
          <section className="space-y-5">
            <p className="eyebrow">ARKHE COPLAY / LOCAL ACCESS</p>
            <h1 className="display-title text-4xl sm:text-5xl">
              本地直连登录，
              <br />
              零外部云依赖。
            </h1>
            <p className="text-sm leading-7 text-neutral-400">
              当前工作区采用本地 SQLite 与 JWT Session Cookie 鉴权，不依赖任何第三方 OAuth 网关。你可以一键体验三种核心平台角色，或直接注册新的本地邮箱账号。
            </p>
            {user && (
              <div className="border border-[#303030] bg-[#111] p-4">
                <p className="mono text-[10px] uppercase text-[#ee9833]">
                  CURRENT SESSION / 当前已登录
                </p>
                <p className="mt-1.5 text-sm font-semibold">
                  {user.name || "Arkhe 用户"}{" "}
                  <span className="mono text-xs text-neutral-400">
                    ({user.email || user.unionId})
                  </span>
                </p>
                <div className="mt-3 flex flex-wrap gap-2">
                  <Button
                    size="sm"
                    className="rounded-none"
                    onClick={() =>
                      navigate(resolveSafeRedirect(redirectParam, user.role))
                    }
                  >
                    继续前往目标页
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    className="rounded-none"
                    onClick={() => void logout()}
                  >
                    <LogOut className="size-3.5" />
                    退出当前会话
                  </Button>
                </div>
              </div>
            )}
          </section>

          <section className="border border-[#303030] bg-[#0f0f0f] p-6 sm:p-8">
            <LocalAuthPanel
              onSuccess={(role, roleKey) => {
                navigate(resolveSafeRedirect(redirectParam, role, roleKey), {
                  replace: true,
                });
              }}
            />
          </section>
        </main>

        <footer className="border-t border-[#242424] pt-5 text-xs text-neutral-600">
          <span className="mono">
            LOCAL SQLITE + LOCAL_FS STORAGE · 127.0.0.1 ZERO-SANDBOX BOOT
          </span>
        </footer>
      </div>
    </div>
  );
}
