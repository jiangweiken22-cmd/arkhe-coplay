import { useDeferredValue, useEffect, useState } from "react";
import { useSearchParams } from "react-router";
import { Search, SlidersHorizontal, X } from "lucide-react";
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
  useEffect(() => { document.title = "发现游戏与应用｜Arkhe Coplay"; }, []);
  const update = (key: string, value: string) => {
    const next = new URLSearchParams(params);
    if (value && value !== "全部" && value !== "all" && !(key === "sort" && value === "new")) next.set(key, value);
    else next.delete(key);
    setParams(next, { replace: true });
  };
  const reset = () => { setSearch(""); setParams({}, { replace: true }); };
  const filtered = Boolean(search || genre !== "全部" || sort !== "new" || kind !== "all");
  return (
    <div className="page-wrap">
      <PageHeading eyebrow="DISCOVER / 开放体验区" title="下一款想玩的，下一个要用的。" description="游戏与应用都由创作者上传并经平台审核。点开即体验，没有下载、充值或隐藏付费。" />
      <div className="sticky top-16 z-30 -mx-4 border-b border-[#292929] bg-[#0a0a0a]/96 px-4 py-5 backdrop-blur-md lg:top-20 lg:-mx-12 lg:px-12">
        <div className="mx-auto flex max-w-[1500px] flex-col gap-4 md:flex-row">
          <label className="relative flex-1">
            <span className="sr-only">搜索作品、创作者或标签</span>
            <Search className="absolute left-4 top-1/2 size-4 -translate-y-1/2 text-neutral-500" />
            <Input value={search} onChange={event => { setSearch(event.target.value); update("q", event.target.value); }} placeholder="搜索游戏、应用或标签……" className="h-12 rounded-none border-[#333] bg-[#111] pl-11 pr-10 text-base" />
            {search && <button onClick={() => { setSearch(""); update("q", ""); }} className="absolute right-3 top-1/2 -translate-y-1/2 p-2 text-neutral-500 hover:text-white" aria-label="清空搜索"><X className="size-4" /></button>}
          </label>
          <Select value={sort} onValueChange={value => update("sort", value)}>
            <SelectTrigger className="h-12 w-full rounded-none border-[#333] bg-[#111] md:w-44"><SlidersHorizontal className="size-4" /><SelectValue /></SelectTrigger>
            <SelectContent><SelectItem value="new">最新上架</SelectItem><SelectItem value="hot">体验热度</SelectItem><SelectItem value="rating">用户评分</SelectItem></SelectContent>
          </Select>
        </div>
        <div className="mx-auto mt-4 flex max-w-[1500px] gap-2" aria-label="作品品类">
          {contentKinds.map(item => <button key={item.id} onClick={() => update("kind", item.id)} className={cn("min-h-10 border px-4 py-2 text-xs transition-colors", kind === item.id ? "border-[#ee9833] bg-[#ee9833] font-semibold text-black" : "border-[#333] text-neutral-400 hover:border-neutral-500 hover:text-white")} aria-pressed={kind === item.id}>{item.label}</button>)}
        </div>
        <div className="no-scrollbar mx-auto mt-3 flex max-w-[1500px] gap-2 overflow-x-auto pb-1" aria-label="作品题材">
          {["全部", ...GENRES].map(item => <button key={item} onClick={() => update("genre", item)} className={cn("min-h-10 shrink-0 border px-4 py-2 text-xs transition-colors", genre === item ? "border-neutral-200 bg-neutral-200 font-semibold text-black" : "border-[#333] text-neutral-400 hover:border-neutral-500 hover:text-white")} aria-pressed={genre === item}>{item}</button>)}
        </div>
      </div>
      <div className="mt-8">
        <div className="mb-6 flex items-center justify-between">
          <p className="mono text-[10px] uppercase tracking-[.12em] text-neutral-500">{query.isLoading ? "正在搜索" : `${query.data?.length ?? 0} 款可体验作品`}</p>
          {filtered && <Button variant="ghost" size="sm" onClick={reset}>重置筛选<X /></Button>}
        </div>
        {query.isLoading ? <LoadingGrid /> : query.error ? <ErrorState message={query.error.message} retry={() => void query.refetch()} /> : query.data?.length ? <div className="grid gap-x-5 gap-y-10 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">{query.data.map((game, index) => <GameCard key={game.id} game={game} index={index} />)}</div> : <EmptyState title="没有找到符合条件的作品" description="换个关键词、品类或题材试试。新游戏和应用通过审核后会自动出现在这里。" />}
      </div>
    </div>
  );
}
