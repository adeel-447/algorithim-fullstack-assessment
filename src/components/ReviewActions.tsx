"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

export function ReviewActions({
  escalationId,
  status,
}: {
  escalationId: string;
  status: string;
}) {
  const router = useRouter();
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  if (status !== "pending") {
    return (
      <p className="rounded border border-zinc-200 bg-zinc-50 px-3 py-2 text-sm text-zinc-700">
        This escalation is already <strong>{status}</strong>. No further action needed.
      </p>
    );
  }

  async function act(path: "approve" | "reject") {
    setError(null);
    setInfo(null);

    startTransition(async () => {
      const response = await fetch(`/api/escalations/${escalationId}/${path}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reviewNote: note || undefined }),
      });
      const data = await response.json();

      if (!response.ok) {
        if (data.code === "ALREADY_RESOLVED") {
          setInfo(`Already resolved as ${data.status}. Refreshing…`);
          router.refresh();
          return;
        }
        setError(data.message ?? "Action failed");
        router.refresh();
        return;
      }

      router.refresh();
    });
  }

  return (
    <div className="space-y-3 rounded border border-orange-200 bg-orange-50/40 p-4">
      <p className="text-sm font-semibold text-orange-900">
        Human attention required — approve executes the guarded action once.
      </p>
      <label className="block text-sm text-zinc-700">
        Review note (optional)
        <input
          className="mt-1 w-full rounded border border-zinc-300 bg-white px-3 py-2 text-sm"
          value={note}
          onChange={(e) => setNote(e.target.value)}
        />
      </label>
      {error ? <p className="text-sm text-rose-700">{error}</p> : null}
      {info ? <p className="text-sm text-amber-800">{info}</p> : null}
      <div className="flex gap-2">
        <button
          type="button"
          disabled={pending}
          onClick={() => act("approve")}
          className="rounded bg-emerald-700 px-3 py-2 text-sm font-medium text-white disabled:opacity-60"
        >
          {pending ? "Working…" : "Approve"}
        </button>
        <button
          type="button"
          disabled={pending}
          onClick={() => act("reject")}
          className="rounded border border-zinc-300 bg-white px-3 py-2 text-sm font-medium text-zinc-800 disabled:opacity-60"
        >
          Reject
        </button>
      </div>
    </div>
  );
}
