// @vitest-environment jsdom
import { afterEach, describe, expect, test, vi } from "vitest";
import { cleanupSurfaces, mountSurface } from "@/test/render";
import { PrivacyRequests } from "@/components/settings/privacy-requests";

/**
 * This panel is the only place a reader can ask for their data or their exit,
 * so the things worth proving are the ones that would let someone believe a
 * request was filed when it was not: the controls stay shut until the list has
 * loaded, deletion cannot be requested without the typed confirmation, and a
 * refusal from the server reaches the screen instead of being swallowed.
 */

type Row = { id: string; action: string; createdAt: string; completedAt: string | null };

function row(overrides: Partial<Row> = {}): Row {
  return {
    id: "r1",
    action: "privacy.export.requested",
    createdAt: "2026-11-01T10:00:00.000Z",
    completedAt: null,
    ...overrides,
  };
}

/** A fetch that answers the load and the submit from separate stubs. */
function stubPrivacy(options: {
  list?: Row[];
  listError?: Error | string;
  submit?: (body: Record<string, unknown>) => unknown;
}) {
  const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
    if (url !== "/api/privacy") throw new Error(`unexpected url ${url}`);
    if (!init || init.method !== "POST") {
      if (options.listError) throw options.listError;
      return new Response(JSON.stringify({ requests: options.list ?? [] }), { status: 200 });
    }
    const body = JSON.parse(String(init.body)) as Record<string, unknown>;
    const answer = options.submit ? options.submit(body) : { request: row({ id: "new" }) };
    return new Response(JSON.stringify(answer), { status: 200 });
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

function confirmationField(container: ParentNode): HTMLInputElement {
  const field = container.querySelector("#delete-account-confirmation");
  if (!field) throw new Error("the confirmation field did not render");
  return field as HTMLInputElement;
}

function listIn(container: ParentNode): HTMLElement | null {
  return container.querySelector('[aria-label="Recent privacy requests"]');
}

function alertIn(container: ParentNode): string {
  return container.querySelector('[role="alert"]')?.textContent ?? "";
}

function statusIn(container: ParentNode): string {
  return Array.from(container.querySelectorAll('[role="status"]'))
    .map((node) => node.textContent ?? "")
    .join(" | ");
}

afterEach(() => {
  cleanupSurfaces();
  document.body.innerHTML = "";
  vi.unstubAllGlobals();
});

describe("before the list has loaded", () => {
  test("says it is loading, and holds both requests shut", async () => {
    // Nothing resolves, so the surface stays in its opening state — which is
    // exactly when a reader could click a control that has no list behind it.
    vi.stubGlobal("fetch", vi.fn(() => new Promise<Response>(() => {})));
    const ui = mountSurface(<PrivacyRequests />, { providers: "none" });

    expect(statusIn(ui.container)).toContain("Loading privacy requests");

    expect(byText(ui.container, "Request a copy of my data").disabled).toBe(true);
    expect(byText(ui.container, "Request account deletion").disabled).toBe(true);
    expect(confirmationField(ui.container).disabled).toBe(true);
  });
});

describe("a request already on file", () => {
  test("lists each request with its action, its state and its date", async () => {
    stubPrivacy({
      list: [
        row({ id: "a", action: "privacy.deletion.requested", completedAt: null }),
        row({ id: "b", action: "privacy.export.requested", completedAt: "2026-11-05T00:00:00.000Z" }),
      ],
    });
    const ui = mountSurface(<PrivacyRequests />, { providers: "none" });
    await ui.waitFor(() => listIn(ui.container) !== null, {
      description: "the request list to arrive",
    });

    const text = listIn(ui.container)?.textContent ?? "";
    expect(text).toContain("Account deletion");
    expect(text).toContain("Data copy");
    // One is still waiting on a reviewer, the other has been served — the
    // distinction the whole panel exists to communicate.
    expect(text).toContain("Pending review");
    expect(text).toContain("Completed");
  });

  test("keeps both controls open once the list is known", async () => {
    stubPrivacy({ list: [] });
    const ui = mountSurface(<PrivacyRequests />, { providers: "none" });
    await ui.waitFor(() => !byText(ui.container, "Request a copy of my data").disabled, {
      description: "the export control to open",
    });
    expect(confirmationField(ui.container).disabled).toBe(false);
  });

  test("does not offer a second copy while one is still pending", async () => {
    stubPrivacy({ list: [row({ action: "privacy.export.requested", completedAt: null })] });
    const ui = mountSurface(<PrivacyRequests />, { providers: "none" });
    await ui.waitFor(() => listIn(ui.container) !== null);

    // The button is present but shut: asking twice would queue duplicate work
    // for the administrator reviewing the queue.
    expect(byText(ui.container, "Request a copy of my data").disabled).toBe(true);
  });

  test("does not offer a second deletion while one is still pending", async () => {
    stubPrivacy({ list: [row({ action: "privacy.deletion.requested", completedAt: null })] });
    const ui = mountSurface(<PrivacyRequests />, { providers: "none" });
    await ui.waitFor(() => listIn(ui.container) !== null);

    expect(confirmationField(ui.container).disabled).toBe(true);
    expect(byText(ui.container, "Request account deletion").disabled).toBe(true);
  });
});

describe("asking for a copy", () => {
  test("sends the export kind, and says the request is pending", async () => {
    const fetchMock = stubPrivacy({ list: [] });
    const ui = mountSurface(<PrivacyRequests />, { providers: "none" });
    await ui.waitFor(() => !byText(ui.container, "Request a copy of my data").disabled);

    await ui.click(byText(ui.container, "Request a copy of my data"));
    await ui.waitFor(() => statusIn(ui.container).includes("pending review"), {
      description: "the confirmation notice",
    });

    const post = fetchMock.mock.calls.find(
      ([, init]) => (init as RequestInit | undefined)?.method === "POST",
    );
    expect(post).toBeDefined();
    const body = JSON.parse(String((post?.[1] as RequestInit).body));
    // An export carries no confirmation phrase; only the destructive path does.
    expect(body).toEqual({ kind: "export" });
  });

  test("puts the new request at the top of the list", async () => {
    stubPrivacy({
      list: [row({ id: "old", action: "privacy.deletion.requested" })],
      submit: () => ({ request: row({ id: "fresh", action: "privacy.export.requested" }) }),
    });
    const ui = mountSurface(<PrivacyRequests />, { providers: "none" });
    await ui.waitFor(() => listIn(ui.container) !== null);

    await ui.click(byText(ui.container, "Request a copy of my data"));
    await ui.waitFor(() => (listIn(ui.container)?.textContent ?? "").includes("Data copy"), {
      description: "the new request to join the list",
    });

    const items = Array.from(listIn(ui.container)?.querySelectorAll("li") ?? []);
    expect(items).toHaveLength(2);
    // Newest first: the reader's own action should be the thing they see.
    expect(items[0].textContent).toContain("Data copy");
  });
});

describe("asking for deletion", () => {
  test("stays shut until the phrase is typed exactly", async () => {
    stubPrivacy({ list: [] });
    const ui = mountSurface(<PrivacyRequests />, { providers: "none" });
    await ui.waitFor(() => !confirmationField(ui.container).disabled);

    const submit = byText(ui.container, "Request account deletion");
    expect(submit.disabled).toBe(true);

    await ui.type(confirmationField(ui.container), "delete");
    // Case matters: the lowercase spelling is not the phrase the server wants.
    expect(submit.disabled).toBe(true);

    await ui.type(confirmationField(ui.container), "DELETE");
    expect(submit.disabled).toBe(false);
  });

  test("sends the deletion kind with the confirmation phrase", async () => {
    const fetchMock = stubPrivacy({
      list: [],
      submit: () => ({ request: row({ id: "d1", action: "privacy.deletion.requested" }) }),
    });
    const ui = mountSurface(<PrivacyRequests />, { providers: "none" });
    await ui.waitFor(() => !confirmationField(ui.container).disabled);

    await ui.type(confirmationField(ui.container), "DELETE");
    await ui.click(byText(ui.container, "Request account deletion"));
    await ui.waitFor(() => statusIn(ui.container).includes("pending review"));

    const post = fetchMock.mock.calls.find(
      ([, init]) => (init as RequestInit | undefined)?.method === "POST",
    );
    const body = JSON.parse(String((post?.[1] as RequestInit).body));
    expect(body).toEqual({ kind: "deletion", confirmation: "DELETE" });
  });

  test("clears the typed phrase once the request is filed", async () => {
    stubPrivacy({
      list: [],
      submit: () => ({ request: row({ id: "d2", action: "privacy.deletion.requested" }) }),
    });
    const ui = mountSurface(<PrivacyRequests />, { providers: "none" });
    await ui.waitFor(() => !confirmationField(ui.container).disabled);

    await ui.type(confirmationField(ui.container), "DELETE");
    await ui.click(byText(ui.container, "Request account deletion"));
    await ui.waitFor(() => confirmationField(ui.container).value === "");

    // The field no longer holds the phrase, so the button shuts again rather
    // than inviting an accidental second request.
    expect(byText(ui.container, "Request account deletion").disabled).toBe(true);
  });

  test("does nothing when the form is submitted without the phrase", async () => {
    const fetchMock = stubPrivacy({ list: [] });
    const ui = mountSurface(<PrivacyRequests />, { providers: "none" });
    await ui.waitFor(() => !confirmationField(ui.container).disabled);

    const form = ui.container.querySelector("form");
    if (!form) throw new Error("the deletion form did not render");
    form.requestSubmit();
    // This claims nothing was sent, and an absence has no arrival to wait for:
    // the sleep is the window in which a stray request would have shown up.
    await ui.settle(); // settle-on-purpose: an absence, not an arrival

    // Only the initial load went out; the guard in `requestDeletion` held.
    expect(fetchMock.mock.calls.filter(([, init]) => (init as RequestInit | undefined)?.method === "POST")).toHaveLength(0);
  });
});

describe("when the server refuses", () => {
  test("reports a failed load, and offers to try again", async () => {
    let fail = true;
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        if (fail) throw new Error("Network is unreachable");
        return new Response(JSON.stringify({ requests: [row()] }), { status: 200 });
      }),
    );
    const ui = mountSurface(<PrivacyRequests />, { providers: "none" });
    await ui.waitFor(() => alertIn(ui.container).includes("Network is unreachable"), {
      description: "the load failure to surface",
    });

    fail = false;
    await ui.click(byText(ui.container, "Try again"));
    await ui.waitFor(() => listIn(ui.container) !== null, {
      description: "the retry to populate the list",
    });
    expect(alertIn(ui.container)).toBe("");
  });

  test("reports a refused submission and keeps the phrase", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (_url: string, init?: RequestInit) => {
        if (!init || init.method !== "POST") {
          return new Response(JSON.stringify({ requests: [] }), { status: 200 });
        }
        return new Response(JSON.stringify({ error: "An administrator must review this first." }), {
          status: 409,
        });
      }),
    );
    const ui = mountSurface(<PrivacyRequests />, { providers: "none" });
    await ui.waitFor(() => !confirmationField(ui.container).disabled);

    await ui.type(confirmationField(ui.container), "DELETE");
    await ui.click(byText(ui.container, "Request account deletion"));
    await ui.waitFor(() => alertIn(ui.container).includes("must review"), {
      description: "the server's refusal to reach the screen",
    });

    // The phrase stays so the reader can retry without retyping it, and no
    // pending notice is claimed for a request that never landed.
    expect(confirmationField(ui.container).value).toBe("DELETE");
    expect(statusIn(ui.container)).not.toContain("pending review");
  });

  test("falls back to its own wording when the failure is not an Error", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (_url: string, init?: RequestInit) => {
        if (!init || init.method !== "POST") {
          return new Response(JSON.stringify({ requests: [] }), { status: 200 });
        }
        throw "connection dropped";
      }),
    );
    const ui = mountSurface(<PrivacyRequests />, { providers: "none" });
    await ui.waitFor(() => !byText(ui.container, "Request a copy of my data").disabled);

    await ui.click(byText(ui.container, "Request a copy of my data"));
    await ui.waitFor(() => alertIn(ui.container).includes("Unable to submit your request"), {
      description: "the fallback message",
    });
  });

  test("stays quiet when the load is abandoned mid-flight", async () => {
    // Leaving the page aborts the request. The rejection still arrives, and
    // reporting it would set state on a component that is no longer there.
    let rejectLoad: (reason: Error) => void = () => {};
    vi.stubGlobal(
      "fetch",
      vi.fn(
        () =>
          new Promise<Response>((_resolve, reject) => {
            rejectLoad = reject;
          }),
      ),
    );
    const ui = mountSurface(<PrivacyRequests />, { providers: "none" });

    cleanupSurfaces();
    rejectLoad(new Error("The operation was aborted."));
    await new Promise((resolve) => setTimeout(resolve, 20));

    // The abort guard swallowed it: no alert was written into the detached tree.
    expect(alertIn(ui.container)).toBe("");
  });
});
