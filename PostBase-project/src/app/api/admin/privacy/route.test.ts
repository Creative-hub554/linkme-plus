import { beforeEach, expect, test, vi } from "vitest";
import { auditLogs, users } from "@/lib/db/schema";
import { fakeDb, resetFakeDb } from "@/test/fake-db";
import { GET, POST } from "./route";

vi.mock("@/lib/db", async () => ({
  db: (await import("@/test/fake-db")).fakeDb,
}));
vi.mock("@/lib/auth", () => ({
  auth: { api: { getSession: async () => ({ user: { id: "actor-id" } }) } },
}));

const url = "https://app.test/api/admin/privacy";
const id = "11111111-1111-4111-8111-111111111111";
const fulfill = () =>
  new Request(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ id, completed: true }),
  });

beforeEach(resetFakeDb);

test("keeps the queue and completion action admin-only", async () => {
  fakeDb
    .selectReturns(users, [{ role: "member" }])
    .selectReturns(users, [{ role: "member" }]);
  expect((await GET(new Request(url))).status).toBe(403);
  expect((await POST(fulfill())).status).toBe(403);
  expect(fakeDb.writes).toEqual([]);
});

test("lists only pending privacy requests and disables caching", async () => {
  fakeDb.selectReturns(users, [{ role: "admin" }]);
  fakeDb.selectReturns(auditLogs, []);
  const response = await GET(new Request(url));
  expect(response.headers.get("cache-control")).toBe("private, no-store");
  expect(fakeDb.selectWheres[1]).toContain('"privacy_resolution"."id" is null');
  expect(await response.json()).toEqual({ requests: [], hasMore: false });
});

test("records fulfillment once even when an administrator retries", async () => {
  fakeDb
    .selectReturns(users, [{ role: "admin" }])
    .selectReturns(users, [{ role: "admin" }]);
  fakeDb
    .selectReturns(auditLogs, [{ id }])
    .selectReturns(auditLogs, [])
    .selectReturns(auditLogs, [{ id }])
    .selectReturns(auditLogs, [{ id: "resolution-id" }]);
  expect((await POST(fulfill())).status).toBe(200);
  expect((await POST(fulfill())).status).toBe(200);
  expect(fakeDb.writes).toHaveLength(1);
  expect(fakeDb.writes[0].values).toMatchObject({
    action: "privacy.request.completed",
    actorId: "actor-id",
    targetId: id,
  });
});
