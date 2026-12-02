import Link from "next/link";
import { AlertTriangle } from "lucide-react";
import { notFound } from "next/navigation";
import { ActionTimeline } from "@/components/ActionTimeline";
import { ReviewActions } from "@/components/ReviewActions";
import { StatusBadge } from "@/components/StatusBadge";
import { formatCents, formatDate } from "@/lib/format";
import { prisma } from "@/lib/db";

export const dynamic = "force-dynamic";

type Params = { params: Promise<{ id: string }> };

export default async function EscalationPage({ params }: Params) {
  const { id } = await params;

  const escalation = await prisma.escalation.findUnique({
    where: { id },
    include: {
      order: {
        include: {
          customer: true,
          refunds: true,
          replacements: {
            orderBy: { createdAt: "desc" },
          },
        },
      },
      supportRequest: {
        include: {
          actionLogs: {
            orderBy: { createdAt: "asc" },
          },
          agentRuns: {
            orderBy: { startedAt: "desc" },
            take: 1,
            include: {
              toolCalls: {
                orderBy: [{ stepIndex: "asc" }, { createdAt: "asc" }],
              },
            },
          },
        },
      },
    },
  });

  if (!escalation) {
    notFound();
  }

  const agentRun = escalation.supportRequest.agentRuns[0];
  const proposed = escalation.proposedAction as Record<string, unknown>;

  return (
    <main className="mx-auto w-full max-w-5xl space-y-8 px-6 py-10">
      <div>
        <Link href="/" className="text-sm text-zinc-500 hover:text-zinc-800">
          ← Back to queue
        </Link>
      </div>

      <header className="space-y-3">
        <div className="inline-flex items-center gap-2 rounded border border-orange-200 bg-orange-50 px-3 py-1.5 text-sm font-medium text-orange-900">
          <AlertTriangle className="h-4 w-4" aria-hidden />
          Human attention required
        </div>
        <h1 className="text-3xl font-semibold tracking-tight text-zinc-900">
          Escalation review
        </h1>
        <div className="flex flex-wrap items-center gap-3">
          <StatusBadge status={escalation.status} />
          <span className="text-sm text-zinc-500">
            Created {formatDate(escalation.createdAt)}
          </span>
        </div>
      </header>

      <div className="grid gap-6 lg:grid-cols-2">
        <section className="space-y-4 rounded border border-zinc-200 bg-white p-4">
          <h2 className="text-sm font-semibold uppercase tracking-wide text-zinc-500">
            Customer request
          </h2>
          <p className="text-base text-zinc-900">{escalation.supportRequest.message}</p>
          <p className="text-sm text-zinc-600">
            Escalation reason: {escalation.reason}
          </p>
        </section>

        <section className="space-y-4 rounded border border-zinc-200 bg-white p-4">
          <h2 className="text-sm font-semibold uppercase tracking-wide text-zinc-500">
            Proposed action
          </h2>
          <pre className="overflow-x-auto rounded bg-zinc-50 p-3 text-xs text-zinc-800">
            {JSON.stringify(proposed, null, 2)}
          </pre>
          <ReviewActions escalationId={escalation.id} status={escalation.status} />
        </section>
      </div>

      <section className="space-y-4 rounded border border-zinc-200 bg-white p-4">
        <h2 className="text-sm font-semibold uppercase tracking-wide text-zinc-500">
          Order information
        </h2>
        {escalation.order ? (
          <dl className="grid gap-3 text-sm sm:grid-cols-2">
            <div>
              <dt className="text-zinc-500">Order</dt>
              <dd className="font-medium">#{escalation.order.orderNumber}</dd>
            </div>
            <div>
              <dt className="text-zinc-500">Status</dt>
              <dd className="font-medium">{escalation.order.status}</dd>
            </div>
            <div>
              <dt className="text-zinc-500">Paid</dt>
              <dd className="font-medium">
                {formatCents(escalation.order.amountPaidCents, escalation.order.currency)}
              </dd>
            </div>
            <div>
              <dt className="text-zinc-500">Customer</dt>
              <dd className="font-medium">
                {escalation.order.customer.name} ({escalation.order.customer.email})
              </dd>
            </div>
            <div className="sm:col-span-2">
              <dt className="text-zinc-500">Item</dt>
              <dd className="font-medium">{escalation.order.itemSummary}</dd>
            </div>
            <div className="sm:col-span-2">
              <dt className="text-zinc-500">Existing refunds</dt>
              <dd className="font-medium">
                {escalation.order.refunds.length === 0
                  ? "None"
                  : escalation.order.refunds
                      .map((r) => formatCents(r.amountCents))
                      .join(", ")}
              </dd>
            </div>
            <div className="sm:col-span-2">
              <dt className="text-zinc-500">Replacements</dt>
              <dd className="font-medium">
                {escalation.order.replacements.length === 0
                  ? "None"
                  : escalation.order.replacements
                      .map((r) => `${r.status}: ${r.reason}`)
                      .join("; ")}
              </dd>
            </div>
          </dl>
        ) : (
          <p className="text-sm text-zinc-600">No order linked to this escalation.</p>
        )}
      </section>

      <section className="space-y-4 rounded border border-zinc-200 bg-white p-4">
        <h2 className="text-sm font-semibold uppercase tracking-wide text-zinc-500">
          Agent reasoning
        </h2>
        <p className="text-sm leading-6 text-zinc-800">
          {escalation.agentReasoning || agentRun?.reasoningSummary || "No reasoning stored."}
        </p>
        {agentRun ? (
          <div className="space-y-2">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-zinc-500">
              Tool calls
            </h3>
            <ul className="space-y-2 text-sm">
              {agentRun.toolCalls.map((call) => (
                <li key={call.id} className="rounded bg-zinc-50 p-3">
                  <p className="font-medium text-zinc-900">
                    Step {call.stepIndex}: {call.toolName}
                  </p>
                  <pre className="mt-2 overflow-x-auto text-xs text-zinc-600">
                    {JSON.stringify(
                      { arguments: call.arguments, result: call.result },
                      null,
                      2,
                    )}
                  </pre>
                </li>
              ))}
            </ul>
          </div>
        ) : null}
      </section>

      <section className="space-y-4 rounded border border-zinc-200 bg-white p-4">
        <h2 className="text-sm font-semibold uppercase tracking-wide text-zinc-500">
          Action log
        </h2>
        <ActionTimeline
          logs={escalation.supportRequest.actionLogs.map((log) => ({
            ...log,
            createdAt: log.createdAt.toISOString(),
          }))}
        />
      </section>
    </main>
  );
}
