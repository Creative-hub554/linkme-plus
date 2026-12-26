import { afterEach, expect, test, vi } from "vitest";

/**
 * The three storage wrappers are pinned on one thing each: the bucket they send
 * to. Private evidence reads and writes must never reach the public media
 * bucket, so that is the argument asserted — an override that quietly landed in
 * the public bucket would be readable by URL, and the signature checks tested
 * above would still all pass.
 *
 * `r2Client` is replaced by a bare `{ send }`, as the media routes' tests do, so
 * the command is built and inspected without a bucket or the real SDK.
 */
const r2 = vi.hoisted(() => ({ send: vi.fn() }));

vi.mock("@/lib/r2", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/r2")>();
  return { ...actual, r2Client: { send: r2.send } };
});

import {
  evidenceAccessSignature,
  verifyEvidenceAccess,
  privateEvidenceBucket,
  putPrivateEvidence,
  readPrivateEvidence,
  deletePrivateEvidence,
} from "./private-evidence";

afterEach(() => {
  vi.unstubAllEnvs();
  r2.send.mockReset();
});

test("private evidence cannot fall back to public media storage", () => {
  vi.stubEnv("R2_PRIVATE_BUCKET_NAME", "");
  expect(() => privateEvidenceBucket()).toThrow("Private evidence storage is not configured");
});
test("evidence links expire quickly and are bound to both member and document", () => {
  vi.stubEnv("AUTH_SECRET", "private-evidence-test-secret-at-least-32-characters");
  const expires = Math.floor(Date.now() / 1000) + 90;
  const signature = evidenceAccessSignature("reviewer", "document", expires);
  expect(verifyEvidenceAccess("reviewer", "document", expires, signature)).toBe(true);
  expect(verifyEvidenceAccess("other-member", "document", expires, signature)).toBe(false);
  expect(verifyEvidenceAccess("reviewer", "other-document", expires, signature)).toBe(false);
  expect(verifyEvidenceAccess("reviewer", "document", expires + 1000, signature)).toBe(false);
  expect(verifyEvidenceAccess("reviewer", "document", 0, signature)).toBe(false);
});

test("writes, reads and deletes go to the private bucket and nowhere else", async () => {
  vi.stubEnv("R2_PRIVATE_BUCKET_NAME", "private-evidence-test-bucket");
  r2.send.mockResolvedValue({});

  await putPrivateEvidence("evidence/a.webp", new Uint8Array([1, 2, 3]));
  await readPrivateEvidence("evidence/a.webp");
  await deletePrivateEvidence("evidence/a.webp");

  expect(r2.send).toHaveBeenCalledTimes(3);
  const sent = r2.send.mock.calls.map(([command]) => command);
  expect(sent.map((command) => command.constructor.name)).toEqual([
    "PutObjectCommand",
    "GetObjectCommand",
    "DeleteObjectCommand",
  ]);
  // Every command names the private bucket and the key it was given, so a wrapper
  // cannot be pointed at the public bucket without this failing.
  for (const command of sent) {
    expect(command.input).toMatchObject({
      Bucket: "private-evidence-test-bucket",
      Key: "evidence/a.webp",
    });
  }
  // The put is typed as the evidence image it is, not as an arbitrary upload.
  expect(sent[0].input.ContentType).toBe("image/webp");
});

test("a read hands back the object the client answered with", async () => {
  vi.stubEnv("R2_PRIVATE_BUCKET_NAME", "private-evidence-test-bucket");
  const answer = { Body: "the bytes" };
  r2.send.mockResolvedValue(answer);

  await expect(readPrivateEvidence("evidence/a.webp")).resolves.toBe(answer);
});
