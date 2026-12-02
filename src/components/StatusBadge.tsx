import { AlertTriangle, CheckCircle2, Clock3, XCircle } from "lucide-react";

const styles: Record<string, string> = {
  received: "bg-zinc-100 text-zinc-700",
  processing: "bg-amber-50 text-amber-800",
  auto_resolved: "bg-emerald-50 text-emerald-800",
  escalated: "bg-orange-50 text-orange-800",
  resolved: "bg-sky-50 text-sky-800",
  rejected: "bg-rose-50 text-rose-800",
  pending: "bg-orange-50 text-orange-800",
  approved: "bg-emerald-50 text-emerald-800",
};

export function StatusBadge({ status }: { status: string }) {
  const needsHuman =
    status === "escalated" || status === "pending" || status === "processing";

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded px-2 py-1 text-xs font-medium ${styles[status] ?? "bg-zinc-100 text-zinc-700"}`}
    >
      {needsHuman ? (
        <AlertTriangle className="h-3.5 w-3.5" aria-hidden />
      ) : status === "rejected" ? (
        <XCircle className="h-3.5 w-3.5" aria-hidden />
      ) : status === "auto_resolved" || status === "approved" || status === "resolved" ? (
        <CheckCircle2 className="h-3.5 w-3.5" aria-hidden />
      ) : (
        <Clock3 className="h-3.5 w-3.5" aria-hidden />
      )}
      {status.replaceAll("_", " ")}
    </span>
  );
}
