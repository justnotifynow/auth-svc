import { eq } from "drizzle-orm";
import { db } from "../db/client";
import { invites, memberships, users } from "../db/schema";
import { randomToken, sha256 } from "../crypto";
import { HttpError } from "../errors";
import { audit } from "./audit.service";
export async function createInvite(
  tenantId: string,
  invitedBy: string,
  email: string,
  role: "admin" | "member",
) {
  const token = randomToken();
  await db.insert(invites).values({
    tenantId,
    invitedBy,
    email,
    role,
    tokenHash: sha256(token),
    expiresAt: new Date(Date.now() + 7 * 86400000),
  });
  await audit({
    tenantId,
    actorType: "user",
    actorId: invitedBy,
    action: "invite.sent",
    metadata: { email, role },
  });
  // Send token through a configured email provider; do not return it from production route.
  return { accepted: false, delivery: "email-provider-required" };
}
export async function acceptInvite(token: string, userId: string) {
  const [invite] = await db
    .select()
    .from(invites)
    .where(eq(invites.tokenHash, sha256(token)))
    .limit(1);
  if (!invite || invite.status !== "pending" || invite.expiresAt <= new Date())
    throw new HttpError(400, "Invalid or expired invitation");
  const [user] = await db
    .select()
    .from(users)
    .where(eq(users.id, userId))
    .limit(1);
  if (!user || user.email !== invite.email)
    throw new HttpError(403, "Invitation email does not match");
  await db.transaction(async (tx) => {
    await tx
      .insert(memberships)
      .values({ tenantId: invite.tenantId, userId, role: invite.role })
      .onConflictDoNothing();
    await tx
      .update(invites)
      .set({ status: "accepted", acceptedAt: new Date() })
      .where(eq(invites.id, invite.id));
  });
  await audit({
    tenantId: invite.tenantId,
    actorType: "user",
    actorId: userId,
    action: "invite.accepted",
  });
}
