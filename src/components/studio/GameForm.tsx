import { useState, type FormEvent } from "react";
import { GENRES } from "@contracts/domain";
import type { StudioGame, StudioSeries } from "@/lib/types";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";

export type GameFormValues = {
  contentKind: "game" | "application";
  title: string; tagline: string; description: string; genre: string; tags: string; engine: string;
  seriesId: number | null; episodeNo: number; durationMinutes: number;
  orientation: "any" | "portrait" | "landscape"; controls: string; rightsDeclared: boolean;
};

export function GameForm({ game, series, onSubmit, pending, submitLabel = "保存作品" }: { game?: StudioGame; series: StudioSeries[]; onSubmit: (values: GameFormValues) => void | Promise<void>; pending?: boolean; submitLabel?: string }) {
  const [form, setForm] = useState({
    contentKind: (game?.contentKind ?? "game") as "game" | "application",
    title: game?.title ?? "", tagline: game?.tagline ?? "", description: game?.description ?? "", genre: game?.genre ?? "脑洞", tags: game?.tags ?? "", engine: game?.engine ?? "HTML5",
    seriesId: game?.seriesId ? String(game.seriesId) : "none", episodeNo: game?.episodeNo ?? 1, durationMinutes: game?.durationMinutes ?? 5,
    orientation: game?.orientation ?? "any", controls: game?.controls ?? "触屏 / 鼠标", rightsDeclared: game?.rightsDeclared ?? false,
  });
  const update = <K extends keyof typeof form>(key: K, value: (typeof form)[K]) => setForm(current => ({ ...current, [key]: value }));
  const submit = (event: FormEvent) => { event.preventDefault(); void onSubmit({ ...form, seriesId: form.seriesId === "none" ? null : Number(form.seriesId), orientation: form.orientation as GameFormValues["orientation"] }); };
  return <form onSubmit={submit} className="space-y-6">
    <Field label="作品品类" required hint="游戏与应用共用发布、审核和真实体验统计"><Select value={form.contentKind} onValueChange={value => update("contentKind", value as "game" | "application")}><SelectTrigger className="w-full rounded-none"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="game">游戏 · 有明确玩法与胜负／完赛</SelectItem><SelectItem value="application">应用 · 能完成一个真实任务</SelectItem></SelectContent></Select></Field>
    <div className="grid gap-5 sm:grid-cols-2"><Field label="作品名称" required><Input required minLength={2} maxLength={120} value={form.title} onChange={e => update("title", e.target.value)} placeholder="让用户一眼记住的名字" className="rounded-none" /></Field><Field label="一句话卖点" required><Input required minLength={4} maxLength={180} value={form.tagline} onChange={e => update("tagline", e.target.value)} placeholder="例如：30 秒逃出周报地狱" className="rounded-none" /></Field></div>
    <Field label={form.contentKind === "application" ? "任务与使用介绍" : "玩法与故事介绍"} required hint={`${form.description.length}/8000`}><Textarea required minLength={20} value={form.description} onChange={e => update("description", e.target.value)} className="min-h-36 rounded-none" placeholder={form.contentKind === "application" ? "说明用户可以完成的真实任务、操作步骤、完成条件和数据保存方式……（至少 20 字）" : "说明核心玩法、胜负条件、角色背景和希望玩家感受到什么……（至少 20 字）"} /></Field>
    <div className="grid gap-5 sm:grid-cols-2"><Field label="内容类型" required><Select value={form.genre} onValueChange={value => update("genre", value)}><SelectTrigger className="w-full rounded-none"><SelectValue /></SelectTrigger><SelectContent>{GENRES.map(genre => <SelectItem key={genre} value={genre}>{genre}</SelectItem>)}</SelectContent></Select></Field><Field label="标签" hint="用逗号分隔"><Input value={form.tags} onChange={e => update("tags", e.target.value)} placeholder="职场，解压，30 秒" className="rounded-none" /></Field></div>
    <div className="grid gap-5 sm:grid-cols-2"><Field label="所属系列"><Select value={form.seriesId} onValueChange={value => update("seriesId", value)}><SelectTrigger className="w-full rounded-none"><SelectValue placeholder="独立作品，暂不加入系列" /></SelectTrigger><SelectContent><SelectItem value="none">独立作品，暂不加入系列</SelectItem>{series.map(item => <SelectItem key={item.id} value={String(item.id)}>{item.title}</SelectItem>)}</SelectContent></Select></Field><Field label="集数"><Input type="number" min={1} max={999} value={form.episodeNo} onChange={e => update("episodeNo", Number(e.target.value))} className="rounded-none" /></Field></div>
    <div className="grid gap-5 sm:grid-cols-3"><Field label="引擎 / 技术"><Input required minLength={2} list="engine-options" value={form.engine} onChange={e => update("engine", e.target.value)} className="rounded-none" /><datalist id="engine-options"><option value="Canvas / HTML5" /><option value="DOM / JavaScript" /><option value="Three.js / WebGL2" /><option value="WebGL2" /><option value="WebGPU" /></datalist></Field><Field label={form.contentKind === "application" ? "预计单次使用（分钟）" : "预计单局（分钟）"}><Input type="number" min={1} max={120} value={form.durationMinutes} onChange={e => update("durationMinutes", Number(e.target.value))} className="rounded-none" /></Field><Field label="屏幕方向"><Select value={form.orientation} onValueChange={value => update("orientation", value as typeof form.orientation)}><SelectTrigger className="w-full rounded-none"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="any">横竖屏均可</SelectItem><SelectItem value="portrait">竖屏优先</SelectItem><SelectItem value="landscape">横屏优先</SelectItem></SelectContent></Select></Field></div>
    <Field label="操作方式" required><Input required minLength={2} value={form.controls} onChange={e => update("controls", e.target.value)} placeholder="触屏 / 鼠标 / 方向键" className="rounded-none" /></Field>
    <label className="flex cursor-pointer items-start gap-3 border border-[#333] bg-[#0c0c0c] p-4"><Checkbox checked={form.rightsDeclared} onCheckedChange={checked => update("rightsDeclared", checked === true)} className="mt-0.5" required /><span className="text-xs leading-6 text-neutral-400">我确认拥有或已获授权使用本作品中的代码、角色、美术、字体、音乐和其他素材；理解平台会进行权属核查，并愿意配合补充证明。</span></label>
    <Button type="submit" className="w-full rounded-none" disabled={pending || !form.rightsDeclared}>{pending ? "正在保存……" : submitLabel}</Button>
  </form>;
}
function Field({ label, required, hint, children }: { label: string; required?: boolean; hint?: string; children: React.ReactNode }) { return <Label className="block text-xs text-neutral-400"><span className="mb-2 flex items-center justify-between gap-2"><span>{label}{required && <span className="ml-1 text-[#ee9833]">*</span>}</span>{hint && <span className="mono text-[9px] text-neutral-600">{hint}</span>}</span>{children}</Label>; }
