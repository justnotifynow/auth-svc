import { pgEnum } from "drizzle-orm/pg-core";
export const tenantStatus = pgEnum("tenant_status", [
  "active",
  "suspended",
  "deleted",
]);
export const membershipRole = pgEnum("membership_role", [
  "owner",
  "admin",
  "member",
]);
export const membershipStatus = pgEnum("membership_status", [
  "active",
  "suspended",
  "removed",
]);
export const keyEnvironment = pgEnum("key_environment", ["live", "test"]);
export const actorType = pgEnum("audit_actor_type", [
  "user",
  "api_key",
  "system",
]);
export const inviteStatus = pgEnum("invite_status", [
  "pending",
  "accepted",
  "revoked",
  "expired",
]);
