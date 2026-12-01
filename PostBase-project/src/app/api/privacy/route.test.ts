import { beforeEach, expect, test, vi } from "vitest";
import { auditLogs, users } from "@/lib/db/schema";
import { fakeDb, resetFakeDb } from "@/test/fake-db";
import { GET, POST } from "./route";

const auth = vi.hoisted(() => ({ id: "member-id" as string | null }));
vi.mock("@/lib/db", async () => ({
  db: (await import("@/test/fake-db")).fakeDb,
}));
vi.mock("@/lib/auth", () => ({
  auth: {
    api: {
      getSession: async () => (auth.id ? { user: { id: auth.id } } : null),
    },
  },
}));

const url = "https://app.test/api/privacy";
const id = "11111111-1111-4111-8111-111111111111";
const post = (body: unknown, contentType = "application/json") =>
  new Request(url, {
    method: "POST",
    headers: { "Content-Type": contentType },
    body: JSON.stringify(body),
  });

beforeEach(() => {
  resetFakeDb();
  auth.id = "member-id";
});

test("requires a signed-in member to read requests", async () => {
  auth.id = null;
  expect((await GET(new Request(url))).status).toBe(401);
  expect(fakeDb.reads).toEqual([]);
});

test("reads only the signed-in member's history and disables caching", async () => {
  fakeDb.selectReturns(auditLogs, []);
  const response = await GET(new Request(`${url}?userId=someone-else`));
  expect(response.headers.get("cache-control")).toBe("private, no-store");
  expect(fakeDb.selectParams[0]).toContain("member-id");
  expect(fakeDb.selectParams[0]).not.toContain("someone-else");
});

test("requires JSON and explicit confirmation before accepting a deletion request", async () => {
  expect(
    (
      await POST(
        post({ kind: "deletion", confirmation: "DELETE" }, "text/plain"),
      )
    ).status,
  ).toBe(415);
  expect((await POST(post({ kind: "deletion" }))).status).toBe(400);
  expect(fakeDb.writes).toEqual([]);
});

test("records the request against the authenticated account and reuses a pending request", async () => {
  const row = {
    id,
    action: "privacy.export.requested",
    createdAt: new Date(),
    completedAt: null,
  };
  fakeDb
    .selectReturns(users, [{ id: auth.id }])
    .selectReturns(users, [{ id: auth.id }]);
  fakeDb.selectReturns(auditLogs, []).selectReturns(auditLogs, [row]);
  fakeDb.insertReturns(auditLogs, [row]);
  expect(
    (await POST(post({ kind: "export", userId: "someone-else" }))).status,
  ).toBe(201);
  expect((await POST(post({ kind: "export" }))).status).toBe(200);
  expect(fakeDb.writes).toHaveLength(1);
  expect(fakeDb.writes[0].values).toMatchObject({
    action: row.action,
    targetId: "member-id",
  });
});
