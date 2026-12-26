"use client";

import { useEffect, useState, type FormEvent } from "react";
import { clientRequest, jsonBody } from "@/lib/client-request";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

interface PrivacyRequest {
  id: string;
  action: string;
  createdAt: string;
  completedAt: string | null;
}

export function PrivacyRequests() {
  const [requests, setRequests] = useState<PrivacyRequest[] | null>(null);
  const [confirmation, setConfirmation] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [loadAttempt, setLoadAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    void clientRequest<{ requests: PrivacyRequest[] }>("/api/privacy", {
      signal: controller.signal,
    })
      .then(({ requests }) => setRequests(requests))
      .catch((error: Error) => {
        if (!controller.signal.aborted) setError(error.message);
      });
    return () => controller.abort();
  }, [loadAttempt]);

  async function submit(kind: "deletion" | "export") {
    if (busy || !requests) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const { request } = await clientRequest<{ request: PrivacyRequest }>(
        "/api/privacy",
        jsonBody({
          kind,
          confirmation: kind === "deletion" ? confirmation : undefined,
        }),
      );
      setRequests((previous) => [
        request,
        ...(previous ?? []).filter((item) => item.id !== request.id),
      ]);
      setConfirmation("");
      setNotice("Your request is pending review.");
    } catch (error) {
      setError(
        error instanceof Error
          ? error.message
          : "Unable to submit your request.",
      );
    } finally {
      setBusy(false);
    }
  }

  function requestDeletion(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (confirmation === "DELETE") void submit("deletion");
  }

  const deletionPending = requests?.some(
    (item) => item.action === "privacy.deletion.requested" && !item.completedAt,
  );
  const exportPending = requests?.some(
    (item) => item.action === "privacy.export.requested" && !item.completedAt,
  );

  return (
    <Card>
      <CardHeader>
        <CardTitle>Account data</CardTitle>
        <CardDescription>
          Request a copy of your data or ask us to delete your account. An
          administrator reviews each request.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <Button
          type="button"
          variant="outline"
          disabled={!requests || busy || exportPending}
          onClick={() => void submit("export")}
        >
          Request a copy of my data
        </Button>
        <form onSubmit={requestDeletion} className="space-y-2">
          <Label htmlFor="delete-account-confirmation">
            Type DELETE to request account deletion
          </Label>
          <Input
            id="delete-account-confirmation"
            value={confirmation}
            onChange={(event) => setConfirmation(event.target.value)}
            disabled={!requests || busy || deletionPending}
            autoComplete="off"
            maxLength={6}
          />
          <Button
            type="submit"
            variant="destructive"
            disabled={
              !requests || busy || deletionPending || confirmation !== "DELETE"
            }
          >
            Request account deletion
          </Button>
        </form>
        {!requests && !error && <p role="status">Loading privacy requests…</p>}
        {notice && <p role="status">{notice}</p>}
        {error && (
          <p role="alert" className="text-destructive">
            {error}
          </p>
        )}
        {!requests && error && (
          <Button
            type="button"
            variant="outline"
            onClick={() => {
              setError("");
              setLoadAttempt((value) => value + 1);
            }}
          >
            Try again
          </Button>
        )}
        {!!requests?.length && (
          <ul
            aria-label="Recent privacy requests"
            className="space-y-1 text-sm text-muted-foreground"
          >
            {requests.map((request) => (
              <li key={request.id}>
                {request.action === "privacy.deletion.requested"
                  ? "Account deletion"
                  : "Data copy"}
                {" · "}
                {request.completedAt ? "Completed" : "Pending review"}
                {" · "}
                <time dateTime={request.createdAt}>
                  {new Date(request.createdAt).toLocaleDateString()}
                </time>
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}
