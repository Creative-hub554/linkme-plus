// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { act } from "react";
import { cleanupSurfaces, mountSurface } from "@/test/render";
import { useFileUpload } from "./use-file-upload";

/**
 * The hook owns a queue of uploads and drives each one through a single
 * multipart POST, since the server now reads the bytes and enforces the type
 * and size itself. A test that reached into it directly would have to
 * re-implement React's batching, so the hook is mounted through a tiny harness
 * and read back after `act`, exactly as a component would see it.
 */
type Api = ReturnType<typeof useFileUpload>;

let latest: Api | null = null;
let completed: { url: string; key: string }[][] = [];

function Harness({ onComplete }: { onComplete?: (files: { url: string; key: string }[]) => void }) {
  // Captured on every render so the test always reads the latest state.
  latest = useFileUpload({ purpose: "avatar", onComplete });
  return null;
}

function mountHook(options: { onComplete?: (files: { url: string; key: string }[]) => void } = {}) {
  return mountSurface(<Harness {...options} />, { providers: "none" });
}

async function call<T>(fn: (api: Api) => T): Promise<T> {
  let result!: T;
  await act(async () => {
    result = fn(latest as Api);
  });
  return result;
}

function file(name = "photo.png") {
  return new File(["bytes"], name, { type: "image/png" });
}

function stubFetch(handler: (url: string, init: RequestInit) => Response) {
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: RequestInfo | URL, init: RequestInit = {}) => handler(String(input), init)),
  );
}

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
}

afterEach(() => {
  cleanupSurfaces();
  vi.unstubAllGlobals();
  completed = [];
});

describe("useFileUpload queue", () => {
  it("adds files as pending and returns their ids", async () => {
    mountHook();

    let ids: string[] = [];
    await call((api) => {
      ids = api.addFiles([file("a.png"), file("b.png")]);
    });

    expect(ids).toHaveLength(2);
    expect(latest?.uploads).toHaveLength(2);
    expect(latest?.uploads.every((u) => u.status === "pending")).toBe(true);
    expect(latest?.hasPendingUploads).toBe(true);
  });

  it("removes one upload and clears the rest", async () => {
    mountHook();
    await call((api) => api.addFiles([file("a.png"), file("b.png")]));

    const firstId = latest?.uploads[0].id as string;
    await call((api) => api.removeUpload(firstId));
    expect(latest?.uploads).toHaveLength(1);

    await call((api) => api.clearUploads());
    expect(latest?.uploads).toHaveLength(0);
    expect(latest?.hasPendingUploads).toBe(false);
  });
});

describe("useFileUpload uploadAll", () => {
  it("sends one multipart request, marks the upload complete, and reports the results", async () => {
    mountHook({ onComplete: (files) => completed.push(files) });

    const requests: { url: string; method: string; body: unknown }[] = [];
    stubFetch((url, init) => {
      requests.push({ url, method: init.method ?? "GET", body: init.body });
      return json({ url: "https://cdn/u/1.png", key: "avatars/u/1.png" });
    });

    await call((api) => api.addFiles([file()]));
    await call((api) => api.uploadAll());

    // One request: the server receives the bytes, so there is no second hop
    // and nothing the browser declares about the file.
    expect(requests).toHaveLength(1);
    expect(requests[0]).toMatchObject({ url: "/api/uploads", method: "POST" });
    const body = requests[0].body as FormData;
    expect(body).toBeInstanceOf(FormData);
    expect(body.get("purpose")).toBe("avatar");
    expect((body.get("file") as File).name).toBe("photo.png");

    expect(latest?.uploads[0]).toMatchObject({
      status: "complete",
      url: "https://cdn/u/1.png",
      key: "avatars/u/1.png",
    });
    expect(latest?.isUploading).toBe(false);
    expect(latest?.successfulUploads).toHaveLength(1);
    expect(completed).toEqual([[{ url: "https://cdn/u/1.png", key: "avatars/u/1.png" }]]);
  });

  it("records the server's refusal on the upload and reports errors", async () => {
    mountHook();
    stubFetch(() => json({ error: "File type not allowed" }, 400));

    await call((api) => api.addFiles([file()]));
    const results = await call((api) => api.uploadAll());

    expect(results).toEqual([]);
    expect(latest?.uploads[0]).toMatchObject({ status: "error", error: "File type not allowed" });
    expect(latest?.hasErrors).toBe(true);
  });

  it("records a store failure with the generic message", async () => {
    mountHook();
    stubFetch(() => new Response(null, { status: 500 }));

    await call((api) => api.addFiles([file()]));
    await call((api) => api.uploadAll());

    expect(latest?.uploads[0]).toMatchObject({ status: "error", error: "Failed to upload file" });
  });

  it("treats an answer with no stored URL as a failure rather than a completed upload", async () => {
    mountHook();
    stubFetch(() => json({ key: "avatars/u/1.png" }));

    await call((api) => api.addFiles([file()]));
    await call((api) => api.uploadAll());

    expect(latest?.uploads[0]).toMatchObject({ status: "error", error: "Failed to upload file" });
    expect(latest?.successfulUploads).toHaveLength(0);
  });

  it("keeps every other queued file's state intact while one uploads", async () => {
    // The queue is a list, and each step rewrites one row of it. A map that
    // replaced the whole list with the row it was working on would look
    // correct with a single file queued and lose the rest the moment there
    // were two — so this test queues two and checks both survive.
    mountHook();
    stubFetch((_url, init) => {
      const name = (init.body as FormData).get("file") as File;
      return json({ url: `https://cdn/${name.name}`, key: `keys/${name.name}` });
    });

    await call((api) => api.addFiles([file("a.png"), file("b.png")]));
    await call((api) => api.uploadAll());

    expect(latest?.uploads.map((u) => [u.status, u.url])).toEqual([
      ["complete", "https://cdn/a.png"],
      ["complete", "https://cdn/b.png"],
    ]);
  });

  it("leaves a file that succeeded complete when the next one is refused", async () => {
    mountHook();
    stubFetch((_url, init) => {
      const name = (init.body as FormData).get("file") as File;
      return name.name === "bad.png"
        ? json({ error: "File type not allowed" }, 400)
        : json({ url: `https://cdn/${name.name}`, key: `keys/${name.name}` });
    });

    await call((api) => api.addFiles([file("bad.png"), file("good.png")]));
    const results = await call((api) => api.uploadAll());

    // The refusal is recorded on its own row and does not take the successful
    // one with it, on the rows or in what the caller is handed back.
    expect(latest?.uploads.map((u) => u.status)).toEqual(["error", "complete"]);
    expect(results).toEqual([{ url: "https://cdn/good.png", key: "keys/good.png" }]);
  });

  it("records a rejection that is not an Error with the generic message", async () => {
    mountHook();
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        throw "the network fell over";
      }),
    );

    await call((api) => api.addFiles([file()]));
    await call((api) => api.uploadAll());

    // A thrown string has no `.message`, so reading one would put `undefined`
    // on the row. The generic message is the honest answer.
    expect(latest?.uploads[0]).toMatchObject({ status: "error", error: "Upload failed" });
  });

  it("does nothing when there is nothing pending", async () => {
    mountHook();
    const results = await call((api) => api.uploadAll());
    expect(results).toBeUndefined();
  });
});
