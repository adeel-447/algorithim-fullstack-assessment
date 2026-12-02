import { formatDate } from "@/lib/format";

type ActionLog = {
  id: string;
  actor: string;
  type: string;
  message: string;
  createdAt: string;
  payload?: unknown;
};

export function ActionTimeline({ logs }: { logs: ActionLog[] }) {
  if (logs.length === 0) {
    return <p className="text-sm text-zinc-500">No action logs yet.</p>;
  }

  return (
    <ol className="space-y-3 border-l border-zinc-200 pl-4">
      {logs.map((log) => (
        <li key={log.id} className="relative">
          <span className="absolute -left-[21px] top-1.5 h-2.5 w-2.5 rounded-full bg-zinc-400" />
          <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
            <span className="text-xs font-semibold uppercase tracking-wide text-zinc-500">
              {log.actor}
            </span>
            <span className="text-xs text-zinc-400">{formatDate(log.createdAt)}</span>
          </div>
          <p className="text-sm font-medium text-zinc-900">{log.type}</p>
          <p className="text-sm text-zinc-600">{log.message}</p>
        </li>
      ))}
    </ol>
  );
}
