import { Request, Response, NextFunction } from "express";
import { and, eq, isNull, or, gt } from "drizzle-orm";
import { db } from "../db/client";
import { apiKeys, tenants } from "../db/schema";
import { sha256, safeEqualHex } from "../crypto";
import { HttpError } from "../errors";
export async function apiKeyAuth(
  req: Request,
  _res: Response,
  next: NextFunction,
) {
  try {
    const header = req.headers.authorization;
    if (!header?.startsWith("Bearer "))
      throw new HttpError(401, "Invalid or missing API key");
    const raw = header.slice(7);
    const match = /^nk_(live|test)_([0-9a-f-]{36})_([A-Za-z0-9_-]{32,})$/.exec(
      raw,
    );
    if (!match) throw new HttpError(401, "Invalid or missing API key");
    const [, environment, id, secret] = match;
    const [row] = await db
      .select()
      .from(apiKeys)
      .innerJoin(tenants, eq(apiKeys.tenantId, tenants.id))
      .where(
        and(
          eq(apiKeys.id, id!),
          eq(apiKeys.environment, environment as "live" | "test"),
          isNull(apiKeys.revokedAt),
          eq(tenants.status, "active"),
          or(isNull(apiKeys.expiresAt), gt(apiKeys.expiresAt, new Date())),
        ),
      )
      .limit(1);
    if (!row || !safeEqualHex(row.api_keys.secretHash, sha256(secret!)))
      throw new HttpError(401, "Invalid or missing API key");
    req.apiKey = {
      tenantId: row.api_keys.tenantId,
      keyId: row.api_keys.id,
      scopes: row.api_keys.scopes,
    };
    void db
      .update(apiKeys)
      .set({ lastUsedAt: new Date() })
      .where(eq(apiKeys.id, id!))
      .catch(() => undefined);
    next();
  } catch (e) {
    next(e);
  }
}
