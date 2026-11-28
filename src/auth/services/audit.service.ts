import { db } from "../db/client";
import { auditLogs } from "../db/schema";
export async function audit(input: {
  tenantId?: string | null;
  actorType: "user" | "api_key" | "system";
  actorId?: string | null;
  action: string;
  metadata?: Record<string, unknown>;
  ip?: string;
}) {
  await db.insert(auditLogs).values({
    tenantId: input.tenantId ?? null,
    actorType: input.actorType,
    actorId: input.actorId ?? null,
    action: input.action,
    metadata: input.metadata ?? {},
    ip: input.ip ?? null,
  });
}
