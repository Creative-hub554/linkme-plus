import { and, asc, eq } from "drizzle-orm";
import { requireAuth, errorResponse, successResponse } from "@/lib/api-helpers";
import { db } from "@/lib/db";
import { auditLogs, users } from "@/lib/db/schema";
import { isUuid } from "@/lib/cursor-pagination";
import { offsetPagination } from "@/lib/offset-pagination";
import {
  pendingPrivacyRequest,
  privacyCompleted,
  privacyFields,
  privacyRequestCondition,
  privacyResolution,
  privacyResolutionJoin,
} from "@/lib/privacy-requests";

async function requireAdmin(request: Request) {
  const auth = await requireAuth(request);
  if (auth.error) return auth;
  const [account] = await db
    .select({ role: users.role })
    .from(users)
    .where(eq(users.id, auth.session.user.id));
  return account?.role === "admin"
    ? auth
    : {
        session: null,
        error: errorResponse("Administrator access required", 403),
      };
}

export async function GET(request: Request) {
  try {
    const auth = await requireAdmin(request);
    if (auth.error) return auth.error;
    const { limit, offset } = offsetPagination(
      new URL(request.url).searchParams,
    );
    const rows = await db
      .select({
        ...privacyFields,
        userId: auditLogs.targetId,
        email: users.email,
      })
      .from(auditLogs)
      .leftJoin(privacyResolution, privacyResolutionJoin)
      .leftJoin(users, eq(users.id, auditLogs.targetId))
      .where(pendingPrivacyRequest)
      .orderBy(asc(auditLogs.createdAt), asc(auditLogs.id))
      .limit(limit + 1)
      .offset(offset);
    const response = successResponse({
      requests: rows.slice(0, limit),
      hasMore: rows.length > limit,
    });
    response.headers.set("Cache-Control", "private, no-store");
    return response;
  } catch {
    return errorResponse("Unable to load the privacy request queue", 503);
  }
}

export async function POST(request: Request) {
  try {
    const auth = await requireAdmin(request);
    if (auth.error) return auth.error;
    if (
      request.headers
        .get("content-type")
        ?.split(";")[0]
        .trim()
        .toLowerCase() !== "application/json"
    ) {
      return errorResponse("Expected a JSON body", 415);
    }
    const body = await request.json().catch(() => null);
    if (
      typeof body?.id !== "string" ||
      !isUuid(body.id) ||
      body.completed !== true
    ) {
      return errorResponse("Confirm a fulfilled privacy request");
    }
    return await db.transaction(async (tx) => {
      const [target] = await tx
        .select({ id: auditLogs.id })
        .from(auditLogs)
        .where(and(eq(auditLogs.id, body.id), privacyRequestCondition))
        .for("update");
      if (!target) return errorResponse("Privacy request not found", 404);

      const [resolution] = await tx
        .select({ id: auditLogs.id })
        .from(auditLogs)
        .where(
          and(
            eq(auditLogs.action, privacyCompleted),
            eq(auditLogs.targetType, "privacy_request"),
            eq(auditLogs.targetId, target.id),
          ),
        )
        .limit(1);
      if (!resolution) {
        await tx.insert(auditLogs).values({
          action: privacyCompleted,
          actorId: auth.session.user.id,
          targetType: "privacy_request",
          targetId: target.id,
        });
      }
      return successResponse({ completed: true });
    });
  } catch {
    return errorResponse("Unable to update the privacy request", 503);
  }
}
