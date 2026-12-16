import { useEffect, useRef, useState } from "react";
import { Edit3, ImagePlus, LoaderCircle, Plus, Shapes } from "lucide-react";
import { toast } from "sonner";
import { trpc } from "@/providers/trpc";
import { EmptyState, ErrorState, LoadingBlock, PageHeading } from "@/components/PageStates";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { uploadAsset } from "@/lib/upload";

export default function SeriesManager() {
  const query = trpc.creator.mySeries.useQuery();
  const [open, setOpen] = useState(false);
  const [editingId, setEditingId] = useState<number | undefined>();
  const [form, setForm] = useState({ title: "", characterName: "", logline: "", description: "" });
  const [uploadingId, setUploadingId] = useState<number | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const targetSeries = useRef<number | null>(null);
  const done = async (message: string) => { await query.refetch(); setOpen(false); toast.success(message); };
  const create = trpc.creator.createSeries.useMutation({ onSuccess: () => void done("系列已创建，可以上传封面并关联作品"), onError: error => toast.error(error.message) });
  const update = trpc.creator.updateSeries.useMutation({ onSuccess: () => void done("系列信息已保存"), onError: error => toast.error(error.message) });
  useEffect(() => { document.title = "系列与角色｜Arkhe Coplay创作者中心"; }, []);
  const edit = (id?: number) => { const item = query.data?.find(row => row.id === id); setEditingId(id); setForm(item ? { title: item.title, characterName: item.characterName || "", logline: item.logline, description: item.description || "" } : { title: "", characterName: "", logline: "", description: "" }); setOpen(true); };
  const uploadCover = async (file?: File) => {
    const seriesId = targetSeries.current;
    if (!file || !seriesId) return;
    setUploadingId(seriesId);
    try { const uploaded = await uploadAsset({ file, kind: "cover", seriesId }); await update.mutateAsync({ id: seriesId, coverKey: uploaded.key }); setOpen(false); }
    catch (error) { toast.error(error instanceof Error ? error.message : "封面上传失败"); }
    finally { setUploadingId(null); if (fileInput.current) fileInput.current.value = ""; }
  };
  return <div className="page-wrap"><PageHeading eyebrow="SERIES BUILDER / 系列资产" title="让角色有连续的人生。" description="系列是轻 IP 的基本单元：固定角色、清晰的一句话设定、连续作品和封面资产。保存后可回到作品编辑页关联集数。" action={<Button onClick={() => edit()}><Plus />创建系列</Button>} />
    <div className="mt-10">{query.isLoading ? <LoadingBlock /> : query.error ? <ErrorState message={query.error.message} retry={() => void query.refetch()} /> : query.data?.length ? <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">{query.data.map(item => <article key={item.id} className="border border-[#303030] bg-[#101010]"><div className="relative aspect-[16/10] overflow-hidden bg-[#171717]">{item.coverUrl ? <img src={item.coverUrl} alt={`${item.title}封面`} className="h-full w-full object-cover" /> : <div className="grid-texture grid h-full place-items-center"><Shapes className="size-9 text-neutral-700" /></div>}{uploadingId === item.id && <div className="absolute inset-0 grid place-items-center bg-black/75"><LoaderCircle className="size-6 animate-spin text-[#ee9833]" /></div>}<span className="mono absolute left-4 top-4 bg-black/75 px-2 py-1 text-[9px] text-[#ee9833]">SERIES / {item.id}</span></div><div className="p-5"><p className="mono text-[10px] text-[#ee9833]">{item.characterName || "尚未设定角色"}</p><h2 className="mt-3 text-xl font-bold">{item.title}</h2><p className="mt-2 text-sm leading-6 text-neutral-400">{item.logline}</p><p className="mt-3 line-clamp-2 text-xs leading-5 text-neutral-600">{item.description || "还没有补充世界观说明。"}</p><div className="mt-5 flex gap-2 border-t border-[#292929] pt-4"><Button variant="outline" size="sm" onClick={() => edit(item.id)}><Edit3 />编辑设定</Button><Button variant="ghost" size="sm" disabled={uploadingId === item.id} onClick={() => { targetSeries.current = item.id; fileInput.current?.click(); }}><ImagePlus />{item.coverKey ? "换封面" : "传封面"}</Button></div></div></article>)}</div> : <EmptyState title="建立你的第一个系列" description="例如：固定角色“芽芽”的职场生存宇宙。创建后在每款作品中选择所属系列与集数。" />}</div>
    <input ref={fileInput} type="file" accept="image/png,image/jpeg,image/webp" className="sr-only" onChange={event => void uploadCover(event.target.files?.[0])} />
    <Dialog open={open} onOpenChange={setOpen}><DialogContent className="max-w-xl rounded-none border-[#333]"><DialogHeader><DialogTitle>{editingId ? "编辑系列设定" : "创建新系列"}</DialogTitle><DialogDescription>角色名和 logline 会帮助玩家快速记住这个世界。</DialogDescription></DialogHeader><div className="space-y-5"><Field label="系列名称"><Input value={form.title} onChange={e => setForm({ ...form, title: e.target.value })} className="rounded-none" placeholder="例如：芽芽的职场生存宇宙" /></Field><Field label="固定角色 / 主角"><Input value={form.characterName} onChange={e => setForm({ ...form, characterName: e.target.value })} className="rounded-none" placeholder="例如：芽芽" /></Field><Field label="一句话设定（logline）"><Input value={form.logline} onChange={e => setForm({ ...form, logline: e.target.value })} className="rounded-none" placeholder="一个普通打工人，用离谱办法解决日常困境" /></Field><Field label="世界观与长期方向"><Textarea value={form.description} onChange={e => setForm({ ...form, description: e.target.value })} className="min-h-32 rounded-none" placeholder="这个系列会反复出现哪些人物、冲突、视觉元素或主题？" /></Field><Button className="w-full" disabled={form.title.trim().length < 2 || form.logline.trim().length < 4 || create.isPending || update.isPending} onClick={() => editingId ? update.mutate({ id: editingId, ...form }) : create.mutate(form)}>{create.isPending || update.isPending ? "保存中……" : "保存系列"}</Button></div></DialogContent></Dialog>
  </div>;
}
function Field({ label, children }: { label: string; children: React.ReactNode }) { return <Label className="block text-xs text-neutral-400"><span className="mb-2 block">{label}</span>{children}</Label>; }
