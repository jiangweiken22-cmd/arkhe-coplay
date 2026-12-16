import { AlertCircle, ArrowRight, Inbox, LoaderCircle } from "lucide-react";
import { Link } from "react-router";
import { Button } from "@/components/ui/button";

export function PageHeading({ eyebrow, title, description, action }: { eyebrow: string; title: string; description?: string; action?: React.ReactNode }) {
  return (
    <div className="flex flex-col justify-between gap-6 border-b border-[#2a2a2a] pb-8 md:flex-row md:items-end">
      <div className="max-w-3xl">
        <p className="eyebrow">{eyebrow}</p>
        <h1 className="display-title mt-4 text-4xl md:text-5xl">{title}</h1>
        {description && <p className="mt-4 max-w-2xl text-sm leading-7 text-neutral-400 md:text-base">{description}</p>}
      </div>
      {action}
    </div>
  );
}

export function LoadingGrid({ count = 6 }: { count?: number }) {
  return <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">{Array.from({ length: count }).map((_, i) => <div key={i}><div className="skeleton aspect-[16/10] w-full" /><div className="skeleton mt-4 h-5 w-2/3" /><div className="skeleton mt-3 h-3 w-1/3" /></div>)}</div>;
}

export function LoadingBlock({ label = "正在读取真实数据" }: { label?: string }) {
  return <div className="flex min-h-56 items-center justify-center gap-3 text-sm text-neutral-500"><LoaderCircle className="size-4 animate-spin text-[#ee9833]" />{label}</div>;
}

export function ErrorState({ message, retry }: { message?: string; retry?: () => void }) {
  return (
    <div className="flex min-h-56 flex-col items-center justify-center border border-[#382929] bg-[#160f0f] p-8 text-center">
      <AlertCircle className="size-7 text-red-400" /><h2 className="mt-4 text-lg font-semibold">这次没有加载成功</h2>
      <p className="mt-2 max-w-lg text-sm leading-6 text-neutral-400">{message || "网络或服务暂时不可用，请稍后重试。"}</p>
      {retry && <Button variant="outline" className="mt-6" onClick={retry}>重新加载</Button>}
    </div>
  );
}

export function EmptyState({ title = "这里还没有内容", description, actionHref, actionLabel, onAction }: { title?: string; description: string; actionHref?: string; actionLabel?: string; onAction?: () => void }) {
  return (
    <div className="flex min-h-56 flex-col items-center justify-center border border-dashed border-[#333] px-6 py-12 text-center">
      <Inbox className="size-8 text-neutral-600" strokeWidth={1.3} /><h2 className="mt-5 text-lg font-semibold">{title}</h2>
      <p className="mt-2 max-w-md text-sm leading-6 text-neutral-500">{description}</p>
      {actionHref && <Button asChild variant="outline" className="mt-6"><Link to={actionHref}>{actionLabel || "去看看"}<ArrowRight /></Link></Button>}
      {!actionHref && onAction && <Button variant="outline" className="mt-6" onClick={onAction}>{actionLabel || "开始"}<ArrowRight /></Button>}
    </div>
  );
}

export function StatusBadge({ children, tone = "neutral" }: { children: React.ReactNode; tone?: "lime" | "neutral" | "warning" | "danger" | "blue" }) {
  const classes = { lime: "border-[#567d20] bg-[#17210d] text-[#ee9833]", neutral: "border-[#333] bg-[#171717] text-neutral-400", warning: "border-[#705522] bg-[#211a0d] text-amber-300", danger: "border-[#663333] bg-[#211111] text-red-300", blue: "border-[#294a62] bg-[#0d1921] text-sky-300" };
  return <span className={`mono inline-flex items-center border px-2 py-1 text-[9px] uppercase leading-none tracking-[.08em] ${classes[tone]}`}>{children}</span>;
}

export function Metric({ label, value, note }: { label: string; value: React.ReactNode; note?: string }) {
  return <div className="border-l border-[#333] pl-4 first:border-l-0 first:pl-0 md:pl-6"><p className="mono text-[10px] uppercase tracking-[.1em] text-neutral-500">{label}</p><p className="mono mt-2 text-2xl font-medium tracking-[-.06em] md:text-3xl">{value}</p>{note && <p className="mt-1 text-xs text-neutral-500">{note}</p>}</div>;
}
