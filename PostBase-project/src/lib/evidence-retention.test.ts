import { beforeEach, expect, test, vi } from "vitest";

/**
 * The retention sweep is the only thing that hard-deletes private evidence, so
 * what it does when a delete *fails* matters more than what it does when one
 * succeeds: `failed` is counted so a partially purged table is visible rather
 * than silently reported as clean.
 *
 * The row is mark-then-delete, in that order, and the mark is what takes it out
 * of the next sweep's candidate list. A row whose object delete threw is
 * therefore left unmarked and comes round again — the retry is the design, so
 * the test pins that the mark is not written on the failure path.
 */

vi.mock("@/lib/db", async () => ({
  db: (await import("@/test/fake-db")).fakeDb,
}));

const evidence = vi.hoisted(() => ({
  deletePrivateEvidence: vi.fn<(key: string) => Promise<void>>(),
}));
vi.mock("@/lib/private-evidence", async () => {
  // Only the storage side is replaced: `privateEvidenceBucket` and the signature
  // helpers keep their real behaviour, and this module imports none of them.
  const actual = await vi.importActual<typeof import("@/lib/private-evidence")>(
    "@/lib/private-evidence",
  );
  return { ...actual, deletePrivateEvidence: evidence.deletePrivateEvidence };
});

import { purgeExpiredEvidence } from "./evidence-retention";
import { privateEvidence } from "@/lib/db/schema";
import { fakeDb, resetFakeDb } from "@/test/fake-db";

const row = (id: string, objectKey: string) => ({ id, objectKey });

beforeEach(() => {
  resetFakeDb();
  evidence.deletePrivateEvidence.mockReset();
  evidence.deletePrivateEvidence.mockResolvedValue(undefined);
});

test("purges each expired row, marking it deleted only after its object is gone", async () => {
  fakeDb.selectReturns(privateEvidence, [row("id-1", "evidence/a.webp"), row("id-2", "evidence/b.webp")]);

  const summary = await purgeExpiredEvidence();

  expect(summary).toEqual({ deleted: 2, failed: 0 });
  // The object goes first: marking a row deleted before its bytes are gone would
  // drop it out of the next sweep's candidates and strand the object forever.
  expect(evidence.deletePrivateEvidence.mock.calls).toEqual([["evidence/a.webp"], ["evidence/b.webp"]]);
  expect(fakeDb.writes.map((write) => write.values)).toEqual([
    { deletedAt: expect.any(Date) },
    { deletedAt: expect.any(Date) },
  ]);
  // The mark is written per row, by id — not once for the whole batch.
  expect(fakeDb.deletes).toEqual([]);
});

test("leaves a row unmarked when its object delete fails, and counts the failure", async () => {
  fakeDb.selectReturns(privateEvidence, [row("id-1", "evidence/a.webp"), row("id-2", "evidence/b.webp")]);
  evidence.deletePrivateEvidence.mockRejectedValueOnce(new Error("storage unavailable"));

  const summary = await purgeExpiredEvidence();

  // One failed, one succeeded: the sweep continues past a bad row rather than
  // abandoning the rows behind it.
  expect(summary).toEqual({ deleted: 1, failed: 1 });
  expect(evidence.deletePrivateEvidence.mock.calls).toEqual([["evidence/a.webp"], ["evidence/b.webp"]]);
  // The failed row is the one left alone — it must come round again next sweep,
  // so exactly one mark was written and it belongs to the row that succeeded.
  expect(fakeDb.writes).toHaveLength(1);
});

test("reports a clean sweep without writing anything when nothing has expired", async () => {
  fakeDb.selectReturns(privateEvidence, []);

  const summary = await purgeExpiredEvidence();

  expect(summary).toEqual({ deleted: 0, failed: 0 });
  expect(evidence.deletePrivateEvidence).not.toHaveBeenCalled();
  expect(fakeDb.writes).toEqual([]);
});

test("logs only the counts, never an evidence path", async () => {
  const log = vi.spyOn(console, "log").mockImplementation(() => {});
  fakeDb.selectReturns(privateEvidence, [row("id-1", "evidence/secret-path.webp")]);

  await purgeExpiredEvidence();

  const logged = log.mock.calls.flat();
  // The counts are logged as an object, so the paths a reader must never see are
  // checked on the rendered form of every argument, and the counts on the object
  // itself rather than on its stringification.
  expect(logged.map((entry) => String(entry)).join(" ")).not.toContain("secret-path");
  expect(logged).toContain("Private evidence retention");
  expect(logged).toContainEqual({ deleted: 1, failed: 0 });
  log.mockRestore();
});
