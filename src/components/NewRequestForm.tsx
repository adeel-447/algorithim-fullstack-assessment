"use client";

import { LoaderCircle } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

export function NewRequestForm() {
  const router = useRouter();
  const [message, setMessage] = useState("I want a refund for order 1043.");
  const [customerEmail, setCustomerEmail] = useState("alice@example.com");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!submitting) {
      return;
    }

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, [submitting]);

  async function onSubmit(event: React.FormEvent) {
    event.preventDefault();
    setError(null);
    setSubmitting(true);

    try {
      const response = await fetch("/api/support-requests", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message, customerEmail }),
      });

      const data = await response.json();
      if (!response.ok) {
        setError(data.error ?? "Failed to create request");
        setSubmitting(false);
        return;
      }

      if (data.escalationId) {
        router.push(`/escalations/${data.escalationId}`);
        router.refresh();
        return;
      }

      router.push(`/requests/${data.supportRequestId}`);
      router.refresh();
    } catch {
      setError("Something went wrong while contacting the agent.");
      setSubmitting(false);
    }
  }

  return (
    <>
      {submitting ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/55 backdrop-blur-[1px]"
          role="alertdialog"
          aria-modal="true"
          aria-busy="true"
          aria-label="Processing support request"
        >
          <div className="mx-4 w-full max-w-sm rounded-lg border border-zinc-200 bg-white px-6 py-8 text-center shadow-lg">
            <LoaderCircle
              className="mx-auto h-8 w-8 animate-spin text-zinc-900"
              aria-hidden
            />
            <p className="mt-4 text-base font-semibold text-zinc-900">
              Running the support agent…
            </p>
            <p className="mt-2 text-sm leading-6 text-zinc-600">
              Please wait. Navigation is paused until this request finishes.
            </p>
          </div>
        </div>
      ) : null}

      <form
        onSubmit={onSubmit}
        className="space-y-3 rounded border border-zinc-200 bg-white p-4"
        aria-busy={submitting}
      >
        <h2 className="text-sm font-semibold text-zinc-900">
          Submit support request
        </h2>
        <label className="block text-sm text-zinc-700">
          Customer email
          <input
            className="mt-1 w-full rounded border border-zinc-300 px-3 py-2 text-sm disabled:bg-zinc-50"
            value={customerEmail}
            onChange={(e) => setCustomerEmail(e.target.value)}
            disabled={submitting}
          />
        </label>
        <label className="block text-sm text-zinc-700">
          Message
          <textarea
            className="mt-1 w-full rounded border border-zinc-300 px-3 py-2 text-sm disabled:bg-zinc-50"
            rows={3}
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            required
            disabled={submitting}
          />
        </label>
        {error ? <p className="text-sm text-rose-700">{error}</p> : null}
        <button
          type="submit"
          disabled={submitting}
          className="rounded bg-zinc-900 px-3 py-2 text-sm font-medium text-white disabled:opacity-60"
        >
          {submitting ? "Running agent…" : "Submit to agent"}
        </button>
      </form>
    </>
  );
}
