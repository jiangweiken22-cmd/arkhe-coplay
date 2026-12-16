import { useDeferredValue, useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router";
import { Search, SlidersHorizontal, Users, X } from "lucide-react";
import { trpc } from "@/providers/trpc";
import { GameCard } from "@/components/GameCard";
import { EmptyState, ErrorState, LoadingGrid, PageHeading } from "@/components/PageStates";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Button } from "@/components/ui/button";
import { GENRES } from "@contracts/domain";
import { cn } from "@/lib/utils";

const contentKinds = [
  { id: "all", label: "全部作品" },
  { id: "game", label: "游戏" },
  { id: "application", label: "应用" },
] as const;

export default function Discover() {
  const [params, setParams] = useSearchParams();
  const [search, setSearch] = useState(params.get("q") ?? "");
  const deferredSearch = useDeferredValue(search);
  const genre = params.get("genre") ?? "全部";
  const sort = (params.get("sort") ?? "new") as "hot" | "new" | "rating";
  const kindParam = params.get("kind");
  const kind = kindParam === "game" || kindParam === "application" ? kindParam : "all";
  const query = trpc.catalog.list.useQuery({
    q: deferredSearch.trim() || undefined,
    genre: genre === "全部" ? undefined : genre,
    kind: kind === "all" ? undefined : kind,
    sort,
  });

  useEffect(() => {
    document.title = "发现游戏与应用｜源创 · ArkheCoplay";
  }, []);

  const update = (key: string, value: string) => {
    const next = new URLSearchParams(params);
    if (value && value !== "全部" && value !== "all" && !(key === "sort" && value === "new")) {
      next.set(key, value);
    } else {
      next.delete(key);
    }
    setParams(next, { replace: true });
  };
  const reset = () => {
    setSearch("");
    setParams({}, { replace: true });
  };
  const filtered = Boolean(search || genre !== "全部" || sort !== "new" || kind !== "all");

  return (
    <div className="page-wrap">
      <PageHeading
        eyebrow="DISCOVER / 源创开放体验库"
        title="下一款想玩的，下一个要用的。"
        description="每款游戏与微应用均在浏览器沙箱零下载运行，支持 30 秒免费试玩、单作微付费或 Coplay Pass 畅玩，以及透明 10000 基点三角色共创。"
        action={
          <Button asChild className="rounded-[10px] bg-[#D96B27] text-white hover:bg-[#C25B1B]">
            <Link to="/coplay">
              <Users className="size-4" />
              进入共创飞轮大厅
            </Link>
          </Button>
        }
      />

      <div className="sticky top-16 z-30 -mx-4 border-b border-[#E3DDD3] bg-[#FAF7F2]/95 px-4 py-4 backdrop-blur-md lg:top-[72px] lg:-mx-11 lg:px-11">
        <div className="mx-auto flex max-w-[1500px] flex-col gap-3 md:flex-row">
          <label className="relative flex-1">
            <span className="sr-only">搜索作品、创作者或标签</span>
            <Search className="absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-[#6E6F76]" />
            <Input
              value={search}
              onChange={(event) => {
                setSearch(event.target.value);
                update("q", event.target.value);
              }}
              placeholder="搜索游戏、微应用、创作者或标签……"
              className="h-11 rounded-[10px] border-[#C9C2B6] bg-[#FFFFFF] pl-10 pr-10 text-sm text-[#16161A]"
            />
            {search && (
              <button
                onClick={() => {
                  setSearch("");
                  update("q", "");
                }}
                className="absolute right-3 top-1/2 -translate-y-1/2 p-1.5 text-[#6E6F76] hover:text-[#16161A]"
                aria-label="清空搜索"
              >
                <X className="size-4" />
              </button>
            )}
          </label>
          <Select value={sort} onValueChange={(value) => update("sort", value)}>
            <SelectTrigger className="h-11 w-full rounded-[10px] border-[#C9C2B6] bg-[#FFFFFF] text-[#16161A] md:w-44">
              <SlidersHorizontal className="size-4 text-[#6E6F76]" />
              <SelectValue />
            </SelectTrigger>
            <SelectContent className="rounded-[10px] border-[#E3DDD3] bg-[#FFFFFF]">
              <SelectItem value="new">最新上架</SelectItem>
              <SelectItem value="hot">体验热度</SelectItem>
              <SelectItem value="rating">用户评分</SelectItem>
            </SelectContent>
          </Select>
        </div>

        <div className="mx-auto mt-3.5 flex max-w-[1500px] flex-wrap items-center gap-2" aria-label="作品品类">
          {contentKinds.map((item) => (
            <button
              key={item.id}
              onClick={() => update("kind", item.id)}
              className={cn(
                "min-h-9 rounded-[8px] border px-4 py-1.5 text-xs font-medium transition-colors",
                kind === item.id
                  ? "border-[#D96B27] bg-[#D96B27] font-semibold text-white"
                  : "border-[#E3DDD3] bg-[#FFFFFF] text-[#55565E] hover:border-[#C9C2B6] hover:text-[#16161A]",
              )}
              aria-pressed={kind === item.id}
            >
              {item.label}
            </button>
          ))}
        </div>

        <div className="no-scrollbar mx-auto mt-2.5 flex max-w-[1500px] gap-2 overflow-x-auto pb-1" aria-label="作品题材">
          {["全部", ...GENRES].map((item) => (
            <button
              key={item}
              onClick={() => update("genre", item)}
              className={cn(
                "min-h-9 shrink-0 rounded-[8px] border px-3.5 py-1.5 text-xs transition-colors",
                genre === item
                  ? "border-[#16161A] bg-[#16161A] font-semibold text-white"
                  : "border-[#E3DDD3] bg-[#F2EDE4]/70 text-[#55565E] hover:border-[#C9C2B6] hover:text-[#16161A]",
              )}
              aria-pressed={genre === item}
            >
              {item}
            </button>
          ))}
        </div>
      </div>

      <div className="mt-8">
        <div className="mb-6 flex items-center justify-between">
          <p className="mono text-[11px] uppercase tracking-[.12em] text-[#6E6F76]">
            {query.isLoading ? "正在搜索" : `${query.data?.length ?? 0} 款可即点即玩作品`}
          </p>
          {filtered && (
            <Button variant="ghost" size="sm" onClick={reset}>
              重置筛选
              <X />
            </Button>
          )}
        </div>
        {query.isLoading ? (
          <LoadingGrid />
        ) : query.error ? (
          <ErrorState message={query.error.message} retry={() => void query.refetch()} />
        ) : query.data?.length ? (
          <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
            {query.data.map((game, index) => (
              <GameCard key={game.id} game={game} index={index} />
            ))}
          </div>
        ) : (
          <EmptyState
            title="没有找到符合条件的作品"
            description="换个关键词、品类或题材试试。新游戏和应用通过审核后会自动出现在这里。"
          />
        )}
      </div>
    </div>
  );
}
