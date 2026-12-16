import { useRef, useState } from "react";
import { Edit3, FileUp, LoaderCircle, Plus, ShieldCheck } from "lucide-react";
import { toast } from "sonner";
import { trpc } from "@/providers/trpc";
import type { AdminData } from "@/lib/types";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { EmptyState, StatusBadge } from "@/components/PageStates";
import { IP_STAGES, ipStageLabels } from "@contracts/domain";
import { uploadAsset } from "@/lib/upload";

type Stage = "observed" | "review" | "signing" | "artwork" | "rights" | "ready" | "licensed";
export function IpManager({ rows, series }: { rows: AdminData["ipProjects"]; series: AdminData["series"] }) {
  const utils = trpc.useUtils();
  const [selected, setSelected] = useState<number | null>(null);
  const [stage, setStage] = useState<Stage>("observed");
  const [score, setScore] = useState(50);
  const [rightsNotes, setRightsNotes] = useState("");
  const [copyrightNo, setCopyrightNo] = useState("");
  const [trademarkNo, setTrademarkNo] = useState("");
  const [agreementKey, setAgreementKey] = useState("");
  const [uploading, setUploading] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const save = trpc.admin.saveIpProject.useMutation({ onSuccess: async () => { await utils.admin.overview.invalidate(); setSelected(null); toast.success("IP 项目与权属信息已保存"); }, onError: error => toast.error(error.message) });
  const edit = (seriesId: number) => { const row = rows.find(item => item.project.seriesId === seriesId)?.project; setSelected(seriesId); setStage(row?.stage ?? "observed"); setScore(row?.potentialScore ?? 50); setRightsNotes(row?.rightsNotes || ""); setCopyrightNo(row?.copyrightNo || ""); setTrademarkNo(row?.trademarkNo || ""); setAgreementKey(row?.agreementKey || ""); };
  const upload = async (file?: File) => { if (!file) return; setUploading(true); try { const result = await uploadAsset({ file, kind: "agreement" }); setAgreementKey(result.key); toast.success("权属材料已上传，保存项目后完成关联"); } catch (error) { toast.error(error instanceof Error ? error.message : "材料上传失败"); } finally { setUploading(false); if (fileRef.current) fileRef.current.value = ""; } };
  const uncreated = series.filter(item => !rows.some(row => row.project.seriesId === item.id));
  return <>
    {rows.length ? <div className="grid gap-4 lg:grid-cols-2">{rows.map(({ project, seriesTitle, characterName }) => <article key={project.id} className="border border-[#303030] bg-[#101010] p-5"><div className="flex items-start justify-between gap-4"><div><StatusBadge tone={project.stage === "ready" || project.stage === "licensed" ? "lime" : project.stage === "signing" || project.stage === "rights" ? "warning" : "blue"}>{ipStageLabels[project.stage]}</StatusBadge><h2 className="mt-4 text-xl font-bold">{seriesTitle}</h2><p className="mt-1 text-xs text-neutral-500">{characterName || "未命名角色"}</p></div><div className="text-right"><span className="mono text-4xl tracking-[-.08em] text-[#ee9833]">{project.potentialScore}</span><p className="mono mt-1 text-[9px] text-neutral-600">POTENTIAL / 100</p></div></div><div className="mt-5 h-1 bg-[#262626]"><div className="h-full bg-[#ee9833]" style={{ width: `${project.potentialScore}%` }} /></div><p className="mt-5 line-clamp-3 min-h-[3.75rem] text-xs leading-5 text-neutral-500">{project.rightsNotes || "尚未填写权属说明。"}</p><div className="mono mt-4 flex flex-wrap gap-x-4 gap-y-2 text-[9px] text-neutral-600"><span>版权：{project.copyrightNo || "未登记"}</span><span>商标：{project.trademarkNo || "未登记"}</span><span>协议：{project.agreementKey ? "已关联" : "未上传"}</span></div><Button variant="outline" size="sm" className="mt-5" onClick={() => edit(project.seriesId)}><Edit3 />更新项目</Button></article>)}</div> : <EmptyState title="还没有 IP 孵化档案" description="从下方系列列表选择具有持续内容潜力的项目，开始数据观察和权属核查。" />}
    {uncreated.length > 0 && <section className="mt-8 border-t border-[#303030] pt-6"><p className="mono text-[10px] text-neutral-500">尚未建立孵化档案的系列</p><div className="mt-4 flex flex-wrap gap-2">{uncreated.map(item => <Button key={item.id} variant="outline" size="sm" onClick={() => edit(item.id)}><Plus />{item.title}</Button>)}</div></section>}
    <Dialog open={selected !== null} onOpenChange={open => { if (!open) setSelected(null); }}><DialogContent className="thin-scrollbar max-h-[92vh] max-w-2xl overflow-y-auto rounded-none"><DialogHeader><DialogTitle>IP 孵化与权属档案</DialogTitle><DialogDescription>{series.find(item => item.id === selected)?.title} · 评分与阶段会写入运营审计。</DialogDescription></DialogHeader><div className="space-y-5"><div className="grid gap-4 sm:grid-cols-2"><Field label="孵化阶段"><Select value={stage} onValueChange={value => setStage(value as Stage)}><SelectTrigger className="w-full rounded-none"><SelectValue /></SelectTrigger><SelectContent>{IP_STAGES.map(item => <SelectItem key={item} value={item}>{ipStageLabels[item]}</SelectItem>)}</SelectContent></Select></Field><Field label={`潜力评分：${score} / 100`}><div className="flex h-9 items-center gap-3"><input type="range" min={0} max={100} value={score} onChange={event => setScore(Number(event.target.value))} className="w-full accent-[#ee9833]" /><Input type="number" min={0} max={100} value={score} onChange={event => setScore(Math.min(100, Math.max(0, Number(event.target.value))))} className="w-20 rounded-none" /></div></Field></div><Field label="权属与合作说明"><Textarea value={rightsNotes} onChange={event => setRightsNotes(event.target.value)} className="min-h-36 rounded-none" placeholder="记录原创素材核查、创作者授权范围、人工重绘安排、待补材料与商业化限制……" /></Field><div className="grid gap-4 sm:grid-cols-2"><Field label="版权登记号"><Input value={copyrightNo} onChange={event => setCopyrightNo(event.target.value)} className="rounded-none" placeholder="未登记可留空" /></Field><Field label="商标注册号"><Input value={trademarkNo} onChange={event => setTrademarkNo(event.target.value)} className="rounded-none" placeholder="未登记可留空" /></Field></div><div><input ref={fileRef} type="file" className="sr-only" onChange={event => void upload(event.target.files?.[0])} /><Button variant="outline" disabled={uploading} onClick={() => fileRef.current?.click()}>{uploading ? <LoaderCircle className="animate-spin" /> : <FileUp />}{uploading ? "上传与内容审核中……" : agreementKey ? "替换权属协议材料" : "上传权属协议材料"}</Button>{agreementKey && <span className="ml-3 text-xs text-[#ee9833]"><ShieldCheck className="mr-1 inline size-3" />已关联材料</span>}</div><Button className="w-full" disabled={!selected || save.isPending || uploading} onClick={() => selected && save.mutate({ seriesId: selected, stage, potentialScore: score, rightsNotes, copyrightNo, trademarkNo, agreementKey: agreementKey || undefined })}>{save.isPending ? "保存中……" : "保存 IP 项目"}</Button></div></DialogContent></Dialog>
  </>;
}
function Field({ label, children }: { label: string; children: React.ReactNode }) { return <Label className="block text-xs text-neutral-400"><span className="mb-2 block">{label}</span>{children}</Label>; }
