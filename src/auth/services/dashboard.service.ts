import argon2 from "argon2";
import { randomUUID } from "node:crypto";
import { and, eq, isNull, or } from "drizzle-orm";
import { db } from "../db/client";
import {
  tenants,
  users,
  memberships,
  refreshTokens,
  emailVerificationTokens,
  passwordResetTokens,
} from "../db/schema";
import { randomToken, sha256 } from "../crypto";
import { signAccessToken } from "./jwt.service";
import {
  createRefresh,
  rotateRefresh,
  revokeRefresh,
  revokeAllRefresh,
} from "./refresh.service";
import { HttpError } from "../errors";
import { env } from "../config/env";
import { audit } from "./audit.service";

const genericAuthError = () => new HttpError(401, "Invalid email or password");
function isUniqueViolation(err: unknown, constraint?: string): boolean {
  const e = err as any;
  const code = e?.code ?? e?.cause?.code ?? e?.cause?.cause?.code;
  const c =
    e?.constraint ?? e?.cause?.constraint ?? e?.cause?.cause?.constraint;
  if (code !== "23505") return false;
  return constraint ? c === constraint : true;
}
export async function signup(
  input: {
    name: string;
    email: string;
    password: string;
    tenantName: string;
    tenantSlug: string;
  },
  meta: { ip?: string; userAgent?: string },
) {
  const email = input.email.trim().toLowerCase();

  // 2. Fast-path check for a friendly 409 (racy; covers the common case)
  const existing_email = await db
    .select({ id: users.id })
    .from(users)
    .where(eq(users.email, email))
    .limit(1);

  if (existing_email.length > 0) {
    throw new HttpError(409, "An account with this email already exists");
  }
  const existing_tenant = await db
    .select()
    .from(tenants)
    .where(eq(tenants.slug, input.tenantSlug));
  if (existing_tenant.length > 0) {
    throw new HttpError(409, "An account with this slug already exists");
  }
  const result = await db.transaction(async (tx) => {
    const [user] = await tx
      .insert(users)
      .values({
        name: input.name,
        email: input.email.toLowerCase(),
        passwordHash: await argon2.hash(input.password, {
          type: argon2.argon2id,
        }),
      })
      .returning();
    const [tenant] = await tx
      .insert(tenants)
      .values({ name: input.tenantName, slug: input.tenantSlug })
      .returning();
    await tx
      .insert(memberships)
      .values({ userId: user!.id, tenantId: tenant!.id, role: "owner" });
    return { user: user!, tenant: tenant! };
  });
  const sessionId = randomUUID();
  const accessToken = signAccessToken(
    result.user.id,
    sessionId,
    result.tenant.id,
  );
  const refresh = await createRefresh(result.user.id, result.tenant.id, meta);
  const verification = randomToken();
  await db.insert(emailVerificationTokens).values({
    userId: result.user.id,
    tokenHash: sha256(verification),
    expiresAt: new Date(Date.now() + 30 * 60000),
  });
  return {
    user: {
      id: result.user.id,
      email: result.user.email,
      name: result.user.name,
    },
    tenant: result.tenant,
    accessToken,
    refreshToken: refresh.raw,
    verificationToken: verification,
  };
}

export async function login(
  email: string,
  password: string,
  meta: { ip?: string; userAgent?: string },
) {
  const [user] = await db
    .select()
    .from(users)
    .where(eq(users.email, email.toLowerCase()))
    .limit(1);
  if (!user) {
    await argon2
      .verify(
        "$argon2id$v=19$m=65536,t=3,p=4$MDEyMzQ1Njc4OWFiY2RlZg$MDEyMzQ1Njc4OWFiY2RlZg",
        password,
      )
      .catch(() => false);
    throw genericAuthError();
  }
  if (user.lockedUntil && user.lockedUntil > new Date())
    throw genericAuthError();
  if (!user.isActive || !(await argon2.verify(user.passwordHash, password))) {
    const attempts = user.failedLoginAttempts + 1;
    await db
      .update(users)
      .set({
        failedLoginAttempts: attempts,
        lockedUntil:
          attempts >= 5
            ? new Date(Date.now() + Math.min(attempts - 4, 30) * 60000)
            : null,
      })
      .where(eq(users.id, user.id));
    await audit({
      actorType: "user",
      actorId: user.id,
      action: "auth.login_failed",
      ip: meta.ip,
    });
    throw genericAuthError();
  }
  await db
    .update(users)
    .set({ failedLoginAttempts: 0, lockedUntil: null })
    .where(eq(users.id, user.id));
  const memberRows = await db
    .select()
    .from(memberships)
    .where(
      and(eq(memberships.userId, user.id), eq(memberships.status, "active")),
    );
  if (!memberRows.length) throw genericAuthError();
  const tenantId = memberRows[0]!.tenantId;
  const sessionId = randomUUID();
  const refresh = await createRefresh(user.id, tenantId, meta);
  await audit({
    tenantId,
    actorType: "user",
    actorId: user.id,
    action: "auth.login",
    ip: meta.ip,
  });
  return {
    accessToken: signAccessToken(user.id, sessionId, tenantId),
    refreshToken: refresh.raw,
    user: { id: user.id, email: user.email, name: user.name },
    tenantId,
  };
}

export async function refresh(
  raw: string,
  meta: { ip?: string; userAgent?: string },
) {
  const rotated = await rotateRefresh(raw, meta);
  return {
    accessToken: signAccessToken(
      rotated.userId,
      randomUUID(),
      rotated.tenantId,
    ),
    refreshToken: rotated.raw,
  };
}
export async function logout(raw?: string) {
  if (raw) await revokeRefresh(raw);
}
export async function logoutAll(userId: string) {
  await revokeAllRefresh(userId);
}

export async function verifyEmail(raw: string) {
  const [row] = await db
    .select()
    .from(emailVerificationTokens)
    .where(eq(emailVerificationTokens.tokenHash, sha256(raw)))
    .limit(1);
  if (!row || row.usedAt || row.expiresAt <= new Date())
    throw new HttpError(400, "Invalid or expired verification token");
  await db.transaction(async (tx) => {
    await tx
      .update(emailVerificationTokens)
      .set({ usedAt: new Date() })
      .where(eq(emailVerificationTokens.id, row.id));
    await tx
      .update(users)
      .set({ emailVerified: true })
      .where(eq(users.id, row.userId));
  });
}
export async function forgotPassword(email: string) {
  const [user] = await db
    .select()
    .from(users)
    .where(eq(users.email, email.toLowerCase()))
    .limit(1);
  if (!user) return;
  const raw = randomToken();
  await db.insert(passwordResetTokens).values({
    userId: user.id,
    tokenHash: sha256(raw),
    expiresAt: new Date(Date.now() + 20 * 60000),
  });
  // Integrate an email provider here. Never return the token from production API.
}
export async function resetPassword(raw: string, password: string) {
  const [row] = await db
    .select()
    .from(passwordResetTokens)
    .where(eq(passwordResetTokens.tokenHash, sha256(raw)))
    .limit(1);
  if (!row || row.usedAt || row.expiresAt <= new Date())
    throw new HttpError(400, "Invalid or expired reset token");
  await db.transaction(async (tx) => {
    await tx
      .update(passwordResetTokens)
      .set({ usedAt: new Date() })
      .where(eq(passwordResetTokens.id, row.id));
    await tx
      .update(users)
      .set({ passwordHash: await argon2.hash(password), updatedAt: new Date() })
      .where(eq(users.id, row.userId));
    await tx
      .update(refreshTokens)
      .set({ revokedAt: new Date() })
      .where(
        and(
          eq(refreshTokens.userId, row.userId),
          isNull(refreshTokens.revokedAt),
        ),
      );
  });
}
export async function changePassword(
  userId: string,
  current: string,
  next: string,
) {
  const [user] = await db
    .select()
    .from(users)
    .where(eq(users.id, userId))
    .limit(1);
  if (!user || !(await argon2.verify(user.passwordHash, current)))
    throw new HttpError(400, "Current password is incorrect");
  await db
    .update(users)
    .set({ passwordHash: await argon2.hash(next), updatedAt: new Date() })
    .where(eq(users.id, userId));
  await revokeAllRefresh(userId);
  await audit({
    actorType: "user",
    actorId: userId,
    action: "auth.password_changed",
  });
}
export async function getMe(userId: string, tenantId: string) {
  const [user] = await db
    .select({
      id: users.id,
      email: users.email,
      name: users.name,
      emailVerified: users.emailVerified,
    })
    .from(users)
    .where(eq(users.id, userId))
    .limit(1);
  const [membership] = await db
    .select({
      role: memberships.role,
      status: memberships.status,
      tenantId: memberships.tenantId,
      tenantName: tenants.name,
    })
    .from(memberships)
    .innerJoin(tenants, eq(memberships.tenantId, tenants.id))
    .where(
      and(eq(memberships.userId, userId), eq(memberships.tenantId, tenantId)),
    )
    .limit(1);
  if (!user || !membership || membership.status !== "active")
    throw new HttpError(403, "Tenant access denied");
  return { user, membership };
}
