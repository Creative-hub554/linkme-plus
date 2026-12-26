import { and, desc, eq, isNull } from "drizzle-orm";
import { requireAuth, errorResponse, successResponse } from "@/lib/api-helpers";
import { db } from "@/lib/db";
import { auditLogs, users } from "@/lib/db/schema";
import {
  privacyActions,
  privacyFields,
  privacyRequestCondition,
  privacyResolution,
  privacyResolutionJoin,
} from "@/lib/privacy-requests";

export async function GET(request: Request) {
  try {
    const auth = await requireAuth(request);
    if (auth.error) return auth.error;
    const requests = await db
      .select(privacyFields)
      .from(auditLogs)
      .leftJoin(privacyResolution, privacyResolutionJoin)
      .where(
        and(
          privacyRequestCondition,
          eq(auditLogs.targetId, auth.session.user.id),
        ),
      )
      .orderBy(
        desc(isNull(privacyResolution.id)),
        desc(auditLogs.createdAt),
        desc(auditLogs.id),
      )
      .limit(20);
    const response = successResponse({ requests });
    response.headers.set("Cache-Control", "private, no-store");
    return response;
  } catch {
    return errorResponse("Unable to load privacy requests", 503);
  }
}

export async function POST(request: Request) {
  try {
    const auth = await requireAuth(request);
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
    if (body?.kind !== "deletion" && body?.kind !== "export") {
      return errorResponse("Choose account deletion or a data copy");
    }
    if (body.kind === "deletion" && body.confirmation !== "DELETE") {
      return errorResponse("Type DELETE to confirm the request");
    }
    const action =
      body.kind === "deletion"
        ? privacyActions.deletion
        : privacyActions.export;
    const userId = auth.session.user.id;

    return await db.transaction(async (tx) => {
      const [account] = await tx
        .select({ id: users.id })
        .from(users)
        .where(eq(users.id, userId))
        .for("update");
      if (!account) return errorResponse("Account profile is unavailable", 409);
      const [pending] = await tx
        .select(privacyFields)
        .from(auditLogs)
        .leftJoin(privacyResolution, privacyResolutionJoin)
        .where(
          and(
            eq(auditLogs.action, action),
            eq(auditLogs.targetType, "user"),
            eq(auditLogs.targetId, userId),
            isNull(privacyResolution.id),
          ),
        )
        .limit(1);
      if (pending) return successResponse({ request: pending });

      const [created] = await tx
        .insert(auditLogs)
        .values({
          action,
          actorId: userId,
          targetType: "user",
          targetId: userId,
        })
        .returning({
          id: auditLogs.id,
          action: auditLogs.action,
          createdAt: auditLogs.createdAt,
        });
      return successResponse(
        { request: { ...created, completedAt: null } },
        201,
      );
    });
  } catch {
    return errorResponse("Unable to submit the privacy request", 503);
  }
}
