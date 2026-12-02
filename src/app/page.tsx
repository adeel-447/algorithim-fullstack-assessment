import Link from "next/link";
import { AlertTriangle, CheckCircle2 } from "lucide-react";
import { NewRequestForm } from "@/components/NewRequestForm";
import { StatusBadge } from "@/components/StatusBadge";
import { formatDate } from "@/lib/format";
import { prisma } from "@/lib/db";

export const dynamic = "force-dynamic";

export default async function QueuePage() {
  const requests = await prisma.supportRequest.findMany({
    orderBy: { createdAt: "desc" },
    include: {
      order: true,
      escalations: {
        orderBy: { createdAt: "desc" },
        take: 1,
      },
      agentRuns: {
        orderBy: { startedAt: "desc" },
        take: 1,
      },
    },
  });

  return (
    <main className="mx-auto w-full max-w-5xl space-y-8 px-6 py-10">
      <header className="space-y-2">
        <p className="text-sm font-medium uppercase tracking-wide text-zinc-500">
          Support Operations Console
        </p>
        <h1 className="text-3xl font-semibold tracking-tight text-zinc-900">
          Review queue
        </h1>
        <p className="max-w-2xl text-sm leading-6 text-zinc-600">
          Humans stay in the center. Orange alert icons mark requests that need
          your decision. Auto-resolved items show a checkmark.
        </p>
      </header>

      <NewRequestForm />

      <section className="space-y-3">
        <h2 className="text-lg font-semibold text-zinc-900">Incoming requests</h2>
        <div className="overflow-hidden rounded border border-zinc-200 bg-white">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-zinc-200 bg-zinc-50 text-xs uppercase tracking-wide text-zinc-500">
              <tr>
                <th className="px-4 py-3">Attention</th>
                <th className="px-4 py-3">Request</th>
                <th className="px-4 py-3">Decision</th>
                <th className="px-4 py-3">Reason</th>
                <th className="px-4 py-3">When</th>
              </tr>
            </thead>
            <tbody>
              {requests.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-4 py-8 text-center text-zinc-500">
                    No support requests yet. Submit one above.
                  </td>
                </tr>
              ) : (
                requests.map((request) => {
                  const escalation = request.escalations[0];
                  const needsHuman =
                    request.status === "escalated" &&
                    escalation?.status === "pending";
                  const href = escalation
                    ? `/escalations/${escalation.id}`
                    : `/requests/${request.id}`;

                  return (
                    <tr key={request.id} className="border-b border-zinc-100 last:border-0">
                      <td className="px-4 py-3">
                        {needsHuman ? (
                          <span className="inline-flex items-center gap-1 text-orange-700">
                            <AlertTriangle className="h-4 w-4" aria-label="Needs human attention" />
                            <span className="text-xs font-medium">Review</span>
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-emerald-700">
                            <CheckCircle2 className="h-4 w-4" aria-label="Handled" />
                            <span className="text-xs font-medium">Clear</span>
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <Link href={href} className="font-medium text-zinc-900 underline-offset-2 hover:underline">
                          {request.message.slice(0, 72)}
                          {request.message.length > 72 ? "…" : ""}
                        </Link>
                        <div className="mt-1 text-xs text-zinc-500">
                          {request.order
                            ? `Order #${request.order.orderNumber}`
                            : "No linked order"}
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <StatusBadge status={request.status} />
                      </td>
                      <td className="px-4 py-3 text-zinc-600">
                        {escalation?.reason ?? request.outcome ?? "—"}
                      </td>
                      <td className="px-4 py-3 text-zinc-500">
                        {formatDate(request.createdAt)}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>
    </main>
  );
}
