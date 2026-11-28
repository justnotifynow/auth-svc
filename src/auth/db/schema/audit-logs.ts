import {
  pgTable,
  uuid,
  varchar,
  jsonb,
  timestamp,
  inet,
  index,
} from "drizzle-orm/pg-core";
import { tenants } from "./tenants";
import { actorType } from "./enums";
export const auditLogs = pgTable(
  "audit_logs",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    tenantId: uuid("tenant_id").references(() => tenants.id, {
      onDelete: "set null",
    }),
    actorType: actorType("actor_type").notNull(),
    actorId: varchar("actor_id", { length: 128 }),
    action: varchar("action", { length: 100 }).notNull(),
    metadata: jsonb("metadata")
      .$type<Record<string, unknown>>()
      .notNull()
      .default({}),
    ip: inet("ip"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (t) => [
    index("audit_tenant_created_idx").on(t.tenantId, t.createdAt),
    index("audit_action_idx").on(t.action),
  ],
);
