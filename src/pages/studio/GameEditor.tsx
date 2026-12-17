import { useEffect, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router";
import { AlertTriangle, ArrowLeft, Check, FileArchive, FileImage, LoaderCircle, PackageCheck, Play, Send, Upload, X } from "lucide-react";
import { toast } from "sonner";
import { trpc } from "@/providers/trpc";
import { GameForm } from "@/components/studio/GameForm";
import { GameDevlogs } from "@/components/studio/GameDevlogs";
import { PlaytestTicketsPanel } from "@/components/studio/PlaytestTicketsPanel";
import { ErrorState, LoadingBlock, StatusBadge } from "@/components/PageStates";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { compactNumber, formatDate } from "@/lib/format";
import { uploadAsset } from "@/lib/upload";
import { gameStatusLabels } from "@contracts/domain";

export default function GameEditor() {
  const params = useParams();
  const gameId = Number(params.id);
  const navigate = useNavigate();
  const dashboard = trpc.creator.dashboard.useQuery();
  const seriesQuery = trpc.creator.mySeries.useQuery();
  const game = dashboard.data?.games.find(item => item.id === gameId);
  const versions = trpc.creator.versions.useQuery({ gameId }, { enabled: Boolean(game) });
  const [coverPending, setCoverPending] = useState(false);
  const [packagePending, setPackagePending] = useState(false);
  const [version, setVersion] = useState("1.0.0");
  const [changelog, setChangelog] = useState("");
  const [archiveOpen, setArchiveOpen] = useState(false);
  const coverInput = useRef<HTMLInputElement>(null);
  const packageInput = useRef<HTMLInputElement>(null);
  const refresh = async () => { await Promise.all([dashboard.refetch(), versions.refetch()]); };
  const update = trpc.creator.updateGame.useMutation({ onSuccess: async () => { await dashboard.refetch(); toast.success("作品信息已保存"); }, onError: error => toast.error(error.message) });
  const submit = trpc.creator.submitGame.useMutation({ onSuccess: async () => { await dashboard.refetch(); toast.success("已提交审核，状态变化会通过消息通知你"); }, onError: error => toast.error(error.message) });
  const archive = trpc.creator.archiveGame.useMutation({ onSuccess: () => { toast.success("作品已归档"); navigate("/studio"); }, onError: error => toast.error(error.message) });
  useEffect(() => { if (game) document.title = `编辑 ${game.title}｜Arkhe Coplay创作者中心`; }, [game]);
  if (dashboard.isLoading) return <div className="page-wrap"><LoadingBlock /></div>;
  if (dashboard.error) return <div className="page-wrap"><ErrorState message={dashboard.error.message} retry={() => void dashboard.refetch()} /></div>;
  if (!game) return <div className="page-wrap"><ErrorState message="作品不存在，或不属于当前账号。" /><Button asChild className="mt-6"><Link to="/studio">返回创作者中心</Link></Button></div>;
  const isApplication = game.contentKind === "application";
  const packageLabel = isApplication ? "应用包" : "游戏包";
  const uploadCover = async (file?: File) => {
    if (!file) return;
    setCoverPending(true);
    try { await uploadAsset({ file, kind: "cover", gameId }); await refresh(); toast.success("封面已上传并重新读取"); }
    catch (error) { toast.error(error instanceof Error ? error.message : "封面上传失败"); }
    finally { setCoverPending(false); if (coverInput.current) coverInput.current.value = ""; }
  };
  const uploadPackage = async (file?: File) => {
    if (!file) return;
    if (!version.trim()) { toast.error("请先填写版本号"); return; }
    setPackagePending(true);
    try { const result = await uploadAsset({ file, kind: "package", gameId, version, changelog }); await refresh(); setChangelog(""); toast.success(`版本 ${version} 已上传，入口 ${result.entryPath || "index.html"}`); }
    catch (error) { toast.error(error instanceof Error ? error.message : `${packageLabel}上传失败`, { duration: 8000 }); }
    finally { setPackagePending(false); if (packageInput.current) packageInput.current.value = ""; }
  };
  const ready = [{ label: "完整作品信息", ok: game.description.length >= 20 && game.rightsDeclared }, { label: "作品封面", ok: Boolean(game.coverKey) }, { label: `可运行${packageLabel}`, ok: Boolean(game.currentVersionId) }];
  return <div className="page-wrap"><Link to="/studio" className="mb-6 inline-flex items-center gap-2 text-xs text-neutral-500 hover:text-[#ee9833]"><ArrowLeft className="size-4" />返回全部作品</Link>
    <div className="flex flex-col justify-between gap-6 border-b border-[#303030] pb-8 md:flex-row md:items-end"><div><div className="flex flex-wrap items-center gap-3"><StatusBadge tone={game.status === "published" ? "lime" : game.status === "pending" ? "warning" : game.status === "rejected" ? "danger" : "neutral"}>{gameStatusLabels[game.status]}</StatusBadge><StatusBadge tone="neutral">{isApplication ? "应用" : "游戏"}</StatusBadge><span className="mono text-[10px] text-neutral-600">WORK ID / {game.id}</span></div><h1 className="display-title mt-5 text-4xl md:text-5xl">{game.title}</h1><p className="mt-3 text-sm text-neutral-500">{game.tagline}</p></div><div className="flex flex-wrap gap-2">{game.currentVersionId && <Button asChild variant="outline"><a href={`/api/runtime/${game.currentVersionId}/index.html`} target="_blank" rel="noreferrer"><Play />预览当前版本</a></Button>}<Button disabled={submit.isPending || game.status === "pending"} onClick={() => submit.mutate({ id: game.id })}><Send />{game.status === "pending" ? "审核中" : "提交审核"}</Button></div></div>
    {game.moderationNote && <div className="mt-6 flex gap-3 border border-red-900 bg-red-950/20 p-4 text-sm text-red-200"><AlertTriangle className="mt-0.5 size-4 shrink-0" /><div><p className="font-semibold">运营审核意见</p><p className="mt-1 leading-6">{game.moderationNote}</p></div></div>}
    <div className="mt-8 grid gap-5 md:grid-cols-3">{ready.map(item => <div key={item.label} className="flex items-center gap-3 border border-[#303030] p-4"><span className={`grid size-7 place-items-center ${item.ok ? "bg-[#ee9833] text-black" : "bg-[#222] text-neutral-500"}`}>{item.ok ? <Check className="size-4" /> : <X className="size-4" />}</span><div><p className="text-sm">{item.label}</p><p className="mono mt-1 text-[9px] text-neutral-600">{item.ok ? "READY" : "ACTION REQUIRED"}</p></div></div>)}</div>

    <div className="section-space grid gap-10 xl:grid-cols-[1.08fr_.92fr]">
      <section><div className="mb-6"><p className="eyebrow">01 / METADATA</p><h2 className="mt-3 text-2xl font-bold">作品信息与权属</h2></div><GameForm key={`${game.id}-${game.updatedAt}`} game={game} series={seriesQuery.data ?? []} pending={update.isPending} onSubmit={values => update.mutate({ ...values, id: game.id })} /></section>
      <div className="space-y-12">
        <section><div className="mb-6"><p className="eyebrow">02 / COVER</p><h2 className="mt-3 text-2xl font-bold">作品封面</h2></div><div className="relative aspect-[16/10] overflow-hidden border border-[#303030] bg-[#111]">{game.coverUrl ? <img src={game.coverUrl} alt="当前作品封面" className="h-full w-full object-cover" /> : <div className="grid-texture grid h-full place-items-center text-neutral-600"><div className="text-center"><FileImage className="mx-auto size-8" /><p className="mt-3 text-sm">尚未上传封面</p></div></div>}{coverPending && <div className="absolute inset-0 grid place-items-center bg-black/75"><LoaderCircle className="size-6 animate-spin text-[#ee9833]" /></div>}</div><input ref={coverInput} type="file" accept="image/png,image/jpeg,image/webp" className="sr-only" onChange={event => void uploadCover(event.target.files?.[0])} /><Button variant="outline" className="mt-4 w-full" disabled={coverPending} onClick={() => coverInput.current?.click()}><Upload />{game.coverUrl ? "替换封面" : "上传封面"}</Button><p className="mt-3 text-xs leading-5 text-neutral-600">PNG、JPG 或 WebP，最大 10MB。建议 16:10，确保移动端小图仍能看清标题。</p></section>
        <section><div className="mb-6"><p className="eyebrow">03 / BUILD</p><h2 className="mt-3 text-2xl font-bold">上传可运行版本</h2></div><div className="border border-[#303030] bg-[#101010] p-5"><div className="grid gap-4 sm:grid-cols-2"><Label className="text-xs text-neutral-400"><span className="mb-2 block">版本号</span><Input value={version} onChange={event => setVersion(event.target.value)} className="rounded-none" placeholder="1.0.0" required /></Label><Label className="text-xs text-neutral-400"><span className="mb-2 block">包格式</span><div className="mono flex h-9 items-center border border-[#303030] bg-[#0a0a0a] px-3 text-[10px] text-neutral-500">.ZIP / .HTML</div></Label></div><Label className="mt-4 block text-xs text-neutral-400"><span className="mb-2 block">版本说明</span><Textarea value={changelog} onChange={event => setChangelog(event.target.value)} className="min-h-20 rounded-none" placeholder="本次新增、修复或调整了什么？" /></Label><input ref={packageInput} type="file" accept=".zip,.html,text/html,application/zip" className="sr-only" onChange={event => void uploadPackage(event.target.files?.[0])} /><Button className="mt-4 w-full" disabled={packagePending || !version.trim()} onClick={() => packageInput.current?.click()}>{packagePending ? <LoaderCircle className="animate-spin" /> : <FileArchive />}{packagePending ? "安全检查与上传中，请勿关闭……" : `选择${packageLabel}并上传`}</Button><p className="mt-4 text-xs leading-6 text-neutral-600">ZIP 内需包含 index.html；单包最大 100MB。系统会检查路径穿越、危险扩展名、异常压缩比和资源数量，并在隔离沙箱中运行。</p></div></section>
      </div>
    </div>

    <section className="section-space"><div className="mb-6 flex items-end justify-between"><div><p className="eyebrow">VERSION HISTORY / 版本记录</p><h2 className="mt-3 text-2xl font-bold">每一次上传都可追溯</h2></div><span className="mono text-xs text-neutral-600">{versions.data?.length ?? 0} BUILDS</span></div>{versions.isLoading ? <LoadingBlock /> : versions.data?.length ? <div className="overflow-x-auto border border-[#303030]"><table className="w-full min-w-[680px] text-left text-sm"><thead className="bg-[#141414] text-xs text-neutral-500"><tr><th className="px-5 py-4 font-normal">版本</th><th className="px-5 py-4 font-normal">入口文件</th><th className="px-5 py-4 font-normal">大小</th><th className="px-5 py-4 font-normal">上传时间</th><th className="px-5 py-4 font-normal">说明</th></tr></thead><tbody>{versions.data.map(item => <tr key={item.id} className="border-t border-[#292929]"><td className="px-5 py-4"><span className="mono text-[#ee9833]">v{item.version}</span>{item.id === game.currentVersionId && <span className="ml-2 text-[10px] text-neutral-500">当前</span>}</td><td className="mono px-5 py-4 text-xs text-neutral-400">{item.entryFile}</td><td className="mono px-5 py-4 text-xs text-neutral-400">{compactNumber(Math.round(item.sizeBytes / 1024))} KB</td><td className="px-5 py-4 text-xs text-neutral-400">{formatDate(item.createdAt, true)}</td><td className="max-w-xs truncate px-5 py-4 text-xs text-neutral-500" title={item.changelog || ""}>{item.changelog || "—"}</td></tr>)}</tbody></table></div> : <div className="border border-dashed border-[#333] p-8 text-center text-sm text-neutral-500"><PackageCheck className="mx-auto mb-3 size-6" />还没有版本记录，上传第一个{packageLabel}后会显示在这里。</div>}</section>
    <PlaytestTicketsPanel
      gameId={game.id}
      versions={versions.data?.map((item) => ({ id: item.id, version: item.version }))}
      title={`《${game.title}》试玩官评测 & 迭代工单闭环`}
    />
    <GameDevlogs gameId={game.id} gameTitle={game.title} />
    <section className="section-space border-t border-[#3a2929] pt-8"><p className="eyebrow text-red-300">DANGER ZONE</p><div className="mt-4 flex flex-col justify-between gap-4 sm:flex-row sm:items-center"><div><h2 className="font-semibold">归档作品</h2><p className="mt-2 text-sm text-neutral-500">归档后不再出现在开放体验区，历史数据和版本记录仍保留。</p></div><Dialog open={archiveOpen} onOpenChange={setArchiveOpen}><DialogTrigger asChild><Button variant="destructive">归档作品</Button></DialogTrigger><DialogContent className="rounded-none"><DialogHeader><DialogTitle>确认归档《{game.title}》？</DialogTitle><DialogDescription>玩家将无法继续打开该作品。你可以联系平台运营后续处理。</DialogDescription></DialogHeader><DialogFooter><Button variant="outline" onClick={() => setArchiveOpen(false)}>取消</Button><Button variant="destructive" disabled={archive.isPending} onClick={() => archive.mutate({ id: game.id })}>确认归档</Button></DialogFooter></DialogContent></Dialog></div></section>
  </div>;
}
