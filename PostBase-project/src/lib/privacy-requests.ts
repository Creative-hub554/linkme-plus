import { and, eq, inArray, isNull } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { auditLogs } from "@/lib/db/schema";

export const privacyActions = {
  deletion: "privacy.deletion.requested",
  export: "privacy.export.requested",
} as const;

export const privacyCompleted = "privacy.request.completed";
export const privacyResolution = alias(auditLogs, "privacy_resolution");
export const privacyFields = {
  id: auditLogs.id,
  action: auditLogs.action,
  createdAt: auditLogs.createdAt,
  completedAt: privacyResolution.createdAt,
};

export const privacyResolutionJoin = and(
  eq(privacyResolution.action, privacyCompleted),
  eq(privacyResolution.targetType, "privacy_request"),
  eq(privacyResolution.targetId, auditLogs.id),
);

export const privacyRequestCondition = and(
  eq(auditLogs.targetType, "user"),
  inArray(auditLogs.action, Object.values(privacyActions)),
);

export const pendingPrivacyRequest = and(
  privacyRequestCondition,
  isNull(privacyResolution.id),
);
