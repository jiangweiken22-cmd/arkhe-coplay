import { useMemo, useState } from "react";
import { Link } from "react-router";
import {
  CheckCircle2,
  ClipboardCheck,
  GitPullRequest,
  LoaderCircle,
  Plus,
  Wrench,
} from "lucide-react";
import { toast } from "sonner";
import { trpc } from "@/providers/trpc";
import { StatusBadge } from "@/components/PageStates";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  useCoplayHub,
  useReportToTicket,
  useResolveTicket,
} from "@/lib/coplay-client";
import { formatDate } from "@/lib/format";

export interface StudioVersionOption {
  id: number;
  version: string;
}

export function PlaytestTicketsPanel({
  gameId,
  creatorGameIds,
  versions,
  title = "试玩官评测收件箱 & 迭代工单",
}: {
  gameId?: number;
  creatorGameIds?: number[];
  versions?: StudioVersionOption[];
  title?: string;
}) {
  const hubQuery = useCoplayHub(gameId, true);
  const reportToTicket = useReportToTicket();
  const resolveTicket = useResolveTicket();

  const [convertingReportId, setConvertingReportId] = useState<number | null>(null);
  const [ticketTitle, setTicketTitle] = useState("");
  const [ticketDetail, setTicketDetail] = useState("");
  const [ticketTargetVersion, setTicketTargetVersion] = useState("1.1.0");

  const [resolvingTicketId, setResolvingTicketId] = useState<number | null>(null);
  const [resolvingGameId, setResolvingGameId] = useState<number | null>(null);
  const [selectedVersionId, setSelectedVersionId] = useState<string>("");
  const [resolutionNote, setResolutionNote] = useState("");

  // Fetch versions on demand if parent didn't pass them (e.g. Studio Dashboard or InteractionsStudio)
  const dynamicVersionsQuery = trpc.creator.versions.useQuery(
    { gameId: resolvingGameId ?? 0 },
    { enabled: !versions && Boolean(resolvingGameId && resolvingGameId > 0) },
  );

  const availableVersions = versions ?? dynamicVersionsQuery.data ?? [];

  const allowedGameIdSet = useMemo(() => {
    if (typeof gameId === "number") return new Set([gameId]);
    if (creatorGameIds && creatorGameIds.length > 0) return new Set(creatorGameIds);
    return null;
  }, [gameId, creatorGameIds]);

  const reports = useMemo(() => {
    const all = hubQuery.hub.recentPlaytestReports;
    if (!allowedGameIdSet) return all;
    return all.filter((r) => allowedGameIdSet.has(r.gameId));
  }, [hubQuery.hub.recentPlaytestReports, allowedGameIdSet]);

  const tickets = useMemo(() => {
    const all = hubQuery.hub.iterationTickets;
    if (!allowedGameIdSet) return all;
    return all.filter((t) => allowedGameIdSet.has(t.gameId));
  }, [hubQuery.hub.iterationTickets, allowedGameIdSet]);

  const convertedReportIds = useMemo(
    () => new Set(tickets.map((t) => t.reportId).filter((id): id is number => typeof id === "number")),
    [tickets],
  );

  const openConvert = (rep: (typeof reports)[number]) => {
    setConvertingReportId(rep.id);
    setTicketTitle(`[试玩反馈] ${rep.verdict.slice(0, 26)}`);
    const annText = rep.annotations.length
      ? `\n\n画面标注（${rep.annotations.length} 处）：${rep.annotations.map((a, i) => `#${i + 1} ${a.label}`).join("；")}`
      : "";
    setTicketDetail(`试玩官 ${rep.testerName}（实玩 ${rep.playedSeconds}s）：${rep.verdict}${annText}`);
    setTicketTargetVersion("1.1.0");
  };

  const handleCreateTicket = async (reportId: number) => {
    if (ticketTitle.trim().length < 2 || ticketDetail.trim().length < 4) {
      toast.error("请填写工单标题与修复详情");
      return;
    }
    try {
      await reportToTicket.mutateAsync({
        reportId,
        title: ticketTitle.trim(),
        detail: ticketDetail.trim(),
        targetVersion: ticketTargetVersion.trim() || undefined,
      });
      toast.success("已转为迭代工单！完成新版本上传后可在此关联版本号标记解决");
      setConvertingReportId(null);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "转为迭代工单失败");
    }
  };

  const openResolve = (ticket: (typeof tickets)[number]) => {
    setResolvingTicketId(ticket.id);
    setResolvingGameId(ticket.gameId);
    setSelectedVersionId(versions?.[0]?.id ? String(versions[0].id) : "");
    setResolutionNote("");
  };

  const handleResolveTicket = async (ticketId: number) => {
    const versionId = Number(selectedVersionId || availableVersions[0]?.id || 0);
    if (!versionId) {
      toast.error("请先为该作品上传至少一个可运行版本，再关联版本号标记解决");
      return;
    }
    if (resolutionNote.trim().length < 4) {
      toast.error("请填写至少 4 个字的版本修复说明");
      return;
    }
    try {
      await resolveTicket.mutateAsync({
        ticketId,
        versionId,
        resolutionNote: resolutionNote.trim(),
      });
      toast.success("迭代工单已关联新版本并标记解决，反馈闭环完成！");
      setResolvingTicketId(null);
      setResolvingGameId(null);
      setResolutionNote("");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "标记工单解决失败");
    }
  };

  return (
    <section
      className="section-space space-y-6"
      data-testid="studio-playtest-tickets-panel"
    >
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="eyebrow">PLAYTEST TO ITERATION LOOP</p>
          <h2 className="mt-2 flex items-center gap-2 text-2xl font-bold text-[#16161A]">
            <Wrench className="size-5 text-[#D96B27]" />
            {title}
          </h2>
          <p className="mt-1 text-xs leading-6 text-[#55565E]">
            把 60 秒认证试玩官的真机评单与画面批注一键转为迭代工单，上传新版本包后关联版本号标记解决，形成「玩家反馈 → 版本迭代」闭环。
          </p>
        </div>
        <div className="mono flex gap-3 text-xs text-[#6E6F76]">
          <span>{reports.length} 份试玩报告</span>
          <span>·</span>
          <span>{tickets.filter((t) => t.status !== "resolved").length} 待处理工单</span>
          <span>·</span>
          <span className="text-[#1F8A5B]">{tickets.filter((t) => t.status === "resolved").length} 已解决</span>
        </div>
      </div>

      <div className="grid gap-6 xl:grid-cols-2">
        {/* Left: 60s Playtest Reports Inbox */}
        <div className="space-y-3 rounded-[14px] border border-[#E3DDD3] bg-[#FFFFFF] p-5">
          <div className="flex items-center justify-between border-b border-[#E3DDD3] pb-3">
            <h3 className="flex items-center gap-2 text-base font-bold text-[#16161A]">
              <ClipboardCheck className="size-4 text-[#D96B27]" />
              60s 认证试玩官评测收件箱
            </h3>
            <span className="mono text-[10px] text-[#6E6F76]">{reports.length} REPORTS</span>
          </div>

          {reports.length === 0 ? (
            <p className="rounded-[10px] border border-dashed border-[#C9C2B6] bg-[#FAF7F2] p-6 text-center text-xs text-[#6E6F76]">
              暂未收到 60 秒认证试玩官评单。前往{" "}
              <Link to="/coplay" className="font-semibold text-[#A84910] underline">
                共创飞轮大厅
              </Link>{" "}
              即可查看全站试玩悬赏。
            </p>
          ) : (
            <div className="space-y-3">
              {reports.slice(0, 8).map((rep) => {
                const alreadyConverted = convertedReportIds.has(rep.id);
                return (
                  <article
                    key={rep.id}
                    className="space-y-2.5 rounded-[10px] border border-[#E3DDD3] bg-[#FAF7F2] p-3.5 text-xs"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-bold text-[#16161A]">{rep.testerName}</span>
                        {!gameId && (
                          <span className="rounded bg-[#FBE9DC] px-1.5 py-0.5 text-[10px] font-semibold text-[#A84910]">
                            《{rep.gameTitle}》
                          </span>
                        )}
                        <span className="mono text-[10px] text-[#1F8A5B]">
                          实玩 {rep.playedSeconds}s
                        </span>
                      </div>
                      <span className="mono text-[10px] text-[#6E6F76]">
                        趣味 {rep.funScore} · 清晰 {rep.clarityScore} · 难度 {rep.difficultyScore} · 稳定 {rep.stabilityScore}
                      </span>
                    </div>

                    <p className="text-sm leading-6 text-[#16161A]">{rep.verdict}</p>

                    {rep.screenshotDataUrl && (
                      <img
                        src={rep.screenshotDataUrl}
                        alt={`试玩官 ${rep.testerName} 实机标注图`}
                        className="max-h-36 w-auto rounded-[8px] border border-[#E3DDD3] object-contain"
                      />
                    )}

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                      <span className="mono text-[10px] text-[#6E6F76]">
                        {rep.annotations.length > 0
                          ? `含 ${rep.annotations.length} 处画板批注`
                          : "文字四维评测"}{" "}
                        · {formatDate(new Date(rep.createdAt))}
                      </span>

                      {alreadyConverted ? (
                        <StatusBadge tone="verified">已转迭代工单</StatusBadge>
                      ) : (
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          data-testid={`convert-report-${rep.id}`}
                          onClick={() => openConvert(rep)}
                          className="h-7 rounded-[7px] border-[#D96B27]/50 bg-[#FFFFFF] px-2.5 text-[11px] font-semibold text-[#A84910] hover:bg-[#FBE9DC]"
                        >
                          <Plus className="size-3" />
                          转为迭代工单
                        </Button>
                      )}
                    </div>

                    {convertingReportId === rep.id && (
                      <div className="space-y-2.5 rounded-[8px] border border-[#D96B27]/40 bg-[#FFFFFF] p-3">
                        <div className="grid gap-2 sm:grid-cols-[1fr_110px]">
                          <div>
                            <Label className="text-[11px] text-[#55565E]">工单标题</Label>
                            <Input
                              value={ticketTitle}
                              onChange={(e) => setTicketTitle(e.target.value)}
                              className="mt-1 h-8 rounded-[6px] bg-[#FAF7F2] text-xs"
                            />
                          </div>
                          <div>
                            <Label className="text-[11px] text-[#55565E]">目标版本</Label>
                            <Input
                              value={ticketTargetVersion}
                              onChange={(e) => setTicketTargetVersion(e.target.value)}
                              placeholder="1.1.0"
                              className="mt-1 h-8 rounded-[6px] bg-[#FAF7F2] text-xs"
                            />
                          </div>
                        </div>
                        <div>
                          <Label className="text-[11px] text-[#55565E]">迭代需求详情</Label>
                          <Textarea
                            value={ticketDetail}
                            onChange={(e) => setTicketDetail(e.target.value)}
                            className="mt-1 min-h-16 rounded-[6px] bg-[#FAF7F2] text-xs"
                          />
                        </div>
                        <div className="flex justify-end gap-2">
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            onClick={() => setConvertingReportId(null)}
                            className="h-7 rounded-[6px] text-[11px]"
                          >
                            取消
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            disabled={reportToTicket.isPending}
                            onClick={() => void handleCreateTicket(rep.id)}
                            className="h-7 rounded-[6px] bg-[#D96B27] text-[11px] text-white hover:bg-[#C25B1B]"
                          >
                            {reportToTicket.isPending && <LoaderCircle className="size-3 animate-spin" />}
                            确认建单
                          </Button>
                        </div>
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
          )}
        </div>

        {/* Right: Iteration Tickets & Version Resolution */}
        <div className="space-y-3 rounded-[14px] border border-[#E3DDD3] bg-[#FFFFFF] p-5">
          <div className="flex items-center justify-between border-b border-[#E3DDD3] pb-3">
            <h3 className="flex items-center gap-2 text-base font-bold text-[#16161A]">
              <GitPullRequest className="size-4 text-[#1F8A5B]" />
              版本迭代工单队列
            </h3>
            <span className="mono text-[10px] text-[#6E6F76]">{tickets.length} TICKETS</span>
          </div>

          {tickets.length === 0 ? (
            <p className="rounded-[10px] border border-dashed border-[#C9C2B6] bg-[#FAF7F2] p-6 text-center text-xs text-[#6E6F76]">
              暂无迭代工单。点击左侧任意试玩官评单上的「转为迭代工单」，即可追踪版本修复闭环。
            </p>
          ) : (
            <div className="space-y-3">
              {tickets.map((ticket) => (
                <article
                  key={ticket.id}
                  data-testid={`iteration-ticket-${ticket.id}`}
                  className="space-y-2.5 rounded-[10px] border border-[#E3DDD3] bg-[#FAF7F2] p-3.5 text-xs"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <StatusBadge
                        tone={
                          ticket.status === "resolved"
                            ? "verified"
                            : ticket.status === "in_progress"
                              ? "lime"
                              : "warning"
                        }
                      >
                        {ticket.status === "resolved"
                          ? "已发布解决"
                          : ticket.status === "in_progress"
                            ? "迭代中"
                            : "待修复"}
                      </StatusBadge>
                      {!gameId && (
                        <span className="font-semibold text-[#A84910]">《{ticket.gameTitle}》</span>
                      )}
                      {ticket.targetVersion && (
                        <span className="mono rounded bg-[#FFFFFF] px-1.5 py-0.5 text-[10px] text-[#55565E]">
                          目标 v{ticket.targetVersion}
                        </span>
                      )}
                    </div>
                    <span className="mono text-[10px] text-[#6E6F76]">
                      反馈人：{ticket.reporterName}
                    </span>
                  </div>

                  <h4 className="text-sm font-bold text-[#16161A]">{ticket.title}</h4>
                  <p className="whitespace-pre-wrap leading-6 text-[#55565E]">{ticket.detail}</p>

                  {ticket.status === "resolved" ? (
                    <div className="rounded-[8px] border border-[#B5DFC9] bg-[#E4F2EA]/75 px-3 py-2 text-[11px] text-[#16161A]">
                      <span className="font-semibold text-[#1F8A5B]">
                        ✓ 已在版本 {ticket.resolvedVersionLabel ? `v${ticket.resolvedVersionLabel}` : `#${ticket.resolvedVersionId}`} 解决：
                      </span>
                      {ticket.resolutionNote}
                    </div>
                  ) : (
                    <div className="pt-1">
                      {resolvingTicketId === ticket.id ? (
                        <div className="space-y-2.5 rounded-[8px] border border-[#B5DFC9] bg-[#FFFFFF] p-3">
                          <div>
                            <Label className="text-[11px] text-[#55565E]">关联修复版本号</Label>
                            <select
                              value={selectedVersionId || String(availableVersions[0]?.id ?? "")}
                              onChange={(e) => setSelectedVersionId(e.target.value)}
                              className="mt-1 h-8 w-full rounded-[6px] border border-[#C9C2B6] bg-[#FAF7F2] px-2 text-xs text-[#16161A]"
                            >
                              {availableVersions.length === 0 ? (
                                <option value="">请先上传可运行版本包</option>
                              ) : (
                                availableVersions.map((v) => (
                                  <option key={v.id} value={v.id}>
                                    v{v.version} (Build #{v.id})
                                  </option>
                                ))
                              )}
                            </select>
                          </div>
                          <div>
                            <Label className="text-[11px] text-[#55565E]">修复说明（将同步给反馈试玩官）</Label>
                            <Textarea
                              value={resolutionNote}
                              onChange={(e) => setResolutionNote(e.target.value)}
                              placeholder="例如：已放大移动端虚拟摇杆热区并优化第 2 关碰撞判定…"
                              className="mt-1 min-h-16 rounded-[6px] bg-[#FAF7F2] text-xs"
                            />
                          </div>
                          <div className="flex justify-end gap-2">
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              onClick={() => {
                                setResolvingTicketId(null);
                                setResolvingGameId(null);
                              }}
                              className="h-7 rounded-[6px] text-[11px]"
                            >
                              取消
                            </Button>
                            <Button
                              type="button"
                              size="sm"
                              disabled={resolveTicket.isPending}
                              onClick={() => void handleResolveTicket(ticket.id)}
                              className="h-7 rounded-[6px] bg-[#1F8A5B] text-[11px] text-white hover:bg-[#186E48]"
                            >
                              {resolveTicket.isPending && <LoaderCircle className="size-3 animate-spin" />}
                              确认关联版本并解决
                            </Button>
                          </div>
                        </div>
                      ) : (
                        <div className="flex items-center justify-between gap-2">
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            data-testid={`resolve-ticket-${ticket.id}`}
                            onClick={() => openResolve(ticket)}
                            className="h-7 rounded-[7px] border-[#1F8A5B]/50 bg-[#FFFFFF] px-2.5 text-[11px] font-semibold text-[#1F8A5B] hover:bg-[#E4F2EA]"
                          >
                            <CheckCircle2 className="size-3" />
                            选择新版本并标记解决
                          </Button>
                          {!gameId && (
                            <Link
                              to={`/studio/games/${ticket.gameId}`}
                              className="text-[11px] font-semibold text-[#A84910] hover:underline"
                            >
                              去上传新版本 →
                            </Link>
                          )}
                        </div>
                      )}
                    </div>
                  )}
                </article>
              ))}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
