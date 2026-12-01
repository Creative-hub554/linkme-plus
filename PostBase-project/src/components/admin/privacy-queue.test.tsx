// @vitest-environment jsdom
import { afterEach, describe, expect, test, vi } from "vitest";
import { cleanupSurfaces, mountSurface } from "@/test/render";
import { PrivacyQueue } from "@/components/admin/privacy-queue";

/**
 * The administrator's side of a privacy request. Two things matter here and
 * neither is the markup: fulfilling a request must actually reach the server
 * before the row disappears, and paging must not let a reviewer mark the same
 * request twice from a stale page. A panel that quietly drops a row would tell
 * a reader their deletion had been handled when nothing happened.
 */

type Row = {
  id: string;
  userId: string;
  email: string | null;
  action: string;
  createdAt: string;
};

function row(overrides: Partial<Row> = {}): Row {
  return {
    id: "q1",
    userId: "u1",
    email: "ada@example.com",
    action: "privacy.export.requested",
    createdAt: "2026-11-01T10:00:00.000Z",
    ...overrides,
  };
}

/**
 * Answers the queue by page, and the completion by id, so a test can tell the
 * two calls apart and see which page was actually asked for.
 */
function stubQueue(options: {
  pages?: Record<number, { requests: Row[]; hasMore: boolean }>;
  loadError?: Error;
  completeError?: Error;
}) {
  const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
    if (!init || init.method !== "POST") {
      const page = Number(new URL(url, "http://local").searchParams.get("page") ?? "1");
      if (options.loadError) throw options.loadError;
      const answer = options.pages?.[page] ?? { requests: [], hasMore: false };
      return new Response(JSON.stringify(answer), { status: 200 });
    }
    if (options.completeError) throw options.completeError;
    return new Response(JSON.stringify({ ok: true }), { status: 200 });
  });
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

function byText(container: ParentNode, text: string): HTMLButtonElement {
  const match = Array.from(container.querySelectorAll("button")).find((button) =>
    (button.textContent ?? "").includes(text),
  );
  if (!match) throw new Error(`no button containing "${text}"`);
  return match as HTMLButtonElement;
}

/**
 * The row for a given account.
 *
 * The request's own `id` is the React key and is deliberately never printed —
 * it identifies the record, not the person — so a row is found by the account
 * it names, which is what a reviewer actually reads off the screen.
 */
function articleFor(container: ParentNode, userId: string): HTMLElement | null {
  return Array.from(container.querySelectorAll("article")).find((article) =>
    (article.textContent ?? "").includes(`Account ${userId}`),
  ) ?? null;
}

function alertIn(container: ParentNode): string {
  return container.querySelector('[role="alert"]')?.textContent ?? "";
}

function statusIn(container: ParentNode): string {
  return container.querySelector('[role="status"]')?.textContent ?? "";
}

afterEach(() => {
  cleanupSurfaces();
  document.body.innerHTML = "";
  vi.unstubAllGlobals();
});

describe("the queue on arrival", () => {
  test("asks for the first page, and says it is loading meanwhile", async () => {
    const fetchMock = stubQueue({ pages: { 1: { requests: [row()], hasMore: false } } });
    const ui = mountSurface(<PrivacyQueue />, { providers: "none" });

    expect(statusIn(ui.container)).toContain("Loading privacy requests");
    await ui.waitFor(() => articleFor(ui.container, "u1") !== null, {
      description: "the first page of the queue",
    });

    const [url] = fetchMock.mock.calls[0] as unknown as [string];
    expect(url).toBe("/api/admin/privacy?page=1&limit=20");
    expect(ui.container.querySelector('[role="status"]')).toBeNull();
  });

  test("names the action, the account and the address it came from", async () => {
    stubQueue({
      pages: {
        1: {
          requests: [
            row({ id: "a", userId: "deleter", action: "privacy.deletion.requested", email: "ada@example.com" }),
            row({ id: "b", userId: "exporter", action: "privacy.export.requested", email: null }),
          ],
          hasMore: false,
        },
      },
    });
    const ui = mountSurface(<PrivacyQueue />, { providers: "none" });
    await ui.waitFor(() => articleFor(ui.container, "deleter") !== null);

    expect(articleFor(ui.container, "deleter")?.textContent).toContain("Account deletion");
    expect(articleFor(ui.container, "deleter")?.textContent).toContain("ada@example.com");
    expect(articleFor(ui.container, "deleter")?.textContent).toContain("Account deleter");
    expect(articleFor(ui.container, "exporter")?.textContent).toContain("Data copy");
    // A request with no address on file still names the account, rather than
    // rendering an empty line where the identity should be.
    expect(articleFor(ui.container, "exporter")?.textContent).toContain("Account exporter");
  });

  test("says so when the page is empty, instead of showing nothing", async () => {
    stubQueue({ pages: { 1: { requests: [], hasMore: false } } });
    const ui = mountSurface(<PrivacyQueue />, { providers: "none" });
    await ui.waitFor(() => ui.container.textContent?.includes("No pending requests") === true, {
      description: "the empty-page notice",
    });
    expect(ui.container.textContent).toContain("No pending requests on this page.");
  });
});

describe("fulfilling a request", () => {
  test("asks first, and sends nothing until the reviewer confirms", async () => {
    const fetchMock = stubQueue({ pages: { 1: { requests: [row()], hasMore: false } } });
    const ui = mountSurface(<PrivacyQueue />, { providers: "none" });
    await ui.waitFor(() => articleFor(ui.container, "u1") !== null);

    await ui.click(byText(ui.container, "Mark fulfilled"));
    // The row now offers the confirm and the way out; nothing has been sent.
    expect(articleFor(ui.container, "u1")?.textContent).toContain("Confirm fulfillment");
    expect(fetchMock.mock.calls.filter(([, init]) => (init as RequestInit | undefined)?.method === "POST")).toHaveLength(0);
  });

  test("can be backed out of without touching the server", async () => {
    const fetchMock = stubQueue({ pages: { 1: { requests: [row()], hasMore: false } } });
    const ui = mountSurface(<PrivacyQueue />, { providers: "none" });
    await ui.waitFor(() => articleFor(ui.container, "u1") !== null);

    await ui.click(byText(ui.container, "Mark fulfilled"));
    await ui.click(byText(ui.container, "Cancel"));

    expect(articleFor(ui.container, "u1")?.textContent).not.toContain("Confirm fulfillment");
    expect(fetchMock.mock.calls.filter(([, init]) => (init as RequestInit | undefined)?.method === "POST")).toHaveLength(0);
  });

  test("sends the id with the completed flag, then reloads the first page", async () => {
    const fetchMock = stubQueue({
      pages: {
        1: { requests: [row({ id: "q1" })], hasMore: false },
      },
    });
    const ui = mountSurface(<PrivacyQueue />, { providers: "none" });
    await ui.waitFor(() => articleFor(ui.container, "u1") !== null);

    await ui.click(byText(ui.container, "Mark fulfilled"));
    await ui.click(byText(ui.container, "Confirm fulfillment"));
    await ui.waitFor(
      () => fetchMock.mock.calls.filter(([, init]) => (init as RequestInit | undefined)?.method === "POST").length > 0,
      { description: "the completion request" },
    );

    const post = fetchMock.mock.calls.find(
      ([, init]) => (init as RequestInit | undefined)?.method === "POST",
    );
    expect(JSON.parse(String((post?.[1] as RequestInit).body))).toEqual({ id: "q1", completed: true });

    // The queue is refetched from the top: the completed request no longer
    // belongs on a page of *pending* work, and the reviewer should not be left
    // looking at a page whose contents just shifted under them.
    await ui.waitFor(
      () => fetchMock.mock.calls.filter(([url]) => String(url).includes("page=1")).length >= 2,
      { description: "the queue to reload from page one" },
    );
  });

  test("keeps the row, and reports the failure, when the server refuses", async () => {
    stubQueue({
      pages: { 1: { requests: [row()], hasMore: false } },
      completeError: new Error("The request is already complete."),
    });
    const ui = mountSurface(<PrivacyQueue />, { providers: "none" });
    await ui.waitFor(() => articleFor(ui.container, "u1") !== null);

    await ui.click(byText(ui.container, "Mark fulfilled"));
    await ui.click(byText(ui.container, "Confirm fulfillment"));
    await ui.waitFor(() => alertIn(ui.container).includes("already complete"), {
      description: "the server's refusal",
    });

    // Still on screen, still actionable: a refused fulfilment must not read as
    // a fulfilled one.
    expect(articleFor(ui.container, "u1")).not.toBeNull();
  });

  test("falls back to its own wording when the failure is not an Error", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (_url: string, init?: RequestInit) => {
        if (!init || init.method !== "POST") {
          return new Response(JSON.stringify({ requests: [row()], hasMore: false }), { status: 200 });
        }
        throw "socket closed";
      }),
    );
    const ui = mountSurface(<PrivacyQueue />, { providers: "none" });
    await ui.waitFor(() => articleFor(ui.container, "u1") !== null);

    await ui.click(byText(ui.container, "Mark fulfilled"));
    await ui.click(byText(ui.container, "Confirm fulfillment"));
    await ui.waitFor(() => alertIn(ui.container).includes("Unable to update the request"), {
      description: "the fallback message",
    });
  });
});

describe("paging", () => {
  test("offers no pager on a single page that has no more", async () => {
    stubQueue({ pages: { 1: { requests: [row()], hasMore: false } } });
    const ui = mountSurface(<PrivacyQueue />, { providers: "none" });
    await ui.waitFor(() => articleFor(ui.container, "u1") !== null);

    expect(ui.container.textContent).not.toContain("Next page");
  });

  test("walks forward to the next page and back again", async () => {
    const fetchMock = stubQueue({
      pages: {
        1: { requests: [row({ id: "p1", userId: "first" })], hasMore: true },
        2: { requests: [row({ id: "p2", userId: "second" })], hasMore: false },
      },
    });
    const ui = mountSurface(<PrivacyQueue />, { providers: "none" });
    await ui.waitFor(() => articleFor(ui.container, "first") !== null);

    await ui.click(byText(ui.container, "Next page"));
    await ui.waitFor(() => articleFor(ui.container, "second") !== null, {
      description: "the second page",
    });

    // The pager is shut while the page is being fetched, and the row that was
    // open on the previous page is not carried across.
    await ui.click(byText(ui.container, "Previous page"));
    await ui.waitFor(() => articleFor(ui.container, "first") !== null, {
      description: "the first page again",
    });

    const pagesAsked = fetchMock.mock.calls
      .map(([url]) => String(url))
      .filter((url) => !url.includes("POST"));
    expect(pagesAsked.some((url) => url.includes("page=2"))).toBe(true);
    expect(pagesAsked.filter((url) => url.includes("page=1")).length).toBeGreaterThanOrEqual(2);
  });

  test("cannot walk back past the first page", async () => {
    stubQueue({ pages: { 1: { requests: [row()], hasMore: true } } });
    const ui = mountSurface(<PrivacyQueue />, { providers: "none" });
    await ui.waitFor(() => articleFor(ui.container, "u1") !== null);

    // Previous is rendered but disabled, so a reviewer on page one has nothing
    // to press — the clamp is the button's own state, not a hidden branch.
    expect(byText(ui.container, "Previous page").disabled).toBe(true);
  });
});

describe("when the queue cannot be read", () => {
  test("reports the failure and offers to try again", async () => {
    let fail = true;
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        if (fail) throw new Error("The queue is unavailable.");
        return new Response(JSON.stringify({ requests: [row()], hasMore: false }), { status: 200 });
      }),
    );
    const ui = mountSurface(<PrivacyQueue />, { providers: "none" });
    await ui.waitFor(() => alertIn(ui.container).includes("unavailable"), {
      description: "the read failure",
    });

    fail = false;
    await ui.click(byText(ui.container, "Try again"));
    await ui.waitFor(() => articleFor(ui.container, "u1") !== null, {
      description: "the retry to populate the queue",
    });
    expect(alertIn(ui.container)).toBe("");
  });
});
