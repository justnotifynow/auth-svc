import { randomBytes, randomUUID } from "node:crypto";
import { and, eq, isNull } from "drizzle-orm";
import { db } from "../db/client";
import { apiKeys, memberships } from "../db/schema";
import { sha256 } from "../crypto";
import { HttpError } from "../errors";
import { audit } from "./audit.service";
export async function createApiKey(input: {
  tenantId: string;
  userId: string;
  role: string;
  name: string;
  environment: "live" | "test";
  scopes: string[];
  expiresAt?: string;
}) {
  if (!["owner", "admin"].includes(input.role))
    throw new HttpError(403, "Insufficient role");
  const id = randomUUID(),
    secret = randomBytes(32).toString("base64url");
  const prefix = `nk_${input.environment}_${id}`;
  await db.insert(apiKeys).values({
    id,
    tenantId: input.tenantId,
    name: input.name,
    prefix,
    secretHash: sha256(secret),
    environment: input.environment,
    scopes: input.scopes,
    createdBy: input.userId,
    expiresAt: input.expiresAt ? new Date(input.expiresAt) : null,
  });
  await audit({
    tenantId: input.tenantId,
    actorType: "user",
    actorId: input.userId,
    action: "api_key.created",
    metadata: { keyId: id, environment: input.environment },
  });
  return { id, key: `${prefix}_${secret}` };
}
export async function revokeApiKey(
  tenantId: string,
  keyId: string,
  userId: string,
) {
  const result = await db
    .update(apiKeys)
    .set({ revokedAt: new Date() })
    .where(
      and(
        eq(apiKeys.id, keyId),
        eq(apiKeys.tenantId, tenantId),
        isNull(apiKeys.revokedAt),
      ),
    )
    .returning({ id: apiKeys.id });
  if (!result.length) throw new HttpError(404, "API key not found");
  await audit({
    tenantId,
    actorType: "user",
    actorId: userId,
    action: "api_key.revoked",
    metadata: { keyId },
  });
}
