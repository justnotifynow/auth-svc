import { randomUUID } from "node:crypto";
import { and, eq, isNull, gt } from "drizzle-orm";
import { db } from "../db/client";
import { refreshTokens } from "../db/schema";
import { randomToken, sha256 } from "../crypto";
import { HttpError } from "../errors";
import { env } from "../config/env";

export async function createRefresh(
  userId: string,
  tenantId: string,
  meta: { ip?: string; userAgent?: string },
  familyId = randomUUID(),
  parentId?: string,
) {
  const raw = randomToken();
  const expiresAt = new Date(
    Date.now() + env.REFRESH_TOKEN_TTL_DAYS * 86400000,
  );
  const [row] = await db
    .insert(refreshTokens)
    .values({
      familyId,
      parentId: parentId ?? null,
      userId,
      tenantId,
      tokenHash: sha256(raw),
      ip: meta.ip ?? null,
      userAgent: meta.userAgent?.slice(0, 500),
      expiresAt,
    })
    .returning({ id: refreshTokens.id });
  return { raw, id: row!.id, expiresAt };
}

export async function rotateRefresh(
  raw: string,
  meta: { ip?: string; userAgent?: string },
) {
  const hash = sha256(raw);
  const result = await db.transaction(async (tx) => {
    const rows = await tx
      .select()
      .from(refreshTokens)
      .where(eq(refreshTokens.tokenHash, hash))
      .for("update");
    const old = rows[0];
    if (!old) return { error: "invalid" as const };

    if (old.usedAt || old.revokedAt) {
      // Return a marker rather than throwing here: throwing would roll back family revocation.
      await tx
        .update(refreshTokens)
        .set({ revokedAt: new Date() })
        .where(eq(refreshTokens.familyId, old.familyId));
      return { error: "reuse" as const };
    }
    if (old.expiresAt <= new Date()) return { error: "expired" as const };

    await tx
      .update(refreshTokens)
      .set({ usedAt: new Date(), revokedAt: new Date() })
      .where(eq(refreshTokens.id, old.id));
    const nextRaw = randomToken();
    const expiresAt = new Date(
      Date.now() + env.REFRESH_TOKEN_TTL_DAYS * 86400000,
    );
    await tx.insert(refreshTokens).values({
      familyId: old.familyId,
      parentId: old.id,
      userId: old.userId,
      tenantId: old.tenantId,
      tokenHash: sha256(nextRaw),
      expiresAt,
      ip: meta.ip ?? null,
      userAgent: meta.userAgent?.slice(0, 500),
    });
    return { raw: nextRaw, userId: old.userId, tenantId: old.tenantId };
  });
  if ("error" in result) {
    if (result.error === "reuse")
      throw new HttpError(401, "Refresh token reuse detected");
    throw new HttpError(
      401,
      result.error === "expired"
        ? "Refresh token expired"
        : "Invalid refresh token",
    );
  }
  return result;
}
export async function revokeRefresh(raw: string) {
  await db
    .update(refreshTokens)
    .set({ revokedAt: new Date() })
    .where(
      and(
        eq(refreshTokens.tokenHash, sha256(raw)),
        isNull(refreshTokens.revokedAt),
      ),
    );
}
export async function revokeAllRefresh(userId: string) {
  await db
    .update(refreshTokens)
    .set({ revokedAt: new Date() })
    .where(
      and(eq(refreshTokens.userId, userId), isNull(refreshTokens.revokedAt)),
    );
}
