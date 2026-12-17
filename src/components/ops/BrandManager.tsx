import { useState } from "react";
import { Link } from "react-router";
import { Briefcase, Check, Edit3, Plus, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { trpc } from "@/providers/trpc";
import type { AdminData } from "@/lib/types";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { EmptyState, StatusBadge } from "@/components/PageStates";
import { BRAND_STATUSES, brandStatusLabels } from "@contracts/domain";
import { formatDate } from "@/lib/format";

type BrandStatus =
  | "submitted"
  | "review"
  | "matched"
  | "in_production"
  | "delivered"
  | "accepted"
  | "closed";

export function BrandManager({
  rows,
  series,
}: {
  rows: AdminData["briefs"];
  series: AdminData["series"];
}) {
  const utils = trpc.useUtils();
  const [selected, setSelected] = useState<number | null>(null);
  const [status, setStatus] = useState<BrandStatus>("submitted");
  const [seriesId, setSeriesId] = useState("none");
  const [notes, setNotes] = useState("");
  const [milestoneTitle, setMilestoneTitle] = useState("");
  const [milestoneDetail, setMilestoneDetail] = useState("");
  const [milestoneDate, setMilestoneDate] = useState("");

  const refresh = async () => {
    await utils.admin.overview.invalidate();
  };

  const save = trpc.admin.updateBrief.useMutation({
    onSuccess: async () => {
      await refresh();
      setSelected(null);
      toast.success("品牌项目状态已更新");
    },
    onError: (error) => toast.error(error.message),
  });

  const add = trpc.admin.addMilestone.useMutation({
    onSuccess: async () => {
      await refresh();
      setMilestoneTitle("");
      setMilestoneDetail("");
      setMilestoneDate("");
      toast.success("里程碑已添加");
    },
    onError: (error) => toast.error(error.message),
  });

  const updateMilestone = trpc.admin.updateMilestone.useMutation({
    onSuccess: refresh,
    onError: (error) => toast.error(error.message),
  });

  const current = rows.find((item) => item.id === selected);

  const edit = (id: number) => {
    const row = rows.find((item) => item.id === id);
    if (!row) return;
    setSelected(id);
    setStatus(row.status);
    setSeriesId(row.matchedSeriesId ? String(row.matchedSeriesId) : "none");
    setNotes(row.deliveryNotes || "");
  };

  const pendingCount = rows.filter((r) => r.status === "submitted" || r.status === "review").length;
  const activeCount = rows.filter((r) => r.status === "matched" || r.status === "in_production").length;
  const completedCount = rows.filter((r) => r.status === "delivered" || r.status === "accepted").length;

  return (
    <div className="space-y-6" data-testid="ops-brand-manager">
      {/* Brand Projects Summary Strip */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-[12px] border border-[#E3DDD3] bg-[#FFFFFF] p-4">
          <p className="mono text-[10px] uppercase tracking-wider text-[#6E6F76]">全部品牌简报</p>
          <p className="mono mt-2 text-2xl font-bold text-[#16161A]">{rows.length}</p>
        </div>
        <div className="rounded-[12px] border border-[#E3DDD3] bg-[#FFFFFF] p-4">
          <p className="mono text-[10px] uppercase tracking-wider text-[#6E6F76]">待评审 / 待匹配</p>
          <p className="mono mt-2 text-2xl font-bold text-[#9A6008]">{pendingCount}</p>
        </div>
        <div className="rounded-[12px] border border-[#E3DDD3] bg-[#FFFFFF] p-4">
          <p className="mono text-[10px] uppercase tracking-wider text-[#6E6F76]">已匹配 / 制作中</p>
          <p className="mono mt-2 text-2xl font-bold text-[#D96B27]">{activeCount}</p>
        </div>
        <div className="rounded-[12px] border border-[#E3DDD3] bg-[#FFFFFF] p-4">
          <p className="mono text-[10px] uppercase tracking-wider text-[#6E6F76]">已交付 / 已验收</p>
          <p className="mono mt-2 text-2xl font-bold text-[#1F8A5B]">{completedCount}</p>
        </div>
      </div>

      {rows.length === 0 ? (
        <div data-testid="ops-brand-empty">
          <EmptyState
            title="还没有收到品牌联名项目简报"
            description="品牌方在「IP 赛事与品牌联名」页提交的需求简报会集中展示在此，支持匹配 IP 系列、拆解交付里程碑与全流程状态推进。"
            actionHref="/brand"
            actionLabel="前往品牌联名与命题赛页"
          />
        </div>
      ) : (
        <div className="space-y-4">
          {rows.map((row) => {
            const doneMilestones = row.milestones.filter((m) => m.status === "done").length;
            const msPct =
              row.milestones.length > 0
                ? Math.round((doneMilestones / row.milestones.length) * 100)
                : 0;
            return (
              <article
                key={row.id}
                className="rounded-[14px] border border-[#E3DDD3] bg-[#FFFFFF] p-5 transition-colors hover:border-[#C9C2B6]"
              >
                <div className="flex flex-col justify-between gap-5 lg:flex-row lg:items-start">
                  <div className="min-w-0 max-w-3xl flex-1">
                    <div className="flex flex-wrap items-center gap-2.5">
                      <StatusBadge
                        tone={
                          row.status === "accepted" || row.status === "delivered"
                            ? "verified"
                            : row.status === "in_production" || row.status === "matched"
                              ? "lime"
                              : row.status === "submitted" || row.status === "review"
                                ? "warning"
                                : "neutral"
                        }
                      >
                        {brandStatusLabels[row.status]}
                      </StatusBadge>
                      <span className="mono text-[10px] text-[#6E6F76]">BRIEF / #{row.id}</span>
                      <span className="mono text-[10px] text-[#6E6F76]">
                        提交于 {formatDate(row.createdAt)}
                      </span>
                    </div>

                    <h2 className="mt-3 text-xl font-bold text-[#16161A]">{row.title}</h2>
                    <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[#55565E]">
                      <span className="inline-flex items-center gap-1 font-semibold text-[#16161A]">
                        <Briefcase className="size-3.5 text-[#D96B27]" />
                        {row.brandName}
                      </span>
                      <span>
                        联系人：{row.contactName} ({row.contactInfo})
                      </span>
                      <span className={row.seriesTitle ? "font-semibold text-[#1F8A5B]" : "text-[#6E6F76]"}>
                        {row.seriesTitle ? `已匹配系列：${row.seriesTitle}` : "尚未匹配 IP 系列"}
                      </span>
                      {row.budgetRange && <span>预算：{row.budgetRange}</span>}
                    </div>
                    <p className="mt-3 line-clamp-2 text-sm leading-6 text-[#55565E]">{row.brief}</p>
                  </div>

                  <div className="flex shrink-0 flex-col items-start gap-2 lg:items-end">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => edit(row.id)}
                      className="rounded-[8px] border-[#C9C2B6]"
                    >
                      <Edit3 className="size-3.5" />
                      推进项目与里程碑
                    </Button>
                    <p className="mono text-[10px] text-[#6E6F76]">
                      里程碑 {doneMilestones} / {row.milestones.length} ({msPct}%)
                    </p>
                  </div>
                </div>

                {/* Milestone progress & chips */}
                <div className="mt-4 border-t border-[#E3DDD3] pt-4">
                  {row.milestones.length > 0 ? (
                    <div className="space-y-2.5">
                      <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#E7E1D6]">
                        <div
                          className="h-full bg-[#1F8A5B] transition-all"
                          style={{ width: `${msPct}%` }}
                        />
                      </div>
                      <div className="flex flex-wrap gap-2">
                        {row.milestones.map((item) => (
                          <span
                            key={item.id}
                            className={
                              item.status === "done"
                                ? "inline-flex items-center gap-1 rounded-[6px] border border-[#B5DFC9] bg-[#E4F2EA] px-2.5 py-1 text-[11px] font-medium text-[#1F8A5B]"
                                : item.status === "in_progress"
                                  ? "inline-flex items-center gap-1 rounded-[6px] border border-[#F1C5A6] bg-[#FBE9DC] px-2.5 py-1 text-[11px] font-medium text-[#A84910]"
                                  : "inline-flex items-center gap-1 rounded-[6px] border border-[#E3DDD3] bg-[#FAF7F2] px-2.5 py-1 text-[11px] text-[#55565E]"
                            }
                          >
                            {item.status === "done" && <Check className="size-3" />}
                            {item.title}
                          </span>
                        ))}
                      </div>
                    </div>
                  ) : (
                    <p className="flex items-center justify-between text-xs text-[#6E6F76]">
                      <span>尚未拆解交付里程碑，点击「推进项目与里程碑」添加排期节点。</span>
                      <Link to="/brand" className="inline-flex items-center gap-1 font-semibold text-[#A84910] hover:underline">
                        <Sparkles className="size-3" />
                        查看品牌实验室
                      </Link>
                    </p>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}

      <Dialog
        open={selected !== null}
        onOpenChange={(open) => {
          if (!open) setSelected(null);
        }}
      >
        <DialogContent
          data-surface="paper"
          className="thin-scrollbar max-h-[92vh] max-w-4xl overflow-y-auto rounded-[14px] border-[#E3DDD3] bg-[#FAF7F2] text-[#16161A]"
        >
          <DialogHeader>
            <DialogTitle className="text-xl font-bold text-[#16161A]">{current?.title}</DialogTitle>
            <DialogDescription className="text-xs text-[#55565E]">
              {current?.brandName} · 联系人 {current?.contactName} · {current?.contactInfo}
            </DialogDescription>
          </DialogHeader>
          {current && (
            <div className="space-y-6">
              <div className="grid gap-5 rounded-[12px] border border-[#E3DDD3] bg-[#FFFFFF] p-5 text-xs leading-6 text-[#55565E] sm:grid-cols-2">
                <div>
                  <p className="mono mb-2 text-[10px] font-semibold text-[#6E6F76]">完整需求简报</p>
                  <p className="whitespace-pre-wrap text-[#16161A]">{current.brief}</p>
                </div>
                <div className="space-y-2.5">
                  <p>目标受众：{current.targetAudience || "未填写"}</p>
                  <p>预算范围：{current.budgetRange || "未填写"}</p>
                  <p>期望上线：{formatDate(current.desiredLaunchAt)}</p>
                  <p>提交时间：{formatDate(current.createdAt, true)}</p>
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="项目状态">
                  <Select value={status} onValueChange={(value) => setStatus(value as BrandStatus)}>
                    <SelectTrigger className="w-full rounded-[8px] border-[#C9C2B6] bg-[#FFFFFF]">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {BRAND_STATUSES.map((item) => (
                        <SelectItem key={item} value={item}>
                          {brandStatusLabels[item]}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </Field>
                <Field label="匹配游戏 / IP 系列">
                  <Select value={seriesId} onValueChange={setSeriesId}>
                    <SelectTrigger className="w-full rounded-[8px] border-[#C9C2B6] bg-[#FFFFFF]">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="none">暂不匹配</SelectItem>
                      {series.map((item) => (
                        <SelectItem key={item.id} value={String(item.id)}>
                          {item.title}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </Field>
              </div>

              <Field label="交付说明与验收备注">
                <Textarea
                  value={notes}
                  onChange={(event) => setNotes(event.target.value)}
                  className="min-h-28 rounded-[8px] border-[#C9C2B6] bg-[#FFFFFF]"
                  placeholder="明确定制内容、素材权属、交付形式、发行安排与验收标准……"
                />
              </Field>

              <Button
                className="w-full rounded-[10px] bg-[#D96B27] font-semibold text-white hover:bg-[#C25B1B]"
                disabled={save.isPending}
                onClick={() =>
                  save.mutate({
                    id: current.id,
                    status,
                    matchedSeriesId: seriesId === "none" ? null : Number(seriesId),
                    deliveryNotes: notes,
                  })
                }
              >
                {save.isPending ? "保存中……" : "保存项目状态与交付说明"}
              </Button>

              <section className="border-t border-[#E3DDD3] pt-6">
                <p className="mono text-[10px] font-semibold tracking-[.1em] text-[#6E6F76]">
                  MILESTONES / 项目里程碑 ({current.milestones.length})
                </p>
                <div className="mt-4 space-y-3">
                  {current.milestones.map((item) => (
                    <div
                      key={item.id}
                      className="grid gap-3 rounded-[10px] border border-[#E3DDD3] bg-[#FFFFFF] p-4 sm:grid-cols-[1fr_180px] sm:items-center"
                    >
                      <div>
                        <p className="text-sm font-semibold text-[#16161A]">{item.title}</p>
                        {item.detail && (
                          <p className="mt-1 text-xs leading-5 text-[#55565E]">{item.detail}</p>
                        )}
                        <p className="mono mt-2 text-[10px] text-[#6E6F76]">
                          {item.dueDate ? `计划 ${formatDate(item.dueDate)}` : "未设日期"}
                          {item.completedAt ? ` · 完成 ${formatDate(item.completedAt)}` : ""}
                        </p>
                      </div>
                      <Select
                        value={item.status}
                        onValueChange={(value) =>
                          updateMilestone.mutate({
                            id: item.id,
                            status: value as "pending" | "in_progress" | "done",
                            detail: item.detail || undefined,
                          })
                        }
                      >
                        <SelectTrigger className="w-full rounded-[8px] border-[#C9C2B6] bg-[#FAF7F2]">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="pending">待开始</SelectItem>
                          <SelectItem value="in_progress">进行中</SelectItem>
                          <SelectItem value="done">已完成</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                  ))}
                  {current.milestones.length === 0 && (
                    <p className="rounded-[10px] border border-dashed border-[#C9C2B6] bg-[#FFFFFF] p-4 text-center text-xs text-[#6E6F76]">
                      暂无里程碑，请在下方添加首期交付节点。
                    </p>
                  )}
                </div>

                <div className="mt-5 grid gap-4 rounded-[12px] border border-[#E3DDD3] bg-[#FFFFFF] p-4 sm:grid-cols-2">
                  <Field label="新里程碑标题">
                    <Input
                      value={milestoneTitle}
                      onChange={(event) => setMilestoneTitle(event.target.value)}
                      className="rounded-[8px] border-[#C9C2B6] bg-[#FAF7F2]"
                      placeholder="例如：互动机制与品牌信息确认"
                    />
                  </Field>
                  <Field label="计划完成日期">
                    <Input
                      type="date"
                      value={milestoneDate}
                      onChange={(event) => setMilestoneDate(event.target.value)}
                      className="rounded-[8px] border-[#C9C2B6] bg-[#FAF7F2]"
                    />
                  </Field>
                  <div className="sm:col-span-2">
                    <Field label="交付细节">
                      <Textarea
                        value={milestoneDetail}
                        onChange={(event) => setMilestoneDetail(event.target.value)}
                        className="min-h-20 rounded-[8px] border-[#C9C2B6] bg-[#FAF7F2]"
                      />
                    </Field>
                  </div>
                  <Button
                    variant="outline"
                    className="rounded-[8px] sm:col-span-2"
                    disabled={milestoneTitle.trim().length < 2 || add.isPending}
                    onClick={() =>
                      add.mutate({
                        briefId: current.id,
                        title: milestoneTitle,
                        detail: milestoneDetail,
                        dueDate: milestoneDate ? new Date(`${milestoneDate}T00:00:00`) : undefined,
                        sortOrder: current.milestones.length,
                      })
                    }
                  >
                    <Plus className="size-4" />
                    添加里程碑
                  </Button>
                </div>
              </section>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <Label className="block text-xs text-[#55565E]">
      <span className="mb-2 block">{label}</span>
      {children}
    </Label>
  );
}
