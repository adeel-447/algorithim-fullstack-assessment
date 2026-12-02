"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

export function NewRequestForm() {
  const router = useRouter();
  const [message, setMessage] = useState("I want a refund for order 1043.");
  const [customerEmail, setCustomerEmail] = useState("alice@example.com");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function onSubmit(event: React.FormEvent) {
    event.preventDefault();
    setError(null);

    startTransition(async () => {
      const response = await fetch("/api/support-requests", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message, customerEmail }),
      });

      const data = await response.json();
      if (!response.ok) {
        setError(data.error ?? "Failed to create request");
        return;
      }

      if (data.escalationId) {
        router.push(`/escalations/${data.escalationId}`);
        router.refresh();
        return;
      }

      router.push(`/requests/${data.supportRequestId}`);
      router.refresh();
    });
  }

  return (
    <form onSubmit={onSubmit} className="space-y-3 rounded border border-zinc-200 bg-white p-4">
      <h2 className="text-sm font-semibold text-zinc-900">Submit support request</h2>
      <label className="block text-sm text-zinc-700">
        Customer email
        <input
          className="mt-1 w-full rounded border border-zinc-300 px-3 py-2 text-sm"
          value={customerEmail}
          onChange={(e) => setCustomerEmail(e.target.value)}
        />
      </label>
      <label className="block text-sm text-zinc-700">
        Message
        <textarea
          className="mt-1 w-full rounded border border-zinc-300 px-3 py-2 text-sm"
          rows={3}
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          required
        />
      </label>
      {error ? <p className="text-sm text-rose-700">{error}</p> : null}
      <button
        type="submit"
        disabled={pending}
        className="rounded bg-zinc-900 px-3 py-2 text-sm font-medium text-white disabled:opacity-60"
      >
        {pending ? "Running agent…" : "Submit to agent"}
      </button>
    </form>
  );
}
