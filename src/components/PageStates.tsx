import { AlertCircle, ArrowRight, Inbox, LoaderCircle } from "lucide-react";
import { Link } from "react-router";
import { Button } from "@/components/ui/button";

export function PageHeading({
  eyebrow,
  title,
  description,
  action,
}: {
  eyebrow: string;
  title: string;
  description?: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col justify-between gap-6 border-b border-[#E3DDD3] pb-7 md:flex-row md:items-end">
      <div className="max-w-3xl">
        <p className="eyebrow">{eyebrow}</p>
        <h1 className="display-title mt-3 text-3xl text-[#16161A] md:text-5xl">{title}</h1>
        {description && (
          <p className="mt-3.5 max-w-2xl text-sm leading-7 text-[#55565E] md:text-base">
            {description}
          </p>
        )}
      </div>
      {action}
    </div>
  );
}

export function LoadingGrid({ count = 6 }: { count?: number }) {
  return (
    <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
      {Array.from({ length: count }).map((_, i) => (
        <div key={i}>
          <div className="skeleton aspect-[16/10] w-full rounded-[10px]" />
          <div className="skeleton mt-4 h-5 w-2/3" />
          <div className="skeleton mt-3 h-3 w-1/3" />
        </div>
      ))}
    </div>
  );
}

export function LoadingBlock({ label = "正在读取真实数据" }: { label?: string }) {
  return (
    <div className="flex min-h-56 items-center justify-center gap-3 text-sm text-[#55565E]">
      <LoaderCircle className="size-4 animate-spin text-[#D96B27]" />
      {label}
    </div>
  );
}

export function ErrorState({ message, retry }: { message?: string; retry?: () => void }) {
  return (
    <div className="flex min-h-56 flex-col items-center justify-center rounded-[14px] border border-[#EBC6C6] bg-[#FDF5F5] p-8 text-center">
      <AlertCircle className="size-7 text-[#C53838]" />
      <h2 className="mt-4 text-lg font-semibold text-[#16161A]">这次没有加载成功</h2>
      <p className="mt-2 max-w-lg text-sm leading-6 text-[#55565E]">
        {message || "网络或服务暂时不可用，请稍后重试。"}
      </p>
      {retry && (
        <Button variant="outline" className="mt-6" onClick={retry}>
          重新加载
        </Button>
      )}
    </div>
  );
}

export function EmptyState({
  title = "这里还没有内容",
  description,
  actionHref,
  actionLabel,
  onAction,
}: {
  title?: string;
  description: string;
  actionHref?: string;
  actionLabel?: string;
  onAction?: () => void;
}) {
  return (
    <div className="flex min-h-56 flex-col items-center justify-center rounded-[14px] border border-dashed border-[#C9C2B6] bg-[#FFFFFF] px-6 py-12 text-center">
      <Inbox className="size-8 text-[#6E6F76]" strokeWidth={1.3} />
      <h2 className="mt-5 text-lg font-semibold text-[#16161A]">{title}</h2>
      <p className="mt-2 max-w-md text-sm leading-6 text-[#55565E]">{description}</p>
      {actionHref && (
        <Button asChild variant="outline" className="mt-6">
          <Link to={actionHref}>
            {actionLabel || "去看看"}
            <ArrowRight />
          </Link>
        </Button>
      )}
      {!actionHref && onAction && (
        <Button variant="outline" className="mt-6" onClick={onAction}>
          {actionLabel || "开始"}
          <ArrowRight />
        </Button>
      )}
    </div>
  );
}

export function StatusBadge({
  children,
  tone = "neutral",
}: {
  children: React.ReactNode;
  tone?: "lime" | "neutral" | "warning" | "danger" | "blue" | "verified";
}) {
  const classes = {
    lime: "border-[#F1C5A6] bg-[#FBE9DC] text-[#A84910]",
    verified: "border-[#B5DFC9] bg-[#E4F2EA] text-[#1F8A5B]",
    neutral: "border-[#E3DDD3] bg-[#F2EDE4] text-[#55565E]",
    warning: "border-[#EAD3A0] bg-[#FBF3DF] text-[#9A6008]",
    danger: "border-[#EBC6C6] bg-[#FDF1F1] text-[#B83232]",
    blue: "border-[#C6D8EC] bg-[#EEF4FB] text-[#285A8B]",
  };
  return (
    <span
      className={`mono inline-flex items-center rounded-[6px] border px-2 py-1 text-[10px] font-medium uppercase leading-none tracking-[.06em] ${classes[tone]}`}
    >
      {children}
    </span>
  );
}

export function Metric({
  label,
  value,
  note,
}: {
  label: string;
  value: React.ReactNode;
  note?: string;
}) {
  return (
    <div className="border-l border-[#E3DDD3] pl-4 first:border-l-0 first:pl-0 md:pl-6">
      <p className="mono text-[10px] uppercase tracking-[.1em] text-[#6E6F76]">{label}</p>
      <p className="mono mt-2 text-2xl font-semibold tracking-[-.04em] text-[#16161A] md:text-3xl">
        {value}
      </p>
      {note && <p className="mt-1 text-xs text-[#55565E]">{note}</p>}
    </div>
  );
}
