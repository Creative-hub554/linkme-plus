"use client";

import { useEffect, useState } from "react";
import { clientRequest, jsonBody } from "@/lib/client-request";
import { Button } from "@/components/ui/button";

interface PendingRequest {
  id: string;
  userId: string;
  email: string | null;
  action: string;
  createdAt: string;
}

export function PrivacyQueue() {
  const [page, setPage] = useState(1);
  const [revision, setRevision] = useState(0);
  const [queue, setQueue] = useState<{
    requests: PendingRequest[];
    hasMore: boolean;
  } | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    void clientRequest<{ requests: PendingRequest[]; hasMore: boolean }>(
      `/api/admin/privacy?page=${page}&limit=20`,
      { signal: controller.signal },
    )
      .then((result) => setQueue(result))
      .catch((error: Error) => {
        if (!controller.signal.aborted) setError(error.message);
      });
    return () => controller.abort();
  }, [page, revision]);

  async function complete(id: string) {
    setBusy(true);
    setError("");
    try {
      await clientRequest(
        "/api/admin/privacy",
        jsonBody({ id, completed: true }),
      );
      setSelected(null);
      setQueue(null);
      setPage(1);
      setRevision((value) => value + 1);
    } catch (error) {
      setError(
        error instanceof Error
          ? error.message
          : "Unable to update the request.",
      );
    } finally {
      setBusy(false);
    }
  }

  function goTo(nextPage: number) {
    setSelected(null);
    setQueue(null);
    setError("");
    setPage(nextPage);
  }

  return (
    <section aria-label="Privacy requests" className="space-y-4">
      <p className="text-sm text-muted-foreground">
        Record completion after you have fulfilled the request.
      </p>
      {error && (
        <p role="alert" className="text-destructive">
          {error}
        </p>
      )}
      {!queue && !error && <p role="status">Loading privacy requests…</p>}
      {!queue && error && (
        <Button
          variant="outline"
          onClick={() => {
            setError("");
            setRevision((value) => value + 1);
          }}
        >
          Try again
        </Button>
      )}
      {queue?.requests.length === 0 && <p>No pending requests on this page.</p>}
      {queue?.requests.map((item) => (
        <article
          key={item.id}
          className="space-y-2 rounded-xl border bg-card p-4"
        >
          <h3 className="font-semibold">
            {item.action === "privacy.deletion.requested"
              ? "Account deletion"
              : "Data copy"}
          </h3>
          {item.email && <p>{item.email}</p>}
          <p className="break-all text-sm text-muted-foreground">
            Account {item.userId}
          </p>
          <time className="block text-sm" dateTime={item.createdAt}>
            {new Date(item.createdAt).toLocaleString()}
          </time>
          {selected === item.id ? (
            <div className="flex flex-wrap gap-2">
              <Button disabled={busy} onClick={() => void complete(item.id)}>
                Confirm fulfillment
              </Button>
              <Button
                disabled={busy}
                variant="outline"
                onClick={() => setSelected(null)}
              >
                Cancel
              </Button>
            </div>
          ) : (
            <Button
              disabled={busy}
              variant="outline"
              onClick={() => setSelected(item.id)}
            >
              Mark fulfilled
            </Button>
          )}
        </article>
      ))}
      {queue && (page > 1 || queue.hasMore) && (
        <div className="flex gap-2">
          <Button
            variant="outline"
            disabled={busy || page === 1}
            onClick={() => goTo(page - 1)}
          >
            Previous page
          </Button>
          <Button
            variant="outline"
            disabled={busy || !queue.hasMore}
            onClick={() => goTo(page + 1)}
          >
            Next page
          </Button>
        </div>
      )}
    </section>
  );
}
