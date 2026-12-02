import Link from "next/link";
import { notFound } from "next/navigation";
import { ActionTimeline } from "@/components/ActionTimeline";
import { StatusBadge } from "@/components/StatusBadge";
import { formatDate } from "@/lib/format";
import { prisma } from "@/lib/db";

export const dynamic = "force-dynamic";

type Params = { params: Promise<{ id: string }> };

export default async function RequestDetailPage({ params }: Params) {
  const { id } = await params;

  const supportRequest = await prisma.supportRequest.findUnique({
    where: { id },
    include: {
      order: true,
      escalations: { orderBy: { createdAt: "desc" } },
      actionLogs: { orderBy: { createdAt: "asc" } },
      agentRuns: {
        orderBy: { startedAt: "desc" },
        include: {
          toolCalls: {
            orderBy: [{ stepIndex: "asc" }, { createdAt: "asc" }],
          },
        },
      },
    },
  });

  if (!supportRequest) {
    notFound();
  }

  const escalation = supportRequest.escalations[0];

  return (
    <main className="mx-auto w-full max-w-4xl space-y-8 px-6 py-10">
      <Link href="/" className="text-sm text-zinc-500 hover:text-zinc-800">
        ← Back to queue
      </Link>

      <header className="space-y-3">
        <h1 className="text-3xl font-semibold tracking-tight text-zinc-900">
          Support request
        </h1>
        <StatusBadge status={supportRequest.status} />
        <p className="text-sm text-zinc-500">{formatDate(supportRequest.createdAt)}</p>
      </header>

      <section className="rounded border border-zinc-200 bg-white p-4">
        <p className="text-base text-zinc-900">{supportRequest.message}</p>
        <p className="mt-2 text-sm text-zinc-600">
          Outcome: {supportRequest.outcome ?? "—"}
        </p>
        {supportRequest.order ? (
          <p className="mt-1 text-sm text-zinc-600">
            Order #{supportRequest.order.orderNumber} ({supportRequest.order.status})
          </p>
        ) : null}
        {escalation ? (
          <p className="mt-3 text-sm">
            <Link
              href={`/escalations/${escalation.id}`}
              className="font-medium text-orange-800 underline"
            >
              Open escalation review
            </Link>
          </p>
        ) : null}
      </section>

      <section className="rounded border border-zinc-200 bg-white p-4">
        <h2 className="mb-4 text-sm font-semibold uppercase tracking-wide text-zinc-500">
          Action log
        </h2>
        <ActionTimeline
          logs={supportRequest.actionLogs.map((log) => ({
            ...log,
            createdAt: log.createdAt.toISOString(),
          }))}
        />
      </section>
    </main>
  );
}
